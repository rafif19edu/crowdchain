<?php

namespace App\Models;

use App\Enums\ProofStatus;
use App\Models\Concerns\HasPublicUlid;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\MorphMany;

/**
 * Proof of spending for one released stage (D-33). proof_hash =
 * 0x + sha256(invoice_hex ‖ slip_hex [‖ exchange_hex]) (Q77, T8).
 */
class Proof extends Model
{
    use HasPublicUlid;

    protected $fillable = ['amount_spent_myr', 'description'];

    protected $attributes = ['status' => 'pending'];

    protected function casts(): array
    {
        return ['status' => ProofStatus::class, 'reviewed_at' => 'datetime'];
    }

    public function stage(): BelongsTo
    {
        return $this->belongsTo(CampaignStage::class, 'campaign_stage_id');
    }

    public function submitter(): BelongsTo
    {
        return $this->belongsTo(User::class, 'submitted_by');
    }

    public function reviewer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'reviewed_by');
    }

    public function documents(): MorphMany
    {
        return $this->morphMany(Document::class, 'documentable');
    }

    /** The order of the file hashes is fixed so anyone can recompute it. */
    public static function combinedHash(string $invoiceSha256, string $slipSha256, ?string $exchangeSha256 = null): string
    {
        return '0x'.hash('sha256', strtolower($invoiceSha256.$slipSha256.($exchangeSha256 ?? '')));
    }
}
