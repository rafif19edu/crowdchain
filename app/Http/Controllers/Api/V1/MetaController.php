<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\CampaignCategory;
use App\Enums\InstitutionCategory;
use App\Http\Controllers\Controller;
use App\Services\Release\FundReleaseService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;

/** GET /meta/options — enums and limits for frontend forms. */
class MetaController extends Controller
{
    public function __invoke(): JsonResponse
    {
        return ApiResponse::success([
            'campaign_categories' => array_column(CampaignCategory::cases(), 'value'),
            'institution_categories' => array_column(InstitutionCategory::cases(), 'value'),
            'states' => config('crowdchain.states'),
            'limits' => config('crowdchain.limits'),
            'uploads' => config('crowdchain.uploads'),
            'chain' => [
                'chain_id' => config('crowdchain.chain.chain_id'),
                'contract_address' => config('crowdchain.chain.contract_address'),
                'admin_wallet' => config('crowdchain.chain.admin_wallet'),
                'explorer_url' => config('crowdchain.chain.explorer_url'),
                'paused' => app(FundReleaseService::class)->isPaused(),
            ],
        ]);
    }
}
