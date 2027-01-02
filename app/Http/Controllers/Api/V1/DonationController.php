<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\CampaignStatus;
use App\Http\Controllers\Controller;
use App\Http\Requests\Campaign\TxHashRequest;
use App\Http\Resources\CampaignResource;
use App\Http\Resources\DonationResource;
use App\Models\Campaign;
use App\Models\Donation;
use App\Services\Campaign\DonationService;
use App\Support\ApiResponse;
use App\Support\Wei;
use Brick\Math\BigDecimal;
use Brick\Math\RoundingMode;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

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

    /**
     * GET /my/donations/summary — the donor Overview page: totals in ringgit, the campaigns this donor
     * backed (newest donation first, with progress) and the latest donations. Read only.
     */
    public function summary(Request $request): JsonResponse
    {
        $user = $request->user();
        $mine = Donation::query()->where('donor_id', $user->id);

        $perCampaign = (clone $mine)
            ->selectRaw('campaign_id, sum(amount_myr) as my_total_myr, max(confirmed_at) as last_at')
            ->groupBy('campaign_id')
            ->orderByDesc('last_at')
            ->get()
            ->keyBy('campaign_id');

        $campaigns = Campaign::query()
            ->whereIn('id', $perCampaign->keys())
            ->with(['stages', 'documents'])
            ->withCount(['donations as donors_count' => fn ($q) => $q->select(DB::raw('count(distinct wallet_address)'))])
            ->get()
            ->sortBy(fn (Campaign $c) => $perCampaign->keys()->search($c->id))
            ->values();

        $released = $campaigns->reduce(
            fn (string $sum, Campaign $c) => $c->rate_myr_per_eth ? (string) BigDecimal::of($sum)->plus(Wei::toMyr((string) $c->released_wei, (string) $c->rate_myr_per_eth)) : $sum,
            '0',
        );

        $recent = (clone $mine)->with(['campaign', 'donor'])->latest('confirmed_at')->limit(5)->get();

        return ApiResponse::success([
            'total_myr' => (string) BigDecimal::of((string) ((clone $mine)->sum('amount_myr') ?: '0'))->toScale(2, RoundingMode::HalfUp),
            'donations_count' => (clone $mine)->count(),
            'campaigns_count' => $campaigns->count(),
            'completed_count' => $campaigns->where('status', CampaignStatus::Completed)->count(),
            'released_myr' => (string) BigDecimal::of($released)->toScale(2, RoundingMode::HalfUp),
            'campaigns' => $campaigns->take(10)->map(fn (Campaign $c) => [
                ...(new CampaignResource($c))->resolve($request),
                'my_total_myr' => (string) BigDecimal::of((string) $perCampaign[$c->id]->my_total_myr)->toScale(2, RoundingMode::HalfUp),
            ])->all(),
            'recent' => $recent->map(fn ($d) => DonationResource::mine($d)->resolve($request))->all(),
        ]);
    }

    /** GET /my/donations/{ulid} — the donor's own receipt (supervisor review, D-122). */
    public function receipt(Request $request, string $donation): JsonResponse
    {
        $d = Donation::query()->where('ulid', $donation)->where('donor_id', $request->user()->id)
            ->with(['campaign.organization', 'donor'])->first();
        abort_unless($d, 404);

        $org = $d->campaign->organization;

        return ApiResponse::success([
            'id' => $d->ulid,
            'donor_name' => $d->donor->name,
            'donor_email' => $d->donor->email,
            'wallet_address' => $d->wallet_address,
            'amount_myr' => (string) $d->amount_myr,
            'rate_myr_per_eth' => (string) $d->rate_myr_per_eth,
            'campaign' => ['id' => $d->campaign->ulid, 'title' => $d->campaign->title, 'slug' => $d->campaign->slug],
            'organization' => [
                'name' => $org->name,
                'registration_authority' => $org->registration_authority->value,
                'main_state' => $org->main_state,
                'registration_no' => $org->registration_no,
            ],
            'tx_hash' => $d->tx_hash,
            'block_number' => $d->block_number,
            'confirmed_at' => $d->confirmed_at->toIso8601String(),
            'explorer_url' => config('crowdchain.chain.explorer_url'),
        ]);
    }
}
