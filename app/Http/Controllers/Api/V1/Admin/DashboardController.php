<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Enums\CampaignStatus;
use App\Http\Controllers\Controller;
use App\Models\Campaign;
use App\Models\CampaignStage;
use App\Models\RefundClaim;
use App\Services\Release\FundReleaseService;
use App\Services\Release\PendingActionsService;
use App\Support\ApiResponse;
use App\Support\Wei;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/** FR-FR-12, D-54, Q55 (stat cards only). */
class DashboardController extends Controller
{
    public function __construct(private readonly PendingActionsService $pending, private readonly FundReleaseService $release) {}

    /** GET /admin/pending-actions?type= */
    public function pending(Request $request): JsonResponse
    {
        $type = $request->validate(['type' => ['nullable', Rule::in(PendingActionsService::TYPES)]])['type'] ?? null;

        return ApiResponse::success($this->pending->all($type), meta: ['counts' => $this->pending->counts()]);
    }

    /** GET /admin/dashboard */
    public function stats(): JsonResponse
    {
        $sum = fn ($query, string $column) => (string) ($query->sum($column) ?: '0');
        $raised = $sum(Campaign::query(), 'raised_wei');
        $released = $sum(Campaign::query(), 'released_wei');
        $refunded = $sum(RefundClaim::query(), 'amount_wei');
        $held = Wei::sub(Wei::sub($raised, $released), $refunded);

        return ApiResponse::success([
            'pending' => $this->pending->counts(),
            'held_in_contract_eth' => Wei::toEth($held),
            'released_total_eth' => Wei::toEth($released),
            'released_this_week_eth' => Wei::toEth($sum(CampaignStage::where('released_at', '>=', now()->subWeek()), 'amount_wei')),
            'campaigns' => collect(CampaignStatus::cases())->mapWithKeys(fn ($s) => [$s->value => Campaign::where('status', $s)->count()]),
            'contract_paused' => $this->release->isPaused(),
        ]);
    }
}
