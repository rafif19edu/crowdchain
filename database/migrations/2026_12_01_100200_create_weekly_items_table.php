<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** docs/11 §2.7 — what one week buys (D-21). */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('weekly_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('campaign_id')->constrained()->cascadeOnDelete();
            $table->string('name', 100);
            $table->decimal('quantity', 10, 2);
            $table->string('unit', 20);
            $table->decimal('est_price_myr', 12, 2);
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('weekly_items');
    }
};
