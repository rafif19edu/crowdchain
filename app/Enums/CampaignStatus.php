<?php

namespace App\Enums;

/** docs/11 §3.1 */
enum CampaignStatus: string
{
    case Draft = 'draft';
    case PendingReview = 'pending_review';
    case Rejected = 'rejected';
    case Active = 'active';
    case Funded = 'funded';
    case UnderReview = 'under_review';
    case Refunding = 'refunding';
    case Completed = 'completed';
    case Cancelled = 'cancelled';

    /** Statuses that count towards the "5 weekly + 5 project" limit (D-22, D-125). */
    public static function occupying(): array
    {
        return [self::PendingReview, self::Active, self::Funded, self::UnderReview];
    }

    /** Statuses shown in the public campaign list. */
    public static function listed(): array
    {
        return [self::Active, self::Funded, self::Refunding, self::Completed, self::Cancelled];
    }

    /** Created on-chain (approved). */
    public function isLive(): bool
    {
        return ! in_array($this, [self::Draft, self::PendingReview, self::Rejected], true);
    }
}
