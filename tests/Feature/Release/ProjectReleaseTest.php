<?php

use App\Enums\CampaignStatus;
use App\Enums\StageStatus;
use App\Models\AuditLog;
use App\Models\RefundClaim;
use App\Models\User;
use App\Notifications\RefundAvailable;
use App\Notifications\StageReleasedNotice;
use Illuminate\Support\Facades\Notification;

/**
 * Campaign #1 from tests/Fixtures/chain/s4.json: funded by donors A (0.6) and
 * B (0.4) → M1 released + proof → M2 released → cancelled → A claims a refund.
 */
beforeEach(function () {
    $this->f = fakeChain(logsOf(chainFixture('s4'), 'donate1A', 'donate1B'), fixture: 's4');
    $this->donorA = User::factory()->donor()->withWallet($this->f['donorA'])->create();
    $this->donorB = User::factory()->donor()->withWallet($this->f['donorB'])->create();
    $this->campaign = onchainCampaign($this->f, 1);
    $this->artisan('chain:sync', ['--from' => 0]);
    $this->owner = $this->campaign->organization->user;
    $this->url = "/api/v1/my/campaigns/{$this->campaign->ulid}/stages";
    $this->admin = admin();
});

function confirmAs($test, string $url, string $hash, array $extra = [])
{
    return $test->actingAs($test->admin)->postJson($url, ['tx_hash' => $hash] + $extra);
}

it('is funded after both donations were synced', function () {
    expect($this->campaign->fresh()->status)->toBe(CampaignStatus::Funded)
        ->and($this->campaign->fresh()->raised_wei)->toBe('1000000000000000000');
});

it('lets the fundraiser request only the next milestone', function () {
    $this->actingAs($this->owner)->postJson("{$this->url}/1/release-request")->assertUnprocessable();
    $this->actingAs($this->owner)->postJson("{$this->url}/0/release-request")->assertOk()->assertJsonPath('data.status', 'release_requested');
});

it('shows the contract rules as checks before the admin signs', function () {
    $this->actingAs($this->owner)->postJson("{$this->url}/0/release-request");

    $params = $this->actingAs($this->admin)->getJson("/api/v1/admin/campaigns/{$this->campaign->ulid}/stages/0/chain-params")->assertOk()->json('data');

    expect($params['action'])->toBe('release')
        ->and($params['amount_wei'])->toBe('300000000000000000')
        ->and($params['escrow_wei'])->toBe('1000000000000000000')
        ->and(collect($params['checks'])->every(fn ($c) => $c['ok']))->toBeTrue();
});

it('releases M1, notifies people, and blocks M2 until the proof is on-chain', function () {
    Notification::fake();
    $this->actingAs($this->owner)->postJson("{$this->url}/0/release-request");

    confirmAs($this, "/api/v1/admin/campaigns/{$this->campaign->ulid}/stages/0/release/confirm", $this->f['release1_0']['hash'])
        ->assertOk()->assertJsonPath('data.status', 'released');

    expect($this->campaign->fresh()->released_wei)->toBe('300000000000000000')
        ->and(AuditLog::where('action', 'stage.released')->exists())->toBeTrue();
    Notification::assertSentTo($this->owner, StageReleasedNotice::class, fn ($n, $channels) => in_array('mail', $channels));
    Notification::assertSentTo($this->donorA, StageReleasedNotice::class, fn ($n, $channels) => $channels === ['database']);

    $this->actingAs($this->owner)->postJson("{$this->url}/1/release-request")
        ->assertUnprocessable()->assertJsonPath('errors.stage.0', 'The proof for the previous milestone must be approved first.');
});

it('refuses a release receipt for a different stage', function () {
    $this->actingAs($this->owner)->postJson("{$this->url}/0/release-request");

    confirmAs($this, "/api/v1/admin/campaigns/{$this->campaign->ulid}/stages/1/release/confirm", $this->f['release1_0']['hash'])
        ->assertUnprocessable()->assertJsonPath('errors.tx_hash.0', 'This transaction is not StageReleased for this stage.');
});

it('runs release → proof → release → cancel → refund end to end', function () {
    Notification::fake();
    $base = "/api/v1/admin/campaigns/{$this->campaign->ulid}";

    $this->actingAs($this->owner)->postJson("{$this->url}/0/release-request");
    confirmAs($this, "{$base}/stages/0/release/confirm", $this->f['release1_0']['hash'])->assertOk();

    fakeChain(logsOf($this->f, 'proof1_0'), latestBlock: 200, fixture: 's4');
    $this->artisan('chain:sync');                                      // proof recorded on-chain

    $this->actingAs($this->owner)->postJson("{$this->url}/1/release-request")->assertOk();
    confirmAs($this, "{$base}/stages/1/release/confirm", $this->f['release1_1']['hash'])->assertOk();

    confirmAs($this, "{$base}/cancel/confirm", $this->f['cancel1']['hash'], ['category' => 'stage_late', 'reason' => 'Milestone 3 was more than 30 days late.'])
        ->assertOk()
        ->assertJsonPath('data.status', 'cancelled')
        ->assertJsonPath('data.cancel_category', 'stage_late')
        ->assertJsonPath('data.refund_pool.eth', '0.3');

    expect($this->campaign->stages()->where('sequence', 2)->first()->status)->toBe(StageStatus::Cancelled)
        ->and(AuditLog::where('action', 'campaign.cancelled')->value('reason'))->toBe('Milestone 3 was more than 30 days late.');
    Notification::assertSentTo([$this->donorA, $this->donorB], RefundAvailable::class);

    // Donor A gave 0.6 of 1.0 ETH → 0.6 × 0.3 = 0.18 ETH back.
    $this->actingAs($this->donorA)->getJson('/api/v1/my/refunds')->assertJsonPath('data.0.refundable_eth', '0.18');
    $this->actingAs($this->donorA)->postJson("/api/v1/campaigns/{$this->campaign->ulid}/refunds/confirm", ['tx_hash' => $this->f['refund1A']['hash']])
        ->assertCreated()->assertJsonPath('data.amount_eth', '0.18');

    $this->actingAs($this->donorA)->getJson('/api/v1/my/refunds')->assertJsonCount(0, 'data');
    $this->actingAs($this->donorB)->getJson('/api/v1/my/refunds')->assertJsonPath('data.0.refundable_eth', '0.12');
    expect(RefundClaim::count())->toBe(1);
});

it("refuses a refund claimed by someone else's wallet", function () {
    $this->actingAs($this->donorB)->postJson("/api/v1/campaigns/{$this->campaign->ulid}/refunds/confirm", ['tx_hash' => $this->f['refund1A']['hash']])
        ->assertUnprocessable()->assertJsonPath('errors.tx_hash.0', 'This refund was claimed by a wallet that is not linked to your account.');
});

it('reads the exact refundable amount from the contract', function () {
    fakeChain(fixture: 's4', ethCallResult: '0x'.str_pad(dechex(180000000000000000), 64, '0', STR_PAD_LEFT));

    $this->actingAs($this->donorA)->getJson("/api/v1/campaigns/{$this->campaign->ulid}/refundable")
        ->assertOk()->assertJsonPath('data.refundable_eth', '0.18');
});

it('keeps a donor with an open refund on the same wallet', function () {
    $this->campaign->forceFill(['status' => CampaignStatus::Cancelled, 'refund_pool_wei' => '300000000000000000'])->save();

    $this->actingAs($this->donorA)->deleteJson('/api/v1/wallet')
        ->assertUnprocessable()->assertJsonValidationErrors('address');
});
