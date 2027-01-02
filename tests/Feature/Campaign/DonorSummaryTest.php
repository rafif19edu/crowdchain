<?php

use App\Enums\CampaignStatus;
use App\Models\Campaign;
use App\Models\Donation;
use App\Models\User;
use App\Support\Wei;

/** GET /my/donations/summary — the donor Overview page. */
function donateAs(Campaign $campaign, User $donor, string $myr, int $daysAgo = 0): Donation
{
    static $n = 0;
    $n++;
    $wei = Wei::fromMyr($myr, '10000');
    $campaign->forceFill(['raised_wei' => Wei::add((string) $campaign->raised_wei, $wei)])->save();

    return Donation::create([
        'campaign_id' => $campaign->id, 'donor_id' => $donor->id, 'wallet_address' => $donor->wallet_address,
        'amount_wei' => $wei, 'amount_myr' => $myr, 'rate_myr_per_eth' => '10000.00', 'is_anonymous' => false,
        'tx_hash' => '0x'.str_pad(dechex(5000 + $n), 64, '0', STR_PAD_LEFT), 'log_index' => 0, 'block_number' => 100 + $n,
        'confirmed_at' => now()->subDays($daysAgo),
    ]);
}

it('sums the donor\'s own donations and lists the campaigns they backed, latest first', function () {
    $donor = User::factory()->donor()->withWallet()->create();
    $older = Campaign::factory()->live(CampaignStatus::Completed)->create();
    $newer = Campaign::factory()->live()->create();
    $older->forceFill(['released_wei' => Wei::fromMyr('1200.00', '10000')])->save();

    donateAs($older, $donor, '100.00', 10);
    donateAs($older, $donor, '50.50', 5);
    donateAs($newer, $donor, '20.00', 1);
    donateAs($newer, User::factory()->donor()->withWallet()->create(), '999.00');

    $this->actingAs($donor)->getJson('/api/v1/my/donations/summary')->assertOk()
        ->assertJsonPath('data.total_myr', '170.50')
        ->assertJsonPath('data.donations_count', 3)
        ->assertJsonPath('data.campaigns_count', 2)
        ->assertJsonPath('data.completed_count', 1)
        ->assertJsonPath('data.released_myr', '1200.00')
        ->assertJsonPath('data.campaigns.0.id', $newer->ulid)
        ->assertJsonPath('data.campaigns.0.my_total_myr', '20.00')
        ->assertJsonPath('data.campaigns.1.id', $older->ulid)
        ->assertJsonPath('data.campaigns.1.my_total_myr', '150.50')
        ->assertJsonCount(3, 'data.recent')
        ->assertJsonPath('data.recent.0.campaign.id', $newer->ulid);
});

it('returns zeros for a donor who has not donated', function () {
    $donor = User::factory()->donor()->withWallet()->create();

    $this->actingAs($donor)->getJson('/api/v1/my/donations/summary')->assertOk()
        ->assertJsonPath('data.total_myr', '0.00')
        ->assertJsonPath('data.donations_count', 0)
        ->assertJsonPath('data.campaigns', [])
        ->assertJsonPath('data.recent', []);
});

it('is for donors only', function () {
    $this->getJson('/api/v1/my/donations/summary')->assertUnauthorized();
    $this->actingAs(User::factory()->fundraiser()->create())->getJson('/api/v1/my/donations/summary')->assertForbidden();
});
