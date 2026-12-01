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

    /** Progress updates arrive in stage S3; until then the count is zero. */
    protected function updateCount(Campaign $campaign): int
    {
        return method_exists($campaign, 'updates') ? $campaign->updates()->count() : 0;
    }
}
