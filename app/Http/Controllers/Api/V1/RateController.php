<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Services\Rates\EthMyrRateService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use RuntimeException;

/** GET /rates/eth-myr (FR-CC-18) */
class RateController extends Controller
{
    public function __invoke(EthMyrRateService $rates): JsonResponse
    {
        try {
            $rate = $rates->current();
        } catch (RuntimeException $e) {
            return ApiResponse::error($e->getMessage(), 503);
        }

        return ApiResponse::success([
            'myr_per_eth' => $rate['myr_per_eth'],
            'fetched_at' => $rate['fetched_at']->toIso8601String(),
            'source' => $rate['source'],
            'is_stale' => $rate['is_stale'],
        ]);
    }
}
