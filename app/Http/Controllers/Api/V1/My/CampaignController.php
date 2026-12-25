<?php

namespace App\Http\Controllers\Api\V1\My;

use App\Enums\CampaignStatus;
use App\Enums\DocumentType;
use App\Http\Controllers\Controller;
use App\Http\Requests\Campaign\ExtensionRequestRequest;
use App\Http\Requests\Campaign\SaveCampaignRequest;
use App\Http\Requests\Campaign\UpdateLiveCampaignRequest;
use App\Http\Requests\Campaign\UploadCampaignDocumentRequest;
use App\Http\Resources\CampaignResource;
use App\Http\Resources\DocumentResource;
use App\Models\Campaign;
use App\Models\Document;
use App\Services\Campaign\CampaignService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** Fundraiser's own campaigns (FR-CC-01 to FR-CC-09, FR-CC-15, FR-CC-17). */
class CampaignController extends Controller
{
    public function __construct(private readonly CampaignService $campaigns) {}

    public function index(Request $request): JsonResponse
    {
        $organization = $request->user()->organization()->first();

        $page = $organization
            ? $organization->campaigns()->with(['documents', 'organization.documents'])->latest()->paginate(20)
            : Campaign::query()->whereRaw('false')->paginate(20);

        return ApiResponse::paginated($page, CampaignResource::class);
    }

    public function store(SaveCampaignRequest $request): JsonResponse
    {
        $organization = $request->user()->organization()->first();
        abort_if(! $organization, 422, 'Submit your organisation for verification first.');

        $campaign = $this->campaigns->createDraft($organization, $request->validated());

        return ApiResponse::success(new CampaignResource($campaign), 'Draft saved.', 201);
    }

    public function show(Campaign $campaign): JsonResponse
    {
        $this->authorize('manage', $campaign);

        return ApiResponse::success(new CampaignResource(
            $campaign->load(['organization.documents', 'stages', 'items', 'documents', 'extensionRequest'])
        ));
    }

    /** Draft/rejected: full edit. Live: title/description only, logged. */
    public function update(Request $request, Campaign $campaign): JsonResponse
    {
        $this->authorize('manage', $campaign);

        if (in_array($campaign->status, [CampaignStatus::Draft, CampaignStatus::Rejected], true)) {
            $data = app(SaveCampaignRequest::class)->validated();
            $campaign = $this->campaigns->updateDraft($campaign, $data);

            return ApiResponse::success(new CampaignResource($campaign), 'Draft updated.');
        }

        $this->authorize('editLive', $campaign);
        $data = app(UpdateLiveCampaignRequest::class)->validated();

        return ApiResponse::success(new CampaignResource($this->campaigns->editLive($campaign, $request->user(), $data)), 'Campaign updated.');
    }

    public function destroy(Campaign $campaign): JsonResponse
    {
        $this->authorize('delete', $campaign);
        $campaign->forceDelete();

        return ApiResponse::success(null, 'Draft deleted.');
    }

    public function uploadDocument(UploadCampaignDocumentRequest $request, Campaign $campaign): JsonResponse
    {
        $this->authorize('uploadDocument', $campaign);

        $document = $this->campaigns->addDocument(
            $campaign, $request->user(), DocumentType::from($request->validated('type')), $request->file('file'),
        );

        return ApiResponse::success(new DocumentResource($document), 'File uploaded.', 201);
    }

    /** DELETE /my/campaigns/{campaign}/documents/{document} — draft or rejected only (Q105). */
    public function deleteDocument(Campaign $campaign, Document $document): JsonResponse
    {
        $this->authorize('editPlan', $campaign);
        $this->campaigns->removeDocument($campaign, $document);

        return ApiResponse::success(null, 'File removed.');
    }

    public function submit(Request $request, Campaign $campaign): JsonResponse
    {
        $this->authorize('editPlan', $campaign);

        return ApiResponse::success(new CampaignResource($this->campaigns->submit($campaign, $request->user())), 'Submitted for review.');
    }

    public function requestExtension(ExtensionRequestRequest $request, Campaign $campaign): JsonResponse
    {
        $this->authorize('manage', $campaign);
        $this->campaigns->requestExtension($campaign, $request->validated('reason'), (int) $request->validated('days'));

        return ApiResponse::success(null, 'Extension requested. The admin will review it.', 201);
    }
}
