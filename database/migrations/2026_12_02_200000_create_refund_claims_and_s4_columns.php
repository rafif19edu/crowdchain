<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** docs/11 §2.9 refund claims; cancel category (Q82); contract pause state (FR-FR-09). */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('refund_claims', function (Blueprint $table) {
            $table->id();
            $table->foreignId('campaign_id')->constrained();
            $table->foreignId('donor_id')->nullable()->constrained('users');
            $table->string('wallet_address', 42);
            $table->decimal('amount_wei', 78, 0);
            $table->char('tx_hash', 66);
            $table->unsignedInteger('log_index');
            $table->unsignedBigInteger('block_number');
            $table->timestamp('claimed_at');
            $table->timestamps();

            $table->unique(['tx_hash', 'log_index']);
            $table->index(['campaign_id', 'wallet_address']);
        });

        Schema::table('campaigns', function (Blueprint $table) {
            $table->string('cancel_category', 24)->nullable()->after('cancel_reason');
        });

        Schema::table('chain_sync_cursors', function (Blueprint $table) {
            $table->boolean('paused')->default(false);
            $table->timestamp('paused_changed_at')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('chain_sync_cursors', fn (Blueprint $t) => $t->dropColumn(['paused', 'paused_changed_at']));
        Schema::table('campaigns', fn (Blueprint $t) => $t->dropColumn('cancel_category'));
        Schema::dropIfExists('refund_claims');
    }
};
