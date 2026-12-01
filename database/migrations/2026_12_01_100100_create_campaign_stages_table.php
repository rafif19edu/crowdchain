<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** docs/11 §2.6 — milestones (project) and weeks (weekly). sequence = on-chain index. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('campaign_stages', function (Blueprint $table) {
            $table->id();
            $table->foreignId('campaign_id')->constrained()->cascadeOnDelete();
            $table->unsignedSmallInteger('sequence');
            $table->string('title', 150);
            $table->text('description')->nullable();
            $table->decimal('amount_myr', 12, 2);
            $table->decimal('amount_wei', 78, 0)->nullable();
            $table->date('due_date');
            $table->timestamp('release_at')->nullable(); // weekly: unlock time sent to the contract
            $table->string('status', 20)->default('pending');
            $table->timestamp('release_requested_at')->nullable();
            $table->timestamp('released_at')->nullable();
            $table->char('release_tx_hash', 66)->nullable()->unique();
            $table->char('proof_hash', 66)->nullable();
            $table->timestamp('proof_recorded_at')->nullable();
            $table->timestamp('proof_due_at')->nullable();
            $table->timestamps();

            $table->unique(['campaign_id', 'sequence']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('campaign_stages');
    }
};
