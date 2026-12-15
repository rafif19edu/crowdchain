<?php

namespace App\Services\Release;

use App\Enums\CampaignStatus;
use App\Enums\CampaignType;
use App\Enums\ExtensionStatus;
use App\Enums\OrganizationStatus;
use App\Enums\ProofStatus;
use App\Enums\StageStatus;
use App\Models\Campaign;
use App\Models\CampaignStage;
use App\Models\ExtensionRequest;
use App\Models\Organization;
use App\Models\Proof;
use App\Support\Wei;
use Illuminate\Support\Collection;

/**
 * The admin's single to-do list, oldest/most urgent first (FR-FR-12, D-54).
 * Computed from the database on every request, so it is always current (Q80).
 */
class PendingActionsService
{
    public const TYPES = ['proof_overdue', 'settle', 'weekly_due', 'release_request', 'proof', 'campaign', 'organization', 'extension'];

    public function __construct(private readonly FundReleaseService $release) {}

    /** @return Collection<int, array<string, mixed>> */
    public function all(?string $type = null): Collection
    {
        $items = collect()
            ->merge($this->overdueProofs())
            ->merge($this->settle())
            ->merge($this->weeklyDue())
            ->merge($this->releaseRequests())
            ->merge($this->proofs())
            ->merge($this->campaigns())
            ->merge($this->organizations())
            ->merge($this->extensions());

        return $items
            ->when($type, fn ($c) => $c->where('type', $type))
            ->sortBy([['urgent', 'desc'], ['due_at', 'asc']])
            ->values();
    }

    /** @return array<string, int> */
    public function counts(): array
    {
        $all = $this->all();

        return ['total' => $all->count(), 'urgent' => $all->where('urgent', true)->count()]
            + collect(self::TYPES)->mapWithKeys(fn ($t) => [$t => $all->where('type', $t)->count()])->all();
    }

    private function item(string $type, $dueAt, string $title, string $detail, array $ids, bool $urgent = false, ?string $action = null): array
    {
        return ['type' => $type, 'due_at' => $dueAt?->toIso8601String(), 'title' => $title, 'detail' => $detail, 'urgent' => $urgent, 'action' => $action] + $ids;
    }

    private function overdueProofs(): Collection
    {
        return CampaignStage::query()
            ->where('status', StageStatus::Released)->whereNull('proof_recorded_at')->where('proof_due_at', '<', now())
            ->whereHas('campaign', fn ($q) => $q->whereIn('status', [CampaignStatus::Active, CampaignStatus::Funded, CampaignStatus::UnderReview]))
            ->with('campaign.organization')->get()
            ->map(fn ($s) => $this->item('proof_overdue', $s->proof_due_at, "{$s->campaign->title} · {$s->title}",
                $s->campaign->organization->name.' · released '.$s->released_at?->diffForHumans().' with no approved proof',
                ['campaign_id' => $s->campaign->ulid, 'stage' => $s->sequence], urgent: true, action: 'review_case'));
    }

    /** Q84: ended projects not yet finalised on-chain. */
    private function settle(): Collection
    {
        return Campaign::query()
            ->where('type', CampaignType::Project)->where('status', CampaignStatus::Active)->where('deadline_at', '<', now())
            ->with('organization')->get()
            ->map(fn ($c) => $this->item('settle', $c->deadline_at, "Settle ended campaign: {$c->title}",
                $c->organization->name.' · raised '.Wei::toRm((string) $c->raised_wei, $c->rate_myr_per_eth === null ? null : (string) $c->rate_myr_per_eth).' of '.Wei::toRm((string) $c->goal_wei, $c->rate_myr_per_eth === null ? null : (string) $c->rate_myr_per_eth),
                ['campaign_id' => $c->ulid], urgent: true, action: 'finalize'));
    }

    /** Q80: weekly stages whose day has come, one per campaign (the next in order). */
    private function weeklyDue(): Collection
    {
        return Campaign::query()
            ->where('type', CampaignType::Weekly)->where('status', CampaignStatus::Active)
            ->with(['organization.user', 'stages'])->get()
            ->map(function (Campaign $c) {
                $stage = $c->stages->first(fn ($s) => $s->status === StageStatus::Pending);
                if (! $stage || ! $stage->release_at?->isPast()) {
                    return null;
                }

                $params = $this->release->stageParams($c, $stage);

                return $this->item('weekly_due', $stage->release_at, "{$c->title} · {$stage->title} · ".Wei::rm((string) $stage->amount_myr),
                    $c->organization->name.' · escrow '.Wei::toRm($params['escrow_wei'], $c->rate_myr_per_eth === null ? null : (string) $c->rate_myr_per_eth),
                    ['campaign_id' => $c->ulid, 'stage' => $stage->sequence], urgent: true,
                    action: $params['action'] ?? 'waiting_for_proof');
            })->filter()->values();
    }

    private function releaseRequests(): Collection
    {
        return CampaignStage::query()->where('status', StageStatus::ReleaseRequested)
            ->with('campaign.organization')->get()
            ->map(fn ($s) => $this->item('release_request', $s->release_requested_at,
                "{$s->campaign->title} · {$s->title} · RM {$s->amount_myr}", $s->campaign->organization->name,
                ['campaign_id' => $s->campaign->ulid, 'stage' => $s->sequence], action: 'release'));
    }

    private function proofs(): Collection
    {
        return Proof::query()->where('status', ProofStatus::Pending)->with('stage.campaign.organization')->get()
            ->map(fn ($p) => $this->item('proof', $p->created_at, "Proof · {$p->stage->campaign->title} · {$p->stage->title}",
                $p->stage->campaign->organization->name.' · spent RM '.$p->amount_spent_myr.' of RM '.$p->stage->amount_myr,
                ['proof_id' => $p->ulid, 'campaign_id' => $p->stage->campaign->ulid], action: 'review_proof'));
    }

    private function campaigns(): Collection
    {
        return Campaign::query()->where('status', CampaignStatus::PendingReview)->with('organization')->get()
            ->map(fn ($c) => $this->item('campaign', $c->submitted_at, $c->title,
                $c->organization->name.' · '.ucfirst($c->type->value).' · RM '.$c->goal_myr,
                ['campaign_id' => $c->ulid], action: 'review_campaign'));
    }

    private function organizations(): Collection
    {
        return Organization::query()->where('status', OrganizationStatus::Pending)->get()
            ->map(fn ($o) => $this->item('organization', $o->submitted_at, $o->name,
                strtoupper($o->registration_authority->value).' · '.str_replace('_', ' ', $o->institution_category->value).($o->bank_holder_matches ? '' : ' · bank name does not match'),
                ['organization_id' => $o->ulid], action: 'verify'));
    }

    private function extensions(): Collection
    {
        return ExtensionRequest::query()->where('status', ExtensionStatus::Pending)->with('campaign.organization')->get()
            ->map(fn ($e) => $this->item('extension', $e->created_at, "Extension · {$e->campaign->title}",
                $e->campaign->organization->name.' · deadline '.$e->campaign->deadline_at?->toDateString(),
                ['campaign_id' => $e->campaign->ulid], action: 'review_extension'));
    }
}
