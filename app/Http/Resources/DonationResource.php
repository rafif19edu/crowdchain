<?php

namespace App\Http\Resources;

use App\Models\Donation;
use App\Support\Wei;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A donation in the public feed (anonymous donors, and wallets with no
 * CrowdChain account, show as "Anonymous", D-37) or in the
 * donor's own history (`mine`).
 *
 * @mixin Donation
 */
class DonationResource extends JsonResource
{
    public bool $mine = false;

    public function toArray(Request $request): array
    {
        $showName = $this->mine || ! $this->is_anonymous;

        return [
            'id' => $this->ulid,
            'donor_name' => $showName ? ($this->donor?->name ?? 'Anonymous') : 'Anonymous',
            'wallet_address' => $this->wallet_address,
            'amount' => [
                'wei' => (string) $this->amount_wei,
                'eth' => Wei::toEth((string) $this->amount_wei),
                'myr_approx' => $this->amount_myr,
            ],
            'is_anonymous' => $this->when($this->mine, $this->is_anonymous),
            'campaign' => $this->when($this->mine && $this->relationLoaded('campaign'), fn () => [
                'id' => $this->campaign->ulid,
                'title' => $this->campaign->title,
                'status' => $this->campaign->status->value,
            ]),
            'tx_hash' => $this->tx_hash,
            'block_number' => $this->block_number,
            'confirmed_at' => $this->confirmed_at->toIso8601String(),
        ];
    }

    public static function mine($resource): self
    {
        $r = new self($resource);
        $r->mine = true;

        return $r;
    }
}
