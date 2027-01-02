<?php

namespace App\Console\Commands;

use App\Enums\CampaignStatus;
use App\Enums\DocumentType;
use App\Enums\Role;
use App\Enums\UserStatus;
use App\Http\Requests\Campaign\SaveCampaignRequest;
use App\Models\Campaign;
use App\Models\Document;
use App\Models\Organization;
use App\Models\User;
use App\Services\Campaign\CampaignService;
use App\Services\Organization\OrganizationService;
use App\Services\Progress\ProgressUpdateService;
use App\Services\Progress\ProofService;
use App\Services\Release\FundReleaseService;
use Brick\Math\BigInteger;
use Database\Seeders\DevSeeder;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Process;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\Validator;
use RuntimeException;
use Throwable;

/**
 * Seeds the 12 organisations and 35 campaigns of the kempen-seed-35 folder,
 * with their real photos, quotations and proof documents. Everything goes
 * through the real services; live campaigns are created, funded, released
 * and proven on the local node through contracts/scripts/demo-setup.ts.
 *
 * The folder holds photos of real people, so it is not part of the repository:
 * it goes in storage/app, which Git ignores.
 *
 * Campaigns are processed in waves, so an organisation never holds more
 * active campaigns at once than D-22 and D-125 allow. Campaigns that end as Completed
 * go first, because completing one frees its place.
 *
 * The dates in the database are then moved to match the ones printed on the
 * quotations, invoices and exchange statements (September to December 2026),
 * so the admin reports show several months. The chain, the audit log and the
 * proof deadlines keep their real times. `--dates` does only this step, for a
 * database seeded earlier.
 *
 * Local only. Needs the local node running with the contract deployed, and
 * `php artisan migrate:fresh --seed` run first.
 */
#[Signature('seed:campaigns {--path= : Folder with data/, organisasi/ and kempen/ (default: storage/app/kempen-seed-35)} {--check : Validate the files and the setup, then stop} {--dates : Only move the dates of campaigns seeded earlier}')]
#[Description('Seed 12 organisations and 35 campaigns with photos and proofs (APP_ENV=local only)')]
class SeedCampaigns extends Command
{
    /** Hardhat account #1, the wallet the dev donor usually links: some gifts come from it. */
    private const DEV_DONOR_WALLET = '0x70997970c51812dc3a010c7d01b50e0d17dc79c8';

    /** The rate printed on the exchange statements. */
    private const DOCUMENT_RATE = 10800;

    /** Approval dates the documents were written around, by the status a campaign ends in. */
    private const APPROVED = ['Completed' => '2026-10-05', 'Funded' => '2026-11-02', 'Active' => '2026-12-24'];

    /** Days before a stage's printed due date: release, progress update and proof, proof recorded. */
    private const RELEASE_BEFORE_DUE = 10;

    private const PROOF_BEFORE_DUE = 4;

    private const RECORD_BEFORE_DUE = 3;

    private string $root;

    private User $admin;

    /** @var array<int, array<string, mixed>> */
    private array $orgData;

    /** @var array<int, array<string, mixed>> */
    private array $campaignData;

    /** @var array<int, array{disk: string, path: string}> files written to the documents disk, removed if the seed fails */
    private array $stored = [];

    public function __construct(
        private readonly OrganizationService $organizations,
        private readonly CampaignService $campaigns,
        private readonly FundReleaseService $releases,
        private readonly ProofService $proofs,
        private readonly ProgressUpdateService $updates,
    ) {
        parent::__construct();
    }

    public function handle(): int
    {
        if ($this->option('dates')) {
            return $this->datesOnly();
        }

        try {
            $this->preflight();
        } catch (RuntimeException $e) {
            $this->error($e->getMessage());

            return self::FAILURE;
        }

        if ($this->option('check')) {
            $this->info('Everything is ready. Run the command again without --check to seed.');

            return self::SUCCESS;
        }

        Document::created(function (Document $d) {
            $this->stored[] = ['disk' => $d->disk, 'path' => $d->path];
        });

        // All or nothing: on any failure the database rolls back and the chain reverts.
        [$snapshot] = $this->chain([['op' => 'snapshot']]);
        DB::beginTransaction();

        try {
            $seeded = $this->seed();
            $this->verify($seeded);
            DB::commit();
        } catch (Throwable $e) {
            DB::rollBack();
            $this->chain([['op' => 'revert', 'snapshot' => $snapshot['snapshot']]]);
            foreach ($this->stored as $file) {
                Storage::disk($file['disk'])->delete($file['path']);
            }
            $this->error('Nothing was saved: '.$e->getMessage());

            return self::FAILURE;
        }

        $this->newLine();
        $this->table(['ID', 'Campaign', 'Organisation', 'Status'], array_map(fn ($s) => [
            $s['campaign']->id,
            str($s['campaign']->title)->limit(50),
            $s['campaign']->organization->name,
            $s['campaign']->fresh()->status->value,
        ], $seeded));
        $this->info('Fundraiser logins: '.$this->orgData[0]['email'].' to '.end($this->orgData)['email'].' (password: '.DevSeeder::PASSWORD.')');

        return self::SUCCESS;
    }

    /** @return array<int, array{data: array<string, mixed>, campaign: Campaign, fundraiser: User}> */
    private function seed(): array
    {
        $this->info('Creating '.count($this->orgData).' organisations…');
        $orgs = [];
        foreach ($this->orgData as $data) {
            $orgs[$data['key']] = $this->organization($data);
        }

        // Drafts first and in file order, so campaign ids follow the numbers in the folder.
        $this->info('Creating '.count($this->campaignData).' campaigns with their files…');
        $seeded = [];
        foreach ($this->campaignData as $data) {
            $organization = $orgs[$data['org']];
            $fundraiser = $organization->user;
            $campaign = $this->campaigns->createDraft($organization, $this->plan($data['plan']));

            $this->campaigns->addDocument($campaign, $fundraiser, DocumentType::CoverImage, $this->file($data['cover']));
            foreach ($data['gallery'] as $path) {
                $this->campaigns->addDocument($campaign, $fundraiser, DocumentType::GalleryImage, $this->file($path));
            }
            foreach ($data['support'] as $path) {
                $this->campaigns->addDocument($campaign, $fundraiser, DocumentType::CampaignSupport, $this->file($path));
            }

            $seeded[] = ['data' => $data, 'campaign' => $campaign, 'fundraiser' => $fundraiser];
        }

        $waves = $this->waves($seeded);
        foreach ($waves as $i => $wave) {
            $this->info('Wave '.($i + 1).' of '.count($waves).': '.count($wave).' campaigns on-chain…');
            $this->goLive($wave);
        }

        foreach ($seeded as $s) {
            if ($s['data']['scenario']['status'] === 'pending_review') {
                $this->campaigns->submit($s['campaign'], $s['fundraiser']);
            }
        }

        // Move the sync cursor past everything sent.
        $this->chain([['op' => 'mine', 'blocks' => 2]]);
        $this->sync();

        $this->info('Moving the dates to match the documents…');
        $this->redate($seeded);

        return $seeded;
    }

    /** --dates: finds the campaigns of an earlier seed and moves only their dates. */
    private function datesOnly(): int
    {
        try {
            $this->localOnly();
            $this->loadFiles();
            $emails = array_column($this->orgData, 'email', 'key');
            $seeded = [];
            foreach ($this->campaignData as $data) {
                $campaign = Campaign::query()->where('title', $data['plan']['title'])
                    ->whereHas('organization.user', fn ($q) => $q->where('email', $emails[$data['org']]))->first();
                if ($campaign) {
                    $seeded[] = ['data' => $data, 'campaign' => $campaign, 'fundraiser' => $campaign->organization->user];
                }
            }
            if (! $seeded) {
                throw new RuntimeException('No seeded campaigns found. Run php artisan seed:campaigns first.');
            }
            DB::transaction(fn () => $this->redate($seeded));
        } catch (RuntimeException $e) {
            $this->error($e->getMessage());

            return self::FAILURE;
        }
        $this->info('Moved the dates of '.count($seeded).' campaigns to match their documents.');

        return self::SUCCESS;
    }

    /**
     * Rewrites when the seeded events happened, in the database only. It touches
     * just what the seed itself made (the first donations and stages of each
     * campaign), so anything done by hand afterwards keeps its real time, and
     * running it twice gives the same result.
     *
     * @param  array<int, array{data: array<string, mixed>, campaign: Campaign, fundraiser: User}>  $seeded
     */
    private function redate(array $seeded): void
    {
        $organizations = collect($seeded)->map(fn ($s) => $s['campaign']->organization_id)->unique();
        foreach (Organization::with('user')->findMany($organizations) as $o) {
            $verified = $this->local('2026-09-07', 10)->addDays($o->id % 8);
            $this->stamp('organizations', $o->id, ['created_at' => $verified->copy()->subDays(4), 'submitted_at' => $verified->copy()->subDays(3), 'verified_at' => $verified]);
            $this->stamp('users', $o->user_id, ['created_at' => $verified->copy()->subDays(5), 'email_verified_at' => $verified->copy()->subDays(5)]);
            $this->stampDocuments('organization', $o->id, $verified->copy()->subDays(3));
        }

        foreach ($seeded as $s) {
            $this->redateCampaign($s['campaign']->fresh(), $s['data']);
        }
        Artisan::call('trust:recalculate');
    }

    /** @param  array<string, mixed>  $data */
    private function redateCampaign(Campaign $campaign, array $data): void
    {
        $no = $data['no'];
        $approved = match ($data['target_status']) {
            // A few days apart, still after the date of the quotation.
            'Completed', 'Funded' => $this->local(self::APPROVED[$data['target_status']], 9 + $no % 8)->subDays($no % 6),
            // Recent enough to look current whenever the seed runs.
            'Active' => $this->local(self::APPROVED['Active'], 9 + $no % 8)->subDays($no * 3 % 11)
                ->max($this->localToday(9)->subDays(25))->min($this->localToday(9)->subDays(6)),
            default => null,
        };
        if ($approved === null) {
            $submitted = $this->localToday(11)->subDays(2 + $no % 3);
            $this->stamp('campaigns', $campaign->id, ['created_at' => $submitted->copy()->subDays(2)] + ($campaign->submitted_at ? ['submitted_at' => $submitted] : []));
            $this->stampDocuments('campaign', $campaign->id, $submitted->copy()->subDays(2));

            return;
        }

        $this->stamp('campaigns', $campaign->id, ['created_at' => $approved->copy()->subDays(4), 'submitted_at' => $approved->copy()->subDays(2), 'approved_at' => $approved]);
        $this->stampDocuments('campaign', $campaign->id, $approved->copy()->subDays(4));

        $released = $data['scenario']['release'] ?? 0;
        $closes = $data['target_status'] === 'Active' ? null : $this->local(self::APPROVED[$data['target_status']], 23)->addDays($data['plan']['duration_days']);
        $due = fn (int $n) => $closes->copy()->addDays($data['plan']['stages'][$n]['after_deadline_days']);

        // Donations: spread evenly, all before the collection closes or the first release.
        $until = match (true) {
            $closes === null => now(config('crowdchain.timezone'))->subDay(),
            $released > 0 => $closes->copy()->min($due(0)->subDays(self::RELEASE_BEFORE_DUE + 1)),
            default => $closes->copy()->subDay(),
        };
        $gifts = $data['scenario']['donations'] ?? [];
        $ids = DB::table('donations')->where('campaign_id', $campaign->id)->orderBy('id')->limit(count($gifts))->pluck('id');
        $hours = max(1, (int) $approved->diffInHours($until));
        foreach ($ids as $i => $id) {
            $at = $approved->copy()->addHours(intdiv($hours * ($i + 1), count($gifts)))->subMinutes(crc32("{$no}-{$i}") % 50);
            $this->stamp('donations', $id, ['confirmed_at' => $at, 'created_at' => $at, 'updated_at' => $at]);
        }
        if (array_sum($gifts) === 100 && $campaign->funded_at) {
            $this->stamp('campaigns', $campaign->id, ['funded_at' => $at]);
        }

        // Released stages: request and release, then the update and the proof, then the admin's approval.
        $stages = DB::table('campaign_stages')->where('campaign_id', $campaign->id)->orderBy('sequence')->get();
        $completed = $data['target_status'] === 'Completed';
        for ($n = 0; $n < $released; $n++) {
            $stage = $stages[$n];
            $release = $due($n)->subDays(self::RELEASE_BEFORE_DUE)->setTime(15, 0);
            $proofAt = $due($n)->subDays(self::PROOF_BEFORE_DUE)->setTime(16, 0);
            // A proof the seed left waiting may have been approved by hand since: that time is real.
            $recorded = $n < $released - 1 || $data['scenario']['proof'] === 'recorded' ? $due($n)->subDays(self::RECORD_BEFORE_DUE)->setTime(10, 0) : null;

            $this->stamp('campaign_stages', $stage->id, ['release_requested_at' => $release->copy()->subHours(5), 'released_at' => $release] + ($recorded ? ['proof_recorded_at' => $recorded] : []));
            if ($update = DB::table('progress_updates')->where('campaign_stage_id', $stage->id)->min('id')) {
                $at = $proofAt->copy()->subHours(4);
                $this->stamp('progress_updates', $update, ['created_at' => $at, 'updated_at' => $at]);
                $this->stampDocuments('progress_update', $update, $at);
            }
            if ($proof = DB::table('proofs')->where('campaign_stage_id', $stage->id)->min('id')) {
                $this->stamp('proofs', $proof, ['created_at' => $proofAt] + ($recorded ? ['reviewed_at' => $recorded] : []));
                $this->stampDocuments('proof', $proof, $proofAt);
            }
        }

        // Nothing can happen on-chain to a completed campaign any more, so its schedule can move too.
        if ($completed) {
            $this->stamp('campaigns', $campaign->id, ['deadline_at' => $closes, 'completed_at' => $recorded->copy()->addMinutes(5)]);
            foreach ($stages as $n => $stage) {
                DB::table('campaign_stages')->where('id', $stage->id)->update(['due_date' => $due($n)->toDateString()]);
            }
        }
    }

    private function local(string $date, int $hour): Carbon
    {
        return Carbon::parse($date, config('crowdchain.timezone'))->setTime($hour, 0);
    }

    private function localToday(int $hour): Carbon
    {
        return Carbon::today(config('crowdchain.timezone'))->setTime($hour, 0);
    }

    /** @param  array<string, Carbon>  $times  Malaysian times, stored in UTC */
    private function stamp(string $table, int $id, array $times): void
    {
        DB::table($table)->where('id', $id)->update(array_map(fn (Carbon $t) => $t->copy()->utc(), $times));
    }

    private function stampDocuments(string $type, int $id, Carbon $at): void
    {
        DB::table('documents')->where('documentable_type', $type)->where('documentable_id', $id)->update(['created_at' => $at->copy()->utc(), 'updated_at' => $at->copy()->utc()]);
    }

    /**
     * Groups the live campaigns so that no organisation exceeds its limit of
     * active campaigns. Completed ones come first and free their place for the
     * next wave; the others keep theirs.
     *
     * @param  array<int, array<string, mixed>>  $seeded
     * @return array<int, array<int, array<string, mixed>>>
     */
    private function waves(array $seeded): array
    {
        $limits = config('crowdchain.limits.active_campaigns');
        $queue = collect($seeded)
            ->filter(fn ($s) => $s['data']['scenario']['status'] === 'live')
            ->sortBy(fn ($s) => $this->endsCompleted($s['data']) ? 0 : 1)
            ->values()->all();
        $kept = [];
        $waves = [];

        while ($queue) {
            $held = $kept;
            $wave = [];
            $later = [];
            foreach ($queue as $s) {
                $slot = $s['data']['org'].'/'.$s['data']['plan']['type'];
                if (($held[$slot] ?? 0) >= $limits[$s['data']['plan']['type']]) {
                    $later[] = $s;

                    continue;
                }
                $held[$slot] = ($held[$slot] ?? 0) + 1;
                if (! $this->endsCompleted($s['data'])) {
                    $kept[$slot] = ($kept[$slot] ?? 0) + 1;
                }
                $wave[] = $s;
            }
            if (! $wave) {
                throw new RuntimeException('An organisation has more active campaigns in kempen.json than the platform allows.');
            }
            $waves[] = $wave;
            $queue = $later;
        }

        return $waves;
    }

    /** @param  array<string, mixed>  $data */
    private function endsCompleted(array $data): bool
    {
        return ($data['scenario']['proof'] ?? null) === 'recorded'
            && ($data['scenario']['release'] ?? 0) === count($data['stage_files'])
            && array_sum($data['scenario']['donations'] ?? []) === 100;
    }

    /** @param  array<int, array<string, mixed>>  $wave */
    private function goLive(array $wave): void
    {
        // 1. Submit, create on-chain and confirm as the admin would.
        foreach ($wave as $i => $s) {
            $this->campaigns->submit($s['campaign'], $s['fundraiser']);
            $wave[$i]['params'] = $this->campaigns->prepareCreation($s['campaign']->fresh());
        }
        $results = $this->chain(array_map(
            fn ($s) => ['op' => 'create'] + collect($s['params'])->only(['id', 'fundraiser', 'ctype', 'deadline', 'amounts', 'times', 'docs_hash'])->all(),
            $wave,
        ));
        foreach ($wave as $i => $s) {
            $this->campaigns->confirmCreation($this->admin, $s['campaign']->fresh(), $results[$i]['tx']);
        }

        // 2. Donations, then sync them in.
        $donations = [];
        foreach ($wave as $s) {
            foreach ($this->donationAmounts($s['params']['goal_wei'], $s['data']['scenario']['donations'] ?? []) as $j => $wei) {
                $donations[] = ['op' => 'donate', 'id' => $s['params']['id'], 'from' => $this->donor($s['data']['no'], $j), 'wei' => $wei];
            }
        }
        $this->chain([...$donations, ['op' => 'mine', 'blocks' => 2]]);
        $this->sync();

        // 3. Stage by stage: request, release, progress update, proof, record.
        $last = max(array_map(fn ($s) => $s['data']['scenario']['release'] ?? 0, $wave));
        for ($n = 0; $n < $last; $n++) {
            $this->releaseStage($n, array_values(array_filter($wave, fn ($s) => ($s['data']['scenario']['release'] ?? 0) > $n)));
        }
    }

    /** @param  array<int, array<string, mixed>>  $group  campaigns whose stage $n is released */
    private function releaseStage(int $n, array $group): void
    {
        foreach ($group as $i => $s) {
            $campaign = $s['campaign']->fresh();
            $group[$i]['stage'] = $campaign->stages()->where('sequence', $n)->firstOrFail();
            $this->releases->requestRelease($campaign, $group[$i]['stage']);
        }
        $results = $this->chain(array_map(fn ($s) => ['op' => 'release', 'id' => $s['campaign']->id, 'stage' => $n], $group));

        $toRecord = [];
        foreach ($group as $i => $s) {
            $this->releases->confirmRelease($this->admin, $s['campaign']->fresh(), $s['stage']->fresh(), $results[$i]['tx']);

            $files = $s['data']['stage_files'][$n];
            $this->updates->post($s['campaign']->fresh(), $s['fundraiser'], $files['update'], $n, array_map($this->file(...), $files['update_images']));

            $proof = $this->proofs->submit(
                $s['stage']->fresh(),
                $s['fundraiser'],
                ['amount_spent_myr' => $files['proof']['amount_spent_myr'], 'description' => $files['proof']['description']],
                $this->file($files['proof']['invoice']),
                $this->file($files['proof']['transfer_slip']),
                $this->file($files['proof']['exchange_statement']),
            );

            // Only the last released stage may stay with the admin; the contract blocks the next release otherwise.
            $isLast = $n === $s['data']['scenario']['release'] - 1;
            if (! $isLast || $s['data']['scenario']['proof'] === 'recorded') {
                $toRecord[] = $proof;
            }
        }

        if (! $toRecord) {
            return;
        }

        $results = $this->chain(array_map(function ($proof) {
            $p = $this->proofs->recordParams($proof);

            return ['op' => 'recordProof', 'id' => $p['id'], 'stage' => $p['stage'], 'proof_hash' => $p['proof_hash']];
        }, $toRecord));
        foreach ($toRecord as $i => $proof) {
            $this->proofs->confirmRecord($this->admin, $proof->fresh(), $results[$i]['tx']);
        }
    }

    /**
     * The seed is only kept when every campaign ended in the status kempen.json asks for.
     *
     * @param  array<int, array<string, mixed>>  $seeded
     */
    private function verify(array $seeded): void
    {
        foreach ($seeded as $s) {
            $expected = CampaignStatus::from(str($s['data']['target_status'])->snake()->toString());
            $actual = $s['campaign']->fresh()->status;
            if ($actual !== $expected) {
                throw new RuntimeException("Campaign {$s['data']['no']} ended as {$actual->value}, expected {$expected->value}.");
            }
        }
    }

    /** @throws RuntimeException */
    private function localOnly(): void
    {
        if (! app()->environment('local')) {
            throw new RuntimeException('seed:campaigns only runs with APP_ENV=local.');
        }
    }

    /** @throws RuntimeException */
    private function preflight(): void
    {
        $this->localOnly();
        if ((int) config('crowdchain.chain.chain_id') !== 31337) {
            throw new RuntimeException('seed:campaigns only runs on the local Hardhat node (CHAIN_ID=31337).');
        }

        $this->admin = User::where('role', Role::Admin)->first()
            ?? throw new RuntimeException('Run AdminSeeder first (php artisan db:seed).');

        $this->loadFiles();

        if (User::whereIn('email', array_column($this->orgData, 'email'))->exists()) {
            throw new RuntimeException('These campaigns are already seeded. Start again with an empty chain and: php artisan migrate:fresh --seed');
        }
        if ($taken = User::whereIn('wallet_address', array_column($this->orgData, 'wallet'))->value('email')) {
            throw new RuntimeException("{$taken} has already linked one of the organisation wallets (Hardhat accounts #2–#13). Unlink it first; demo:campaigns links some of them too, so use one of the two commands per database.");
        }
        if ((float) config('crowdchain.rates.fixed_myr_per_eth') !== (float) self::DOCUMENT_RATE) {
            $this->warn('RATE_FIXED_MYR_PER_ETH is not '.self::DOCUMENT_RATE.', so the ETH amounts on the exchange statements will differ from the chain.');
        }

        // Campaign ids are reused on-chain: the ids these campaigns will get must be free there.
        $seq = DB::selectOne('select last_value, is_called from campaigns_id_seq');
        $next = $seq->is_called ? $seq->last_value + 1 : $seq->last_value;
        $ids = range($next, $next + count($this->campaignData) - 1);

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

    /** Reads the two data files, then checks every path and every campaign plan before anything is created. */
    private function loadFiles(): void
    {
        $this->root = rtrim($this->option('path') ?: storage_path('app/kempen-seed-35'), '/\\');
        $read = function (string $name): array {
            $path = "{$this->root}/data/{$name}";
            if (! is_file($path)) {
                throw new RuntimeException("Missing {$path}. Unzip kempen-seed-35.zip into storage/app, or pass --path.");
            }

            return json_decode(file_get_contents($path), true, flags: JSON_THROW_ON_ERROR);
        };
        $this->orgData = $read('organisasi.json');
        $this->campaignData = $read('kempen.json');

        $paths = [];
        foreach ($this->orgData as $o) {
            array_push($paths, ...array_values(collect($o['files'])->flatten()->all()));
        }
        foreach ($this->campaignData as $c) {
            array_push($paths, $c['cover'], ...$c['gallery'], ...$c['support']);
            foreach ($c['stage_files'] as $s) {
                array_push($paths, $s['proof']['invoice'], $s['proof']['transfer_slip'], $s['proof']['exchange_statement'], ...$s['update_images']);
            }

            // The same rules as the campaign form.
            $request = SaveCampaignRequest::create('/', 'POST', $this->plan($c['plan']));
            $validator = Validator::make($request->all(), $request->rules());
            $validator->after($request->after());
            if ($validator->fails()) {
                throw new RuntimeException("Campaign {$c['no']} is not valid: ".implode(' ', $validator->errors()->all()));
            }
        }
        if ($missing = array_filter($paths, fn ($p) => ! is_file("{$this->root}/{$p}"))) {
            throw new RuntimeException(count($missing).' file(s) are missing, for example '.reset($missing).'. Unzip kempen-seed-35.zip again.');
        }
    }

    /** @param  array<string, mixed>  $data */
    private function organization(array $data): Organization
    {
        $user = User::query()->forceCreate([
            'name' => $data['user'],
            'email' => $data['email'],
            'password' => DevSeeder::PASSWORD,
            'role' => Role::Fundraiser,
            'status' => UserStatus::Active,
            'email_verified_at' => now(),
            'wallet_address' => strtolower($data['wallet']),
            'wallet_linked_at' => now(),
        ]);

        $fields = collect($data)->except(['key', 'user', 'wallet', 'contact_email', 'files'])->all();
        $organization = $this->organizations->submit($user, ['email' => $data['contact_email']] + $fields, [
            'registration_certificate' => $this->file($data['files']['registration_certificate']),
            'bank_proof' => $this->file($data['files']['bank_proof']),
            'pic_letter' => $this->file($data['files']['pic_letter']),
            'premises_photos' => array_map($this->file(...), $data['files']['premises_photos']),
        ]);
        $this->organizations->approve($this->admin, $organization);

        return $organization->fresh('user');
    }

    /**
     * Turns the relative dates in the data file into what SaveCampaignRequest validates.
     *
     * @param  array<string, mixed>  $plan
     * @return array<string, mixed>
     */
    private function plan(array $plan): array
    {
        $today = Carbon::today(config('crowdchain.timezone'));

        if ($plan['type'] === 'weekly') {
            // Keep the date printed on the documents while it is still ahead.
            $start = Carbon::parse($plan['start_date'], config('crowdchain.timezone'));
            $plan['start_date'] = ($start->gt($today) ? $start : $today->copy()->next(Carbon::MONDAY))->toDateString();

            return $plan;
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

    /** A stable donor wallet; the first gift to every other campaign comes from the dev donor. */
    private function donor(int $campaign, int $donation): string
    {
        if ($donation === 0 && $campaign % 2 === 1) {
            return self::DEV_DONOR_WALLET;
        }

        return '0x'.substr(hash('sha256', 'crowdchain-seed-donor-'.(($campaign * 3 + $donation) % 24)), 0, 40);
    }

    private function file(string $path): UploadedFile
    {
        return new UploadedFile("{$this->root}/{$path}", basename($path), null, null, true);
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
}
