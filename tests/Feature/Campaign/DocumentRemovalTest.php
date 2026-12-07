<?php

use App\Enums\CampaignStatus;
use App\Models\Campaign;
use App\Models\Document;
use App\Models\Organization;
use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;

beforeEach(fn () => Storage::fake('local'));

/** Q105: a draft's wrong upload can be removed; after approval the files are fixed. */
function uploadTo(Campaign $campaign, string $type = 'gallery_image'): Document
{
    $file = $type === 'campaign_support' ? UploadedFile::fake()->create('quote.pdf', 20, 'application/pdf') : UploadedFile::fake()->image('photo.jpg');
    $id = test()->actingAs($campaign->organization->user)
        ->postJson("/api/v1/my/campaigns/{$campaign->ulid}/documents", ['type' => $type, 'file' => $file])
        ->assertCreated()->json('data.id');

    return Document::where('ulid', $id)->firstOrFail();
}

it('removes a file from a draft, including the stored file', function (CampaignStatus $status) {
    $campaign = Campaign::factory()->status(CampaignStatus::Draft)->create();
    $document = uploadTo($campaign, 'campaign_support');
    $campaign->forceFill(['status' => $status])->save();
    Storage::disk('local')->assertExists($document->path);

    $this->actingAs($campaign->organization->user)
        ->deleteJson("/api/v1/my/campaigns/{$campaign->ulid}/documents/{$document->ulid}")
        ->assertOk()->assertJsonPath('message', 'File removed.');

    expect(Document::find($document->id))->toBeNull();
    Storage::disk('local')->assertMissing($document->path);
})->with([CampaignStatus::Draft, CampaignStatus::Rejected]);

it('keeps files once the campaign is submitted or live', function (CampaignStatus $status) {
    $campaign = Campaign::factory()->status(CampaignStatus::Draft)->create();
    $document = uploadTo($campaign);
    $campaign->forceFill(['status' => $status])->save();

    $this->actingAs($campaign->organization->user)
        ->deleteJson("/api/v1/my/campaigns/{$campaign->ulid}/documents/{$document->ulid}")
        ->assertForbidden();

    expect(Document::find($document->id))->not->toBeNull();
})->with([CampaignStatus::PendingReview, CampaignStatus::Active]);

it('only removes the owner’s own campaign files', function () {
    $campaign = Campaign::factory()->status(CampaignStatus::Draft)->create();
    $other = Campaign::factory()->status(CampaignStatus::Draft)->create();
    $document = uploadTo($other);

    // Another fundraiser's campaign: forbidden.
    $this->actingAs($campaign->organization->user)
        ->deleteJson("/api/v1/my/campaigns/{$other->ulid}/documents/{$document->ulid}")
        ->assertForbidden();

    // Own campaign, but a document that belongs to a different campaign: not found.
    $this->actingAs($campaign->organization->user)
        ->deleteJson("/api/v1/my/campaigns/{$campaign->ulid}/documents/{$document->ulid}")
        ->assertNotFound();

    // An organisation document cannot be removed through a campaign either.
    $orgDoc = Organization::factory()->create()->documents()->create([
        'type' => 'registration_certificate', 'disk' => 'local', 'path' => 'x.pdf', 'original_name' => 'x.pdf',
        'mime' => 'application/pdf', 'size_bytes' => 1, 'sha256' => str_repeat('a', 64), 'visibility' => 'private', 'uploaded_by' => User::factory()->create()->id,
    ]);
    $this->actingAs($campaign->organization->user)
        ->deleteJson("/api/v1/my/campaigns/{$campaign->ulid}/documents/{$orgDoc->ulid}")
        ->assertNotFound();

    expect(Document::count())->toBe(2);
});

it('filters the public list by organisation (Q106)', function () {
    $mine = Campaign::factory()->live()->create();
    Campaign::factory()->live()->create();

    $this->getJson('/api/v1/campaigns?filter[organization]='.$mine->organization->ulid)
        ->assertOk()
        ->assertJsonCount(1, 'data')
        ->assertJsonPath('data.0.id', $mine->ulid);
});
