<?php

use App\Enums\CampaignStatus;
use App\Enums\StageStatus;
use App\Models\User;
use App\Notifications\CampaignCompletedNotice;
use App\Notifications\RefundAvailable;
use Illuminate\Support\Facades\Notification;

beforeEach(function () {
    $this->f = chainFixture('s4');
    $this->admin = admin();
});

it('lists an ended project for settlement and finalises it into refunding', function () {
    Notification::fake();
    fakeChain(logsOf($this->f, 'donate2A'), fixture: 's4');
    $donor = User::factory()->donor()->withWallet($this->f['donorA'])->create();
    $campaign = onchainCampaign($this->f, 2, fn ($b) => $b->live()->state(['goal_myr' => '10000.00']));
    $campaign->forceFill(['deadline_at' => now()->subDay()])->save();
    $this->artisan('chain:sync', ['--from' => 0]);

    $this->actingAs($this->admin)->getJson('/api/v1/admin/pending-actions?type=settle')
        ->assertJsonPath('data.0.campaign_id', $campaign->ulid)
        ->assertJsonPath('data.0.action', 'finalize');
    $this->getJson("/api/v1/campaigns/{$campaign->ulid}")->assertJsonPath('data.awaiting_settlement', true);

    $this->actingAs($this->admin)->postJson("/api/v1/admin/campaigns/{$campaign->ulid}/finalize/confirm", ['tx_hash' => $this->f['finalize2']['hash']])
        ->assertOk()->assertJsonPath('data.status', 'refunding')->assertJsonPath('data.refund_pool.eth', '0.2');

    expect($campaign->stages()->where('status', StageStatus::Unfunded)->count())->toBe(2);
    Notification::assertSentTo($donor, RefundAvailable::class);
});

it('releases a weekly week on its day, then marks the next one unfunded', function () {
    fakeChain(logsOf($this->f, 'donate3B'), fixture: 's4');
    $campaign = onchainCampaign($this->f, 3, fn ($b) => $b->weekly(4, '1000.00')->live());
    $campaign->stages()->where('sequence', 0)->update(['release_at' => now()->subDays(8)]);
    $campaign->stages()->where('sequence', 1)->update(['release_at' => now()->subDay()]);
    $this->artisan('chain:sync', ['--from' => 0]);
    $base = "/api/v1/admin/campaigns/{$campaign->ulid}/stages";

    $this->actingAs($this->admin)->getJson('/api/v1/admin/pending-actions?type=weekly_due')
        ->assertJsonPath('data.0.stage', 0)->assertJsonPath('data.0.action', 'release');

    $this->actingAs($this->admin)->postJson("{$base}/0/release/confirm", ['tx_hash' => $this->f['release3_0']['hash']])->assertOk();
    fakeChain(logsOf($this->f, 'proof3_0'), latestBlock: 300, fixture: 's4');
    $this->artisan('chain:sync');

    // Escrow is now 0.05 ETH, less than the 0.1 ETH week.
    $this->actingAs($this->admin)->getJson("{$base}/1/chain-params")->assertJsonPath('data.action', 'mark_unfunded');
    $this->actingAs($this->admin)->postJson("{$base}/1/unfunded/confirm", ['tx_hash' => $this->f['unfunded3_1']['hash']])
        ->assertOk()->assertJsonPath('data.status', 'unfunded');
});

it('completes a campaign when its last proof is recorded', function () {
    Notification::fake();
    fakeChain(logsOf($this->f, 'donate4A', 'release4_0', 'proof4_0'), fixture: 's4');
    $donor = User::factory()->donor()->withWallet($this->f['donorA'])->create();
    $campaign = onchainCampaign($this->f, 4, function ($b) {
        return $b->live()->state(['goal_myr' => '2000.00'])->afterCreating(function ($c) {
            $c->stages()->where('sequence', '>', 0)->delete();
            $c->stages()->where('sequence', 0)->update(['amount_myr' => '2000.00', 'amount_wei' => '200000000000000000']);
        });
    });

    $this->artisan('chain:sync', ['--from' => 0]);

    expect($campaign->fresh())->status->toBe(CampaignStatus::Completed)->completed_at->not->toBeNull();
    Notification::assertSentTo([$donor, $campaign->organization->user], CampaignCompletedNotice::class);
});

it('records pause and unpause and shows it on the dashboard', function () {
    fakeChain(fixture: 's4');

    $this->actingAs($this->admin)->postJson('/api/v1/admin/contract/pause/confirm', ['tx_hash' => $this->f['pause']['hash']])->assertOk();
    $this->actingAs($this->admin)->getJson('/api/v1/admin/dashboard')->assertJsonPath('data.contract_paused', true);
    $this->getJson('/api/v1/meta/options')->assertJsonPath('data.chain.paused', true);

    $this->actingAs($this->admin)->postJson('/api/v1/admin/contract/unpause/confirm', ['tx_hash' => $this->f['unpause']['hash']])->assertOk();
    $this->actingAs($this->admin)->getJson('/api/v1/admin/dashboard')->assertJsonPath('data.contract_paused', false);

    $this->actingAs(donor())->postJson('/api/v1/admin/contract/pause/confirm', ['tx_hash' => $this->f['pause']['hash']])->assertForbidden();
});
