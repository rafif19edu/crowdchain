<?php

namespace App\Services\Trust;

use App\Enums\CampaignStatus;
use App\Enums\CancelCategory;
use App\Enums\OrganizationStatus;
use App\Enums\RiskLevel;
use App\Enums\StageStatus;
use App\Models\Campaign;
use App\Models\CampaignStage;
use Illuminate\Support\Carbon;

/**
 * Rule-based Trust Score, 0–100 (D-39, FR-TS-01). Pure: reads the campaign
 * and its relations, writes nothing. Each component is explained in `notes`
 * so donors can see why (FR-TS-04).
 */
class TrustScoreCalculator
{
    /**
     * @param  int  $updateCount  progress updates posted (stage S3 supplies this)
     * @return array{score: int, risk: RiskLevel, breakdown: array<string, array{points: float, max: int, note: string}>}
     */
    public function calculate(Campaign $campaign, int $updateCount = 0, ?Carbon $now = null): array
    {
        $now ??= now();
        $organization = $campaign->organization;

        $registrationValid = $organization->status === OrganizationStatus::Verified
            && $organization->expiry_date->endOfDay()->gte($now);

        $breakdown = [
            'registration' => [
                'points' => $registrationValid ? 25 : 0,
                'max' => 25,
                'note' => $registrationValid
                    ? 'Registration verified, valid to '.$organization->expiry_date->format('j M Y')
                    : 'Registration not verified or expired',
            ],
            'documents' => [
                'points' => $campaign->status->isLive() ? 20 : 0,
                'max' => 20,
                'note' => $campaign->status->isLive() ? 'Campaign documents approved by admin' : 'Documents not yet approved',
            ],
            'stages' => $this->stages($campaign, $now),
            'updates' => $this->updates($campaign, $updateCount, $now),
            'history' => $this->history($campaign),
        ];

        $score = (int) round(array_sum(array_column($breakdown, 'points')));

        return ['score' => $score, 'risk' => RiskLevel::fromScore($score), 'breakdown' => $breakdown];
    }

    /** 30 points: average over stages already due; 15 (neutral) when none are due. */
    private function stages(Campaign $campaign, Carbon $now): array
    {
        $due = $campaign->stages
            ->reject(fn (CampaignStage $s) => in_array($s->status, [StageStatus::Unfunded, StageStatus::Cancelled], true))
            ->filter(fn (CampaignStage $s) => $s->due_date->endOfDay()->lt($now) || $s->proof_recorded_at !== null);

        if ($due->isEmpty()) {
            return ['points' => 15, 'max' => 30, 'note' => 'No stage due yet'];
        }

        $scores = $due->map(function (CampaignStage $s) use ($now) {
            $lateDays = max(0, (int) floor($s->due_date->endOfDay()->diffInDays($s->proof_recorded_at ?? $now, false)));

            return match (true) {
                $s->proof_recorded_at !== null && $lateDays === 0 => 1.0,
                $lateDays <= 7 => 0.5,
                default => 0.0,
            };
        });

        $onTime = $scores->filter(fn ($v) => $v === 1.0)->count();

        return [
            'points' => round(30 * $scores->avg(), 1),
            'max' => 30,
            'note' => "{$onTime} of {$due->count()} due stages proven on time",
        ];
    }

    /** 10 points: at least one update per 30 active days. */
    private function updates(Campaign $campaign, int $updateCount, Carbon $now): array
    {
        if (! $campaign->approved_at) {
            return ['points' => 10, 'max' => 10, 'note' => 'Not live yet'];
        }

        $expected = (int) floor($campaign->approved_at->diffInDays($now) / 30);

        if ($expected === 0 || $updateCount >= $expected) {
            return ['points' => 10, 'max' => 10, 'note' => "{$updateCount} progress update(s)"];
        }

        return [
            'points' => round(10 * $updateCount / $expected, 1),
            'max' => 10,
            'note' => "{$updateCount} of {$expected} expected monthly updates",
        ];
    }

    /** 15 points: 7 for a first campaign, 15 after a completed one, 0 after a cancellation. */
    private function history(Campaign $campaign): array
    {
        $others = Campaign::query()
            ->where('organization_id', $campaign->organization_id)
            ->whereKeyNot($campaign->getKey())
            ->get(['status', 'cancel_category']);

        // Q82: only a cancellation for fraud counts against the organisation.
        $fraud = $others->contains(fn (Campaign $c) => $c->status === CampaignStatus::Cancelled && $c->cancel_category === CancelCategory::Fraud);

        return match (true) {
            $fraud => ['points' => 0, 'max' => 15, 'note' => 'A previous campaign was cancelled for fraud'],
            $others->contains('status', CampaignStatus::Completed) => ['points' => 15, 'max' => 15, 'note' => 'Has completed a campaign before'],
            default => ['points' => 7, 'max' => 15, 'note' => 'First campaign on CrowdChain'],
        };
    }
}
