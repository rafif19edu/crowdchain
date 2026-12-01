<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** docs/11 §2.8 — written only from verified chain events. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('donations', function (Blueprint $table) {
            $table->id();
            $table->ulid('ulid')->unique();
            $table->foreignId('campaign_id')->constrained();
            $table->foreignId('donor_id')->nullable()->constrained('users');
            $table->string('wallet_address', 42);
            $table->decimal('amount_wei', 78, 0);
            $table->decimal('amount_myr', 12, 2);
            $table->decimal('rate_myr_per_eth', 18, 2);
            $table->boolean('is_anonymous')->default(false);
            $table->char('tx_hash', 66);
            $table->unsignedInteger('log_index');
            $table->unsignedBigInteger('block_number');
            $table->timestamp('confirmed_at');
            $table->timestamps();

            $table->unique(['tx_hash', 'log_index']);
            $table->index(['campaign_id', 'confirmed_at']);
            $table->index('donor_id');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('donations');
    }
};
