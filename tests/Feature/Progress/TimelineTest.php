<?php

use App\Enums\StageStatus;
use App\Models\Campaign;
use App\Models\Donation;

it('merges creation, donations, releases and updates newest first', function () {
    $campaign = Campaign::factory()->live()->create(['create_tx_hash' => '0x'.str_repeat('c', 64)]);
    $campaign->forceFill(['approved_at' => now()->subDays(10)])->save();
    Donation::create([
        'campaign_id' => $campaign->id, 'wallet_address' => '0x'.str_repeat('d', 40), 'amount_wei' => '100000000000000000',
        'amount_myr' => '1000.00', 'rate_myr_per_eth' => '10000', 'is_anonymous' => true, 'tx_hash' => '0x'.str_repeat('e', 64),
        'log_index' => 0, 'block_number' => 5, 'confirmed_at' => now()->subDays(5),
    ]);
    $campaign->stages()->where('sequence', 0)->update(['status' => StageStatus::Released->value, 'released_at' => now()->subDays(2), 'release_tx_hash' => '0x'.str_repeat('f', 64), 'amount_wei' => '30000000000000000']);
    $campaign->updates()->create(['body' => 'Work has started on the roof.', 'posted_by' => $campaign->organization->user_id]);

    $this->getJson("/api/v1/campaigns/{$campaign->ulid}/timeline")
        ->assertOk()
        ->assertJsonPath('meta.total', 4)
        ->assertJsonPath('data.0.type', 'update')
        ->assertJsonPath('data.1.type', 'release')
        ->assertJsonPath('data.1.tx_hash', '0x'.str_repeat('f', 64))
        ->assertJsonPath('data.2.detail', 'Anonymous')
        ->assertJsonPath('data.3.type', 'created');
});

it('is hidden for drafts', function () {
    $this->getJson('/api/v1/campaigns/'.Campaign::factory()->create()->ulid.'/timeline')->assertNotFound();
});
