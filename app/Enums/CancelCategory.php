<?php

namespace App\Enums;

/** Q82: shown publicly; only Fraud zeroes the Trust Score history of later campaigns. */
enum CancelCategory: string
{
    case Fraud = 'fraud';
    case StageLate = 'stage_late';
    case OrganisationRequest = 'organisation_request';
    case Other = 'other';

    public function label(): string
    {
        return match ($this) {
            self::Fraud => 'Fraud or false information',
            self::StageLate => 'A stage was more than 30 days late',
            self::OrganisationRequest => 'Cancelled at the organisation’s request',
            self::Other => 'Other reason',
        };
    }
}
