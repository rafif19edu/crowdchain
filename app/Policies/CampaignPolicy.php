<?php

namespace App\Policies;

use App\Enums\CampaignStatus;
use App\Models\Campaign;
use App\Models\User;

class CampaignPolicy
{
    /** Public pages show only campaigns that went live on-chain. */
    public function view(?User $user, Campaign $campaign): bool
    {
        return in_array($campaign->status, CampaignStatus::listed(), true)
            || ($user && ($user->isAdmin() || $campaign->isOwnedBy($user)));
    }

    public function manage(User $user, Campaign $campaign): bool
    {
        return $campaign->isOwnedBy($user);
    }

    /** Full edit only while draft or rejected. */
    public function editPlan(User $user, Campaign $campaign): bool
    {
        return $campaign->isOwnedBy($user)
            && in_array($campaign->status, [CampaignStatus::Draft, CampaignStatus::Rejected], true);
    }

    /** Text edits after approval, while the campaign is still running. */
    public function editLive(User $user, Campaign $campaign): bool
    {
        return $campaign->isOwnedBy($user)
            && in_array($campaign->status, [CampaignStatus::Active, CampaignStatus::Funded], true);
    }

    public function delete(User $user, Campaign $campaign): bool
    {
        return $campaign->isOwnedBy($user) && $campaign->status === CampaignStatus::Draft;
    }

    public function uploadDocument(User $user, Campaign $campaign): bool
    {
        return $campaign->isOwnedBy($user) && in_array($campaign->status, [
            CampaignStatus::Draft, CampaignStatus::Rejected, CampaignStatus::Active, CampaignStatus::Funded,
        ], true);
    }
}
