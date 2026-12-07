<?php

use App\Enums\CampaignStatus;
use App\Enums\DocumentVisibility;
use App\Enums\ProofStatus;
use App\Enums\StageStatus;
use App\Models\AuditLog;
use App\Models\Campaign;
use App\Models\Organization;
use App\Models\Proof;
use App\Models\User;
use App\Notifications\ProofReviewed;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Storage;

beforeEach(fn () => Storage::fake('local'));

/** Campaign #1 matching tests/Fixtures/chain/s3.json, funded, with stage 0 released. */
function releasedCampaign(array $f): Campaign
{
    $fundraiser = User::factory()->fundraiser()->withWallet($f['fundraiser'])->create();
    $organization = Organization::factory()->verified()->for($fundraiser)->create();
    $campaign = Campaign::factory()->for($organization)->live(CampaignStatus::Funded)->create(['id' => 1]);
    DB::statement("SELECT setval(pg_get_serial_sequence('campaigns', 'id'), (SELECT MAX(id) FROM campaigns))");
    $campaign->stages()->where('sequence', 0)->update([
        'status' => StageStatus::Released->value, 'released_at' => now()->subDays(2), 'proof_due_at' => now()->addDays(28), 'amount_wei' => '300000000000000000',
    ]);

    return $campaign->fresh('stages');
}

function proofPayload(array $overrides = []): array
{
    return array_merge([
        'amount_spent_myr' => '3050.00',
        'description' => 'Old roof removed by Syarikat Bina Jaya; RM 50 added from our own funds.',
        'invoice' => UploadedFile::fake()->create('invoice.pdf', 40, 'application/pdf'),
        'transfer_slip' => UploadedFile::fake()->image('slip.jpg'),
        'personal_data_covered' => true,
    ], $overrides);
}

it('accepts a proof for a released stage, keeps files private and hashes them', function () {
    $f = fakeChain(fixture: 's3');
    $campaign = releasedCampaign($f);

    $response = $this->actingAs($campaign->organization->user)
        ->postJson("/api/v1/my/campaigns/{$campaign->ulid}/stages/0/proofs", proofPayload())
        ->assertCreated()
        ->assertJsonPath('data.status', 'pending')
        ->assertJsonPath('data.difference_myr', '50.00');

    $proof = Proof::sole();
    [$invoice, $slip] = [$proof->documents->firstWhere('type.value', 'proof_invoice'), $proof->documents->firstWhere('type.value', 'proof_transfer_slip')];

    expect($proof->proof_hash)->toBe('0x'.hash('sha256', $invoice->sha256.$slip->sha256))
        ->and($proof->documents->every(fn ($d) => $d->visibility === DocumentVisibility::Private))->toBeTrue()
        ->and($response->json('data.verification.parts'))->toBe([$invoice->sha256, $slip->sha256]);
});

it('requires confirming that personal data is covered', function () {
    $campaign = releasedCampaign(fakeChain(fixture: 's3'));

    $this->actingAs($campaign->organization->user)
        ->postJson("/api/v1/my/campaigns/{$campaign->ulid}/stages/0/proofs", proofPayload(['personal_data_covered' => false]))
        ->assertUnprocessable()->assertJsonValidationErrors('personal_data_covered');
});

it('refuses proof for an unreleased stage, a second pending proof, and other users', function () {
    $campaign = releasedCampaign(fakeChain(fixture: 's3'));
    $owner = $campaign->organization->user;

    $this->actingAs($owner)->postJson("/api/v1/my/campaigns/{$campaign->ulid}/stages/1/proofs", proofPayload())
        ->assertUnprocessable()->assertJsonPath('errors.stage.0', 'Proof can only be submitted for a released stage.');

    $this->actingAs($owner)->postJson("/api/v1/my/campaigns/{$campaign->ulid}/stages/0/proofs", proofPayload())->assertCreated();
    $this->actingAs($owner)->postJson("/api/v1/my/campaigns/{$campaign->ulid}/stages/0/proofs", proofPayload())
        ->assertUnprocessable()->assertJsonPath('errors.stage.0', 'A proof for this stage is already waiting for review.');

    $this->actingAs(fundraiser())->postJson("/api/v1/my/campaigns/{$campaign->ulid}/stages/0/proofs", proofPayload())->assertForbidden();
});

it('lets the admin reject a proof with a reason, and the fundraiser resubmit', function () {
    Notification::fake();
    $campaign = releasedCampaign(fakeChain(fixture: 's3'));
    $owner = $campaign->organization->user;
    $this->actingAs($owner)->postJson("/api/v1/my/campaigns/{$campaign->ulid}/stages/0/proofs", proofPayload());
    $proof = Proof::sole();

    $this->actingAs(admin())->postJson("/api/v1/admin/proofs/{$proof->ulid}/reject", ['reason' => 'The slip amount does not match the invoice.'])
        ->assertOk()->assertJsonPath('data.status', 'rejected');
    Notification::assertSentTo($owner, ProofReviewed::class);

    $this->actingAs($owner)->postJson("/api/v1/my/campaigns/{$campaign->ulid}/stages/0/proofs", proofPayload())->assertCreated();
});

it('gives the admin the exact recordProof arguments', function () {
    $campaign = releasedCampaign(fakeChain(fixture: 's3'));
    $this->actingAs($campaign->organization->user)->postJson("/api/v1/my/campaigns/{$campaign->ulid}/stages/0/proofs", proofPayload());
    $proof = Proof::sole();

    $this->actingAs(admin())->getJson("/api/v1/admin/proofs/{$proof->ulid}/chain-params")
        ->assertOk()
        ->assertExactJson(['data' => ['id' => 1, 'stage' => 0, 'proof_hash' => $proof->proof_hash], 'message' => null]);
});

it('approves the proof when the recordProof transaction matches, and publishes the files', function () {
    Notification::fake();
    $f = fakeChain(fixture: 's3');
    $campaign = releasedCampaign($f);
    $this->actingAs($campaign->organization->user)->postJson("/api/v1/my/campaigns/{$campaign->ulid}/stages/0/proofs", proofPayload());
    $proof = Proof::sole();
    $proof->forceFill(['proof_hash' => $f['proofHash']])->save(); // the fixture recorded this hash

    $this->actingAs(admin())->postJson("/api/v1/admin/proofs/{$proof->ulid}/confirm", ['tx_hash' => $f['proof0']['hash']])
        ->assertOk()
        ->assertJsonPath('data.status', 'approved')
        ->assertJsonPath('data.verification.matches_onchain', true);

    $stage = $campaign->stages()->where('sequence', 0)->first();
    expect($stage->proof_hash)->toBe($f['proofHash'])
        ->and($proof->fresh()->documents->every(fn ($d) => $d->visibility === DocumentVisibility::Public))->toBeTrue()
        ->and(AuditLog::where('action', 'proof.approved')->value('tx_hash'))->toBe(strtolower($f['proof0']['hash']));

    $this->getJson("/api/v1/campaigns/{$campaign->ulid}/proofs")->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.stage.sequence', 0);
});

it('refuses a recordProof transaction with a different hash', function () {
    $f = fakeChain(fixture: 's3');
    $campaign = releasedCampaign($f);
    $this->actingAs($campaign->organization->user)->postJson("/api/v1/my/campaigns/{$campaign->ulid}/stages/0/proofs", proofPayload());
    $proof = Proof::sole();

    $this->actingAs(admin())->postJson("/api/v1/admin/proofs/{$proof->ulid}/confirm", ['tx_hash' => $f['proof0']['hash']])
        ->assertUnprocessable()->assertJsonPath('errors.tx_hash.0', 'The recorded proof does not match this submission.');

    expect($proof->fresh()->status)->toBe(ProofStatus::Pending);
});

it('hides pending proofs from the public', function () {
    $campaign = releasedCampaign(fakeChain(fixture: 's3'));
    $this->actingAs($campaign->organization->user)->postJson("/api/v1/my/campaigns/{$campaign->ulid}/stages/0/proofs", proofPayload());

    $this->getJson("/api/v1/campaigns/{$campaign->ulid}/proofs")->assertOk()->assertJsonCount(0, 'data');
    $this->actingAs($campaign->organization->user)->getJson("/api/v1/my/campaigns/{$campaign->ulid}/proofs")->assertJsonCount(1, 'data');
});

it('tells the admin which campaign a proof belongs to and the fundraiser when proof is due (Q112)', function () {
    $f = fakeChain(fixture: 's3');
    $campaign = releasedCampaign($f);
    $this->actingAs($campaign->organization->user)->postJson("/api/v1/my/campaigns/{$campaign->ulid}/stages/0/proofs", proofPayload())->assertCreated();

    $this->actingAs(admin())->getJson('/api/v1/admin/proofs/'.Proof::sole()->ulid)
        ->assertOk()
        ->assertJsonPath('data.campaign.id', $campaign->ulid)
        ->assertJsonPath('data.campaign.title', $campaign->title);

    $this->actingAs($campaign->organization->user)->getJson("/api/v1/my/campaigns/{$campaign->ulid}")
        ->assertOk()
        ->assertJsonPath('data.stages.0.proof_due_at', $campaign->stages->firstWhere('sequence', 0)->proof_due_at->toIso8601String())
        ->assertJsonPath('data.stages.1.proof_due_at', null);
});
