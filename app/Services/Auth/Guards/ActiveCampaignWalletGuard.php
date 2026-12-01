<?php

namespace App\Services\Auth\Guards;

use App\Enums\CampaignStatus;
use App\Models\Campaign;
use App\Models\User;

/** FR-UM-14 / D-57: the receiving wallet is locked while a campaign is live or under review. */
class ActiveCampaignWalletGuard
{
    public function __invoke(User $user): ?string
    {
        $busy = Campaign::query()
            ->whereHas('organization', fn ($q) => $q->where('user_id', $user->id))
            ->whereIn('status', CampaignStatus::occupying())
            ->exists();

        return $busy ? 'You cannot change your wallet while a campaign is pending, active or under review.' : null;
    }
}
