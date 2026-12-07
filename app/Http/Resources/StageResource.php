<?php

namespace App\Http\Resources;

use App\Models\CampaignStage;
use App\Support\Wei;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin CampaignStage */
class StageResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'sequence' => $this->sequence,
            'title' => $this->title,
            'description' => $this->description,
            'amount_myr' => $this->amount_myr,
            'amount_wei' => $this->amount_wei !== null ? (string) $this->amount_wei : null,
            'amount_eth' => $this->amount_wei !== null ? Wei::toEth((string) $this->amount_wei) : null,
            'due_date' => $this->due_date->toDateString(),
            'release_at' => $this->release_at?->toIso8601String(),
            // Proof of spending is due 30 days after the release (D-34); null until released.
            'proof_due_at' => $this->proof_due_at?->toIso8601String(),
            'status' => $this->status->value,
            'released_at' => $this->released_at?->toIso8601String(),
            'release_tx_hash' => $this->release_tx_hash,
            'proof_hash' => $this->proof_hash,
            'proof_recorded_at' => $this->proof_recorded_at?->toIso8601String(),
        ];
    }
}
