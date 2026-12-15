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
use Brick\Math\BigDecimal;
use Brick\Math\RoundingMode;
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
        $releasedThisWeek = CampaignStage::query()->whereNotNull('released_at')->where('released_at', '>=', now()->subWeek());

        // RM totals for the admin cards: each campaign's money at its own approval rate,
        // and released stages at their planned RM amount.
        $refundedByCampaign = RefundClaim::query()->selectRaw('campaign_id, sum(amount_wei) as total')->groupBy('campaign_id')->pluck('total', 'campaign_id');
        $heldMyr = Campaign::query()->whereNotNull('rate_myr_per_eth')->get(['id', 'raised_wei', 'released_wei', 'rate_myr_per_eth'])
            ->reduce(function (BigDecimal $sum, Campaign $c) use ($refundedByCampaign) {
                $left = Wei::sub(Wei::sub((string) $c->raised_wei, (string) $c->released_wei), (string) ($refundedByCampaign[$c->id] ?? '0'));

                return Wei::compare($left, '0') > 0 ? $sum->plus(Wei::toMyr($left, (string) $c->rate_myr_per_eth)) : $sum;
            }, BigDecimal::zero());

        return ApiResponse::success([
            'pending' => $this->pending->counts(),
            'held_in_contract_eth' => Wei::toEth($held),
            'released_total_eth' => Wei::toEth($released),
            'released_this_week_eth' => Wei::toEth($sum(CampaignStage::where('released_at', '>=', now()->subWeek()), 'amount_wei')),
            'held_in_contract_myr' => (string) $heldMyr->toScale(2),
            'released_total_myr' => (string) BigDecimal::of((string) (CampaignStage::query()->whereNotNull('released_at')->sum('amount_myr') ?: '0'))->toScale(2, RoundingMode::HalfUp),
            'released_this_week_myr' => (string) BigDecimal::of((string) ($releasedThisWeek->sum('amount_myr') ?: '0'))->toScale(2, RoundingMode::HalfUp),
            'campaigns' => collect(CampaignStatus::cases())->mapWithKeys(fn ($s) => [$s->value => Campaign::where('status', $s)->count()]),
            'contract_paused' => $this->release->isPaused(),
        ]);
    }
}
