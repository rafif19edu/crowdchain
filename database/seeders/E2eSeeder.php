<?php

namespace Database\Seeders;

use App\Enums\DocumentType;
use App\Enums\Role;
use App\Enums\UserStatus;
use App\Models\User;
use App\Services\Campaign\CampaignService;
use App\Services\Organization\OrganizationService;
use Illuminate\Database\Seeder;
use Illuminate\Http\UploadedFile;
use RuntimeException;

/**
 * Known accounts and one campaign for the Playwright browser tests (Q94).
 *
 * It refuses to run unless APP_ENV is "e2e", so these test-only passwords can
 * never reach a development or production database. Playwright runs
 * `migrate:fresh --seeder=E2eSeeder` against crowdchain_e2e before each run.
 *
 * The campaign is built through the real services (organisation submit and
 * approve, draft, documents, submit, prepareCreation). The createCampaign
 * parameters are written to CAMPAIGN_PARAMS so contracts/scripts/e2e-setup.ts
 * can create it on the e2e Hardhat node; chain:sync then makes it active.
 */
class E2eSeeder extends Seeder
{
    /** Test-only password shared with e2e/support.ts. Useless outside the e2e database. */
    public const PASSWORD = 'E2e-Test-Password-1';

    /** Hardhat's public test accounts #0–#2 (well known, hold nothing of value). */
    public const ADMIN_WALLET = '0xf39fd6e51aad88f6f4ce6ab8827279cfffb92266';

    public const NGO_WALLET = '0x70997970c51812dc3a010c7d01b50e0d17dc79c8';

    public const PAYER_WALLET = '0x3c44cdddb6a900fa2b585dd299e03d12fa4293bc';

    /** Hardhat account #4: the second NGO, whose campaign is funded with stage 1 released (Q114). */
    public const NGO2_WALLET = '0x15d34aaf54267db7d7c367839aaf71a00a2c6a65';

    /** Hardhat account #6: the third NGO, whose campaign is left a few wei short of its goal (D-119). */
    public const NGO3_WALLET = '0x976ea74026e726554db657fa54763abd0c3a0aa9';

    /** createCampaign() arguments for contracts/scripts/e2e-setup.ts. */
    public const CAMPAIGN_PARAMS = 'app/e2e-create-campaigns.json';

    /** @var array<string, array{name: string, role: Role, wallet?: string}> */
    public const USERS = [
        'admin@e2e.test' => ['name' => 'E2E Admin', 'role' => Role::Admin, 'wallet' => self::ADMIN_WALLET],
        'donor@e2e.test' => ['name' => 'Dina Donor', 'role' => Role::Donor],
        'payer@e2e.test' => ['name' => 'Puteri Payer', 'role' => Role::Donor, 'wallet' => self::PAYER_WALLET],
        'fundraiser@e2e.test' => ['name' => 'Farid Fundraiser', 'role' => Role::Fundraiser],
        'ngo@e2e.test' => ['name' => 'Nora NGO', 'role' => Role::Fundraiser, 'wallet' => self::NGO_WALLET],
        'ngo2@e2e.test' => ['name' => 'Hana Harapan', 'role' => Role::Fundraiser, 'wallet' => self::NGO2_WALLET],
        'ngo3@e2e.test' => ['name' => 'Siti Sejahtera', 'role' => Role::Fundraiser, 'wallet' => self::NGO3_WALLET],
        'suspend-me@e2e.test' => ['name' => 'Sam Suspend', 'role' => Role::Donor],
    ];

    public function run(): void
    {
        if (! app()->environment('e2e')) {
            throw new RuntimeException('E2eSeeder only runs with APP_ENV=e2e (the Playwright test database).');
        }

        $users = [];
        foreach (self::USERS as $email => $user) {
            $users[$email] = User::query()->forceCreate([
                'name' => $user['name'],
                'email' => $email,
                'password' => self::PASSWORD,
                'role' => $user['role'],
                'status' => UserStatus::Active,
                'email_verified_at' => now(),
                'wallet_address' => $user['wallet'] ?? null,
                'wallet_linked_at' => isset($user['wallet']) ? now() : null,
            ]);
        }

        $campaigns = [
            // Open for donations (donate and campaign specs).
            ['params' => $this->seedCampaign($users['ngo@e2e.test'], $users['admin@e2e.test'], 'Rumah Kasih E2E', 'JKM-E2E-0001', 'New mattresses for Rumah Kasih E2E'), 'fund_and_release_first' => false, 'short_by_wei' => null],
            // Fully funded with stage 1 released by the setup script (progress spec, Q114).
            ['params' => $this->seedCampaign($users['ngo2@e2e.test'], $users['admin@e2e.test'], 'Pusat Jagaan Harapan E2E', 'JKM-E2E-0002', 'School shoes for Pusat Jagaan Harapan E2E'), 'fund_and_release_first' => true, 'short_by_wei' => null],
            // Donated to 50 wei short of the goal, as rounded RM donations end up (final-donation spec, D-119).
            ['params' => $this->seedCampaign($users['ngo3@e2e.test'], $users['admin@e2e.test'], 'Rumah Sejahtera E2E', 'JKM-E2E-0003', 'Water tank for Rumah Sejahtera E2E'), 'fund_and_release_first' => false, 'short_by_wei' => 50],
        ];
        file_put_contents(storage_path(self::CAMPAIGN_PARAMS), json_encode($campaigns, JSON_PRETTY_PRINT));

        $this->command?->info('E2E accounts and campaign ready.');
    }

    /** @return array<string, mixed> the createCampaign() arguments from CampaignService::prepareCreation */
    private function seedCampaign(User $fundraiser, User $admin, string $orgName, string $registrationNo, string $title): array
    {
        $pdf = fn (string $name) => new UploadedFile(base_path('e2e/fixtures/document.pdf'), $name, 'application/pdf', null, true);
        $png = fn (string $name) => new UploadedFile(base_path('e2e/fixtures/premises.png'), $name, 'image/png', null, true);

        $organizations = app(OrganizationService::class);
        $organization = $organizations->submit($fundraiser, [
            'registration_authority' => 'jkm',
            'name' => $orgName,
            'registration_no' => $registrationNo,
            'registration_date' => now()->subYears(3)->toDateString(),
            'expiry_date' => now()->addYears(3)->toDateString(),
            'institution_category' => 'childrens_home',
            'address' => '12 Jalan Kasih',
            'postcode' => '30000',
            'district' => 'Kinta',
            'state' => 'Perak',
            'phone' => '05-1234567',
            'email' => 'office@'.str($orgName)->slug().'.test',
            'beneficiaries_count' => 40,
            'bank_name' => 'Maybank',
            'bank_account_no' => '123456789012',
            'bank_account_holder' => $orgName,
            'pic_name' => $fundraiser->name,
            'pic_ic_no' => '800101-08-1234',
            'pic_position' => 'Manager',
            'pic_phone' => '012-3456789',
            'pic_email' => $fundraiser->email,
        ], [
            'registration_certificate' => $pdf('certificate.pdf'),
            'bank_proof' => $pdf('bank.pdf'),
            'pic_letter' => $pdf('letter.pdf'),
            'premises_photos' => [$png('front.png')],
        ]);
        $organizations->approve($admin, $organization);

        $campaigns = app(CampaignService::class);
        $campaign = $campaigns->createDraft($organization->fresh(), [
            'type' => 'project',
            'title' => $title,
            'description' => 'Forty children at this home need the items in this campaign. Every ringgit is released stage by stage after proof of spending.',
            'category' => 'facilities_maintenance',
            'goal_myr' => '1080.00',
            'duration_days' => 30,
            'stages' => [
                ['title' => 'Buy 20 mattresses', 'description' => 'Foam mattresses for the boys’ hostel', 'amount_myr' => '540.00', 'expected_date' => now()->addDays(40)->toDateString()],
                ['title' => 'Buy 20 more mattresses', 'description' => 'For the girls’ hostel', 'amount_myr' => '540.00', 'expected_date' => now()->addDays(60)->toDateString()],
            ],
        ]);
        $campaigns->addDocument($campaign, $fundraiser, DocumentType::CoverImage, $png('cover.png'));
        $campaigns->addDocument($campaign, $fundraiser, DocumentType::CampaignSupport, $pdf('quotation.pdf'));
        $campaigns->submit($campaign, $fundraiser->fresh());

        return $campaigns->prepareCreation($campaign->fresh());
    }
}
