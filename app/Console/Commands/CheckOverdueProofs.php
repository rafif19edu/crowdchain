<?php

namespace App\Console\Commands;

use App\Enums\StageStatus;
use App\Models\Campaign;
use App\Models\CampaignStage;
use App\Notifications\ProofOverdue;
use App\Services\Audit\AuditLogger;
use App\Services\Trust\TrustScoreService;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;

/** Daily (FR-PP-06, D-34): flag campaigns whose released stage has no approved proof after 30 days. */
#[Signature('proofs:check-overdue')]
#[Description('Flag campaigns with overdue proof of spending')]
class CheckOverdueProofs extends Command
{
    public function handle(AuditLogger $audit, TrustScoreService $trust): int
    {
        $flagged = 0;

        CampaignStage::query()
            ->where('status', StageStatus::Released)
            ->whereNull('proof_recorded_at')
            ->where('proof_due_at', '<', now())
            ->whereHas('campaign', fn ($q) => $q->where('proof_overdue', false))
            ->with('campaign.organization.user')
            ->get()
            ->groupBy('campaign_id')
            ->each(function ($stages) use ($audit, $trust, &$flagged) {
                /** @var Campaign $campaign */
                $campaign = $stages->first()->campaign;
                $campaign->forceFill(['proof_overdue' => true])->save();
                $audit->record(null, 'campaign.proof_overdue', $campaign);
                $campaign->organization->user->notify(new ProofOverdue($stages->first()));
                $trust->refresh($campaign);
                $flagged++;
            });

        $this->info("Flagged {$flagged} campaign(s) with overdue proof.");

        return self::SUCCESS;
    }
}
