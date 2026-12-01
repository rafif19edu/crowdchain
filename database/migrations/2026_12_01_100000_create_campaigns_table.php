<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/** docs/11-database-design.md §2.5 — campaigns.id is also the on-chain campaign id (T3). */
return new class extends Migration
{
    public function up(): void
    {
        DB::statement('CREATE EXTENSION IF NOT EXISTS pg_trgm');

        Schema::create('campaigns', function (Blueprint $table) {
            $table->id();
            $table->ulid('ulid')->unique();
            $table->foreignId('organization_id')->constrained();
            $table->string('type', 8);
            $table->string('title', 150);
            $table->string('slug', 170);
            $table->text('description');
            $table->string('category', 30);
            $table->string('status', 20)->default('draft');
            $table->string('status_before_review', 20)->nullable();
            $table->text('rejection_reason')->nullable();

            $table->decimal('goal_myr', 12, 2);
            $table->unsignedSmallInteger('duration_days')->nullable();
            $table->decimal('weekly_amount_myr', 12, 2)->nullable();
            $table->unsignedSmallInteger('weeks_count')->nullable();
            $table->unsignedSmallInteger('release_weekday')->nullable();
            $table->date('start_date')->nullable();

            $table->decimal('rate_myr_per_eth', 18, 2)->nullable();
            $table->decimal('goal_wei', 78, 0)->nullable();
            $table->decimal('raised_wei', 78, 0)->default(0);
            $table->decimal('released_wei', 78, 0)->default(0);
            $table->decimal('refund_pool_wei', 78, 0)->default(0);
            $table->timestamp('deadline_at')->nullable();
            $table->boolean('extension_used')->default(false);
            $table->char('docs_hash', 66)->nullable();
            $table->char('create_tx_hash', 66)->nullable()->unique();

            $table->unsignedSmallInteger('trust_score')->nullable();
            $table->string('risk_level', 6)->nullable();
            $table->jsonb('trust_breakdown')->nullable();
            $table->boolean('proof_overdue')->default(false);
            $table->text('cancel_reason')->nullable();

            $table->timestamp('submitted_at')->nullable();
            $table->timestamp('approved_at')->nullable();
            $table->timestamp('funded_at')->nullable();
            $table->timestamp('completed_at')->nullable();
            $table->timestamp('cancelled_at')->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->index(['status', 'category']);
            $table->index(['organization_id', 'status']);
            $table->index('deadline_at');
            $table->index('trust_score');
            $table->index('approved_at');
        });

        DB::statement("ALTER TABLE campaigns ADD CONSTRAINT campaigns_type_check CHECK (type IN ('project','weekly'))");
        DB::statement("ALTER TABLE campaigns ADD CONSTRAINT campaigns_status_check CHECK (status IN ('draft','pending_review','rejected','active','funded','under_review','refunding','completed','cancelled'))");
        DB::statement('CREATE INDEX campaigns_title_trgm ON campaigns USING gin (title gin_trgm_ops)');
    }

    public function down(): void
    {
        Schema::dropIfExists('campaigns');
    }
};
