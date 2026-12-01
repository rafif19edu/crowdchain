<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Campaign\TxHashRequest;
use App\Http\Resources\DonationResource;
use App\Models\Campaign;
use App\Models\Donation;
use App\Services\Campaign\DonationService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** FR-CC-12, FR-CC-13, FR-CC-16 */
class DonationController extends Controller
{
    /** POST /campaigns/{campaign}/donations/confirm */
    public function confirm(TxHashRequest $request, Campaign $campaign, DonationService $donations): JsonResponse
    {
        if (! $request->user()->wallet_address) {
            return ApiResponse::error('Link your wallet before donating.', 422);
        }

        $donation = $donations->confirm($request->user(), $campaign, $request->txHash(), $request->boolean('is_anonymous'));

        return ApiResponse::success(DonationResource::mine($donation->load('campaign')), 'Donation confirmed. Thank you!', 201);
    }

    /** GET /my/donations */
    public function mine(Request $request): JsonResponse
    {
        $page = $request->user()->hasMany(Donation::class, 'donor_id')
            ->with(['campaign', 'donor'])
            ->latest('confirmed_at')
            ->paginate(20);

        $page->setCollection($page->getCollection()->map(fn ($d) => DonationResource::mine($d)));

        return ApiResponse::success(
            data: collect($page->items())->map->resolve($request)->all(),
            meta: ['current_page' => $page->currentPage(), 'per_page' => $page->perPage(), 'total' => $page->total(), 'last_page' => $page->lastPage()],
        );
    }
}
