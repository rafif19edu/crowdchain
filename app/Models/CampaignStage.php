<?php

namespace App\Models;

use App\Enums\StageStatus;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/** A milestone (project) or a week (weekly). sequence = on-chain stage index. */
class CampaignStage extends Model
{
    protected $fillable = ['sequence', 'title', 'description', 'amount_myr', 'due_date', 'release_at'];

    protected $attributes = ['status' => 'pending'];

    protected function casts(): array
    {
        return [
            'status' => StageStatus::class,
            'due_date' => 'date',
            'release_at' => 'datetime',
            'release_requested_at' => 'datetime',
            'released_at' => 'datetime',
            'proof_recorded_at' => 'datetime',
            'proof_due_at' => 'datetime',
            'sequence' => 'integer',
        ];
    }

    public function proofs(): HasMany
    {
        return $this->hasMany(Proof::class);
    }

    public function campaign(): BelongsTo
    {
        return $this->belongsTo(Campaign::class);
    }
}
