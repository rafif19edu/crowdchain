<?php

use App\Enums\CampaignStatus;
use App\Enums\RiskLevel;
use App\Models\Campaign;
use App\Services\Trust\TrustScoreCalculator;

it('scores a new live campaign from a first-time fundraiser at 77 (low risk)', function () {
    $result = app(TrustScoreCalculator::class)->calculate(Campaign::factory()->live()->create()->load('stages'));

    expect($result['score'])->toBe(77)
        ->and($result['risk'])->toBe(RiskLevel::Low)
        ->and($result['breakdown']['stages']['points'])->toBe(15)
        ->and($result['breakdown']['history']['points'])->toBe(7);
});

it('drops the registration points when the certificate has expired', function () {
    $campaign = Campaign::factory()->live()->create();
    $campaign->organization->forceFill(['expiry_date' => now()->subDay()])->save();

    expect(app(TrustScoreCalculator::class)->calculate($campaign->fresh(['organization', 'stages']))['score'])->toBe(52);
});

it('rewards a completed campaign and penalises a cancelled one', function () {
    $campaign = Campaign::factory()->live()->create();
    Campaign::factory()->for($campaign->organization)->status(CampaignStatus::Completed)->create();
    expect(app(TrustScoreCalculator::class)->calculate($campaign->fresh(['organization', 'stages']))['breakdown']['history']['points'])->toBe(15);

    Campaign::factory()->for($campaign->organization)->status(CampaignStatus::Cancelled)->create(['cancel_category' => 'stage_late']);
    expect(app(TrustScoreCalculator::class)->calculate($campaign->fresh(['organization', 'stages']))['breakdown']['history']['points'])->toBe(15); // not fraud (Q82)

    Campaign::factory()->for($campaign->organization)->status(CampaignStatus::Cancelled)->create(['cancel_category' => 'fraud']);
    expect(app(TrustScoreCalculator::class)->calculate($campaign->fresh(['organization', 'stages']))['breakdown']['history']['points'])->toBe(0);
});

it('scores stage performance from proof timing', function () {
    $campaign = Campaign::factory()->live()->create();
    [$first, $second] = $campaign->stages;
    $first->forceFill(['due_date' => now()->subDays(20), 'proof_recorded_at' => now()->subDays(21)])->save();   // on time
    $second->forceFill(['due_date' => now()->subDays(10)])->save();                                             // 10 days late, no proof

    $stages = app(TrustScoreCalculator::class)->calculate($campaign->fresh(['organization', 'stages']))['breakdown']['stages'];

    expect($stages['points'])->toBe(15.0)->and($stages['note'])->toBe('1 of 2 due stages proven on time');
});
