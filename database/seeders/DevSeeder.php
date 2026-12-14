<?php

namespace Database\Seeders;

use App\Enums\Role;
use App\Enums\UserStatus;
use App\Models\User;
use App\Services\Organization\OrganizationService;
use Illuminate\Database\Seeder;
use Illuminate\Http\UploadedFile;
use RuntimeException;

/**
 * A donor and an NGO (fundraiser with a verified organisation) for local
 * development, so `migrate:fresh --seed` does not mean registering again.
 *
 * It refuses to run unless APP_ENV is "local", so this known password can
 * never reach a production database. Run AdminSeeder first: the admin
 * approves the NGO's organisation. Wallets are left unlinked on purpose.
 */
class DevSeeder extends Seeder
{
    /** Local-only password for every account below. */
    public const PASSWORD = 'Dev-Password-123';

    public const DONOR_EMAIL = 'donor@crowdchain.test';

    public const NGO_EMAIL = 'ngo@crowdchain.test';

    public function run(): void
    {
        if (! app()->environment('local')) {
            throw new RuntimeException('DevSeeder only runs with APP_ENV=local.');
        }

        $admin = User::where('role', Role::Admin)->first()
            ?? throw new RuntimeException('Run AdminSeeder before DevSeeder: the admin approves the NGO organisation.');

        $this->account(self::DONOR_EMAIL, 'Dina Donor', Role::Donor);
        $ngo = $this->account(self::NGO_EMAIL, 'Nora NGO', Role::Fundraiser);

        if (! $ngo->organization()->exists()) {
            $this->verifiedOrganization($ngo, $admin);
        }

        $this->command?->info('Dev accounts ready (password: '.self::PASSWORD.'): '.self::DONOR_EMAIL.', '.self::NGO_EMAIL);
    }

    private function account(string $email, string $name, Role $role): User
    {
        $user = User::firstOrNew(['email' => $email]);
        $user->name = $name;
        $user->password = self::PASSWORD;
        $user->role = $role;
        $user->status = UserStatus::Active;
        $user->email_verified_at ??= now();
        $user->save();

        return $user;
    }

    private function verifiedOrganization(User $ngo, User $admin): void
    {
        $pdf = fn (string $name) => new UploadedFile(base_path('e2e/fixtures/document.pdf'), $name, 'application/pdf', null, true);
        $png = fn (string $name) => new UploadedFile(base_path('e2e/fixtures/premises.png'), $name, 'image/png', null, true);

        $name = 'Rumah Kasih Dev';
        $organizations = app(OrganizationService::class);
        $organization = $organizations->submit($ngo, [
            'registration_authority' => 'jkm',
            'name' => $name,
            'registration_no' => 'JKM-DEV-0001',
            'registration_date' => now()->subYears(3)->toDateString(),
            'expiry_date' => now()->addYears(3)->toDateString(),
            'institution_category' => 'childrens_home',
            'address' => '12 Jalan Kasih',
            'postcode' => '30000',
            'district' => 'Kinta',
            'state' => 'Perak',
            'phone' => '05-1234567',
            'email' => 'office@rumah-kasih-dev.test',
            'beneficiaries_count' => 40,
            'bank_name' => 'Maybank',
            'bank_account_no' => '123456789012',
            'bank_account_holder' => $name,
            'pic_name' => $ngo->name,
            'pic_ic_no' => '800101-08-1234',
            'pic_position' => 'Manager',
            'pic_phone' => '012-3456789',
            'pic_email' => $ngo->email,
        ], [
            'registration_certificate' => $pdf('certificate.pdf'),
            'bank_proof' => $pdf('bank.pdf'),
            'pic_letter' => $pdf('letter.pdf'),
            'premises_photos' => [$png('front.png')],
        ]);
        $organizations->approve($admin, $organization);
    }
}
