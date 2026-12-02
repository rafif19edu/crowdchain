<?php

namespace App\Services\Trust;

use App\Models\Campaign;

/** Recalculates and stores the score (FR-TS-03). */
class TrustScoreService
{
    public function __construct(private readonly TrustScoreCalculator $calculator) {}

    public function refresh(Campaign $campaign): Campaign
    {
        $campaign->loadMissing(['organization', 'stages']);
        $result = $this->calculator->calculate($campaign, $this->updateCount($campaign));

        $campaign->forceFill([
            'trust_score' => $result['score'],
            'risk_level' => $result['risk'],
            'trust_breakdown' => $result['breakdown'],
        ])->saveQuietly();

        return $campaign;
    }

    protected function updateCount(Campaign $campaign): int
    {
        return $campaign->updates()->count();
    }
}
