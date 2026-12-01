<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Enums\CampaignStatus;
use App\Http\Controllers\Controller;
use App\Http\Requests\Campaign\ReasonOnlyRequest;
use App\Http\Requests\Campaign\TxHashRequest;
use App\Http\Resources\CampaignResource;
use App\Models\Campaign;
use App\Services\Campaign\CampaignService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/** FR-CC-06, FR-CC-07, FR-CC-15, D-16 */
class CampaignController extends Controller
{
    public function __construct(private readonly CampaignService $campaigns) {}

    public function index(Request $request): JsonResponse
    {
        $f = $request->validate([
            'status' => ['nullable', Rule::enum(CampaignStatus::class)],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:50'],
        ]);

        $page = Campaign::query()
            ->with(['organization.documents', 'documents'])
            ->when($f['status'] ?? null, fn ($q, $s) => $q->where('status', $s))
            ->orderBy('submitted_at')
            ->paginate($f['per_page'] ?? 20);

        return ApiResponse::paginated($page, CampaignResource::class);
    }

    public function show(Campaign $campaign): JsonResponse
    {
        return ApiResponse::success(new CampaignResource(
            $campaign->load(['organization.documents', 'organization.user', 'stages', 'items', 'documents', 'extensionRequest'])
        ));
    }

    public function reject(ReasonOnlyRequest $request, Campaign $campaign): JsonResponse
    {
        return ApiResponse::success(new CampaignResource($this->campaigns->reject($request->user(), $campaign, $request->validated('reason'))), 'Campaign rejected.');
    }

    /** GET …/chain-params/create — exact createCampaign() arguments for MetaMask. */
    public function creationParams(Campaign $campaign): JsonResponse
    {
        return ApiResponse::success($this->campaigns->prepareCreation($campaign));
    }

    public function confirmCreation(TxHashRequest $request, Campaign $campaign): JsonResponse
    {
        $campaign = $this->campaigns->confirmCreation($request->user(), $campaign, $request->txHash());

        return ApiResponse::success(new CampaignResource($campaign->load(['stages', 'organization.documents'])), 'Campaign is live.');
    }

    public function rejectExtension(ReasonOnlyRequest $request, Campaign $campaign): JsonResponse
    {
        $this->campaigns->rejectExtension($request->user(), $campaign, $request->validated('reason'));

        return ApiResponse::success(null, 'Extension rejected.');
    }

    public function confirmExtension(TxHashRequest $request, Campaign $campaign): JsonResponse
    {
        $campaign = $this->campaigns->confirmExtension($request->user(), $campaign, $request->txHash());

        return ApiResponse::success(new CampaignResource($campaign), 'Deadline extended.');
    }

    public function restore(Request $request, Campaign $campaign): JsonResponse
    {
        return ApiResponse::success(new CampaignResource($this->campaigns->restore($request->user(), $campaign)), 'Campaign restored.');
    }
}
