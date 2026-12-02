<?php

namespace App\Services\Chain;

use App\Enums\CampaignStatus;
use App\Enums\DocumentVisibility;
use App\Enums\ProofStatus;
use App\Enums\StageStatus;
use App\Models\Campaign;
use App\Models\ChainEvent;
use App\Models\Donation;
use App\Models\User;
use App\Services\Rates\EthMyrRateService;
use App\Services\Trust\TrustScoreService;
use App\Support\Wei;
use Illuminate\Support\Carbon;

/**
 * Applies one decoded contract event to the database mirror. Money totals are
 * recomputed from rows, never incremented, so replays cannot double count
 * (docs/11 §4). Events handled by later stages return false and stay in
 * chain_events with applied_at = null until a later version applies them.
 */
class EventApplier
{
    public function __construct(
        private readonly EthMyrRateService $rates,
        private readonly TrustScoreService $trust,
    ) {}

    public function apply(ChainEvent $event): bool
    {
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

    private function extended(Campaign $campaign, array $args, ChainEvent $event): bool
    {
        $deadline = Carbon::createFromTimestampUTC((int) $args['newDeadline']);

        $campaign->forceFill(['deadline_at' => $deadline, 'extension_used' => true])->save();
        $campaign->extensionRequest?->forceFill([
            'status' => 'approved',
            'new_deadline_at' => $deadline,
            'tx_hash' => $event->tx_hash,
        ])->save();

        return true;
    }
}
