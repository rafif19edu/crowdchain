<?php

namespace App\Services\Auth\Guards;

use App\Models\User;
use App\Services\Release\RefundService;

/** FR-UM-14 / D-57: a donor keeps the wallet that is owed a refund until it is claimed. */
class UnclaimedRefundWalletGuard
{
    public function __construct(private readonly RefundService $refunds) {}

    public function __invoke(User $user): ?string
    {
        return $this->refunds->openRefunds($user)->isNotEmpty()
            ? 'Claim your open refunds before changing your wallet; they can only be paid to this wallet.'
            : null;
    }
}
