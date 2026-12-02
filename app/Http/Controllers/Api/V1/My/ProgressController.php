<?php

namespace App\Http\Controllers\Api\V1\My;

use App\Enums\CampaignStatus;
use App\Http\Controllers\Controller;
use App\Http\Requests\Progress\PostUpdateRequest;
use App\Http\Requests\Progress\SubmitProofRequest;
use App\Http\Resources\ProgressUpdateResource;
use App\Http\Resources\ProofResource;
use App\Models\Campaign;
use App\Models\Proof;
use App\Services\Progress\ProgressUpdateService;
use App\Services\Progress\ProofService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;

/** Fundraiser: proofs of spending and progress updates (FR-PP-01, FR-PP-02). */
class ProgressController extends Controller
{
    /** POST /my/campaigns/{campaign}/stages/{sequence}/proofs */
    public function submitProof(SubmitProofRequest $request, Campaign $campaign, int $sequence, ProofService $proofs): JsonResponse
    {
        $this->authorize('manage', $campaign);
        $stage = $campaign->stages()->where('sequence', $sequence)->firstOrFail();

        $proof = $proofs->submit(
            $stage,
            $request->user(),
            $request->safe()->only(['amount_spent_myr', 'description']),
            $request->file('invoice'),
            $request->file('transfer_slip'),
            $request->file('exchange_statement'),
        );

        return ApiResponse::success(new ProofResource($proof->load('stage')), 'Proof submitted for review.', 201);
    }

    /** GET /my/campaigns/{campaign}/proofs — including pending and rejected ones. */
    public function proofs(Campaign $campaign): JsonResponse
    {
        $this->authorize('manage', $campaign);

        $proofs = Proof::query()
            ->whereIn('campaign_stage_id', $campaign->stages()->select('id'))
            ->with(['stage', 'documents'])
            ->latest()
            ->get();

        return ApiResponse::success(ProofResource::collection($proofs));
    }

    /** POST /my/campaigns/{campaign}/updates */
    public function postUpdate(PostUpdateRequest $request, Campaign $campaign, ProgressUpdateService $updates): JsonResponse
    {
        $this->authorize('manage', $campaign);

        abort_unless(in_array($campaign->status, [
            CampaignStatus::Active, CampaignStatus::Funded, CampaignStatus::UnderReview, CampaignStatus::Completed,
        ], true), 422, 'Updates can only be posted once the campaign is live.');

        $update = $updates->post(
            $campaign,
            $request->user(),
            $request->validated('body'),
            $request->validated('stage_sequence'),
            $request->file('images', []),
        );

        return ApiResponse::success(new ProgressUpdateResource($update), 'Update posted.', 201);
    }
}
