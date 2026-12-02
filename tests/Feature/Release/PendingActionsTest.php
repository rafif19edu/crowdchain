<?php

use App\Enums\CampaignStatus;
use App\Enums\StageStatus;
use App\Models\Campaign;
use App\Models\Organization;
use App\Models\Proof;

it('collects every kind of admin work, urgent items first', function () {
    Organization::factory()->create();                                                        // organization
    Campaign::factory()->status(CampaignStatus::PendingReview)->create(['submitted_at' => now()]); // campaign
    $live = Campaign::factory()->live()->create();
    $live->extensionRequest()->create(['reason' => 'Need more time please.']);                // extension

    $funded = Campaign::factory()->live(CampaignStatus::Funded)->create();
    $funded->stages()->where('sequence', 0)->update(['status' => StageStatus::ReleaseRequested->value, 'release_requested_at' => now()]); // release_request

    $overdue = Campaign::factory()->live(CampaignStatus::Funded)->create();
    $stage = $overdue->stages()->where('sequence', 0)->first();
    $stage->forceFill(['status' => StageStatus::Released, 'released_at' => now()->subDays(40), 'proof_due_at' => now()->subDays(10)])->save(); // proof_overdue
    $proof = new Proof(['amount_spent_myr' => '100', 'description' => 'late proof submitted']);
    $proof->forceFill(['campaign_stage_id' => $stage->id, 'submitted_by' => $overdue->organization->user_id, 'proof_hash' => '0x'.str_repeat('1', 64)])->save(); // proof

    $response = $this->actingAs(admin())->getJson('/api/v1/admin/pending-actions')->assertOk();

    expect($response->json('meta.counts'))->toMatchArray([
        'total' => 6, 'urgent' => 1, 'organization' => 1, 'campaign' => 1, 'extension' => 1,
        'release_request' => 1, 'proof_overdue' => 1, 'proof' => 1,
    ])->and($response->json('data.0.type'))->toBe('proof_overdue');

    $this->actingAs(admin())->getJson('/api/v1/admin/pending-actions?type=proof')->assertJsonCount(1, 'data');
});

it('is admin-only', function () {
    $this->actingAs(fundraiser())->getJson('/api/v1/admin/pending-actions')->assertForbidden();
});
