<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Enums\ProofStatus;
use App\Http\Controllers\Controller;
use App\Http\Requests\Campaign\ReasonOnlyRequest;
use App\Http\Requests\Campaign\TxHashRequest;
use App\Http\Resources\ProofResource;
use App\Models\Proof;
use App\Services\Progress\ProofService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/** FR-PP-04 */
class ProofController extends Controller
{
    public function __construct(private readonly ProofService $proofs) {}

    /** GET /admin/proofs?status=pending — oldest first. */
    public function index(Request $request): JsonResponse
    {
        $f = $request->validate(['status' => ['nullable', Rule::enum(ProofStatus::class)]]);

        $page = Proof::query()
            ->with(['stage.campaign', 'documents'])
            ->when($f['status'] ?? null, fn ($q, $s) => $q->where('status', $s))
            ->oldest()
            ->paginate(20);

        return ApiResponse::paginated($page, ProofResource::class);
    }

    public function show(Proof $proof): JsonResponse
    {
        return ApiResponse::success(new ProofResource($proof->load(['stage.campaign', 'documents'])));
    }

    public function reject(ReasonOnlyRequest $request, Proof $proof): JsonResponse
    {
        $proof = $this->proofs->reject($request->user(), $proof, $request->validated('reason'));

        return ApiResponse::success(new ProofResource($proof->load(['stage', 'documents'])), 'Proof rejected.');
    }

    /** GET /admin/proofs/{proof}/chain-params — arguments for recordProof(). */
    public function params(Proof $proof): JsonResponse
    {
        return ApiResponse::success($this->proofs->recordParams($proof));
    }

    public function confirm(TxHashRequest $request, Proof $proof): JsonResponse
    {
        $proof = $this->proofs->confirmRecord($request->user(), $proof, $request->txHash());

        return ApiResponse::success(new ProofResource($proof->load(['stage', 'documents'])), 'Proof approved and recorded on-chain.');
    }
}
