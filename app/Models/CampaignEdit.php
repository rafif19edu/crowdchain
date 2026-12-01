<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Append-only edit history of an approved campaign (FR-CC-09). */
class CampaignEdit extends Model
{
    public const UPDATED_AT = null;

    protected $fillable = ['user_id', 'field', 'old_value', 'new_value'];

    protected function casts(): array
    {
        return ['created_at' => 'datetime'];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
