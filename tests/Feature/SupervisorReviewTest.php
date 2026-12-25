<?php

use App\Enums\ExtensionStatus;
use App\Models\Campaign;
use App\Models\Donation;
use App\Models\Proof;
use App\Models\User;
use App\Support\Wei;

/**
 * Supervisor review (D-120 to D-123): early milestone release, repeated
 * extensions of any length, donor count, receipts and recent proofs.
 */
function raise(Campaign $campaign, string $myr, ?User $donor = null, ?string $wallet = null): Donation
{
    static $n = 0;
    $n++;
    $wei = Wei::fromMyr($myr, '10000');
    $campaign->forceFill(['raised_wei' => Wei::add((string) $campaign->raised_wei, $wei)])->save();

    return Donation::create([
        'campaign_id' => $campaign->id, 'donor_id' => $donor?->id, 'wallet_address' => $wallet ?? ($donor?->wallet_address ?? '0x'.str_pad((string) $n, 40, '0', STR_PAD_LEFT)),
        'amount_wei' => $wei, 'amount_myr' => $myr, 'rate_myr_per_eth' => '10000.00', 'is_anonymous' => false,
        'tx_hash' => '0x'.str_pad(dechex($n), 64, '0', STR_PAD_LEFT), 'log_index' => 0, 'block_number' => 100 + $n, 'confirmed_at' => now(),
    ]);
}

describe('early milestone release (D-120)', function () {
    it('lets the fundraiser request M1 once donations cover it, before the goal', function () {
        $campaign = Campaign::factory()->live()->create(); // milestones RM 3,000 / 4,000 / 3,000
        raise($campaign, '3000.00');

        $this->actingAs($campaign->organization->user)->postJson("/api/v1/my/campaigns/{$campaign->ulid}/stages/0/release-request")
            ->assertOk()->assertJsonPath('data.status', 'release_requested');
    });

    it('refuses while donations are short of the milestone', function () {
        $campaign = Campaign::factory()->live()->create();
        raise($campaign, '2999.00');

        $this->actingAs($campaign->organization->user)->postJson("/api/v1/my/campaigns/{$campaign->ulid}/stages/0/release-request")
            ->assertUnprocessable()->assertJsonPath('errors.stage.0', 'Donations do not cover this milestone yet.');
    });

    it('shows the cumulative-funding rule as a check before the admin signs', function () {
        $campaign = Campaign::factory()->live()->create();
        raise($campaign, '3000.00');
        $this->actingAs($campaign->organization->user)->postJson("/api/v1/my/campaigns/{$campaign->ulid}/stages/0/release-request");

        $checks = collect($this->actingAs(admin())->getJson("/api/v1/admin/campaigns/{$campaign->ulid}/stages/0/chain-params")->assertOk()->json('data.checks'));

        expect($checks->firstWhere('label', 'Donations cover this milestone and every one before it')['ok'])->toBeTrue();
    });
});

describe('repeated extensions (D-121)', function () {
    it('stores the number of days and refuses a second request while one is pending', function () {
        $campaign = Campaign::factory()->live()->create();
        $owner = $campaign->organization->user;
        $url = "/api/v1/my/campaigns/{$campaign->ulid}/extension";

        $this->actingAs($owner)->postJson($url, ['reason' => 'Ramadan slowed down donations.', 'days' => 14])->assertCreated();
        expect($campaign->extensionRequest->requested_days)->toBe(14);

        $this->actingAs($owner)->postJson($url, ['reason' => 'Asking again for more time.', 'days' => 7])
            ->assertUnprocessable()->assertJsonPath('errors.extension.0', 'This campaign already has an extension request waiting for the admin.');
    });

    it('accepts a new request once the last one was decided', function () {
        $campaign = Campaign::factory()->live()->create();
        $campaign->extensionRequests()->create(['reason' => 'First request for time.', 'requested_days' => 30])
            ->forceFill(['status' => ExtensionStatus::Approved])->save();

        $this->actingAs($campaign->organization->user)->postJson("/api/v1/my/campaigns/{$campaign->ulid}/extension", ['reason' => 'Second request for time.', 'days' => 60])
            ->assertCreated();
        expect($campaign->extensionRequests()->count())->toBe(2);
    });

    it('validates the number of days', function (mixed $days) {
        $campaign = Campaign::factory()->live()->create();

        $this->actingAs($campaign->organization->user)->postJson("/api/v1/my/campaigns/{$campaign->ulid}/extension", ['reason' => 'We need more time for this.', 'days' => $days])
            ->assertUnprocessable()->assertJsonValidationErrors('days');
    })->with([0, 366, 'abc', null]);

    it('gives the admin the deadline to sign: current deadline plus the requested days', function () {
        $campaign = Campaign::factory()->live()->create();
        $campaign->extensionRequests()->create(['reason' => 'Need more time please.', 'requested_days' => 10]);

        $this->actingAs(admin())->getJson("/api/v1/admin/campaigns/{$campaign->ulid}")->assertOk()
            ->assertJsonPath('data.extension_request.requested_days', 10)
            ->assertJsonPath('data.extension_request.proposed_deadline', $campaign->deadline_at->getTimestamp() + 10 * 86400);
    });
});

describe('donor count, receipts and recent proofs', function () {
    it('counts distinct donor wallets on the campaign', function () {
        $campaign = Campaign::factory()->live()->create();
        raise($campaign, '50.00', wallet: '0x'.str_repeat('1', 40));
        raise($campaign, '20.00', wallet: '0x'.str_repeat('1', 40));
        raise($campaign, '30.00', wallet: '0x'.str_repeat('2', 40));

        $this->getJson("/api/v1/campaigns/{$campaign->ulid}")->assertOk()->assertJsonPath('data.donors_count', 2);
        $this->getJson('/api/v1/campaigns')->assertOk()->assertJsonPath('data.0.donors_count', 2);
    });

    it('shows the donor their own receipt and hides it from everyone else', function () {
        $campaign = Campaign::factory()->live()->create();
        $donor = User::factory()->donor()->withWallet()->create();
        $donation = raise($campaign, '100.00', $donor);

        $this->actingAs($donor)->getJson("/api/v1/my/donations/{$donation->ulid}")->assertOk()
            ->assertJsonPath('data.amount_myr', '100.00')
            ->assertJsonPath('data.campaign.title', $campaign->title)
            ->assertJsonPath('data.organization.registration_no', $campaign->organization->registration_no);

        $other = User::factory()->donor()->withWallet()->create();
        $this->actingAs($other)->getJson("/api/v1/my/donations/{$donation->ulid}")->assertNotFound();
    });

    it('lists approved proofs from listed campaigns, newest first', function () {
        $campaign = Campaign::factory()->live()->create();
        $make = function (string $status, string $myr, int $daysAgo, int $sequence) use ($campaign) {
            $stage = $campaign->stages()->where('sequence', $sequence)->first();
            $p = new Proof(['amount_spent_myr' => $myr, 'description' => 'Bought the roofing sheets.']);
            $p->forceFill(['campaign_stage_id' => $stage->id, 'submitted_by' => $campaign->organization->user_id, 'proof_hash' => '0x'.str_repeat('c', 64), 'status' => $status, 'reviewed_at' => now()->subDays($daysAgo)])->save();
        };
        $make('approved', '2980.00', 3, 0);
        $make('approved', '1500.00', 1, 1);
        $make('pending', '999.00', 0, 2);

        $this->getJson('/api/v1/proofs/recent')->assertOk()
            ->assertJsonCount(2, 'data')
            ->assertJsonPath('data.0.amount_spent_myr', '1500.00')
            ->assertJsonPath('data.0.campaign.id', $campaign->ulid)
            ->assertJsonPath('data.0.stage.title', 'New roof');
    });
});
