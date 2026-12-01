<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** Idempotency ledger: one row per contract log, unique by (tx_hash, log_index). */
class ChainEvent extends Model
{
    protected $guarded = ['id'];

    protected function casts(): array
    {
        return ['payload' => 'array', 'block_time' => 'datetime', 'applied_at' => 'datetime', 'block_number' => 'integer', 'log_index' => 'integer'];
    }
}
