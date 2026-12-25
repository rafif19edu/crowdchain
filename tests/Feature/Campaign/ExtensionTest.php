<?php

use App\Enums\CampaignStatus;
use App\Enums\ExtensionStatus;
use App\Models\AuditLog;
use App\Models\Campaign;

it('lets the owner request an extension for an active project', function () {
    $campaign = Campaign::factory()->live()->create();
    $owner = $campaign->organization->user;

    $this->actingAs($owner)->postJson("/api/v1/my/campaigns/{$campaign->ulid}/extension", ['reason' => 'Ramadan slowed down donations this month.', 'days' => 30])
        ->assertCreated();
    $this->actingAs($owner)->postJson("/api/v1/my/campaigns/{$campaign->ulid}/extension", ['reason' => 'Asking again for more time please.', 'days' => 30])
        ->assertUnprocessable();
});

it('refuses extensions for weekly campaigns', function () {
    $campaign = Campaign::factory()->weekly()->live()->create();

    $this->actingAs($campaign->organization->user)->postJson("/api/v1/my/campaigns/{$campaign->ulid}/extension", ['reason' => 'We need more time for this.', 'days' => 30])
        ->assertUnprocessable()->assertJsonPath('errors.extension.0', 'Only project campaigns can be extended.');
});

it('lets the admin reject an extension with a reason', function () {
    $campaign = Campaign::factory()->live()->create();
    $campaign->extensionRequest()->create(['reason' => 'Need more time please.']);

    $this->actingAs(admin())->postJson("/api/v1/admin/campaigns/{$campaign->ulid}/extension/reject", ['reason' => 'The campaign is far from its goal.'])
        ->assertOk();

    expect($campaign->extensionRequest->fresh()->status)->toBe(ExtensionStatus::Rejected);
});

it('applies the on-chain extension when the admin confirms it', function () {
    $f = fakeChain();
    $campaign = fixtureCampaign($f, id: 2);
    $campaign->forceFill(['status' => CampaignStatus::Active])->save();
    $campaign->extensionRequest()->create(['reason' => 'Need more time please.']);

    $this->actingAs(admin())->postJson("/api/v1/admin/campaigns/{$campaign->ulid}/extension/confirm", ['tx_hash' => $f['extend']['hash']])
        ->assertOk()->assertJsonPath('data.extension_used', true);

    expect($campaign->fresh()->deadline_at->timestamp)->toBe($f['createProject']['deadline'] + 30 * 86400)
        ->and($campaign->extensionRequest->fresh()->status)->toBe(ExtensionStatus::Approved)
        ->and(AuditLog::where('action', 'extension.approved')->exists())->toBeTrue();
});
