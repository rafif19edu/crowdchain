<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Supervisor review (D-120, D-121): a project may be extended any number of
 * times, each for the number of days the fundraiser asks for and the admin
 * approves. extension_requests becomes one row per request.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('extension_requests', function (Blueprint $table) {
            $table->dropUnique(['campaign_id']);
            $table->index('campaign_id');
            $table->unsignedSmallInteger('requested_days')->default(30)->after('reason');
        });

        Schema::table('campaigns', function (Blueprint $table) {
            $table->unsignedSmallInteger('extensions_count')->default(0)->after('extension_used');
        });
    }

    public function down(): void
    {
        Schema::table('campaigns', function (Blueprint $table) {
            $table->dropColumn('extensions_count');
        });

        Schema::table('extension_requests', function (Blueprint $table) {
            $table->dropColumn('requested_days');
            $table->dropIndex(['campaign_id']);
            $table->unique('campaign_id');
        });
    }
};
