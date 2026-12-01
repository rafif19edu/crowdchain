<?php

namespace App\Services\Chain;

use App\Enums\CampaignStatus;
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
