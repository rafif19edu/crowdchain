<?php

namespace App\Console\Commands;

use App\Enums\DocumentType;
use App\Enums\Role;
use App\Enums\UserStatus;
use App\Models\Campaign;
use App\Models\CampaignStage;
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
use Illuminate\Support\Facades\Schema;
use RuntimeException;
use Throwable;

/**
 * Builds three demo organisations, three donors and twenty campaigns for local development
 * (database/seeders/Demo/DemoCampaignData.php). Everything goes through the
 * real services, and live campaigns are created, funded, released and proven
 * on the local node through contracts/scripts/demo-setup.ts, then
 * confirmed exactly as the admin screens would confirm them.
 *
 * Local only. Needs the local node running with the contract deployed, and
 * AdminSeeder run first.
 */
#[Signature('demo:campaigns')]
#[Description('Create 3 demo NGOs, 3 demo donors and 20 demo campaigns, live ones on the local chain (APP_ENV=local only)')]
class DemoCampaigns extends Command
{
    private const ASSETS = 'database/seeders/assets/demo-campaigns';

    private const PDF_FIXTURE = 'e2e/fixtures/document.pdf';

    /** Anvil account #1, the wallet the dev donor usually links: some gifts come from it. */
    private const DEV_DONOR_WALLET = '0x70997970c51812dc3a010c7d01b50e0d17dc79c8';

    private User $admin;

    /** Donations sent so far, to pick the next donor wallet. */
    private int $gifts = 0;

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
        $this->info('Donor logins (same password): '.implode(', ', array_column(DemoCampaignData::DONORS, 'email')));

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
        $this->info('Creating organisations and donors…');
        $orgs = [];
        foreach (DemoCampaignData::ORGANIZATIONS as $key => $data) {
            $orgs[$key] = $this->organization($organizations, $data);
        }
        foreach (DemoCampaignData::DONORS as $data) {
            $this->donorAccount($data);
        }

        // Each wave is finished before the next starts, so finished campaigns free
        // their organisation's slot (D-22, D-125). Rejections go first for the same reason.
        $waves = collect(DemoCampaignData::CAMPAIGNS)->groupBy(fn ($c) => $c['scenario']['wave'] ?? 3)->sortKeys();

        $built = [];
        foreach ($waves as $wave => $list) {
            $list = $list->sortBy(fn ($c) => $c['scenario']['status'] === 'rejected' ? 0 : 1)->values()->all();
            $this->info("Wave {$wave}: ".count($list).' campaigns…');
            array_push($built, ...$this->wave($list, $orgs, $campaigns, $releases, $proofs, $updates));
        }

        Artisan::call('trust:recalculate');

        return $built;
    }

    /**
     * @param  array<int, array<string, mixed>>  $list
     * @param  array<string, Organization>  $orgs
     * @return array<int, array{campaign: Campaign, fundraiser: User, scenario: array<string, mixed>, params: ?array}>
     */
    private function wave(
        array $list,
        array $orgs,
        CampaignService $campaigns,
        FundReleaseService $releases,
        ProofService $proofs,
        ProgressUpdateService $updates,
    ): array {
        // 1. Campaigns in the database.
        $built = [];
        foreach ($list as $data) {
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
            if ($status === 'rejected') {
                $campaigns->reject($this->admin, $campaign->fresh(), $data['scenario']['reason']);
            }
            if ($status === 'live') {
                $params = $campaigns->prepareCreation($campaign->fresh());
            }

            $built[] = ['campaign' => $campaign, 'fundraiser' => $fundraiser, 'scenario' => $data['scenario'], 'params' => $params];
        }
        $live = array_values(array_filter($built, fn ($b) => $b['params'] !== null));

        // 2. Create the live campaigns on-chain and confirm them as the admin would.
        if ($live) {
            $results = $this->chain(array_map(fn ($b) => ['op' => 'create'] + collect($b['params'])->only(['id', 'fundraiser', 'ctype', 'deadline', 'amounts', 'times', 'docs_hash'])->all(), $live));
            foreach ($live as $i => $b) {
                $campaigns->confirmCreation($this->admin, $b['campaign']->fresh(), $results[$i]['tx']);
            }
        }

        // 3. Donations from the demo donors and other wallets, then sync them in.
        $donations = [];
        foreach ($live as $b) {
            foreach ($this->donationAmounts($b['params']['goal_wei'], $b['scenario']['donations'] ?? []) as $wei) {
                $donations[] = ['op' => 'donate', 'id' => $b['params']['id'], 'from' => $this->donor(), 'wei' => $wei];
            }
        }
        $this->chain([...$donations, ['op' => 'mine', 'blocks' => 2]]);
        $this->sync();

        // 4. Releases (fundraiser requests, admin releases), proofs and updates.
        foreach ($live as $b) {
            $releaseCount = $b['scenario']['release'] ?? 0;

            for ($s = 0; $s < $releaseCount; $s++) {
                $campaign = $b['campaign']->fresh();
                $stage = $campaign->stages()->where('sequence', $s)->firstOrFail();
                $releases->requestRelease($campaign, $stage);
                [$result] = $this->chain([['op' => 'release', 'id' => $campaign->id, 'stage' => $s]]);
                $releases->confirmRelease($this->admin, $campaign->fresh(), $stage->fresh(), $result['tx']);

                // The contract needs every proof but the last before the next release.
                $proof = $s < $releaseCount - 1 ? 'recorded' : ($b['scenario']['proof'] ?? null);
                if ($proof) {
                    $this->proof($proofs, $stage->fresh(), $b['fundraiser'], $proof === 'recorded');
                }
            }

            foreach ($b['scenario']['updates'] ?? [] as $update) {
                $update = is_string($update) ? ['body' => $update] : $update;
                $images = array_map(fn ($file) => $this->image($file), $update['images'] ?? []);
                $updates->post($b['campaign']->fresh(), $b['fundraiser'], $update['body'], $update['stage'] ?? null, $images);
            }
        }

        // 5. Move the sync cursor past everything sent, then date the history.
        $this->chain([['op' => 'mine', 'blocks' => 2]]);
        $this->sync();

        // 6. Spread the events over realistic dates: history over weeks a few
        //    months ago, current campaigns over the last ten days.
        foreach ($built as $b) {
            if ($days = $b['scenario']['days_ago'] ?? 0) {
                $this->backdate($b['campaign'], $days);
                $this->spread($b['campaign']->fresh(), 45);
            } elseif ($b['params'] !== null) {
                $this->spread($b['campaign']->fresh(), 10, now()->subDays(10));
            }
        }

        return $built;
    }

    /** The fundraiser submits receipts for a released stage; the admin records them on-chain. */
    private function proof(ProofService $proofs, CampaignStage $stage, User $fundraiser, bool $record): void
    {
        $submitted = $proofs->submit($stage, $fundraiser, [
            'amount_spent_myr' => (string) $stage->amount_myr,
            'description' => "Invois dan slip pindahan bank untuk: {$stage->title}.",
        ], $this->pdf('invoice.pdf'), $this->pdf('transfer-slip.pdf'), null);

        if ($record) {
            $params = $proofs->recordParams($submitted);
            [$result] = $this->chain([['op' => 'recordProof', 'id' => $params['id'], 'stage' => $params['stage'], 'proof_hash' => $params['proof_hash']]]);
            $proofs->confirmRecord($this->admin, $submitted->fresh(), $result['tx']);
        }
    }

    /**
     * Rewrites when things happened inside one campaign, so donations, releases,
     * proofs and updates follow each other over $spanDays from its approval
     * (or from $start, which then becomes the approval time). Only the database
     * changes; deadlines and schedules are left as the chain has them.
     */
    private function spread(Campaign $campaign, int $spanDays, ?Carbon $start = null): void
    {
        $t0 = ($start ?? $campaign->approved_at)->copy();
        $at = fn (float $fraction) => $t0->copy()->addMinutes((int) round($fraction * $spanDays * 1440));
        $set = fn (string $table, int $id, array $values) => DB::table($table)->where('id', $id)->update($values);

        $set('campaigns', $campaign->id, ['created_at' => $t0->copy()->subDays(4), 'submitted_at' => $t0->copy()->subDays(2), 'approved_at' => $t0]);
        DB::table('documents')->where('documentable_type', 'campaign')->where('documentable_id', $campaign->id)
            ->update(['created_at' => $t0->copy()->subDays(4), 'updated_at' => $t0->copy()->subDays(4)]);

        // Donations over the first half of the span (ending before the deadline),
        // a few hours apart at random.
        $fundEnd = 0.5;
        if ($campaign->deadline_at && $campaign->deadline_at->lt($at(0.5))) {
            $fundEnd = max(0.15, ($t0->diffInMinutes($campaign->deadline_at) / 1440 - 1) / $spanDays);
        }
        $donations = DB::table('donations')->where('campaign_id', $campaign->id)->orderBy('id')->pluck('id');
        $last = $t0;
        foreach ($donations as $i => $id) {
            $last = $at(0.08 + ($fundEnd - 0.08) * ($i + 1) / max(1, $donations->count()))->subMinutes(crc32("d{$id}") % 600);
            $set('donations', $id, ['confirmed_at' => $last, 'created_at' => $last, 'updated_at' => $last]);
        }
        if ($campaign->funded_at) {
            $set('campaigns', $campaign->id, ['funded_at' => $last]);
        }

        // Each released stage: request, release, proof submitted, proof recorded.
        $stages = DB::table('campaign_stages')->where('campaign_id', $campaign->id)->whereNotNull('released_at')->orderBy('sequence')->get();
        $releasedAt = [];
        $finished = null;
        foreach ($stages as $k => $stage) {
            $from = 0.55 + 0.4 * $k / max(1, $stages->count());
            $step = 0.4 / max(1, $stages->count());
            $releasedAt[$stage->sequence] = $at($from + $step * 0.1);
            $recorded = $stage->proof_recorded_at ? $at($from + $step * 0.7) : null;
            $set('campaign_stages', $stage->id, array_filter([
                'release_requested_at' => $at($from),
                'released_at' => $releasedAt[$stage->sequence],
                'proof_recorded_at' => $recorded,
            ]));
            foreach (DB::table('proofs')->where('campaign_stage_id', $stage->id)->pluck('id') as $proof) {
                $set('proofs', $proof, array_filter(['created_at' => $at($from + $step * 0.5), 'reviewed_at' => $recorded]));
                DB::table('documents')->where('documentable_type', 'proof')->where('documentable_id', $proof)->update(['created_at' => $at($from + $step * 0.5)]);
            }
            $finished = $recorded ?? $finished;
        }
        if ($campaign->completed_at && $finished) {
            $set('campaigns', $campaign->id, ['completed_at' => $finished->copy()->addMinutes(1)]);
        }

        // Updates after the stage they talk about; general ones after the donations.
        foreach (DB::table('progress_updates')->where('campaign_id', $campaign->id)->orderBy('id')->get() as $i => $update) {
            $stageSeq = $update->campaign_stage_id ? DB::table('campaign_stages')->where('id', $update->campaign_stage_id)->value('sequence') : null;
            $when = isset($releasedAt[$stageSeq])
                ? $releasedAt[$stageSeq]->copy()->addMinutes((int) (($i + 1) * 0.03 * $spanDays * 1440))
                : $at(0.5 + 0.03 * $i);
            $set('progress_updates', $update->id, ['created_at' => $when, 'updated_at' => $when]);
            DB::table('documents')->where('documentable_type', 'progress_update')->where('documentable_id', $update->id)->update(['created_at' => $when]);
        }
    }

    /**
     * Moves every date of a campaign and what hangs off it back by $days, so a
     * finished campaign reads as history. Only the database changes; the chain
     * keeps its real block times.
     */
    private function backdate(Campaign $campaign, int $days): void
    {
        $id = $campaign->id;
        $stages = DB::table('campaign_stages')->where('campaign_id', $id)->pluck('id');
        $proofIds = DB::table('proofs')->whereIn('campaign_stage_id', $stages)->pluck('id');
        $updateIds = DB::table('progress_updates')->where('campaign_id', $id)->pluck('id');

        $shift = function (string $table, callable $where) use ($days) {
            $columns = collect(Schema::getColumns($table))
                ->filter(fn ($c) => str_starts_with($c['type_name'], 'timestamp') || $c['type_name'] === 'date')
                ->pluck('name')->reject(fn ($name) => $name === 'deleted_at');
            $query = DB::table($table);
            $where($query);
            $query->update($columns->mapWithKeys(fn ($c) => [$c => DB::raw("{$c} - interval '{$days} days'")])->all());
        };

        $shift('campaigns', fn ($q) => $q->where('id', $id));
        foreach (['campaign_stages', 'donations', 'chain_events', 'progress_updates', 'weekly_items', 'extension_requests', 'refund_claims', 'campaign_edits'] as $table) {
            $shift($table, fn ($q) => $q->where('campaign_id', $id));
        }
        $shift('proofs', fn ($q) => $q->whereIn('id', $proofIds));

        $morphs = ['campaign' => [$id], 'proof' => $proofIds->all(), 'progress_update' => $updateIds->all()];
        foreach (['documents' => 'documentable', 'audit_logs' => 'auditable'] as $table => $morph) {
            $shift($table, fn ($q) => $q->where(function ($q) use ($morphs, $morph) {
                foreach ($morphs as $type => $ids) {
                    $q->orWhere(fn ($q) => $q->where("{$morph}_type", $type)->whereIn("{$morph}_id", $ids));
                }
            }));
        }
    }

    /** @throws RuntimeException */
    private function preflight(): void
    {
        if (! app()->environment('local')) {
            throw new RuntimeException('demo:campaigns only runs with APP_ENV=local.');
        }

        $this->admin = User::where('role', Role::Admin)->first()
            ?? throw new RuntimeException('Run AdminSeeder first (php artisan db:seed).');

        $emails = collect(DemoCampaignData::ORGANIZATIONS)->pluck('email')->merge(array_column(DemoCampaignData::DONORS, 'email'));
        if (User::whereIn('email', $emails)->exists()) {
            throw new RuntimeException('The demo data already exists. Start again with: php artisan migrate:fresh --seed');
        }

        $wallets = collect(DemoCampaignData::ORGANIZATIONS)->pluck('wallet')->merge(array_column(DemoCampaignData::DONORS, 'wallet'));
        if ($taken = User::whereIn('wallet_address', $wallets)->value('email')) {
            throw new RuntimeException("{$taken} has linked one of the demo wallets (test accounts #2–#4 and #7–#9). Unlink it first.");
        }

        foreach (DemoCampaignData::CAMPAIGNS as $c) {
            foreach ([$c['cover'], ...$c['gallery'], ...collect($c['scenario']['updates'] ?? [])->pluck('images')->flatten()->filter()] as $file) {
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

    /**
     * The next donor wallet: the three demo donors, the dev donor's usual wallet
     * and eight wallets with no CrowdChain account, taken in a fixed shuffle.
     */
    private function donor(): string
    {
        $pool = [
            ...array_column(DemoCampaignData::DONORS, 'wallet'),
            self::DEV_DONOR_WALLET,
            ...array_map(fn ($i) => '0x'.substr(hash('sha256', "crowdchain-demo-donor-{$i}"), 0, 40), range(0, 7)),
        ];

        return $pool[($this->gifts++ * 5) % count($pool)];
    }

    /** @param  array{email: string, name: string, wallet: string}  $data */
    private function donorAccount(array $data): User
    {
        return User::query()->forceCreate([
            'name' => $data['name'],
            'email' => $data['email'],
            'password' => DevSeeder::PASSWORD,
            'role' => Role::Donor,
            'status' => UserStatus::Active,
            'email_verified_at' => now(),
            'wallet_address' => $data['wallet'],
            'wallet_linked_at' => now(),
        ]);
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
