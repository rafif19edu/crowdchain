<?php

namespace App\Console\Commands;

use App\Enums\DocumentType;
use App\Enums\Role;
use App\Enums\UserStatus;
use App\Models\Campaign;
use App\Models\Organization;
use App\Models\User;
use App\Services\Campaign\CampaignService;
use App\Services\Organization\OrganizationService;
use App\Services\Progress\ProgressUpdateService;
use App\Services\Progress\ProofService;
use App\Services\Release\FundReleaseService;
use Brick\Math\BigInteger;
use Database\Seeders\Demo\DemoCampaignData;
use Database\Seeders\DevSeeder;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Process;
use RuntimeException;
use Throwable;

/**
 * Builds three demo organisations and eight campaigns for local development
 * (database/seeders/Demo/DemoCampaignData.php). Everything goes through the
 * real services, and live campaigns are created, funded, released and proven
 * on the local node through contracts/scripts/demo-setup.ts, then
 * confirmed exactly as the admin screens would confirm them.
 *
 * Local only. Needs the local node running with the contract deployed, and
 * AdminSeeder run first.
 */
#[Signature('demo:campaigns')]
#[Description('Create 3 demo NGOs and 8 demo campaigns, live ones on the local chain (APP_ENV=local only)')]
class DemoCampaigns extends Command
{
    private const ASSETS = 'database/seeders/assets/demo-campaigns';

    private const PDF_FIXTURE = 'e2e/fixtures/document.pdf';

    /** Anvil account #1, the wallet the dev donor usually links: some gifts come from it. */
    private const DEV_DONOR_WALLET = '0x70997970c51812dc3a010c7d01b50e0d17dc79c8';

    private User $admin;

    public function handle(
        OrganizationService $organizations,
        CampaignService $campaigns,
        FundReleaseService $releases,
        ProofService $proofs,
        ProgressUpdateService $updates,
    ): int {
        try {
            $this->preflight();
        } catch (RuntimeException $e) {
            $this->error($e->getMessage());

            return self::FAILURE;
        }

        // All or nothing: on any failure the database rolls back and the chain reverts.
        [$snapshot] = $this->chain([['op' => 'snapshot']]);
        DB::beginTransaction();

        try {
            $built = $this->build($organizations, $campaigns, $releases, $proofs, $updates);
            DB::commit();
        } catch (Throwable $e) {
            DB::rollBack();
            $this->chain([['op' => 'revert', 'snapshot' => $snapshot['snapshot']]]);
            $this->error('Nothing was saved: '.$e->getMessage());

            return self::FAILURE;
        }

        $this->newLine();
        $this->table(['ID', 'Campaign', 'Organisation', 'Status'], collect($built)->map(fn ($b) => [
            $b['campaign']->id,
            str($b['campaign']->title)->limit(50),
            $b['campaign']->organization->name,
            $b['campaign']->fresh()->status->value,
        ])->all());
        $this->info('Fundraiser logins (password: '.DevSeeder::PASSWORD.'): '.collect(DemoCampaignData::ORGANIZATIONS)->pluck('email')->implode(', '));

        return self::SUCCESS;
    }

    /** @return array<int, array{campaign: Campaign, fundraiser: User, scenario: array<string, mixed>, params: ?array}> */
    private function build(
        OrganizationService $organizations,
        CampaignService $campaigns,
        FundReleaseService $releases,
        ProofService $proofs,
        ProgressUpdateService $updates,
    ): array {
        // 1. Organisations and campaigns in the database.
        $this->info('Creating organisations and campaigns…');
        $orgs = [];
        foreach (DemoCampaignData::ORGANIZATIONS as $key => $data) {
            $orgs[$key] = $this->organization($organizations, $data);
        }

        $built = [];
        foreach (DemoCampaignData::CAMPAIGNS as $data) {
            $organization = $orgs[$data['org']];
            $fundraiser = $organization->user;
            $campaign = $campaigns->createDraft($organization, $this->plan($data['plan']));

            $campaigns->addDocument($campaign, $fundraiser, DocumentType::CoverImage, $this->image($data['cover']));
            foreach ($data['gallery'] as $file) {
                $campaigns->addDocument($campaign, $fundraiser, DocumentType::GalleryImage, $this->image($file));
            }
            $campaigns->addDocument($campaign, $fundraiser, DocumentType::CampaignSupport, $this->pdf('quotation-'.$campaign->slug.'.pdf'));

            $status = $data['scenario']['status'];
            $params = null;
            if ($status !== 'draft') {
                $campaigns->submit($campaign, $fundraiser);
            }
            if ($status === 'live') {
                $params = $campaigns->prepareCreation($campaign->fresh());
            }

            $built[] = ['campaign' => $campaign, 'fundraiser' => $fundraiser, 'scenario' => $data['scenario'], 'params' => $params];
        }
        $live = array_values(array_filter($built, fn ($b) => $b['params'] !== null));

        // 2. Create the live campaigns on-chain and confirm them as the admin would.
        $this->info('Creating '.count($live).' campaigns on-chain…');
        $results = $this->chain(array_map(fn ($b) => ['op' => 'create'] + collect($b['params'])->only(['id', 'fundraiser', 'ctype', 'deadline', 'amounts', 'times', 'docs_hash'])->all(), $live));
        foreach ($live as $i => $b) {
            $campaigns->confirmCreation($this->admin, $b['campaign']->fresh(), $results[$i]['tx']);
        }

        // 3. Donations from demo wallets, then sync them in.
        $this->info('Sending donations…');
        $donations = [];
        foreach ($live as $i => $b) {
            foreach ($this->donationAmounts($b['params']['goal_wei'], $b['scenario']['donations'] ?? []) as $j => $wei) {
                $donations[] = ['op' => 'donate', 'id' => $b['params']['id'], 'from' => $this->donor($i, $j), 'wei' => $wei];
            }
        }
        $this->chain([...$donations, ['op' => 'mine', 'blocks' => 2]]);
        $this->sync();

        // 4. Releases (fundraiser requests, admin releases), proofs and updates.
        foreach ($live as $b) {
            $campaign = $b['campaign']->fresh();
            $releaseCount = $b['scenario']['release'] ?? 0;

            for ($s = 0; $s < $releaseCount; $s++) {
                $stage = $campaign->stages()->where('sequence', $s)->firstOrFail();
                $releases->requestRelease($campaign, $stage);
                [$result] = $this->chain([['op' => 'release', 'id' => $campaign->id, 'stage' => $s]]);
                $releases->confirmRelease($this->admin, $campaign, $stage->fresh(), $result['tx']);
            }

            if (($proof = $b['scenario']['proof'] ?? null) && $releaseCount > 0) {
                $stage = $campaign->stages()->where('sequence', $releaseCount - 1)->firstOrFail();
                $submitted = $proofs->submit($stage, $b['fundraiser'], [
                    'amount_spent_myr' => (string) $stage->amount_myr,
                    'description' => "Invoice and bank transfer slip for: {$stage->title}.",
                ], $this->pdf('invoice.pdf'), $this->pdf('transfer-slip.pdf'), null);

                if ($proof === 'recorded') {
                    $params = $proofs->recordParams($submitted);
                    [$result] = $this->chain([['op' => 'recordProof', 'id' => $params['id'], 'stage' => $params['stage'], 'proof_hash' => $params['proof_hash']]]);
                    $proofs->confirmRecord($this->admin, $submitted->fresh(), $result['tx']);
                }
            }

            foreach ($b['scenario']['updates'] ?? [] as $body) {
                $updates->post($campaign->fresh(), $b['fundraiser'], $body, null, []);
            }
        }

        // 5. Move the sync cursor past everything sent.
        $this->chain([['op' => 'mine', 'blocks' => 2]]);
        $this->sync();

        return $built;
    }

    /** @throws RuntimeException */
    private function preflight(): void
    {
        if (! app()->environment('local')) {
            throw new RuntimeException('demo:campaigns only runs with APP_ENV=local.');
        }

        $this->admin = User::where('role', Role::Admin)->first()
            ?? throw new RuntimeException('Run AdminSeeder first (php artisan db:seed).');

        $emails = collect(DemoCampaignData::ORGANIZATIONS)->pluck('email');
        if (User::whereIn('email', $emails)->exists()) {
            throw new RuntimeException('The demo data already exists. Start again with: php artisan migrate:fresh --seed');
        }

        $wallets = collect(DemoCampaignData::ORGANIZATIONS)->pluck('wallet');
        if ($taken = User::whereIn('wallet_address', $wallets)->value('email')) {
            throw new RuntimeException("{$taken} has linked one of the demo fundraiser wallets (test accounts #7–#9). Unlink it first.");
        }

        foreach (DemoCampaignData::CAMPAIGNS as $c) {
            foreach ([$c['cover'], ...$c['gallery']] as $file) {
                if (! is_file(base_path(self::ASSETS.'/'.$file))) {
                    throw new RuntimeException('Missing image '.self::ASSETS."/{$file}.");
                }
            }
        }

        // Campaign ids are reused on-chain: the ids these campaigns will get must be free there.
        // A reset database on a chain that kept its old state collides.
        $seq = DB::selectOne('select last_value, is_called from campaigns_id_seq');
        $next = $seq->is_called ? $seq->last_value + 1 : $seq->last_value;
        $ids = range($next, $next + count(DemoCampaignData::CAMPAIGNS) - 1);

        try {
            $taken = collect($this->chain(array_map(fn ($id) => ['op' => 'exists', 'id' => $id], $ids)))->where('exists', true)->pluck('id');
        } catch (RuntimeException $e) {
            throw new RuntimeException("Cannot reach the local chain. Start the local node and deploy the contract (see README, Local blockchain).\n".$e->getMessage());
        }

        if ($taken->isNotEmpty()) {
            throw new RuntimeException('Campaign id(s) '.$taken->implode(', ').' already exist on-chain, so the database and chain are out of step. '
                .'Reset both: restart the local node with an empty chain, redeploy, then php artisan migrate:fresh --seed.');
        }
    }

    /** @param  array<string, mixed>  $data */
    private function organization(OrganizationService $organizations, array $data): Organization
    {
        $user = User::query()->forceCreate([
            'name' => $data['user'],
            'email' => $data['email'],
            'password' => DevSeeder::PASSWORD,
            'role' => Role::Fundraiser,
            'status' => UserStatus::Active,
            'email_verified_at' => now(),
            'wallet_address' => $data['wallet'],
            'wallet_linked_at' => now(),
        ]);

        $organization = $organizations->submit($user, [
            'registration_authority' => 'jkm',
            'name' => $data['name'],
            'registration_no' => $data['registration_no'],
            'registration_date' => now()->subYears(6)->toDateString(),
            'expiry_date' => now()->addYears(2)->toDateString(),
            'institution_category' => $data['institution_category'],
            'address' => $data['address'],
            'postcode' => $data['postcode'],
            'district' => $data['district'],
            'state' => $data['state'],
            'phone' => $data['phone'],
            'email' => 'office@'.str($data['name'])->slug().'.test',
            'beneficiaries_count' => $data['beneficiaries_count'],
            'bank_name' => $data['bank_name'],
            'bank_account_no' => substr(preg_replace('/\D/', '', hash('crc32b', $data['name']).'0000000000'), 0, 12),
            'bank_account_holder' => $data['name'],
            'pic_name' => $data['user'],
            'pic_ic_no' => '780512-08-'.substr($data['registration_no'], -4),
            'pic_position' => $data['pic_position'],
            'pic_phone' => '012-'.substr($data['registration_no'], -4).'321',
            'pic_email' => $data['email'],
        ], [
            'registration_certificate' => $this->pdf('registration-certificate.pdf'),
            'bank_proof' => $this->pdf('bank-statement.pdf'),
            'pic_letter' => $this->pdf('authorisation-letter.pdf'),
            'premises_photos' => [new UploadedFile(base_path('e2e/fixtures/premises.png'), 'premises.png', 'image/png', null, true)],
        ]);
        $organizations->approve($this->admin, $organization);

        return $organization->fresh('user');
    }

    /**
     * Turns the data file's relative dates into the shape SaveCampaignRequest validates.
     *
     * @param  array<string, mixed>  $plan
     * @return array<string, mixed>
     */
    private function plan(array $plan): array
    {
        $today = Carbon::today(config('crowdchain.timezone'));

        if ($plan['type'] === 'weekly') {
            return $plan + ['start_date' => $today->copy()->next(Carbon::MONDAY)->toDateString()];
        }

        $deadline = $today->copy()->addDays($plan['duration_days']);
        $plan['stages'] = array_map(fn ($s) => [
            'title' => $s['title'],
            'description' => $s['description'],
            'amount_myr' => $s['amount_myr'],
            'expected_date' => $deadline->copy()->addDays($s['after_deadline_days'])->toDateString(),
        ], $plan['stages']);

        return $plan;
    }

    /**
     * Percentages of the goal in wei. When they add up to 100 the last gift
     * takes the exact remainder, so the project reaches its goal.
     *
     * @param  array<int, int>  $percentages
     * @return array<int, string>
     */
    private function donationAmounts(string $goalWei, array $percentages): array
    {
        $goal = BigInteger::of($goalWei);
        $amounts = array_map(fn ($p) => $goal->multipliedBy($p)->quotient(100), $percentages);

        if (array_sum($percentages) === 100) {
            array_pop($amounts);
            $amounts[] = array_reduce($amounts, fn (BigInteger $left, BigInteger $a) => $left->minus($a), $goal);
        }

        return array_map(fn (BigInteger $a) => (string) $a, $amounts);
    }

    /** A stable demo donor wallet; the first gift to every other campaign comes from the dev donor. */
    private function donor(int $campaign, int $donation): string
    {
        if ($donation === 0 && $campaign % 2 === 1) {
            return self::DEV_DONOR_WALLET;
        }

        return '0x'.substr(hash('sha256', 'crowdchain-demo-donor-'.(($campaign * 3 + $donation) % 12)), 0, 40);
    }

    /**
     * Sends actions through contracts/scripts/demo-setup.ts and returns one result per action.
     *
     * @param  array<int, array<string, mixed>>  $actions
     * @return array<int, array<string, mixed>>
     */
    private function chain(array $actions): array
    {
        $dir = storage_path('app/demo');
        is_dir($dir) || mkdir($dir, 0755, true);
        $in = "{$dir}/actions.json";
        $out = "{$dir}/results.json";
        file_put_contents($in, json_encode($actions, JSON_PRETTY_PRINT));
        @unlink($out);

        $result = Process::path(base_path('contracts'))
            ->timeout(300)
            ->env([
                'CONTRACT_ADDRESS' => config('crowdchain.chain.contract_address'),
                'DEMO_ACTIONS' => $in,
                'DEMO_RESULTS' => $out,
            ])
            ->run('npx hardhat run scripts/demo-setup.ts --network localhost');

        if ($result->failed() || ! is_file($out)) {
            throw new RuntimeException("demo-setup.ts failed:\n".trim($result->errorOutput()."\n".$result->output()));
        }

        return json_decode(file_get_contents($out), true);
    }

    private function sync(): void
    {
        if (Artisan::call('chain:sync') !== self::SUCCESS) {
            throw new RuntimeException('chain:sync failed: '.Artisan::output());
        }
    }

    private function image(string $file): UploadedFile
    {
        return new UploadedFile(base_path(self::ASSETS.'/'.$file), $file, 'image/jpeg', null, true);
    }

    /** A copy of the PDF fixture made unique, so every campaign gets its own document hash. */
    private function pdf(string $name): UploadedFile
    {
        $path = tempnam(sys_get_temp_dir(), 'demo').'.pdf';
        file_put_contents($path, file_get_contents(base_path(self::PDF_FIXTURE))."\n% {$name} ".bin2hex(random_bytes(8))."\n");

        return new UploadedFile($path, $name, 'application/pdf', null, true);
    }
}
