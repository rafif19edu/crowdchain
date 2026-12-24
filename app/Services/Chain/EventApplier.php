<?php

namespace App\Services\Chain;

use App\Enums\CampaignStatus;
use App\Enums\DocumentVisibility;
use App\Enums\ProofStatus;
use App\Enums\StageStatus;
use App\Models\Campaign;
use App\Models\ChainEvent;
use App\Models\Donation;
use App\Models\RefundClaim;
use App\Models\User;
use App\Notifications\CampaignCompletedNotice;
use App\Notifications\RefundAvailable;
use App\Notifications\StageReleasedNotice;
use App\Services\Rates\EthMyrRateService;
use App\Services\Trust\TrustScoreService;
use App\Support\Wei;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Notification;

/**
 * Applies one decoded contract event to the database mirror. Money totals are
 * recomputed from rows, never incremented, so replays cannot double count
 * (docs/11 §4). An event for a campaign the database does not know yet returns
 * false and stays in chain_events with applied_at = null; chain:sync retries it.
 */
class EventApplier
{
    public function __construct(
        private readonly EthMyrRateService $rates,
        private readonly TrustScoreService $trust,
    ) {}

    public function apply(ChainEvent $event): bool
    {
        if (in_array($event->event_name, ['Paused', 'Unpaused'], true)) {
            return $this->pauseChanged($event->event_name === 'Paused', $event);
        }

        $campaign = Campaign::withTrashed()->find($event->campaign_id);

        if (! $campaign) {
            return false;
        }

        $args = $event->payload;

        $handled = match ($event->event_name) {
            'CampaignCreated' => $this->created($campaign, $event),
            'DonationReceived' => $this->donation($campaign, $event, $args),
            'CampaignFunded' => $this->funded($campaign, $event->block_time),
            'DeadlineExtended' => $this->extended($campaign, $args, $event),
            'StageReleased' => $this->released($campaign, $args, $event),
            'ProofRecorded' => $this->proofRecorded($campaign, $args, $event),
            'StageUnfunded' => $this->unfunded($campaign, $args),
            'CampaignFinalized' => $this->finalized($campaign, $args, $event),
            'CampaignCancelled' => $this->cancelled($campaign, $args, $event),
            'CampaignCompleted' => $this->completed($campaign, $args, $event),
            'RefundClaimed' => $this->refundClaimed($campaign, $args, $event),
            default => false,
        };

        if ($handled) {
            $this->trust->refresh($campaign->fresh());
        }

        return $handled;
    }

    private function created(Campaign $campaign, ChainEvent $event): bool
    {
        if ($campaign->status === CampaignStatus::PendingReview) {
            $campaign->forceFill([
                'status' => CampaignStatus::Active,
                'approved_at' => $event->block_time,
                'create_tx_hash' => $event->tx_hash,
            ])->save();
        }

        return true;
    }

    private function donation(Campaign $campaign, ChainEvent $event, array $args): bool
    {
        $rate = $this->rates->myrPerEth();

        Donation::query()->firstOrCreate(
            ['tx_hash' => $event->tx_hash, 'log_index' => $event->log_index],
            [
                'campaign_id' => $campaign->id,
                'donor_id' => User::where('wallet_address', strtolower($args['donor']))->value('id'),
                'wallet_address' => strtolower($args['donor']),
                'amount_wei' => $args['amount'],
                'amount_myr' => Wei::toMyr($args['amount'], $rate),
                'rate_myr_per_eth' => $rate,
                'block_number' => $event->block_number,
                'confirmed_at' => $event->block_time,
            ],
        );

        $campaign->forceFill(['raised_wei' => (string) ($campaign->donations()->sum('amount_wei') ?: '0')])->save();

        return true;
    }

    private function funded(Campaign $campaign, Carbon $at): bool
    {
        if (in_array($campaign->status, [CampaignStatus::Active, CampaignStatus::PendingReview], true)) {
            $campaign->forceFill(['status' => CampaignStatus::Funded, 'funded_at' => $at])->save();
        } elseif ($campaign->status === CampaignStatus::UnderReview) {
            $campaign->forceFill(['status_before_review' => CampaignStatus::Funded, 'funded_at' => $at])->save();
        }

        return true;
    }

    private function released(Campaign $campaign, array $args, ChainEvent $event): bool
    {
        $stage = $campaign->stages()->where('sequence', (int) $args['stage'])->first();

        if (! $stage) {
            return false;
        }

        $stage->forceFill([
            'status' => StageStatus::Released,
            'amount_wei' => $args['amount'],
            'released_at' => $event->block_time,
            'release_tx_hash' => $event->tx_hash,
            'proof_due_at' => $event->block_time->copy()->addDays(config('crowdchain.limits.proof_due_days')),
        ])->save();

        $released = $campaign->stages()->where('status', StageStatus::Released)->pluck('amount_wei')->map(fn ($v) => (string) $v)->all();
        $campaign->forceFill(['released_wei' => $released ? Wei::add(...$released) : '0'])->save();

        $stage->setRelation('campaign', $campaign);
        $campaign->organization->user?->notify(new StageReleasedNotice($stage, toFundraiser: true));
        Notification::send($this->donors($campaign), new StageReleasedNotice($stage, toFundraiser: false));

        return true;
    }

    /** The on-chain hash approves the matching pending proof and publishes its files (Q76). */
    private function proofRecorded(Campaign $campaign, array $args, ChainEvent $event): bool
    {
        $stage = $campaign->stages()->where('sequence', (int) $args['stage'])->first();

        if (! $stage) {
            return false;
        }

        $stage->forceFill(['proof_hash' => strtolower($args['proofHash']), 'proof_recorded_at' => $event->block_time])->save();

        $proof = $stage->proofs()->where('status', ProofStatus::Pending)->where('proof_hash', strtolower($args['proofHash']))->first();
        if ($proof) {
            $proof->forceFill(['status' => ProofStatus::Approved, 'record_tx_hash' => $event->tx_hash])->save();
            $proof->documents()->update(['visibility' => DocumentVisibility::Public->value]);
        }

        $overdue = $campaign->stages()->where('status', StageStatus::Released)->whereNull('proof_recorded_at')->where('proof_due_at', '<', now())->exists();
        $campaign->forceFill(['proof_overdue' => $overdue])->save();

        return true;
    }

    private function unfunded(Campaign $campaign, array $args): bool
    {
        $campaign->stages()
            ->where('sequence', (int) $args['stage'])
            ->whereIn('status', [StageStatus::Pending->value, StageStatus::ReleaseRequested->value])
            ->update(['status' => StageStatus::Unfunded->value, 'updated_at' => now()]);

        return true;
    }

    /** On-chain states: 2 = Funded (full or partial), 3 = Refunding (below the first milestone). */
    private function finalized(Campaign $campaign, array $args, ChainEvent $event): bool
    {
        $status = (int) $args['state'] === 3 ? CampaignStatus::Refunding : CampaignStatus::Funded;
        $updates = ['refund_pool_wei' => $args['refundPool'], 'funded_at' => $campaign->funded_at ?? ($status === CampaignStatus::Funded ? $event->block_time : null)];
        $updates[$campaign->status === CampaignStatus::UnderReview ? 'status_before_review' : 'status'] = $status;
        $campaign->forceFill($updates)->save();

        if (Wei::compare($args['refundPool'], '0') > 0) {
            Notification::send($this->donors($campaign), new RefundAvailable($campaign, $status === CampaignStatus::Refunding
                ? 'The campaign ended below its first milestone, so every donation can be claimed back in full.'
                : 'The campaign ended between milestones. The part that cannot fund a full milestone is returned to donors.'));
        }

        return true;
    }

    private function cancelled(Campaign $campaign, array $args, ChainEvent $event): bool
    {
        $campaign->forceFill([
            'status' => CampaignStatus::Cancelled,
            'status_before_review' => null,
            'cancelled_at' => $event->block_time,
            'refund_pool_wei' => $args['refundPool'],
        ])->save();

        $campaign->stages()
            ->whereIn('status', [StageStatus::Pending->value, StageStatus::ReleaseRequested->value])
            ->update(['status' => StageStatus::Cancelled->value, 'updated_at' => now()]);

        if (Wei::compare($args['refundPool'], '0') > 0) {
            Notification::send($this->donors($campaign), new RefundAvailable($campaign,
                'The campaign was cancelled by the CrowdChain admin. Everything not yet released is returned to donors.'));
        }

        return true;
    }

    private function completed(Campaign $campaign, array $args, ChainEvent $event): bool
    {
        $campaign->forceFill([
            'status' => CampaignStatus::Completed,
            'status_before_review' => null,
            'completed_at' => $event->block_time,
            'refund_pool_wei' => $args['refundPool'],
        ])->save();

        $people = $this->donors($campaign)->push($campaign->organization->user)->filter()->unique('id');
        Notification::send($people, new CampaignCompletedNotice($campaign));

        if (Wei::compare($args['refundPool'], '0') > 0) {
            Notification::send($this->donors($campaign), new RefundAvailable($campaign,
                'The campaign finished with money left over that no week or milestone used.'));
        }

        return true;
    }

    private function refundClaimed(Campaign $campaign, array $args, ChainEvent $event): bool
    {
        RefundClaim::query()->firstOrCreate(
            ['tx_hash' => $event->tx_hash, 'log_index' => $event->log_index],
            [
                'campaign_id' => $campaign->id,
                'donor_id' => User::where('wallet_address', strtolower($args['donor']))->value('id'),
                'wallet_address' => strtolower($args['donor']),
                'amount_wei' => $args['amount'],
                'block_number' => $event->block_number,
                'claimed_at' => $event->block_time,
            ],
        );

        return true;
    }

    private function pauseChanged(bool $paused, ChainEvent $event): bool
    {
        $contract = strtolower((string) config('crowdchain.chain.contract_address'));
        $row = ['paused' => $paused, 'paused_changed_at' => $event->block_time, 'updated_at' => now()];

        if (DB::table('chain_sync_cursors')->where('contract_address', $contract)->exists()) {
            DB::table('chain_sync_cursors')->where('contract_address', $contract)->update($row);
        } else {
            // A new cursor starts just before the deploy block so chain:sync never rescans from genesis.
            DB::table('chain_sync_cursors')->insert($row + [
                'contract_address' => $contract,
                'last_block' => max(0, (int) config('crowdchain.chain.deploy_block') - 1),
                'created_at' => now(),
            ]);
        }

        return true;
    }

    /** Registered donors of a campaign (wallets without an account cannot be notified). */
    private function donors(Campaign $campaign): Collection
    {
        return User::whereIn('id', $campaign->donations()->whereNotNull('donor_id')->select('donor_id'))->get();
    }

    private function extended(Campaign $campaign, array $args, ChainEvent $event): bool
    {
        $deadline = Carbon::createFromTimestampUTC((int) $args['newDeadline']);

        $campaign->forceFill(['deadline_at' => $deadline, 'extension_used' => true, 'extensions_count' => $campaign->extensions_count + 1])->save();
        $campaign->extensionRequests()->where('status', 'pending')->latest('id')->first()?->forceFill([
            'status' => 'approved',
            'new_deadline_at' => $deadline,
            'tx_hash' => $event->tx_hash,
        ])->save();

        return true;
    }
}
