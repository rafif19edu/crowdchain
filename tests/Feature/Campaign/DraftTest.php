<?php

use App\Enums\CampaignStatus;
use App\Models\Campaign;
use App\Models\Organization;
use App\Models\User;
use Illuminate\Support\Carbon;

function verifiedFundraiser(): User
{
    $user = User::factory()->fundraiser()->withWallet()->create();
    Organization::factory()->verified()->for($user)->create();

    return $user;
}

function projectPayload(array $overrides = []): array
{
    return array_merge([
        'type' => 'project',
        'title' => 'Repair the leaking roof of the hostel',
        'description' => str_repeat('The hostel roof leaks every monsoon and the girls sleep in one room. ', 2),
        'category' => 'facilities_maintenance',
        'goal_myr' => '10000.00',
        'duration_days' => 30,
        'stages' => [
            ['title' => 'Remove old roof', 'amount_myr' => '3000', 'expected_date' => now()->addDays(40)->toDateString()],
            ['title' => 'New roof', 'amount_myr' => '4000', 'expected_date' => now()->addDays(60)->toDateString()],
            ['title' => 'Ceiling', 'amount_myr' => '3000', 'expected_date' => now()->addDays(80)->toDateString()],
        ],
    ], $overrides);
}

function weeklyPayload(array $overrides = []): array
{
    return array_merge([
        'type' => 'weekly',
        'title' => 'Weekly food fund for 60 tahfiz students',
        'description' => str_repeat('Sixty students live at the maahad and need rice, fish and vegetables. ', 2),
        'category' => 'food_daily_needs',
        'weekly_amount_myr' => '1080.00',
        'weeks_count' => 8,
        'start_date' => now()->next('Monday')->toDateString(),
        'items' => [
            ['name' => 'Rice 10kg', 'quantity' => 5, 'unit' => 'bag', 'est_price_myr' => '190.00'],
            ['name' => 'Fish and chicken', 'quantity' => 1, 'unit' => 'lot', 'est_price_myr' => '890.00'],
        ],
    ], $overrides);
}

it('creates a project draft with ordered milestones', function () {
    $this->actingAs(verifiedFundraiser())->postJson('/api/v1/my/campaigns', projectPayload())
        ->assertCreated()
        ->assertJsonPath('data.status', 'draft')
        ->assertJsonPath('data.goal.myr_approx', '10000.00')
        ->assertJsonCount(3, 'data.stages')
        ->assertJsonPath('data.stages.2.sequence', 2);
});

it('rejects milestones that do not add up to the goal', function () {
    $payload = projectPayload();
    $payload['stages'][2]['amount_myr'] = '1500';

    $this->actingAs(verifiedFundraiser())->postJson('/api/v1/my/campaigns', $payload)
        ->assertUnprocessable()
        ->assertJsonPath('errors.stages.0', 'Milestones add up to RM 8500.00 but the goal is RM 10000.00.');
});

it('rejects milestone dates before the deadline or out of order', function () {
    $payload = projectPayload();
    $payload['stages'][0]['expected_date'] = now()->addDays(10)->toDateString();
    $payload['stages'][2]['expected_date'] = now()->addDays(50)->toDateString();

    $this->actingAs(verifiedFundraiser())->postJson('/api/v1/my/campaigns', $payload)
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['stages.0.expected_date', 'stages.2.expected_date']);
});

it('enforces project limits from the decision log', function () {
    $this->actingAs(verifiedFundraiser())->postJson('/api/v1/my/campaigns', projectPayload([
        'goal_myr' => '50', 'duration_days' => 120, 'stages' => array_fill(0, 6, ['title' => 'x', 'amount_myr' => '1', 'expected_date' => '2030-01-01']),
    ]))->assertUnprocessable()->assertJsonValidationErrors(['goal_myr', 'duration_days', 'stages']);
});

it('creates a weekly draft with one stage per week unlocking at 00:00 Malaysia time', function () {
    $start = now()->next('Monday');

    $response = $this->actingAs(verifiedFundraiser())->postJson('/api/v1/my/campaigns', weeklyPayload())
        ->assertCreated()
        ->assertJsonCount(8, 'data.stages')
        ->assertJsonPath('data.goal.myr_approx', '8640.00')
        ->assertJsonPath('data.weekly.release_weekday', 1);

    $first = Carbon::parse($response->json('data.stages.0.release_at'));
    expect($first->copy()->setTimezone('Asia/Kuala_Lumpur')->format('Y-m-d H:i'))->toBe($start->toDateString().' 00:00')
        ->and($response->json('data.stages.7.due_date'))->toBe($start->copy()->addWeeks(7)->toDateString());
});

it('rejects weekly items that do not add up to the weekly amount', function () {
    $this->actingAs(verifiedFundraiser())->postJson('/api/v1/my/campaigns', weeklyPayload(['weekly_amount_myr' => '1000.00']))
        ->assertUnprocessable()
        ->assertJsonPath('errors.items.0', 'Items add up to RM 1080.00 but the weekly amount is RM 1000.00.');
});

it('edits and deletes a draft', function () {
    $user = verifiedFundraiser();
    $id = $this->actingAs($user)->postJson('/api/v1/my/campaigns', projectPayload())->json('data.id');

    $this->actingAs($user)->patchJson("/api/v1/my/campaigns/{$id}", projectPayload(['title' => 'A brand new roof for the hostel']))
        ->assertOk()->assertJsonPath('data.title', 'A brand new roof for the hostel');

    $this->actingAs($user)->deleteJson("/api/v1/my/campaigns/{$id}")->assertOk();
    expect(Campaign::withTrashed()->count())->toBe(0);
});

it('keeps other fundraisers out of a campaign', function () {
    $campaign = Campaign::factory()->create();

    $this->actingAs(verifiedFundraiser())->getJson("/api/v1/my/campaigns/{$campaign->ulid}")->assertForbidden();
    $this->actingAs(verifiedFundraiser())->patchJson("/api/v1/my/campaigns/{$campaign->ulid}", projectPayload())->assertForbidden();
});

it('requires an organisation application before creating a campaign', function () {
    $this->actingAs(fundraiser())->postJson('/api/v1/my/campaigns', projectPayload())->assertUnprocessable();
});

it('does not let donors create campaigns', function () {
    $this->actingAs(donor())->postJson('/api/v1/my/campaigns', projectPayload())->assertForbidden();
});

it('only edits title and description after approval, and records the history', function () {
    $campaign = Campaign::factory()->live()->create();
    $owner = $campaign->organization->user;

    $this->actingAs($owner)->patchJson("/api/v1/my/campaigns/{$campaign->ulid}", ['title' => 'Updated roof repair title', 'goal_myr' => '1'])
        ->assertOk()
        ->assertJsonPath('data.title', 'Updated roof repair title')
        ->assertJsonPath('data.goal.myr_approx', '10000.00');

    expect($campaign->edits()->first())->field->toBe('title')->old_value->toBe('Repair the leaking roof of the hostel');
    expect($campaign->fresh()->status)->toBe(CampaignStatus::Active);
});
