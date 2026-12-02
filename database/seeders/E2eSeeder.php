<?php

namespace Database\Seeders;

use App\Enums\Role;
use App\Enums\UserStatus;
use App\Models\User;
use Illuminate\Database\Seeder;
use RuntimeException;

/**
 * Known accounts for the Playwright browser tests (Q94).
 *
 * It refuses to run unless APP_ENV is "e2e", so these test-only passwords can
 * never reach a development or production database. Playwright runs
 * `migrate:fresh --seeder=E2eSeeder` against crowdchain_e2e before each run.
 */
class E2eSeeder extends Seeder
{
    /** Test-only password shared with e2e/support.ts. Useless outside the e2e database. */
    public const PASSWORD = 'E2e-Test-Password-1';

    /** @var array<string, array{name: string, role: Role}> */
    public const USERS = [
        'admin@e2e.test' => ['name' => 'E2E Admin', 'role' => Role::Admin],
        'donor@e2e.test' => ['name' => 'Dina Donor', 'role' => Role::Donor],
        'fundraiser@e2e.test' => ['name' => 'Farid Fundraiser', 'role' => Role::Fundraiser],
        'suspend-me@e2e.test' => ['name' => 'Sam Suspend', 'role' => Role::Donor],
    ];

    public function run(): void
    {
        if (! app()->environment('e2e')) {
            throw new RuntimeException('E2eSeeder only runs with APP_ENV=e2e (the Playwright test database).');
        }

        foreach (self::USERS as $email => $user) {
            User::query()->forceCreate([
                'name' => $user['name'],
                'email' => $email,
                'password' => self::PASSWORD,
                'role' => $user['role'],
                'status' => UserStatus::Active,
                'email_verified_at' => now(),
            ]);
        }

        $this->command?->info('E2E accounts ready.');
    }
}
