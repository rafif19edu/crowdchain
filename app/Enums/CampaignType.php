<?php

namespace App\Enums;

/** D-18. The integer is the on-chain CampaignType enum value. */
enum CampaignType: string
{
    case Project = 'project';
    case Weekly = 'weekly';

    public function onChain(): int
    {
        return $this === self::Project ? 0 : 1;
    }
}
