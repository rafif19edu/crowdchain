<?php

namespace App\Services\Release;

use App\Models\Campaign;
use App\Models\Donation;
use App\Models\RefundClaim;
use App\Models\User;
use App\Services\Chain\ChainIngestor;
use App\Services\Chain\TransactionVerifier;
use App\Support\Wei;
use Brick\Math\BigInteger;
use Illuminate\Support\Collection;
use Illuminate\Validation\ValidationException;

/** Pro-rata pull refunds (W6, FR-FR-08, D-09). */
class RefundService
{
    public function __construct(
        private readonly TransactionVerifier $verifier,
        private readonly ChainIngestor $ingestor,
    ) {}

    /**
     * Same formula as the contract: contributed × pool ÷ raised − already refunded,
     * computed from the database mirror (the claim dialog re-reads the contract).
     */
    public function refundable(Campaign $campaign, string $wallet): string
    {
        $raised = (string) $campaign->raised_wei;
        $pool = (string) $campaign->refund_pool_wei;

        if (Wei::compare($raised, '0') === 0 || Wei::compare($pool, '0') === 0) {
            return '0';
        }

        $contributed = (string) ($campaign->donations()->where('wallet_address', strtolower($wallet))->sum('amount_wei') ?: '0');
        $paid = (string) ($campaign->refundClaims()->where('wallet_address', strtolower($wallet))->sum('amount_wei') ?: '0');
        $share = (string) BigInteger::of($contributed)->multipliedBy($pool)->quotient($raised);
        $owed = Wei::sub($share, $paid);

        return Wei::compare($owed, '0') > 0 ? $owed : '0';
    }

    /** @return Collection<int, array{campaign: Campaign, refundable_wei: string}> */
    public function openRefunds(User $donor): Collection
    {
        if (! $donor->wallet_address) {
            return collect();
        }

        return Campaign::query()
            ->whereIn('id', $donor->hasMany(Donation::class, 'donor_id')->select('campaign_id'))
            ->where('refund_pool_wei', '>', 0)
            ->get()
            ->map(fn (Campaign $c) => ['campaign' => $c, 'refundable_wei' => $this->refundable($c, $donor->wallet_address)])
            ->filter(fn ($r) => Wei::compare($r['refundable_wei'], '0') > 0)
            ->values();
    }

    public function confirm(User $donor, Campaign $campaign, string $txHash): RefundClaim
    {
        $result = $this->verifier->verify($txHash, 'RefundClaimed');
        $event = collect($result['events'])->first(fn ($e) => $e['event'] === 'RefundClaimed' && $e['args']['id'] === (string) $campaign->id);

        if (! $event) {
            throw ValidationException::withMessages(['tx_hash' => 'This refund belongs to a different campaign.']);
        }

        if (strtolower($event['args']['donor']) !== strtolower((string) $donor->wallet_address)) {
            throw ValidationException::withMessages(['tx_hash' => 'This refund was claimed by a wallet that is not linked to your account.']);
        }

        $this->ingestor->ingestReceipt($result['receipt']);

        return RefundClaim::where('tx_hash', strtolower($txHash))->where('log_index', hexdec($event['log']['logIndex']))->firstOrFail();
    }
}
