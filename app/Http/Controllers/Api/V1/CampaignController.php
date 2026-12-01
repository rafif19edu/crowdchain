<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\CampaignCategory;
use App\Enums\CampaignStatus;
use App\Enums\CampaignType;
use App\Enums\InstitutionCategory;
use App\Enums\RiskLevel;
use App\Http\Controllers\Controller;
use App\Http\Resources\CampaignResource;
use App\Http\Resources\DonationResource;
use App\Models\Campaign;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;

/** Public browsing (FR-CC-10, FR-CC-11). */
class CampaignController extends Controller
{
    /** GET /campaigns?q=&filter[...]=&sort= */
    public function index(Request $request): JsonResponse
    {
        $f = $request->validate([
            'q' => ['nullable', 'string', 'max:100'],
            'filter.category' => ['nullable', Rule::enum(CampaignCategory::class)],
            'filter.institution' => ['nullable', Rule::enum(InstitutionCategory::class)],
            'filter.risk' => ['nullable', Rule::enum(RiskLevel::class)],
            'filter.status' => ['nullable', Rule::in(array_map(fn ($s) => $s->value, CampaignStatus::listed()))],
            'filter.type' => ['nullable', Rule::enum(CampaignType::class)],
            'sort' => ['nullable', Rule::in(['newest', 'most_funded', 'ending_soon'])],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:50'],
        ]);

        $page = Campaign::query()
            ->with(['organization.documents', 'documents'])
            ->whereIn('status', ($s = data_get($f, 'filter.status')) ? [$s] : CampaignStatus::listed())
            ->when($f['q'] ?? null, fn ($q, $term) => $q->where(fn ($w) => $w
                ->where('title', 'ilike', "%{$term}%")
                ->orWhereHas('organization', fn ($o) => $o->where('name', 'ilike', "%{$term}%"))))
            ->when(data_get($f, 'filter.category'), fn ($q, $v) => $q->where('category', $v))
            ->when(data_get($f, 'filter.type'), fn ($q, $v) => $q->where('type', $v))
            ->when(data_get($f, 'filter.risk'), fn ($q, $v) => $q->where('risk_level', $v))
            ->when(data_get($f, 'filter.institution'), fn ($q, $v) => $q->whereHas('organization', fn ($o) => $o->where('institution_category', $v)))
            ->when(($f['sort'] ?? 'newest') === 'newest', fn ($q) => $q->orderByDesc('approved_at'))
            ->when(($f['sort'] ?? null) === 'most_funded', fn ($q) => $q->orderByDesc('raised_wei'))
            ->when(($f['sort'] ?? null) === 'ending_soon', fn ($q) => $q->where('status', CampaignStatus::Active)->orderBy('deadline_at'))
            ->orderByDesc('id')
            ->paginate($f['per_page'] ?? 12);

        return ApiResponse::paginated($page, CampaignResource::class);
    }

    /** GET /campaigns/{campaign} */
    public function show(Request $request, Campaign $campaign): JsonResponse
    {
        abort_unless(Gate::forUser($request->user('sanctum'))->allows('view', $campaign), 404);

        return ApiResponse::success(new CampaignResource(
            $campaign->load(['organization.documents', 'stages', 'items', 'documents', 'extensionRequest'])
        ));
    }

    /** GET /campaigns/{campaign}/donations — public feed. */
    public function donations(Request $request, Campaign $campaign): JsonResponse
    {
        abort_unless(Gate::forUser($request->user('sanctum'))->allows('view', $campaign), 404);

        $page = $campaign->donations()->with('donor')->latest('confirmed_at')->paginate(20);

        return ApiResponse::paginated($page, DonationResource::class);
    }
}
