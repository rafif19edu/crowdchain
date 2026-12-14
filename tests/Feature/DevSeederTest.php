<?php

use App\Enums\OrganizationStatus;
use App\Enums\Role;
use App\Models\Organization;
use App\Models\User;
use Database\Seeders\AdminSeeder;
use Database\Seeders\DevSeeder;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;

beforeEach(function () {
    Storage::fake('local');
    config(['crowdchain.admin' => ['name' => 'Admin', 'email' => 'admin@example.test', 'password' => 'a-long-password-123', 'wallet' => null]]);
});

it('refuses to run outside the local environment', function () {
    expect(fn () => $this->seed(DevSeeder::class))
        ->toThrow(RuntimeException::class, 'DevSeeder only runs with APP_ENV=local');

    expect(User::count())->toBe(0);
});

it('creates a donor and an NGO with a verified organisation, and is safe to rerun', function () {
    app()->detectEnvironment(fn () => 'local');

    $this->seed(AdminSeeder::class);
    $this->seed(DevSeeder::class);
    $this->seed(DevSeeder::class);

    $admin = User::where('role', Role::Admin)->sole();
    $donor = User::where('email', DevSeeder::DONOR_EMAIL)->sole();
    $ngo = User::where('email', DevSeeder::NGO_EMAIL)->sole();

    expect($donor->role)->toBe(Role::Donor)
        ->and($donor->hasVerifiedEmail())->toBeTrue()
        ->and(Hash::check(DevSeeder::PASSWORD, $donor->password))->toBeTrue()
        ->and($ngo->role)->toBe(Role::Fundraiser)
        ->and(Hash::check(DevSeeder::PASSWORD, $ngo->password))->toBeTrue();

    $organization = Organization::sole();
    expect($organization->user_id)->toBe($ngo->id)
        ->and($organization->status)->toBe(OrganizationStatus::Verified)
        ->and($organization->verified_by)->toBe($admin->id);
});
