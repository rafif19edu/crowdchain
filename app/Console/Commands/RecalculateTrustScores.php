<?php

namespace App\Console\Commands;

use App\Enums\CampaignStatus;
use App\Models\Campaign;
use App\Services\Trust\TrustScoreService;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;

/** Daily recalculation, so lateness counts even when nothing happens (FR-TS-03). */
#[Signature('trust:recalculate')]
#[Description('Recalculate the Trust Score of every live campaign')]
class RecalculateTrustScores extends Command
{
    public function handle(TrustScoreService $trust): int
    {
        $count = 0;
        Campaign::query()
            ->whereIn('status', [CampaignStatus::Active, CampaignStatus::Funded, CampaignStatus::UnderReview])
            ->with(['organization', 'stages'])
            ->each(function (Campaign $campaign) use ($trust, &$count) {
                $trust->refresh($campaign);
                $count++;
            });

        $this->info("Recalculated {$count} campaign(s).");

        return self::SUCCESS;
    }
}
