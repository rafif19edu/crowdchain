<?php

namespace App\Http\Resources;

use App\Models\Proof;
use App\Support\Wei;
use Brick\Math\BigDecimal;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Proof of spending. `verification` explains how anyone can recompute the
 * on-chain hash from the downloaded files (FR-PP-08, Q77).
 *
 * @mixin Proof
 */
class ProofResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $stage = $this->stage;
        $docs = $this->documents->keyBy(fn ($d) => $d->type->value);
        $difference = BigDecimal::of((string) $this->amount_spent_myr)->minus((string) $stage->amount_myr)->toScale(2);

        return [
            'id' => $this->ulid,
            'status' => $this->status->value,
            // Q112: lets the admin proof queue link to the campaign.
            'campaign' => $stage->relationLoaded('campaign') ? ['id' => $stage->campaign->ulid, 'title' => $stage->campaign->title, 'slug' => $stage->campaign->slug] : null,
            'stage' => ['sequence' => $stage->sequence, 'title' => $stage->title, 'amount_myr' => $stage->amount_myr, 'amount_eth' => $stage->amount_wei ? Wei::toEth((string) $stage->amount_wei) : null],
            'amount_spent_myr' => $this->amount_spent_myr,
            'difference_myr' => (string) $difference, // Q78: + means the NGO added its own money
            'description' => $this->description,
            'proof_hash' => $this->proof_hash,
            'onchain_hash' => $stage->proof_hash,
            'record_tx_hash' => $this->record_tx_hash,
            'rejection_reason' => $this->rejection_reason,
            'documents' => DocumentResource::collection($this->documents),
            'verification' => [
                'formula' => 'sha256(invoice_sha256 + transfer_slip_sha256 + exchange_statement_sha256?)',
                'parts' => array_values(array_filter([
                    $docs['proof_invoice']->sha256 ?? null,
                    $docs['proof_transfer_slip']->sha256 ?? null,
                    $docs['proof_exchange_statement']->sha256 ?? null,
                ])),
                'matches_onchain' => $stage->proof_hash !== null && strtolower($stage->proof_hash) === strtolower($this->proof_hash),
            ],
            'submitted_at' => $this->created_at?->toIso8601String(),
            'reviewed_at' => $this->reviewed_at?->toIso8601String(),
        ];
    }
}
