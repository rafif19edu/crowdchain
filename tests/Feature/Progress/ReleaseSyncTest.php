<?php

use App\Enums\CampaignStatus;
use App\Enums\StageStatus;
use App\Models\Campaign;
use App\Models\Organization;
use App\Models\User;

it('records a release found by chain:sync and starts the 30-day proof clock', function () {
    $f = chainFixture('s3');
    fakeChain($f['release0']['receipt']['logs'], fixture: 's3');
    $fundraiser = User::factory()->fundraiser()->withWallet($f['fundraiser'])->create();
    $campaign = Campaign::factory()->for(Organization::factory()->verified()->for($fundraiser))->live(CampaignStatus::Funded)->create(['id' => 1]);

    $this->artisan('chain:sync', ['--from' => 0])->assertSuccessful();

    $stage = $campaign->stages()->where('sequence', 0)->first();
    expect($stage->status)->toBe(StageStatus::Released)
        ->and($stage->release_tx_hash)->toBe(strtolower($f['release0']['hash']))
        ->and((int) round($stage->released_at->diffInDays($stage->proof_due_at)))->toBe(30)
        ->and($campaign->fresh()->released_wei)->toBe('300000000000000000');
});
