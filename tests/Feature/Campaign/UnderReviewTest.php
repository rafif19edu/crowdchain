<?php

use App\Enums\CampaignStatus;
use App\Models\Campaign;

it('freezes live campaigns when the fundraiser is suspended, and the admin can restore them', function () {
    $campaign = Campaign::factory()->live(CampaignStatus::Funded)->create();
    $admin = admin();

    $this->actingAs($admin)->postJson("/api/v1/admin/users/{$campaign->organization->user->ulid}/suspend", ['reason' => 'Investigating a complaint'])->assertOk();
    expect($campaign->fresh())->status->toBe(CampaignStatus::UnderReview)->status_before_review->toBe(CampaignStatus::Funded);

    $this->actingAs($admin)->postJson("/api/v1/admin/campaigns/{$campaign->ulid}/restore")->assertOk()->assertJsonPath('data.status', 'funded');
});

it('freezes live campaigns when the registration expires', function () {
    $campaign = Campaign::factory()->live()->create();
    $campaign->organization->forceFill(['expiry_date' => now()->subDay()])->save();

    $this->artisan('registrations:check-expiry');

    expect($campaign->fresh()->status)->toBe(CampaignStatus::UnderReview);
});

it('blocks changing the wallet while a campaign is live (FR-UM-14)', function () {
    $campaign = Campaign::factory()->live()->create();

    $this->actingAs($campaign->organization->user)->deleteJson('/api/v1/wallet')
        ->assertUnprocessable()
        ->assertJsonPath('errors.address.0', 'You cannot change your wallet while a campaign is pending, active or under review.');
});
