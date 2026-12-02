<?php

namespace App\Services\Progress;

use App\Enums\ProofStatus;
use App\Enums\StageStatus;
use App\Models\Campaign;
use App\Support\Wei;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Support\Collection;

/**
 * One public, newest-first history per campaign (FR-PP-07): creation,
 * donations, releases, approved proofs, updates, extensions and edits.
 * Every on-chain entry carries its transaction hash for Etherscan.
 */
class TimelineService
{
    public function for(Campaign $campaign, int $page = 1, int $perPage = 20): LengthAwarePaginator
    {
        $entries = collect()
            ->merge($this->created($campaign))
            ->merge($this->donations($campaign))
            ->merge($this->stages($campaign))
            ->merge($this->updates($campaign))
            ->merge($this->edits($campaign))
            ->sortByDesc('at')
            ->values();

        return new LengthAwarePaginator(
            $entries->forPage($page, $perPage)->values(),
            $entries->count(),
            $perPage,
            $page,
        );
    }

    private function entry(string $type, $at, string $title, ?string $detail = null, ?string $tx = null, array $extra = []): array
    {
        return ['type' => $type, 'at' => $at?->toIso8601String(), 'title' => $title, 'detail' => $detail, 'tx_hash' => $tx] + $extra;
    }

    private function created(Campaign $c): Collection
    {
        $rows = collect();

        if ($c->approved_at) {
            $rows->push($this->entry('created', $c->approved_at, 'Campaign approved and created on-chain', 'Documents hash '.$c->docs_hash, $c->create_tx_hash));
        }

        if ($c->funded_at) {
            $rows->push($this->entry('funded', $c->funded_at, 'Goal reached'));
        }

        $extension = $c->extensionRequest;
        if ($extension?->tx_hash) {
            $rows->push($this->entry('extended', $extension->updated_at, 'Deadline extended by 30 days', 'New deadline '.$extension->new_deadline_at?->toDateString(), $extension->tx_hash));
        }

        return $rows;
    }

    private function donations(Campaign $c): Collection
    {
        return $c->donations()->with('donor')->latest('confirmed_at')->limit(500)->get()->map(fn ($d) => $this->entry(
            'donation',
            $d->confirmed_at,
            'Donation '.Wei::toEth((string) $d->amount_wei).' ETH (≈ RM '.$d->amount_myr.')',
            $d->is_anonymous ? 'Anonymous' : ($d->donor?->name ?? 'Wallet '.substr($d->wallet_address, 0, 8).'…'),
            $d->tx_hash,
        ));
    }

    private function stages(Campaign $c): Collection
    {
        $rows = collect();

        foreach ($c->stages()->with(['proofs' => fn ($q) => $q->where('status', ProofStatus::Approved)])->get() as $stage) {
            if ($stage->released_at) {
                $rows->push($this->entry('release', $stage->released_at, "{$stage->title} released",
                    Wei::toEth((string) $stage->amount_wei).' ETH to the organisation wallet', $stage->release_tx_hash, ['stage' => $stage->sequence]));
            }

            if ($stage->status === StageStatus::Unfunded) {
                $rows->push($this->entry('unfunded', $stage->updated_at, "{$stage->title} unfunded", 'Not enough in escrow; funds carried forward', null, ['stage' => $stage->sequence]));
            }

            if ($proof = $stage->proofs->first()) {
                $rows->push($this->entry('proof', $stage->proof_recorded_at, "{$stage->title} proof approved",
                    'Spent RM '.$proof->amount_spent_myr.' · hash '.$proof->proof_hash, $proof->record_tx_hash, ['stage' => $stage->sequence, 'proof_id' => $proof->ulid]));
            }
        }

        return $rows;
    }

    private function updates(Campaign $c): Collection
    {
        return $c->updates()->withCount('documents')->latest()->limit(200)->get()->map(fn ($u) => $this->entry(
            'update', $u->created_at, 'Progress update', str($u->body)->limit(140)->toString(), null,
            ['update_id' => $u->ulid, 'images' => $u->documents_count],
        ));
    }

    private function edits(Campaign $c): Collection
    {
        return $c->edits()->latest('created_at')->limit(200)->get()->map(fn ($e) => $this->entry(
            'edit', $e->created_at, 'Campaign '.str_replace('_', ' ', $e->field).' changed',
        ));
    }
}
