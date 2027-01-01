<?php

use App\Enums\Role;
use App\Models\Organization;
use App\Models\User;
use Database\Seeders\DevSeeder;
use Illuminate\Support\Facades\Hash;

it('refuses to run outside the local environment', function () {
    expect(fn () => $this->seed(DevSeeder::class))
        ->toThrow(RuntimeException::class, 'DevSeeder only runs with APP_ENV=local');

    expect(User::count())->toBe(0);
});

it('creates three donors and no organisation, and is safe to rerun', function () {
    app()->detectEnvironment(fn () => 'local');

    $this->seed(DevSeeder::class);
    $this->seed(DevSeeder::class);

    $users = User::orderBy('email')->get();
    expect($users->pluck('email')->all())->toBe(['donor01@crowdchain.test', 'donor02@crowdchain.test', 'donor03@crowdchain.test'])
        ->and(Organization::count())->toBe(0);

    foreach ($users as $donor) {
        expect($donor->role)->toBe(Role::Donor)
            ->and($donor->hasVerifiedEmail())->toBeTrue()
            ->and(Hash::check(DevSeeder::PASSWORD, $donor->password))->toBeTrue();
    }
});
