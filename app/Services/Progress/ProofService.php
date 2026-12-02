<?php

namespace App\Services\Progress;

use App\Enums\DocumentType;
use App\Enums\DocumentVisibility;
use App\Enums\ProofStatus;
use App\Enums\StageStatus;
use App\Models\CampaignStage;
use App\Models\Proof;
use App\Models\User;
use App\Notifications\ProofReviewed;
use App\Services\Audit\AuditLogger;
use App\Services\Chain\ChainIngestor;
use App\Services\Chain\TransactionVerifier;
use App\Services\Files\DocumentStorage;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/** Proof of spending (W4, FR-PP-02 to FR-PP-06, D-33, D-58). */
class ProofService
{
    public function __construct(
        private readonly DocumentStorage $storage,
        private readonly AuditLogger $audit,
        private readonly TransactionVerifier $verifier,
        private readonly ChainIngestor $ingestor,
    ) {}

    /**
     * Files stay private until the admin approves; then they become public (Q76).
     *
     * @param  array{amount_spent_myr: string, description: string}  $data
     */
    public function submit(CampaignStage $stage, User $fundraiser, array $data, UploadedFile $invoice, UploadedFile $slip, ?UploadedFile $exchange): Proof
    {
        if ($stage->status !== StageStatus::Released) {
            throw ValidationException::withMessages(['stage' => 'Proof can only be submitted for a released stage.']);
        }

        if ($stage->proof_recorded_at !== null) {
            throw ValidationException::withMessages(['stage' => 'The proof for this stage is already approved.']);
        }

        if ($stage->proofs()->where('status', ProofStatus::Pending)->exists()) {
            throw ValidationException::withMessages(['stage' => 'A proof for this stage is already waiting for review.']);
        }

        return DB::transaction(function () use ($stage, $fundraiser, $data, $invoice, $slip, $exchange) {
            $proof = new Proof($data);
            $proof->campaign_stage_id = $stage->id;
            $proof->submitted_by = $fundraiser->id;
            $proof->proof_hash = '0x'.str_repeat('0', 64);
            $proof->save();

            $store = fn (UploadedFile $file, DocumentType $type) => $this->storage->store($file, $proof, $type, DocumentVisibility::Private, $fundraiser);
            $hashes = [
                $store($invoice, DocumentType::ProofInvoice)->sha256,
                $store($slip, DocumentType::ProofTransferSlip)->sha256,
                $exchange ? $store($exchange, DocumentType::ProofExchangeStatement)->sha256 : null,
            ];

            $proof->forceFill(['proof_hash' => Proof::combinedHash(...$hashes)])->save();

            return $proof->load('documents');
        });
    }

    public function reject(User $admin, Proof $proof, string $reason): Proof
    {
        $this->assertPending($proof);

        $proof->forceFill([
            'status' => ProofStatus::Rejected,
            'rejection_reason' => $reason,
            'reviewed_by' => $admin->id,
            'reviewed_at' => now(),
        ])->save();

        $this->audit->record($admin, 'proof.rejected', $proof, $reason);
        $proof->submitter->notify(new ProofReviewed($proof));

        return $proof;
    }

    /** @return array{id: int, stage: int, proof_hash: string} arguments for recordProof() */
    public function recordParams(Proof $proof): array
    {
        $this->assertPending($proof);

        return [
            'id' => $proof->stage->campaign_id,
            'stage' => $proof->stage->sequence,
            'proof_hash' => $proof->proof_hash,
        ];
    }

    /** The admin signed recordProof(); verify it, then approve and publish the files. */
    public function confirmRecord(User $admin, Proof $proof, string $txHash): Proof
    {
        $this->assertPending($proof);

        $result = $this->verifier->verify($txHash, 'ProofRecorded');
        $args = collect($result['events'])->firstWhere('event', 'ProofRecorded')['args'];

        if ($args['id'] !== (string) $proof->stage->campaign_id
            || $args['stage'] !== (string) $proof->stage->sequence
            || strtolower($args['proofHash']) !== strtolower($proof->proof_hash)) {
            throw ValidationException::withMessages(['tx_hash' => 'The recorded proof does not match this submission.']);
        }

        $this->ingestor->ingestReceipt($result['receipt']);

        $proof->refresh()->forceFill([
            'reviewed_by' => $admin->id,
            'reviewed_at' => now(),
            'record_tx_hash' => strtolower($txHash),
        ])->save();

        $this->audit->record($admin, 'proof.approved', $proof, txHash: strtolower($txHash), metadata: ['proof_hash' => $proof->proof_hash]);
        $proof->submitter->notify(new ProofReviewed($proof));

        return $proof;
    }

    private function assertPending(Proof $proof): void
    {
        if ($proof->status !== ProofStatus::Pending) {
            throw ValidationException::withMessages(['status' => 'Only pending proofs can be reviewed.']);
        }
    }
}
