<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** docs/11 §2.15–2.17 — idempotency ledger, sync cursor and rate history. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('chain_events', function (Blueprint $table) {
            $table->id();
            $table->char('tx_hash', 66);
            $table->unsignedInteger('log_index');
            $table->unsignedBigInteger('block_number');
            $table->string('event_name', 40);
            $table->unsignedBigInteger('campaign_id')->nullable();
            $table->jsonb('payload');
            $table->timestamp('block_time');
            $table->timestamp('applied_at')->nullable(); // null = recorded but not yet handled by this version
            $table->timestamps();

            $table->unique(['tx_hash', 'log_index']);
            $table->index(['campaign_id', 'block_number']);
        });

        Schema::create('chain_sync_cursors', function (Blueprint $table) {
            $table->id();
            $table->string('contract_address', 42)->unique();
            $table->unsignedBigInteger('last_block');
            $table->timestamps();
        });

        Schema::create('exchange_rates', function (Blueprint $table) {
            $table->id();
            $table->string('source', 20);
            $table->decimal('myr_per_eth', 18, 2);
            $table->timestamp('fetched_at');
            $table->index('fetched_at');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('exchange_rates');
        Schema::dropIfExists('chain_sync_cursors');
        Schema::dropIfExists('chain_events');
    }
};
