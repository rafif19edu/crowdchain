<?php

namespace App\Services\Campaign;

use App\Models\Campaign;
use App\Models\Donation;
use App\Models\User;
use App\Services\Chain\ChainIngestor;
use App\Services\Chain\TransactionVerifier;
use Illuminate\Validation\ValidationException;

/** Fast-path confirmation of a donation (W3, FR-CC-12, docs/16 §4). */
class DonationService
{
    public function __construct(
        private readonly TransactionVerifier $verifier,
        private readonly ChainIngestor $ingestor,
    ) {}

    public function confirm(User $donor, Campaign $campaign, string $txHash, bool $anonymous): Donation
    {
        $result = $this->verifier->verify($txHash, 'DonationReceived');

        $event = collect($result['events'])->first(fn (array $e) => $e['event'] === 'DonationReceived'
            && $e['args']['id'] === (string) $campaign->id);

        if (! $event) {
            throw ValidationException::withMessages(['tx_hash' => 'This donation was made to a different campaign.']);
        }

        if (strtolower($event['args']['donor']) !== strtolower((string) $donor->wallet_address)) {
            throw ValidationException::withMessages(['tx_hash' => 'This donation was sent from a wallet that is not linked to your account.']);
        }

        $this->ingestor->ingestReceipt($result['receipt']);

        $donation = Donation::where('tx_hash', strtolower($txHash))
            ->where('log_index', hexdec($event['log']['logIndex']))
            ->firstOrFail();

        $donation->forceFill(['donor_id' => $donor->id, 'is_anonymous' => $anonymous])->save();

        return $donation;
    }
}
