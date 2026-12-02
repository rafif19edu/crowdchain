<?php

use App\Enums\Role;
use App\Models\User;
use Database\Seeders\E2eSeeder;
use Illuminate\Support\Facades\Hash;

it('refuses to run outside the e2e environment', function () {
    expect(fn () => $this->seed(E2eSeeder::class))
        ->toThrow(RuntimeException::class, 'E2eSeeder only runs with APP_ENV=e2e');

    expect(User::count())->toBe(0);
});

it('creates the verified test accounts in the e2e environment', function () {
    app()->detectEnvironment(fn () => 'e2e');

    $this->seed(E2eSeeder::class);

    expect(User::count())->toBe(4)
        ->and(User::where('role', Role::Admin)->count())->toBe(1);

    $donor = User::where('email', 'donor@e2e.test')->firstOrFail();
    expect($donor->hasVerifiedEmail())->toBeTrue()
        ->and(Hash::check(E2eSeeder::PASSWORD, $donor->password))->toBeTrue();
});
