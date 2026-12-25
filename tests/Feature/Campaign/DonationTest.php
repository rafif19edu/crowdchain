<?php

use App\Enums\CampaignStatus;
use App\Models\Campaign;
use App\Models\Donation;
use App\Models\User;

function liveFixtureCampaign(array $f): Campaign
{
    $campaign = fixtureCampaign($f);
    $campaign->forceFill(['status' => CampaignStatus::Active, 'approved_at' => now()])->save();

    return $campaign;
}

function donorWithWallet(string $address): User
{
    return User::factory()->donor()->withWallet($address)->create(['name' => 'Nur Aisyah']);
}

it('records a verified donation and updates the amount raised', function () {
    $f = fakeChain();
    $campaign = liveFixtureCampaign($f);
    $donor = donorWithWallet($f['donorA']);

    $this->actingAs($donor)->postJson("/api/v1/campaigns/{$campaign->ulid}/donations/confirm", ['tx_hash' => $f['donateA']['hash'], 'is_anonymous' => true])
        ->assertCreated()
        ->assertJsonPath('data.amount.eth', '0.25')
        ->assertJsonPath('data.amount.myr_approx', '2500.00')
        ->assertJsonPath('data.is_anonymous', true);

    expect($campaign->fresh()->raised_wei)->toBe('250000000000000000')
        ->and(Donation::sole()->donor_id)->toBe($donor->id);
});

it('is idempotent when the same transaction is confirmed twice', function () {
    $f = fakeChain();
    $campaign = liveFixtureCampaign($f);
    $donor = donorWithWallet($f['donorA']);

    foreach ([1, 2] as $_) {
        $this->actingAs($donor)->postJson("/api/v1/campaigns/{$campaign->ulid}/donations/confirm", ['tx_hash' => $f['donateA']['hash']])->assertCreated();
    }

    expect(Donation::count())->toBe(1)->and($campaign->fresh()->raised_wei)->toBe('250000000000000000');
});

it('marks the project funded when a donation reaches the goal', function () {
    $f = fakeChain();
    $campaign = liveFixtureCampaign($f);

    $this->actingAs(donorWithWallet($f['donorB']))->postJson("/api/v1/campaigns/{$campaign->ulid}/donations/confirm", ['tx_hash' => $f['donateFunds']['hash']])
        ->assertCreated();

    expect($campaign->fresh())->status->toBe(CampaignStatus::Funded)->funded_at->not->toBeNull();
});

it("refuses a donation sent from someone else's wallet", function () {
    $f = fakeChain();
    $campaign = liveFixtureCampaign($f);

    $this->actingAs(donorWithWallet($f['donorB']))->postJson("/api/v1/campaigns/{$campaign->ulid}/donations/confirm", ['tx_hash' => $f['donateA']['hash']])
        ->assertUnprocessable()
        ->assertJsonPath('errors.tx_hash.0', 'This donation was sent from a wallet that is not linked to your account.');

    expect(Donation::count())->toBe(0);
});

it('refuses a donation made to a different campaign', function () {
    $f = fakeChain();
    liveFixtureCampaign($f);
    $other = Campaign::factory()->live()->create();

    $this->actingAs(donorWithWallet($f['donorA']))->postJson("/api/v1/campaigns/{$other->ulid}/donations/confirm", ['tx_hash' => $f['donateA']['hash']])
        ->assertUnprocessable()->assertJsonPath('errors.tx_hash.0', 'This donation was made to a different campaign.');
});

it('hides anonymous donor names in the public feed but not in their own history', function () {
    $f = fakeChain();
    $campaign = liveFixtureCampaign($f);
    $donor = donorWithWallet($f['donorA']);
    $this->actingAs($donor)->postJson("/api/v1/campaigns/{$campaign->ulid}/donations/confirm", ['tx_hash' => $f['donateA']['hash'], 'is_anonymous' => true]);

    $this->getJson("/api/v1/campaigns/{$campaign->ulid}/donations")->assertOk()->assertJsonPath('data.0.donor_name', 'Anonymous');
    $this->actingAs($donor)->getJson('/api/v1/my/donations')->assertOk()
        ->assertJsonPath('data.0.donor_name', 'Nur Aisyah')
        ->assertJsonPath('data.0.campaign.id', $campaign->ulid);
});

it('shows a donor name only for wallets linked to a CrowdChain account', function () {
    $campaign = Campaign::factory()->live()->create();
    $donor = User::factory()->create(['name' => 'Nur Aisyah', 'wallet_address' => '0x'.str_repeat('a', 40)]);
    $row = fn (string $wallet, string $tx, int $minutesAgo) => Donation::query()->forceCreate([
        'campaign_id' => $campaign->id,
        'donor_id' => User::where('wallet_address', $wallet)->value('id'),
        'wallet_address' => $wallet,
        'amount_wei' => '1000',
        'amount_myr' => '10.00',
        'rate_myr_per_eth' => '10800.00',
        'tx_hash' => '0x'.str_repeat($tx, 64),
        'log_index' => 0,
        'block_number' => 1,
        'confirmed_at' => now()->subMinutes($minutesAgo),
    ]);
    $row($donor->wallet_address, '1', 1);
    $row('0x'.str_repeat('b', 40), '2', 2);

    $this->getJson("/api/v1/campaigns/{$campaign->ulid}/donations")->assertOk()
        ->assertJsonPath('data.0.donor_name', 'Nur Aisyah')
        ->assertJsonPath('data.1.donor_name', 'Anonymous');
});

it('requires a linked wallet and the donor role', function () {
    $f = fakeChain();
    $campaign = liveFixtureCampaign($f);

    $this->actingAs(donor())->postJson("/api/v1/campaigns/{$campaign->ulid}/donations/confirm", ['tx_hash' => $f['donateA']['hash']])->assertUnprocessable();
    $this->actingAs(fundraiser())->postJson("/api/v1/campaigns/{$campaign->ulid}/donations/confirm", ['tx_hash' => $f['donateA']['hash']])->assertForbidden();
});
