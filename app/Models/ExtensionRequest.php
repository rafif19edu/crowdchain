<?php

namespace App\Models;

use App\Enums\ExtensionStatus;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ExtensionRequest extends Model
{
    protected $fillable = ['reason', 'requested_days'];

    protected $attributes = ['status' => 'pending'];

    protected function casts(): array
    {
        return ['status' => ExtensionStatus::class, 'requested_days' => 'integer', 'new_deadline_at' => 'datetime', 'reviewed_at' => 'datetime'];
    }

    public function campaign(): BelongsTo
    {
        return $this->belongsTo(Campaign::class);
    }
}
