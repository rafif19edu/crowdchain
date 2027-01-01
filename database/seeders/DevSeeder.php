<?php

namespace Database\Seeders;

use App\Enums\Role;
use App\Enums\UserStatus;
use App\Models\User;
use Illuminate\Database\Seeder;
use RuntimeException;

/**
 * Three donors for local development, so `migrate:fresh --seed` does not mean
 * registering again. Fundraisers come from `seed:campaigns` or `demo:campaigns`.
 *
 * It refuses to run unless APP_ENV is "local", so this known password can
 * never reach a production database. Wallets are left unlinked on purpose.
 */
class DevSeeder extends Seeder
{
    /** Local-only password for every account below. */
    public const PASSWORD = 'Dev-Password-123';

    /** Email => name. */
    public const DONORS = [
        'donor01@crowdchain.test' => 'Dina Donor',
        'donor02@crowdchain.test' => 'Danish Donor',
        'donor03@crowdchain.test' => 'Delia Donor',
    ];

    public function run(): void
    {
        if (! app()->environment('local')) {
            throw new RuntimeException('DevSeeder only runs with APP_ENV=local.');
        }

        foreach (self::DONORS as $email => $name) {
            $this->donor($email, $name);
        }

        $this->command?->info('Dev donors ready (password: '.self::PASSWORD.'): '.implode(', ', array_keys(self::DONORS)));
    }

    private function donor(string $email, string $name): void
    {
        $user = User::firstOrNew(['email' => $email]);
        $user->name = $name;
        $user->password = self::PASSWORD;
        $user->role = Role::Donor;
        $user->status = UserStatus::Active;
        $user->email_verified_at ??= now();
        $user->save();
    }
}
