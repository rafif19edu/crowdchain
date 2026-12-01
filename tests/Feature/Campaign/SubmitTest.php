<?php

use App\Enums\CampaignStatus;
use App\Enums\DocumentType;
use App\Enums\DocumentVisibility;
use App\Enums\OrganizationStatus;
use App\Models\Campaign;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;

beforeEach(fn () => Storage::fake('local'));

function draftWithFiles(array $state = []): Campaign
{
    $campaign = Campaign::factory()->create($state);
    $owner = $campaign->organization->user;
    test()->actingAs($owner)->postJson("/api/v1/my/campaigns/{$campaign->ulid}/documents", ['type' => 'cover_image', 'file' => UploadedFile::fake()->image('cover.jpg')])->assertCreated();
    test()->actingAs($owner)->postJson("/api/v1/my/campaigns/{$campaign->ulid}/documents", ['type' => 'campaign_support', 'file' => UploadedFile::fake()->create('quote.pdf', 50, 'application/pdf')])->assertCreated();

    return $campaign;
}

it('stores supporting documents privately and images publicly', function () {
    $campaign = draftWithFiles();

    expect($campaign->documentsOfType(DocumentType::CampaignSupport)->first()->visibility)->toBe(DocumentVisibility::Private)
        ->and($campaign->documentsOfType(DocumentType::CoverImage)->first()->visibility)->toBe(DocumentVisibility::Public);
});

it('submits a complete draft for review', function () {
    $campaign = draftWithFiles();

    $this->actingAs($campaign->organization->user)->postJson("/api/v1/my/campaigns/{$campaign->ulid}/submit")
        ->assertOk()->assertJsonPath('data.status', 'pending_review');
});

it('lists every missing requirement when submitting', function () {
    $campaign = Campaign::factory()->create();
    $owner = $campaign->organization->user;
    $owner->forceFill(['wallet_address' => null])->save();
    $campaign->organization->forceFill(['status' => OrganizationStatus::Expired])->save();

    $this->actingAs($owner)->postJson("/api/v1/my/campaigns/{$campaign->ulid}/submit")
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['organization', 'wallet', 'cover_image', 'documents']);
});

it('enforces at most 2 active project campaigns', function () {
    $campaign = draftWithFiles();
    Campaign::factory()->count(2)->live()->for($campaign->organization)->create();

    $this->actingAs($campaign->organization->user)->postJson("/api/v1/my/campaigns/{$campaign->ulid}/submit")
        ->assertUnprocessable()->assertJsonValidationErrors('limit');
});

it('limits gallery images to 5 and locks supporting documents after approval', function () {
    $campaign = Campaign::factory()->live()->create();
    $owner = $campaign->organization->user;

    foreach (range(1, 5) as $_) {
        $this->actingAs($owner)->postJson("/api/v1/my/campaigns/{$campaign->ulid}/documents", ['type' => 'gallery_image', 'file' => UploadedFile::fake()->image('g.jpg')])->assertCreated();
    }

    $this->actingAs($owner)->postJson("/api/v1/my/campaigns/{$campaign->ulid}/documents", ['type' => 'gallery_image', 'file' => UploadedFile::fake()->image('g.jpg')])->assertUnprocessable();
    $this->actingAs($owner)->postJson("/api/v1/my/campaigns/{$campaign->ulid}/documents", ['type' => 'campaign_support', 'file' => UploadedFile::fake()->create('x.pdf', 10, 'application/pdf')])->assertUnprocessable();
    expect($campaign->edits()->where('field', 'gallery_image')->count())->toBe(5);
});

it('cannot submit twice', function () {
    $campaign = draftWithFiles();
    $campaign->forceFill(['status' => CampaignStatus::PendingReview])->save();

    $this->actingAs($campaign->organization->user)->postJson("/api/v1/my/campaigns/{$campaign->ulid}/submit")->assertForbidden();
});
