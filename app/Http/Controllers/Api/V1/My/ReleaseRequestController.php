<?php

namespace App\Http\Controllers\Api\V1\My;

use App\Http\Controllers\Controller;
use App\Http\Resources\StageResource;
use App\Models\Campaign;
use App\Services\Release\FundReleaseService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;

class ReleaseRequestController extends Controller
{
    /** POST /my/campaigns/{campaign}/stages/{sequence}/release-request (Q81) */
    public function __invoke(Campaign $campaign, int $sequence, FundReleaseService $release): JsonResponse
    {
        $this->authorize('manage', $campaign);
        $stage = $release->requestRelease($campaign, $campaign->stages()->where('sequence', $sequence)->firstOrFail());

        return ApiResponse::success(new StageResource($stage), 'Release requested. The admin will review it.');
    }
}
