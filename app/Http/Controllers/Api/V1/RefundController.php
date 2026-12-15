<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Campaign\TxHashRequest;
use App\Models\Campaign;
use App\Services\Chain\ChainReader;
use App\Services\Release\RefundService;
use App\Support\ApiResponse;
use App\Support\Wei;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Throwable;

/** FR-FR-08 (donor side). */
class RefundController extends Controller
{
    public function __construct(private readonly RefundService $refunds) {}

    /** GET /my/refunds — campaigns where this donor can claim money back. */
    public function index(Request $request): JsonResponse
    {
        return ApiResponse::success($this->refunds->openRefunds($request->user())->map(fn ($r) => [
            'campaign' => ['id' => $r['campaign']->ulid, 'onchain_id' => $r['campaign']->id, 'title' => $r['campaign']->title, 'status' => $r['campaign']->status->value, 'cancel_category' => $r['campaign']->cancel_category?->value, 'rate_myr_per_eth' => $r['campaign']->rate_myr_per_eth],
            'refundable_wei' => $r['refundable_wei'],
            'refundable_eth' => Wei::toEth($r['refundable_wei']),
        ]));
    }

    /** GET /campaigns/{campaign}/refundable — exact amount read from the contract right now. */
    public function onChain(Request $request, Campaign $campaign, ChainReader $reader): JsonResponse
    {
        $wallet = $request->user()->wallet_address;
        abort_unless($wallet, 422, 'Link your wallet first.');

        try {
            $wei = $reader->refundableOf($campaign->id, $wallet);
        } catch (Throwable) {
            $wei = $this->refunds->refundable($campaign, $wallet);
        }

        return ApiResponse::success(['refundable_wei' => $wei, 'refundable_eth' => Wei::toEth($wei)]);
    }

    /** POST /campaigns/{campaign}/refunds/confirm */
    public function confirm(TxHashRequest $request, Campaign $campaign): JsonResponse
    {
        $claim = $this->refunds->confirm($request->user(), $campaign, $request->txHash());

        return ApiResponse::success([
            'amount_wei' => (string) $claim->amount_wei,
            'amount_eth' => Wei::toEth((string) $claim->amount_wei),
            'tx_hash' => $claim->tx_hash,
        ], 'Refund received.', 201);
    }
}
