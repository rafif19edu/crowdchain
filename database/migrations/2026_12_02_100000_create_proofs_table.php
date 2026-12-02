<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/** docs/11 §2.10 — proof of spending for a released stage (FR-PP-02 to FR-PP-04). */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('proofs', function (Blueprint $table) {
            $table->id();
            $table->ulid('ulid')->unique();
            $table->foreignId('campaign_stage_id')->constrained()->cascadeOnDelete();
            $table->foreignId('submitted_by')->constrained('users');
            $table->decimal('amount_spent_myr', 12, 2);
            $table->text('description');
            $table->char('proof_hash', 66);
            $table->string('status', 10)->default('pending');
            $table->text('rejection_reason')->nullable();
            $table->foreignId('reviewed_by')->nullable()->constrained('users');
            $table->timestamp('reviewed_at')->nullable();
            $table->char('record_tx_hash', 66)->nullable()->unique();
            $table->timestamps();

            $table->index(['status', 'created_at']);
        });

        DB::statement("ALTER TABLE proofs ADD CONSTRAINT proofs_status_check CHECK (status IN ('pending','approved','rejected'))");
        // At most one approved and one pending proof per stage.
        DB::statement("CREATE UNIQUE INDEX proofs_one_approved_per_stage ON proofs (campaign_stage_id) WHERE status = 'approved'");
        DB::statement("CREATE UNIQUE INDEX proofs_one_pending_per_stage ON proofs (campaign_stage_id) WHERE status = 'pending'");
    }

    public function down(): void
    {
        Schema::dropIfExists('proofs');
    }
};
