<?php

use App\Models\Campaign;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;

beforeEach(fn () => Storage::fake('local'));

it('posts a plain-text update with images linked to a stage', function () {
    $campaign = Campaign::factory()->live()->create();

    $this->actingAs($campaign->organization->user)->postJson("/api/v1/my/campaigns/{$campaign->ulid}/updates", [
        'body' => '<b>Week one</b> done: old sheets removed safely.',
        'stage_sequence' => 0,
        'images' => [UploadedFile::fake()->image('a.jpg'), UploadedFile::fake()->image('b.jpg')],
    ])->assertCreated()
        ->assertJsonPath('data.body', '<b>Week one</b> done: old sheets removed safely.')
        ->assertJsonPath('data.stage.sequence', 0)
        ->assertJsonCount(2, 'data.images');

    $this->getJson("/api/v1/campaigns/{$campaign->ulid}/updates")->assertOk()->assertJsonPath('meta.total', 1);
});

it('limits images to 5 and rejects unknown stages', function () {
    $campaign = Campaign::factory()->live()->create();
    $owner = $campaign->organization->user;

    $this->actingAs($owner)->postJson("/api/v1/my/campaigns/{$campaign->ulid}/updates", [
        'body' => 'Too many photos this time.', 'images' => array_fill(0, 6, UploadedFile::fake()->image('x.jpg')),
    ])->assertUnprocessable()->assertJsonValidationErrors('images');

    $this->actingAs($owner)->postJson("/api/v1/my/campaigns/{$campaign->ulid}/updates", ['body' => 'Linked to a stage that does not exist.', 'stage_sequence' => 9])
        ->assertUnprocessable()->assertJsonValidationErrors('stage_sequence');
});

it('does not allow updates on drafts', function () {
    $campaign = Campaign::factory()->create();

    $this->actingAs($campaign->organization->user)->postJson("/api/v1/my/campaigns/{$campaign->ulid}/updates", ['body' => 'Too early for an update.'])
        ->assertUnprocessable();
});

it('counts updates in the Trust Score', function () {
    $campaign = Campaign::factory()->live()->create();
    $campaign->forceFill(['approved_at' => now()->subDays(65)])->save(); // 2 updates expected

    $this->actingAs($campaign->organization->user)->postJson("/api/v1/my/campaigns/{$campaign->ulid}/updates", ['body' => 'One update in two months.']);

    expect($campaign->fresh()->trust_breakdown['updates']['points'])->toBe(5);
});
