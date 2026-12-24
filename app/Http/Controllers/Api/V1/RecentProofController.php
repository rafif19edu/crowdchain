<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\CampaignStatus;
use App\Enums\ProofStatus;
use App\Http\Controllers\Controller;
use App\Http\Resources\DocumentResource;
use App\Models\Proof;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * GET /proofs/recent — approved proofs of spending from listed campaigns, newest
 * first, for the landing page (supervisor review, D-123). Approved proof files
 * are public already (D-68), so nothing new is exposed.
 */
class RecentProofController extends Controller
{
    public function __invoke(Request $request): JsonResponse
    {
        $limit = (int) ($request->validate(['limit' => ['nullable', 'integer', 'min:1', 'max:12']])['limit'] ?? 6);

        $proofs = Proof::query()
            ->where('status', ProofStatus::Approved)
            ->whereHas('stage.campaign', fn ($q) => $q->whereIn('status', CampaignStatus::listed()))
            ->with(['stage.campaign.organization', 'documents'])
            ->latest('reviewed_at')
            ->limit($limit)
            ->get();

        return ApiResponse::success($proofs->map(function (Proof $p) {
            $campaign = $p->stage->campaign;
            $image = $p->documents->first(fn ($d) => str_starts_with((string) $d->mime, 'image/'));

            return [
                'id' => $p->ulid,
                'campaign' => ['id' => $campaign->ulid, 'title' => $campaign->title, 'slug' => $campaign->slug],
                'organization' => ['id' => $campaign->organization->ulid, 'name' => $campaign->organization->name],
                'stage' => ['sequence' => $p->stage->sequence, 'title' => $p->stage->title],
                'amount_spent_myr' => (string) $p->amount_spent_myr,
                'thumbnail' => $image ? new DocumentResource($image) : null,
                'record_tx_hash' => $p->record_tx_hash,
                'reviewed_at' => $p->reviewed_at?->toIso8601String(),
            ];
        })->values());
    }
}
