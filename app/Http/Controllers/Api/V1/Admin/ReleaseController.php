<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Enums\CancelCategory;
use App\Http\Controllers\Controller;
use App\Http\Requests\Campaign\CancelCampaignRequest;
use App\Http\Requests\Campaign\TxHashRequest;
use App\Http\Resources\CampaignResource;
use App\Http\Resources\StageResource;
use App\Models\Campaign;
use App\Services\Release\FundReleaseService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;

/** FR-FR-03 to FR-FR-09 (admin side). */
class ReleaseController extends Controller
{
    public function __construct(private readonly FundReleaseService $release) {}

    /** GET /admin/campaigns/{c}/stages/{n}/chain-params — arguments + the contract's checks. */
    public function stageParams(Campaign $campaign, int $sequence): JsonResponse
    {
        return ApiResponse::success($this->release->stageParams($campaign, $this->stage($campaign, $sequence)));
    }

    public function confirmRelease(TxHashRequest $request, Campaign $campaign, int $sequence): JsonResponse
    {
        $stage = $this->release->confirmRelease($request->user(), $campaign, $this->stage($campaign, $sequence), $request->txHash());

        return ApiResponse::success(new StageResource($stage), "{$stage->title} released.");
    }

    public function confirmUnfunded(TxHashRequest $request, Campaign $campaign, int $sequence): JsonResponse
    {
        $stage = $this->release->confirmUnfunded($request->user(), $campaign, $this->stage($campaign, $sequence), $request->txHash());

        return ApiResponse::success(new StageResource($stage), "{$stage->title} marked unfunded.");
    }

    public function confirmFinalize(TxHashRequest $request, Campaign $campaign): JsonResponse
    {
        $campaign = $this->release->confirmFinalize($request->user(), $campaign, $request->txHash());

        return ApiResponse::success(new CampaignResource($campaign->load('stages')), 'Campaign settled.');
    }

    public function confirmCancel(CancelCampaignRequest $request, Campaign $campaign): JsonResponse
    {
        $campaign = $this->release->confirmCancel(
            $request->user(), $campaign, strtolower($request->validated('tx_hash')),
            CancelCategory::from($request->validated('category')), $request->validated('reason'),
        );

        return ApiResponse::success(new CampaignResource($campaign->load('stages')), 'Campaign cancelled. Donors can claim their refunds.');
    }

    public function confirmPause(TxHashRequest $request): JsonResponse
    {
        return ApiResponse::success(['paused' => $this->release->confirmPause($request->user(), $request->txHash())], 'Contract paused.');
    }

    public function confirmUnpause(TxHashRequest $request): JsonResponse
    {
        return ApiResponse::success(['paused' => $this->release->confirmUnpause($request->user(), $request->txHash())], 'Contract unpaused.');
    }

    private function stage(Campaign $campaign, int $sequence)
    {
        return $campaign->stages()->where('sequence', $sequence)->firstOrFail();
    }
}
