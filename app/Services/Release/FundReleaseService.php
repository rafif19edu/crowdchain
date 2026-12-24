<?php

namespace App\Services\Release;

use App\Enums\CampaignStatus;
use App\Enums\CampaignType;
use App\Enums\CancelCategory;
use App\Enums\StageStatus;
use App\Models\Campaign;
use App\Models\CampaignStage;
use App\Models\User;
use App\Services\Audit\AuditLogger;
use App\Services\Chain\ChainIngestor;
use App\Services\Chain\TransactionVerifier;
use App\Support\Wei;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Fund Release Management (W4–W6, FR-FR-03 to FR-FR-09). Every money movement
 * is signed by the admin in MetaMask; this service prepares the arguments,
 * shows the contract's own rules as checks, then verifies the receipt.
 */
class FundReleaseService
{
    public function __construct(
        private readonly AuditLogger $audit,
        private readonly TransactionVerifier $verifier,
        private readonly ChainIngestor $ingestor,
    ) {}

    // ------------------------------------------------------------------
    // Requests (fundraiser, project only — Q81)
    // ------------------------------------------------------------------

    public function requestRelease(Campaign $campaign, CampaignStage $stage): CampaignStage
    {
        $fail = fn (string $m) => throw ValidationException::withMessages(['stage' => $m]);

        if ($campaign->type !== CampaignType::Project) {
            $fail('Weekly stages are released on their scheduled day; no request is needed.');
        }

        if (! $this->fundsReady($campaign, $stage)) {
            $fail('Donations do not cover this milestone yet.');
        }

        if ($stage->status !== StageStatus::Pending || $stage->sequence !== $this->nextStage($campaign)?->sequence) {
            $fail('Only the next milestone can be requested.');
        }

        if ($this->awaitingProof($campaign)) {
            $fail('The proof for the previous milestone must be approved first.');
        }

        $stage->forceFill(['status' => StageStatus::ReleaseRequested, 'release_requested_at' => now()])->save();

        return $stage;
    }

    // ------------------------------------------------------------------
    // Release / mark unfunded (admin)
    // ------------------------------------------------------------------

    /**
     * Arguments for releaseStage() or markUnfunded() plus the checks the
     * contract will enforce, so a call that would fail is never signed.
     *
     * @return array<string, mixed>
     */
    public function stageParams(Campaign $campaign, CampaignStage $stage): array
    {
        $escrow = $this->escrow($campaign);
        $enough = Wei::compare($escrow, (string) $stage->amount_wei) >= 0;
        $isNext = $stage->sequence === $this->nextStage($campaign)?->sequence;
        $proofOk = ! $this->awaitingProof($campaign);

        $checks = $campaign->type === CampaignType::Project
            ? [
                ['label' => 'Donations cover this milestone and every one before it', 'ok' => $this->fundsReady($campaign, $stage)],
                ['label' => 'Fundraiser requested this milestone', 'ok' => $stage->status === StageStatus::ReleaseRequested],
            ]
            : [
                ['label' => 'Release day has arrived', 'ok' => $stage->release_at?->isPast() ?? false],
            ];

        $checks[] = ['label' => 'It is the next stage in order', 'ok' => $isNext];
        $checks[] = ['label' => 'Previous proof is recorded on-chain', 'ok' => $proofOk];
        $rate = $campaign->rate_myr_per_eth !== null ? (string) $campaign->rate_myr_per_eth : null;
        $checks[] = ['label' => 'Escrow '.Wei::toRm($escrow, $rate).' covers '.Wei::toRm((string) $stage->amount_wei, $rate), 'ok' => $enough];

        $releasable = collect($checks)->every(fn ($c) => $c['ok']);
        $canMarkUnfunded = $campaign->type === CampaignType::Weekly && ! $enough && $isNext && ($stage->release_at?->isPast() ?? false);

        return [
            'id' => $campaign->id,
            'stage' => $stage->sequence,
            'amount_wei' => (string) $stage->amount_wei,
            'amount_eth' => Wei::toEth((string) $stage->amount_wei),
            'amount_myr' => $stage->amount_myr !== null ? (string) $stage->amount_myr : null,
            'fundraiser' => $campaign->organization->user->wallet_address,
            'escrow_wei' => $escrow,
            'checks' => $checks,
            'action' => $releasable ? 'release' : ($canMarkUnfunded ? 'mark_unfunded' : null),
        ];
    }

    /**
     * A project milestone can be released once donations cover it and every
     * milestone before it (D-120), once the goal is reached, or after the
     * deadline (the contract settles first and decides what is fundable).
     */
    public function fundsReady(Campaign $campaign, CampaignStage $stage): bool
    {
        if ($campaign->status === CampaignStatus::Funded) {
            return true;
        }
        if ($campaign->status !== CampaignStatus::Active) {
            return false;
        }
        if ($campaign->deadline_at?->isPast()) {
            return true;
        }

        $cumulative = $campaign->stages()->where('sequence', '<=', $stage->sequence)->pluck('amount_wei')
            ->reduce(fn (string $sum, $wei) => Wei::add($sum, (string) $wei), '0');

        return Wei::compare($cumulative, (string) $campaign->raised_wei) <= 0;
    }

    public function confirmRelease(User $admin, Campaign $campaign, CampaignStage $stage, string $txHash): CampaignStage
    {
        $this->confirmStageEvent($campaign, $stage, $txHash, 'StageReleased');
        $this->audit->record($admin, 'stage.released', $stage->fresh(), txHash: $txHash, metadata: ['campaign' => $campaign->ulid, 'amount_wei' => (string) $stage->amount_wei]);

        return $stage->fresh();
    }

    public function confirmUnfunded(User $admin, Campaign $campaign, CampaignStage $stage, string $txHash): CampaignStage
    {
        $this->confirmStageEvent($campaign, $stage, $txHash, 'StageUnfunded');
        $this->audit->record($admin, 'stage.unfunded', $stage->fresh(), txHash: $txHash, metadata: ['campaign' => $campaign->ulid]);

        return $stage->fresh();
    }

    // ------------------------------------------------------------------
    // Finalize / cancel / pause (admin)
    // ------------------------------------------------------------------

    /** Q84: settle a project whose deadline passed. */
    public function confirmFinalize(User $admin, Campaign $campaign, string $txHash): Campaign
    {
        $this->confirmCampaignEvent($campaign, $txHash, 'CampaignFinalized');
        $campaign->refresh();
        $this->audit->record($admin, 'campaign.finalized', $campaign, txHash: $txHash, metadata: ['status' => $campaign->status->value, 'refund_pool_wei' => (string) $campaign->refund_pool_wei]);

        return $campaign;
    }

    /** Q82: category is public, the reason stays in the audit log. */
    public function confirmCancel(User $admin, Campaign $campaign, string $txHash, CancelCategory $category, string $reason): Campaign
    {
        $this->confirmCampaignEvent($campaign, $txHash, 'CampaignCancelled');
        $campaign->refresh()->forceFill(['cancel_category' => $category, 'cancel_reason' => $reason])->save();
        $this->audit->record($admin, 'campaign.cancelled', $campaign, $reason, $txHash, ['category' => $category->value, 'refund_pool_wei' => (string) $campaign->refund_pool_wei]);

        return $campaign;
    }

    public function confirmPause(User $admin, string $txHash): bool
    {
        $receipt = $this->verifier->verify($txHash, 'Paused');
        $this->ingestor->ingestReceipt($receipt['receipt']);
        $this->audit->record($admin, 'contract.paused', txHash: $txHash);

        return true;
    }

    public function confirmUnpause(User $admin, string $txHash): bool
    {
        $receipt = $this->verifier->verify($txHash, 'Unpaused');
        $this->ingestor->ingestReceipt($receipt['receipt']);
        $this->audit->record($admin, 'contract.unpaused', txHash: $txHash);

        return false;
    }

    public function isPaused(): bool
    {
        return (bool) DB::table('chain_sync_cursors')
            ->where('contract_address', strtolower((string) config('crowdchain.chain.contract_address')))
            ->value('paused');
    }

    // ------------------------------------------------------------------
    // Helpers shared with PendingActionsService
    // ------------------------------------------------------------------

    /** ETH still available for future stages: raised − released − refund pool (docs/12 §2). */
    public function escrow(Campaign $campaign): string
    {
        $left = Wei::sub(Wei::sub((string) $campaign->raised_wei, (string) $campaign->released_wei), (string) $campaign->refund_pool_wei);

        return Wei::compare($left, '0') > 0 ? $left : '0';
    }

    public function nextStage(Campaign $campaign): ?CampaignStage
    {
        return $campaign->stages()
            ->whereIn('status', [StageStatus::Pending, StageStatus::ReleaseRequested])
            ->orderBy('sequence')
            ->first();
    }

    /** Mirrors the contract's awaitingProof flag. */
    public function awaitingProof(Campaign $campaign): bool
    {
        return $campaign->stages()->where('status', StageStatus::Released)->whereNull('proof_recorded_at')->exists();
    }

    private function confirmStageEvent(Campaign $campaign, CampaignStage $stage, string $txHash, string $eventName): void
    {
        $result = $this->verifier->verify($txHash, $eventName);
        $match = collect($result['events'])->contains(fn ($e) => $e['event'] === $eventName
            && $e['args']['id'] === (string) $campaign->id
            && $e['args']['stage'] === (string) $stage->sequence);

        if (! $match) {
            throw ValidationException::withMessages(['tx_hash' => "This transaction is not {$eventName} for this stage."]);
        }

        $this->ingestor->ingestReceipt($result['receipt']);
    }

    private function confirmCampaignEvent(Campaign $campaign, string $txHash, string $eventName): void
    {
        $result = $this->verifier->verify($txHash, $eventName);
        $match = collect($result['events'])->contains(fn ($e) => $e['event'] === $eventName && $e['args']['id'] === (string) $campaign->id);

        if (! $match) {
            throw ValidationException::withMessages(['tx_hash' => "This transaction is not {$eventName} for this campaign."]);
        }

        $this->ingestor->ingestReceipt($result['receipt']);
    }
}
