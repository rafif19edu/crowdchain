<?php

namespace App\Http\Resources;

use App\Enums\DocumentType;
use App\Models\Campaign;
use App\Support\Wei;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Public campaign shape (docs/15 §3). Owner/admin-only fields are added with
 * `when`. Big numbers (wei) are always strings.
 *
 * @mixin Campaign
 */
class CampaignResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $user = $request->user('sanctum');
        $private = $user && ($user->isAdmin() || $this->isOwnedBy($user));
        $rate = $this->rate_myr_per_eth;
        $money = fn ($wei, $myr = null) => [
            'wei' => $wei !== null ? (string) $wei : null,
            'eth' => $wei !== null ? Wei::toEth((string) $wei) : null,
            'myr_approx' => $myr ?? ($wei !== null && $rate ? Wei::toMyr((string) $wei, (string) $rate) : null),
        ];

        return [
            'id' => $this->ulid,
            'onchain_id' => $this->status->isLive() ? $this->id : null,
            'type' => $this->type->value,
            'title' => $this->title,
            'slug' => $this->slug,
            'description' => $this->description,
            'category' => $this->category->value,
            'status' => $this->status->value,
            'organization' => new PublicOrganizationResource($this->whenLoaded('organization')),
            'goal' => $money($this->goal_wei, $this->goal_myr),
            'raised' => $money($this->raised_wei),
            'released' => $money($this->released_wei),
            'rate_myr_per_eth' => $rate,
            'deadline_at' => $this->deadline_at?->toIso8601String(),
            // The planned fundraising period, so a draft can be edited again (Q98).
            'duration_days' => $this->duration_days,
            'extension_used' => $this->extension_used,
            'extensions_count' => (int) $this->extensions_count,
            // Distinct donor wallets (the list endpoint preloads it with withCount).
            'donors_count' => (int) ($this->donors_count ?? $this->donations()->distinct()->count('wallet_address')),
            'weekly' => $this->type->value === 'weekly' ? [
                'amount_myr' => $this->weekly_amount_myr,
                'weeks' => $this->weeks_count,
                'release_weekday' => $this->release_weekday,
                'start_date' => $this->start_date?->toDateString(),
            ] : null,
            'trust' => $this->trust_score === null ? null : [
                'score' => $this->trust_score,
                'risk_level' => $this->risk_level?->value,
                'breakdown' => $this->trust_breakdown,
            ],
            'stages' => StageResource::collection($this->whenLoaded('stages')),
            'items' => $this->whenLoaded('items', fn () => $this->items->map->only(['name', 'quantity', 'unit', 'est_price_myr'])),
            'cover_image' => $this->whenLoaded('documents', fn () => ($cover = $this->documents->firstWhere('type', DocumentType::CoverImage)) ? new DocumentResource($cover) : null),
            'gallery' => $this->whenLoaded('documents', fn () => DocumentResource::collection($this->documents->where('type', DocumentType::GalleryImage)->values())),
            'docs_hash' => $this->docs_hash,
            'supporting_documents' => $this->when($private && $this->relationLoaded('documents'), fn () => DocumentResource::collection($this->documents->where('type', DocumentType::CampaignSupport)->values())),
            'rejection_reason' => $this->when($private, $this->rejection_reason),
            'extension_request' => $this->when($private && $this->relationLoaded('extensionRequest') && $this->extensionRequest, fn () => [
                'status' => $this->extensionRequest->status->value,
                'reason' => $this->extensionRequest->reason,
                'requested_days' => $this->extensionRequest->requested_days,
                // Unix time the admin signs as extendDeadline(id, newDeadline) while the request is pending.
                'proposed_deadline' => $this->extensionRequest->status->value === 'pending' && $this->deadline_at
                    ? $this->deadline_at->getTimestamp() + $this->extensionRequest->requested_days * 86400
                    : null,
                'rejection_reason' => $this->extensionRequest->rejection_reason,
            ]),
            'refund_pool' => $money($this->refund_pool_wei),
            'cancel_category' => $this->cancel_category?->value,
            'cancel_label' => $this->cancel_category?->label(),
            'proof_overdue' => $this->proof_overdue,
            'awaiting_settlement' => $this->type->value === 'project' && $this->status->value === 'active' && $this->deadline_at?->isPast(),
            'create_tx_hash' => $this->create_tx_hash,
            'approved_at' => $this->approved_at?->toIso8601String(),
            'submitted_at' => $this->when($private, $this->submitted_at?->toIso8601String()),
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
