<?php

use App\Enums\CampaignCategory;
use App\Enums\CampaignStatus;
use App\Enums\DocumentType;
use App\Enums\DocumentVisibility;
use App\Enums\InstitutionCategory;
use App\Models\Campaign;

it('lists only campaigns that went live, newest first', function () {
    Campaign::factory()->create(['title' => 'A draft that nobody sees']);
    Campaign::factory()->status(CampaignStatus::PendingReview)->create();
    $old = Campaign::factory()->live()->create(['title' => 'Older roof campaign']);
    $old->forceFill(['approved_at' => now()->subDays(3)])->save();
    Campaign::factory()->live()->create(['title' => 'Newest roof campaign']);

    $this->getJson('/api/v1/campaigns')
        ->assertOk()
        ->assertJsonPath('meta.total', 2)
        ->assertJsonPath('data.0.title', 'Newest roof campaign');
});

it('filters by type, category, institution and searches titles and organisations', function () {
    $weekly = Campaign::factory()->weekly()->live()->create();
    $weekly->organization->forceFill(['institution_category' => InstitutionCategory::Tahfiz, 'name' => 'Maahad Tahfiz Al-Ikhlas'])->save();
    Campaign::factory()->live()->create();

    $this->getJson('/api/v1/campaigns?filter[type]=weekly')->assertJsonPath('meta.total', 1);
    $this->getJson('/api/v1/campaigns?filter[category]='.CampaignCategory::FoodDailyNeeds->value)->assertJsonPath('meta.total', 1);
    $this->getJson('/api/v1/campaigns?filter[institution]=tahfiz')->assertJsonPath('meta.total', 1);
    $this->getJson('/api/v1/campaigns?q=al-ikhlas')->assertJsonPath('meta.total', 1);
    $this->getJson('/api/v1/campaigns?q=roof')->assertJsonPath('meta.total', 1);
});

it('sorts by most funded', function () {
    Campaign::factory()->live()->create(['title' => 'Less funded campaign']);
    Campaign::factory()->live()->create(['title' => 'Most funded campaign', 'raised_wei' => '5000000000000000000']);

    $this->getJson('/api/v1/campaigns?sort=most_funded')->assertJsonPath('data.0.title', 'Most funded campaign');
});

it('shows a live campaign with stages and trust but hides private documents', function () {
    $campaign = Campaign::factory()->live()->create();
    $campaign->documents()->create(['type' => DocumentType::CampaignSupport, 'disk' => 'local', 'path' => 'x', 'original_name' => 'letter.pdf', 'mime' => 'application/pdf', 'size_bytes' => 1, 'sha256' => str_repeat('a', 64), 'visibility' => DocumentVisibility::Private, 'uploaded_by' => $campaign->organization->user_id]);

    $this->getJson("/api/v1/campaigns/{$campaign->ulid}")
        ->assertOk()
        ->assertJsonCount(3, 'data.stages')
        ->assertJsonPath('data.goal.eth', '1.0')
        ->assertJsonMissingPath('data.supporting_documents')
        ->assertJsonMissingPath('data.organization.bank');

    $this->actingAs($campaign->organization->user)->getJson("/api/v1/my/campaigns/{$campaign->ulid}")
        ->assertJsonCount(1, 'data.supporting_documents');
});

it('returns 404 for drafts on the public page', function () {
    $this->getJson('/api/v1/campaigns/'.Campaign::factory()->create()->ulid)->assertNotFound();
});

it('exposes form options and the configured chain', function () {
    $this->getJson('/api/v1/meta/options')->assertOk()
        ->assertJsonPath('data.limits.weekly_weeks.max', 12)
        ->assertJsonPath('data.campaign_categories.0', 'food_daily_needs');
});
