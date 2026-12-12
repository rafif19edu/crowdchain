<?php

use App\Enums\CampaignStatus;
use App\Enums\OrganizationStatus;
use App\Enums\Role;
use App\Models\Campaign;
use App\Models\Organization;
use App\Models\User;
use Database\Seeders\E2eSeeder;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;

beforeEach(function () {
    Storage::fake('local');
    config(['crowdchain.rates.fixed_myr_per_eth' => '10800']);
});

afterEach(fn () => @unlink(storage_path(E2eSeeder::CAMPAIGN_PARAMS)));

it('refuses to run outside the e2e environment', function () {
    expect(fn () => $this->seed(E2eSeeder::class))
        ->toThrow(RuntimeException::class, 'E2eSeeder only runs with APP_ENV=e2e');

    expect(User::count())->toBe(0);
});

it('creates the test accounts and a campaign ready for createCampaign', function () {
    app()->detectEnvironment(fn () => 'e2e');

    $this->seed(E2eSeeder::class);

    expect(User::count())->toBe(count(E2eSeeder::USERS))
        ->and(User::where('role', Role::Admin)->count())->toBe(1);

    $donor = User::where('email', 'donor@e2e.test')->firstOrFail();
    expect($donor->hasVerifiedEmail())->toBeTrue()
        ->and(Hash::check(E2eSeeder::PASSWORD, $donor->password))->toBeTrue();

    expect(Organization::where('status', OrganizationStatus::Verified)->count())->toBe(3);
    $campaigns = Campaign::orderBy('id')->get();
    expect($campaigns)->toHaveCount(3)
        ->and($campaigns->every(fn ($c) => $c->status === CampaignStatus::PendingReview && $c->goal_wei !== null))->toBeTrue();

    $seeded = json_decode(file_get_contents(storage_path(E2eSeeder::CAMPAIGN_PARAMS)), true);
    expect($seeded)->toHaveCount(3)
        ->and($seeded[0]['params']['id'])->toBe($campaigns[0]->id)
        ->and($seeded[0]['params']['fundraiser'])->toBe(E2eSeeder::NGO_WALLET)
        ->and($seeded[0]['fund_and_release_first'])->toBeFalse()
        ->and($seeded[1]['params']['fundraiser'])->toBe(E2eSeeder::NGO2_WALLET)
        ->and($seeded[1]['fund_and_release_first'])->toBeTrue()
        ->and($seeded[1]['params']['amounts'])->toHaveCount(2)
        ->and($seeded[1]['params']['docs_hash'])->toStartWith('0x')
        ->and($seeded[1]['short_by_wei'])->toBeNull()
        ->and($seeded[2]['params']['fundraiser'])->toBe(E2eSeeder::NGO3_WALLET)
        ->and($seeded[2]['fund_and_release_first'])->toBeFalse()
        ->and($seeded[2]['short_by_wei'])->toBe(50);
});
