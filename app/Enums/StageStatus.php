<?php

namespace App\Enums;

enum StageStatus: string
{
    case Pending = 'pending';
    case ReleaseRequested = 'release_requested';
    case Released = 'released';
    case Unfunded = 'unfunded';
    case Cancelled = 'cancelled';
}
