<?php

use App\Enums\CampaignStatus;
use App\Models\AuditLog;
use App\Models\Campaign;
use App\Notifications\CampaignReviewed;
use App\Support\Wei;
use Illuminate\Support\Facades\Notification;

it('rejects a campaign with a reason and notifies the fundraiser', function () {
    Notification::fake();
    $campaign = Campaign::factory()->status(CampaignStatus::PendingReview)->create();

    $this->actingAs(admin())->postJson("/api/v1/admin/campaigns/{$campaign->ulid}/reject", ['reason' => 'The quotation is not readable.'])
        ->assertOk()->assertJsonPath('data.status', 'rejected');

    Notification::assertSentTo($campaign->organization->user, CampaignReviewed::class);
    expect(AuditLog::where('action', 'campaign.rejected')->exists())->toBeTrue();
});

it('prepares exact createCampaign arguments for a project (last milestone absorbs rounding)', function () {
    config(['crowdchain.rates.fixed_myr_per_eth' => '10800']);
    $campaign = Campaign::factory()->status(CampaignStatus::PendingReview)->create();

    $params = $this->actingAs(admin())->getJson("/api/v1/admin/campaigns/{$campaign->ulid}/chain-params/create")
        ->assertOk()->json('data');

    $goal = Wei::fromMyr('10000', '10800');
    expect($params['id'])->toBe($campaign->id)
        ->and($params['ctype'])->toBe(0)
        ->and($params['times'])->toBe([])
        ->and($params['amounts'][0])->toBe(Wei::fromMyr('3000', '10800'))
        ->and(Wei::add(...$params['amounts']))->toBe($goal)
        ->and($params['goal_wei'])->toBe($goal)
        ->and($params['fundraiser'])->toBe($campaign->organization->user->wallet_address)
        ->and($params['deadline'])->toBeGreaterThan(now()->addDays(29)->timestamp)
        ->and($params['docs_hash'])->toStartWith('0x')->toHaveLength(66);
});

it('prepares equal weekly amounts and release times', function () {
    config(['crowdchain.rates.fixed_myr_per_eth' => '10800']);
    $campaign = Campaign::factory()->weekly()->status(CampaignStatus::PendingReview)->create();

    $params = $this->actingAs(admin())->getJson("/api/v1/admin/campaigns/{$campaign->ulid}/chain-params/create")->json('data');

    expect($params['ctype'])->toBe(1)
        ->and(array_unique($params['amounts']))->toHaveCount(1)
        ->and($params['times'])->toHaveCount(4)
        ->and($params['deadline'])->toBe(end($params['times']))
        ->and($params['times'][1] - $params['times'][0])->toBe(7 * 86400);
});

it('goes live when the createCampaign transaction matches', function () {
    Notification::fake();
    $f = fakeChain();
    $campaign = fixtureCampaign($f);

    $this->actingAs(admin())->postJson("/api/v1/admin/campaigns/{$campaign->ulid}/confirm-create", ['tx_hash' => $f['createProject']['hash']])
        ->assertOk()
        ->assertJsonPath('data.status', 'active')
        ->assertJsonPath('data.onchain_id', 1);

    $campaign->refresh();
    expect($campaign->create_tx_hash)->toBe(strtolower($f['createProject']['hash']))
        ->and($campaign->trust_score)->toBe(77)
        ->and(AuditLog::where('action', 'campaign.approved')->value('tx_hash'))->toBe(strtolower($f['createProject']['hash']));
    Notification::assertSentTo($campaign->organization->user, CampaignReviewed::class);
});

it('refuses a transaction whose values differ from the approved campaign', function () {
    $f = fakeChain();
    $campaign = fixtureCampaign($f);
    $campaign->forceFill(['goal_wei' => '999'])->save();

    $this->actingAs(admin())->postJson("/api/v1/admin/campaigns/{$campaign->ulid}/confirm-create", ['tx_hash' => $f['createProject']['hash']])
        ->assertUnprocessable()
        ->assertJsonPath('errors.tx_hash.0', 'The on-chain campaign does not match the approved one (goal).');

    expect($campaign->fresh()->status)->toBe(CampaignStatus::PendingReview);
});

it('refuses unknown, wrong-contract and wrong-event transactions', function () {
    $f = fakeChain();
    $campaign = fixtureCampaign($f);
    $url = "/api/v1/admin/campaigns/{$campaign->ulid}/confirm-create";

    $this->actingAs(admin())->postJson($url, ['tx_hash' => '0x'.str_repeat('1', 64)])
        ->assertUnprocessable()->assertJsonPath('errors.tx_hash.0', 'This transaction is not confirmed yet. Wait a few seconds and try again.');

    $this->actingAs(admin())->postJson($url, ['tx_hash' => $f['donateA']['hash']])
        ->assertUnprocessable()->assertJsonPath('errors.tx_hash.0', 'This transaction did not emit CampaignCreated.');

    config(['crowdchain.chain.contract_address' => '0x'.str_repeat('9', 40)]);
    $this->actingAs(admin())->postJson($url, ['tx_hash' => $f['createProject']['hash']])
        ->assertUnprocessable()->assertJsonPath('errors.tx_hash.0', 'This transaction was not sent to the CrowdChain contract.');
});

it('only lets the admin review campaigns', function () {
    $campaign = Campaign::factory()->status(CampaignStatus::PendingReview)->create();

    $this->actingAs($campaign->organization->user)->getJson("/api/v1/admin/campaigns/{$campaign->ulid}/chain-params/create")->assertForbidden();
    $this->actingAs(donor())->postJson("/api/v1/admin/campaigns/{$campaign->ulid}/reject", ['reason' => 'not allowed here'])->assertForbidden();
});
