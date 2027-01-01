<?php

namespace App\Services\Reports;

use App\Enums\CampaignStatus;
use App\Enums\OrganizationStatus;
use App\Enums\ProofStatus;
use App\Models\Campaign;
use App\Models\CampaignStage;
use App\Models\Organization;
use Brick\Math\BigDecimal;
use Brick\Math\RoundingMode;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * The admin report for a period (FR-RP-01, D-128). Money is in RM at each
 * campaign's own approval rate, the same way as the admin dashboard, so
 * collected − released − refunded always equals the amount held. Days and
 * months are Malaysian ones. Statuses are the current ones.
 */
class PlatformReport
{
    /** UTC start (inclusive) and end (exclusive) of the period. */
    private Carbon $start;

    private Carbon $end;

    /** @return array<string, mixed> */
    public function build(Carbon $from, Carbon $to): array
    {
        $this->start = $from->copy()->startOfDay()->utc();
        $this->end = $to->copy()->addDay()->startOfDay()->utc();

        $money = ['collected' => $this->donations(), 'released' => $this->releases(), 'refunded' => $this->refunds()];
        $campaigns = Campaign::query()->with('organization')->whereNotNull('approved_at')->where('approved_at', '<', $this->end)->get();

        return [
            'period' => ['from' => $from->toDateString(), 'to' => $to->toDateString()],
            'generated_at' => now()->toIso8601String(),
            'totals' => $this->totals($money),
            'months' => $this->months($money, $from, $to),
            'campaigns' => $this->campaigns($campaigns, $money),
            'statuses' => $this->statuses(),
            'categories' => $this->categories($campaigns, $money),
            'organizations' => $this->organizations($campaigns, $money),
            'proofs' => $this->proofs(),
        ];
    }

    private function donations(): Collection
    {
        return $this->cells(
            DB::table('donations as m')->join('campaigns as c', 'c.id', '=', 'm.campaign_id'),
            'm.confirmed_at', 'round(m.amount_wei * c.rate_myr_per_eth / 1e18, 2)', 'm.campaign_id',
        );
    }

    private function releases(): Collection
    {
        return $this->cells(DB::table('campaign_stages as m'), 'm.released_at', 'm.amount_myr', 'm.campaign_id');
    }

    private function refunds(): Collection
    {
        return $this->cells(
            DB::table('refund_claims as m')->join('campaigns as c', 'c.id', '=', 'm.campaign_id'),
            'm.claimed_at', 'round(m.amount_wei * c.rate_myr_per_eth / 1e18, 2)', 'm.campaign_id',
        );
    }

    /** Everything up to the end of the period, summed by campaign and month; in_period marks what falls inside it. */
    private function cells($query, string $time, string $amount, string $campaign): Collection
    {
        return $query
            ->whereNotNull($time)->where($time, '<', $this->end)
            ->selectRaw("{$campaign} as campaign_id, to_char({$time} at time zone 'UTC' at time zone ?, 'YYYY-MM') as month, {$time} >= ? as in_period, sum({$amount}) as total, count(*) as entries", [
                config('crowdchain.timezone'), $this->start,
            ])
            ->groupByRaw('1, 2, 3')->get();
    }

    /** @param  iterable<object>  $cells */
    private function sum(iterable $cells): BigDecimal
    {
        $sum = BigDecimal::zero();
        foreach ($cells as $cell) {
            $sum = $sum->plus($cell->total);
        }

        return $sum;
    }

    private function rm(BigDecimal $value): string
    {
        return (string) $value->toScale(2, RoundingMode::HalfUp);
    }

    /** Money still in the contract at the end of the period. */
    private function held(array $money, ?int $campaign = null): BigDecimal
    {
        $sum = fn (string $kind) => $this->sum($campaign === null ? $money[$kind] : $money[$kind]->where('campaign_id', $campaign));

        return $sum('collected')->minus($sum('released'))->minus($sum('refunded'));
    }

    private function totals(array $money): array
    {
        $inside = array_map(fn (Collection $cells) => $cells->where('in_period', true), $money);

        return [
            'collected_myr' => $this->rm($this->sum($inside['collected'])),
            'released_myr' => $this->rm($this->sum($inside['released'])),
            'refunded_myr' => $this->rm($this->sum($inside['refunded'])),
            'held_myr' => $this->rm($this->held($money)),
            'campaigns_funded' => $inside['collected']->pluck('campaign_id')->unique()->count(),
            'stages_released' => (int) $inside['released']->sum('entries'),
            'refunds' => (int) $inside['refunded']->sum('entries'),
        ];
    }

    private function months(array $money, Carbon $from, Carbon $to): array
    {
        $months = [];
        for ($m = $from->copy()->startOfMonth(); $m->lte($to); $m->addMonthNoOverflow()) {
            $key = $m->format('Y-m');
            $sum = fn (string $kind) => $this->rm($this->sum($money[$kind]->where('in_period', true)->where('month', $key)));
            $months[] = ['month' => $key, 'collected_myr' => $sum('collected'), 'released_myr' => $sum('released')];
        }

        return $months;
    }

    private function campaigns(Collection $campaigns, array $money): array
    {
        return $campaigns->map(function (Campaign $c) use ($money) {
            $inside = fn (string $kind) => $this->rm($this->sum($money[$kind]->where('campaign_id', $c->id)->where('in_period', true)));

            return [
                'id' => $c->ulid,
                'title' => $c->title,
                'organization' => $c->organization->name,
                'status' => $c->status->value,
                'goal_myr' => (string) $c->goal_myr,
                'collected_myr' => $inside('collected'),
                'released_myr' => $inside('released'),
                'refunded_myr' => $inside('refunded'),
                'held_myr' => $this->rm($this->held($money, $c->id)),
            ];
        })->sort($this->mostCollected('title'))->values()->all();
    }

    private function statuses(): array
    {
        $counts = Campaign::query()->where('created_at', '<', $this->end)->groupBy('status')->selectRaw('status, count(*) as total')->toBase()->pluck('total', 'status');

        return collect(CampaignStatus::cases())
            ->map(fn ($s) => ['status' => $s->value, 'count' => (int) ($counts[$s->value] ?? 0)])
            ->where('count', '>', 0)->values()->all();
    }

    /** Approved campaigns only: a draft or a campaign under review cannot collect money yet. */
    private function categories(Collection $campaigns, array $money): array
    {
        return $campaigns->groupBy(fn (Campaign $c) => $c->category->value)->map(function (Collection $group, string $category) use ($money) {
            $cells = $money['collected']->whereIn('campaign_id', $group->pluck('id'));
            $goal = $group->reduce(fn (BigDecimal $sum, Campaign $c) => $sum->plus($c->goal_myr), BigDecimal::zero());

            return [
                'category' => $category,
                'campaigns' => $group->count(),
                'goal_myr' => $this->rm($goal),
                'collected_myr' => $this->rm($this->sum($cells->where('in_period', true))),
                // Everything raised up to the end of the period, so a short period does not look like a failure.
                'goal_reached_percent' => $goal->isZero() ? 0 : $this->sum($cells)->multipliedBy(100)->dividedBy($goal, 0, RoundingMode::Down)->toInt(),
            ];
        })->sort($this->mostCollected('category'))->values()->all();
    }

    private function organizations(Collection $campaigns, array $money): array
    {
        $soon = now(config('crowdchain.timezone'))->addDays(30)->toDateString();

        return Organization::query()->whereNotNull('verified_at')->where('verified_at', '<', $this->end)->get()->map(function (Organization $o) use ($campaigns, $money, $soon) {
            $ids = $campaigns->where('organization_id', $o->id)->pluck('id');
            $inside = fn (string $kind) => $this->rm($this->sum($money[$kind]->whereIn('campaign_id', $ids)->where('in_period', true)));

            return [
                'id' => $o->ulid,
                'name' => $o->name,
                'status' => $o->status->value,
                'campaigns' => $ids->count(),
                'collected_myr' => $inside('collected'),
                'released_myr' => $inside('released'),
                'expiry_date' => $o->expiry_date->toDateString(),
                'expires_soon' => $o->status === OrganizationStatus::Verified && $o->expiry_date->toDateString() <= $soon,
            ];
        })->sort($this->mostCollected('name'))->values()->all();
    }

    /** Proofs for the stages released in the period, with the ones that still need attention. */
    private function proofs(): array
    {
        $stages = CampaignStage::query()->with(['campaign.organization', 'proofs'])
            ->where('released_at', '>=', $this->start)->where('released_at', '<', $this->end)
            ->orderBy('proof_due_at')->orderBy('id')->get()
            ->map(function (CampaignStage $s) {
                $proof = $s->proofs->sortBy('id')->last();
                $state = $s->proof_recorded_at ? 'approved' : ($proof?->status->value ?? 'missing');

                return [
                    'stage' => $s,
                    'state' => $state,
                    'proof' => $proof,
                    'on_time' => $state === 'approved' && ($proof === null || $s->proof_due_at === null || $proof->created_at->lte($s->proof_due_at)),
                    'overdue' => $state !== 'approved' && $s->proof_due_at?->isPast(),
                ];
            });
        $count = fn (string $state) => $stages->where('state', $state)->count();

        return [
            'stages_released' => $stages->count(),
            'approved' => $count(ProofStatus::Approved->value),
            'approved_on_time' => $stages->where('on_time', true)->count(),
            'pending' => $count(ProofStatus::Pending->value),
            'rejected' => $count(ProofStatus::Rejected->value),
            'missing' => $count('missing'),
            'overdue' => $stages->where('overdue', true)->count(),
            'outstanding' => $stages->where('state', '!=', 'approved')->map(fn (array $row) => [
                'proof_id' => $row['proof']?->ulid,
                'campaign_id' => $row['stage']->campaign->ulid,
                'campaign' => $row['stage']->campaign->title,
                'organization' => $row['stage']->campaign->organization->name,
                'stage' => $row['stage']->sequence,
                'stage_title' => $row['stage']->title,
                'amount_myr' => (string) $row['stage']->amount_myr,
                'due_at' => $row['stage']->proof_due_at?->toIso8601String(),
                'state' => $row['state'],
                'overdue' => (bool) $row['overdue'],
            ])->values()->all(),
        ];
    }

    private function mostCollected(string $name): callable
    {
        return fn (array $a, array $b) => BigDecimal::of($b['collected_myr'])->compareTo($a['collected_myr']) ?: strcmp($a[$name], $b[$name]);
    }
}
