<?php

namespace App\Console\Commands;

use App\Enums\CampaignStatus;
use App\Enums\Role;
use App\Models\Campaign;
use App\Models\Donation;
use App\Models\User;
use App\Notifications\CampaignCompletedNotice;
use App\Notifications\StageReleasedNotice;
use App\Support\Wei;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Process;
use RuntimeException;
use Throwable;

/**
 * Fills one donor's Overview for a demo (D-129): real donations from the donor's
 * linked wallet to a few active campaigns on the local chain, past gifts from
 * that wallet (sent by demo:campaigns or seed:campaigns before the wallet was
 * linked) attached to the account, and the in-app notices the donor would have
 * had for stages released and campaigns completed. Run it after one of the
 * campaign seeders. Local only.
 */
#[Signature('demo:donor {email=donor01@crowdchain.test} {--campaigns=3 : New campaigns to donate to}')]
#[Description('Give a demo donor donations and notifications on the local chain, so the Overview page has data (APP_ENV=local only)')]
class DemoDonor extends Command
{
    /** RM amounts picked in turn for the new donations. */
    private const AMOUNTS = ['50.00', '120.00', '30.00', '200.00', '75.00', '100.00'];

    public function handle(): int
    {
        try {
            $donor = $this->preflight();

            $claimed = Donation::whereNull('donor_id')->where('wallet_address', $donor->wallet_address)->update(['donor_id' => $donor->id]);
            $this->info("Attached {$claimed} earlier donation(s) from {$donor->wallet_address}.");

            $made = $this->donate($donor, (int) $this->option('campaigns'));
            $this->info("Sent {$made} new donation(s) on the local chain.");

            $notes = $this->notices($donor);
            $this->info("Added {$notes} notification(s).");
        } catch (Throwable $e) {
            $this->error($e->getMessage());

            return self::FAILURE;
        }

        $this->info("Done. Log in as {$donor->email} and open /dashboard.");

        return self::SUCCESS;
    }

    private function preflight(): User
    {
        if (! app()->environment('local')) {
            throw new RuntimeException('demo:donor only runs with APP_ENV=local.');
        }

        $donor = User::where('email', $this->argument('email'))->first()
            ?? throw new RuntimeException("No user {$this->argument('email')}. Run php artisan db:seed first.");

        if ($donor->role !== Role::Donor) {
            throw new RuntimeException("{$donor->email} is not a donor.");
        }
        if (! $donor->wallet_address) {
            throw new RuntimeException("{$donor->email} has no linked wallet. Log in and link MetaMask (the local test account) first.");
        }

        return $donor;
    }

    /** Donate to active campaigns this donor has not backed yet, leaving room so none becomes fully funded. */
    private function donate(User $donor, int $count): int
    {
        $backed = Donation::where('donor_id', $donor->id)->pluck('campaign_id');
        $targets = Campaign::query()
            ->where('status', CampaignStatus::Active)
            ->whereNotIn('id', $backed)
            ->whereNotNull('rate_myr_per_eth')
            ->where('deadline_at', '>', now())
            ->orderBy('id')
            ->get();

        $actions = [];
        $planned = [];
        foreach ($targets as $campaign) {
            if (count($planned) >= $count) {
                break;
            }
            $rm = self::AMOUNTS[count($planned) % count(self::AMOUNTS)];
            $wei = Wei::fromMyr($rm, (string) $campaign->rate_myr_per_eth);
            $left = Wei::sub((string) $campaign->goal_wei, (string) $campaign->raised_wei);
            // Keep at least RM 50 to go, so the demo never funds a campaign by accident.
            if (Wei::compare($left, Wei::add($wei, Wei::fromMyr('50', (string) $campaign->rate_myr_per_eth))) <= 0) {
                continue;
            }
            $actions[] = ['op' => 'donate', 'id' => $campaign->id, 'from' => $donor->wallet_address, 'wei' => $wei];
            $planned[] = $campaign->id;
        }

        if ($actions === []) {
            return 0;
        }

        $before = Donation::max('id') ?? 0;
        $this->chain([...$actions, ['op' => 'mine', 'blocks' => 2]]);
        if (Artisan::call('chain:sync') !== self::SUCCESS) {
            throw new RuntimeException('chain:sync failed: '.Artisan::output());
        }

        // Spread the new gifts over the last two weeks (the chain keeps the real times).
        $new = Donation::where('id', '>', $before)->where('wallet_address', $donor->wallet_address)->orderBy('id')->get();
        foreach ($new as $i => $donation) {
            $at = now()->subDays(14 - $i * 4)->setTime(9 + $i * 2, 15);
            $donation->forceFill(['donor_id' => $donor->id, 'confirmed_at' => $at, 'created_at' => $at, 'updated_at' => $at])->save();
        }

        return $new->count();
    }

    /** The notices the donor would have had: every released stage and every completed campaign they backed. */
    private function notices(User $donor): int
    {
        $existing = $donor->notifications()->get()->map(fn ($n) => ($n->data['type'] ?? '').'|'.($n->data['campaign_id'] ?? '').'|'.($n->data['stage'] ?? ''));
        $campaigns = Campaign::whereIn('id', Donation::where('donor_id', $donor->id)->select('campaign_id'))->with('stages')->get();
        $added = 0;

        foreach ($campaigns as $campaign) {
            foreach ($campaign->stages->whereNotNull('released_at') as $stage) {
                if (! $existing->contains("stage_released|{$campaign->ulid}|{$stage->sequence}")) {
                    $donor->notify(new StageReleasedNotice($stage->setRelation('campaign', $campaign), toFundraiser: false));
                    $this->stampLatest($donor, $stage->released_at);
                    $added++;
                }
            }
            if ($campaign->status === CampaignStatus::Completed && ! $existing->contains("campaign_completed|{$campaign->ulid}|")) {
                $donor->notify(new CampaignCompletedNotice($campaign));
                $this->stampLatest($donor, $campaign->stages->max('released_at') ?? $campaign->updated_at);
                $added++;
            }
        }

        // Older notices read, the two newest left unread, as a donor who checks now and then.
        $keep = $donor->notifications()->latest()->limit(2)->pluck('id');
        $donor->notifications()->whereNotIn('id', $keep)->whereNull('read_at')->update(['read_at' => now()]);

        return $added;
    }

    private function stampLatest(User $donor, ?Carbon $at): void
    {
        $at ??= now();
        $id = DB::table('notifications')->where('notifiable_id', $donor->id)->where('notifiable_type', $donor->getMorphClass())
            ->orderByDesc('created_at')->orderByDesc('id')->value('id');
        DB::table('notifications')->where('id', $id)->update(['created_at' => $at, 'updated_at' => $at]);
    }

    /**
     * Sends actions through contracts/scripts/demo-setup.ts (as demo:campaigns does).
     *
     * @param  array<int, array<string, mixed>>  $actions
     * @return array<int, array<string, mixed>>
     */
    private function chain(array $actions): array
    {
        $dir = storage_path('app/demo');
        is_dir($dir) || mkdir($dir, 0755, true);
        $in = "{$dir}/donor-actions.json";
        $out = "{$dir}/donor-results.json";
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
}
