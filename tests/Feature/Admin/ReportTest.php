<?php

use App\Enums\CampaignStatus;
use App\Models\Campaign;
use App\Models\CampaignStage;
use App\Models\Donation;
use App\Models\Organization;
use App\Models\Proof;
use App\Models\RefundClaim;
use App\Support\Wei;
use Illuminate\Support\Carbon;

/*
| Campaigns from the factory run at RM 10,000 per ETH, so 0.1 ETH is RM 1,000.
| Times are written in UTC; the report works in Malaysian days (UTC+8).
*/
beforeEach(fn () => Carbon::setTestNow('2026-12-20 04:00:00'));

function give(Campaign $c, string $eth, string $utc): Donation
{
    static $n = 0;

    return Donation::create([
        'campaign_id' => $c->id, 'wallet_address' => '0x'.str_repeat('1', 40),
        'amount_wei' => Wei::fromMyr($eth, '1'), 'amount_myr' => '1.00', 'rate_myr_per_eth' => '12345.00',
        'tx_hash' => '0x'.str_pad(dechex(++$n), 64, '0', STR_PAD_LEFT), 'log_index' => 0, 'block_number' => 1, 'confirmed_at' => $utc,
    ]);
}

function releaseStage(Campaign $c, int $sequence, string $utc, array $more = []): CampaignStage
{
    $stage = $c->stages()->where('sequence', $sequence)->first();
    $stage->forceFill(['status' => 'released', 'released_at' => $utc, 'proof_due_at' => Carbon::parse($utc)->addDays(30)] + $more)->save();

    return $stage;
}

function submitProof(CampaignStage $stage, string $status, string $utc): Proof
{
    $proof = new Proof(['amount_spent_myr' => $stage->amount_myr, 'description' => 'Receipts']);
    $proof->forceFill(['campaign_stage_id' => $stage->id, 'submitted_by' => $stage->campaign->organization->user_id, 'proof_hash' => '0x'.str_repeat('a', 64), 'status' => $status, 'created_at' => $utc])->save();

    return $proof;
}

function liveCampaign(string $title, string $approved = '2026-10-01 00:00:00', array $attributes = []): Campaign
{
    $c = Campaign::factory()->live()->create(['title' => $title] + $attributes);
    $c->forceFill(['approved_at' => $approved, 'created_at' => $approved])->save();
    $c->organization->forceFill(['verified_at' => '2026-09-01 00:00:00'])->save();

    return $c;
}

function reportFor(string $from, string $to): array
{
    return test()->actingAs(admin())->getJson("/api/v1/admin/reports?from={$from}&to={$to}")->assertOk()->json('data');
}

it('adds up money inside the period and what is still held at its end', function () {
    $a = liveCampaign('Roof');
    $b = liveCampaign('Books');
    give($a, '0.3', '2026-10-10 04:00:00');   // before the period
    give($a, '0.4', '2026-11-10 04:00:00');
    give($b, '0.05', '2026-12-05 04:00:00');
    give($b, '0.02', '2026-12-16 04:00:00');  // after the period
    releaseStage($a, 0, '2026-12-01 04:00:00'); // RM 3,000
    RefundClaim::create(['campaign_id' => $b->id, 'wallet_address' => '0x'.str_repeat('1', 40), 'amount_wei' => '10000000000000000', 'tx_hash' => '0x'.str_repeat('b', 64), 'log_index' => 0, 'block_number' => 2, 'claimed_at' => '2026-12-06 04:00:00']);

    $r = reportFor('2026-11-01', '2026-12-15');

    expect($r['totals'])->toBe([
        'collected_myr' => '4500.00', 'released_myr' => '3000.00', 'refunded_myr' => '100.00', 'held_myr' => '4400.00',
        'campaigns_funded' => 2, 'stages_released' => 1, 'refunds' => 1,
    ])->and($r['months'])->toBe([
        ['month' => '2026-11', 'collected_myr' => '4000.00', 'released_myr' => '0.00'],
        ['month' => '2026-12', 'collected_myr' => '500.00', 'released_myr' => '3000.00'],
    ])->and(array_column($r['campaigns'], 'title'))->toBe(['Roof', 'Books'])
        ->and($r['campaigns'][0])->toMatchArray(['goal_myr' => '10000.00', 'collected_myr' => '4000.00', 'released_myr' => '3000.00', 'held_myr' => '4000.00'])
        ->and(array_sum(array_column($r['campaigns'], 'held_myr')))->toEqual(4400.0);
});

it('uses Malaysian days at both ends of the period', function () {
    $c = liveCampaign('Roof');
    give($c, '0.1', '2026-10-31 15:59:59'); // 31 Oct 23:59:59
    give($c, '0.2', '2026-10-31 16:00:00'); // 1 Nov 00:00
    give($c, '0.3', '2026-11-30 15:59:59'); // 30 Nov 23:59:59
    give($c, '0.05', '2026-11-30 16:00:00'); // 1 Dec 00:00

    $r = reportFor('2026-11-01', '2026-11-30');

    expect($r['totals']['collected_myr'])->toBe('5000.00')
        ->and($r['totals']['held_myr'])->toBe('6000.00')
        ->and($r['months'])->toHaveCount(1);
});

it('groups approved campaigns by category and counts every status', function () {
    $a = liveCampaign('Roof');
    give($a, '0.5', '2026-10-10 04:00:00');
    give($a, '0.25', '2026-11-10 04:00:00');
    Campaign::factory()->status(CampaignStatus::Draft)->create();

    $r = reportFor('2026-11-01', '2026-12-20');

    expect($r['categories'])->toBe([[
        'category' => 'facilities_maintenance', 'campaigns' => 1, 'goal_myr' => '10000.00', 'collected_myr' => '2500.00', 'goal_reached_percent' => 75,
    ]])->and($r['statuses'])->toBe([['status' => 'draft', 'count' => 1], ['status' => 'active', 'count' => 1]]);
});

it('lists verified organisations with their money and flags registrations about to expire', function () {
    $a = liveCampaign('Roof');
    give($a, '0.5', '2026-11-10 04:00:00');
    $a->organization->update(['expiry_date' => '2027-01-10']);
    Organization::factory()->create(['name' => 'Still waiting']);

    $r = reportFor('2026-11-01', '2026-12-20');

    expect($r['organizations'])->toHaveCount(1)
        ->and($r['organizations'][0])->toMatchArray(['name' => $a->organization->name, 'campaigns' => 1, 'collected_myr' => '5000.00', 'released_myr' => '0.00', 'expiry_date' => '2027-01-10', 'expires_soon' => true]);
    // Bank and identity details never reach a report.
    expect(json_encode($r))->not->toContain('bank_account')->not->toContain('pic_ic_no');
});

it('reports proofs for the stages released in the period', function () {
    $c = liveCampaign('Roof');
    submitProof(releaseStage($c, 0, '2026-10-02 04:00:00', ['proof_recorded_at' => '2026-10-20 04:00:00']), 'approved', '2026-10-15 04:00:00');
    $late = liveCampaign('Late');
    submitProof(releaseStage($late, 0, '2026-10-02 04:00:00', ['proof_recorded_at' => '2026-11-20 04:00:00']), 'approved', '2026-11-15 04:00:00');
    submitProof(releaseStage($c, 1, '2026-12-01 04:00:00'), 'pending', '2026-12-10 04:00:00');
    releaseStage($late, 1, '2026-11-15 04:00:00');

    $p = reportFor('2026-10-01', '2026-12-20')['proofs'];

    expect($p)->toMatchArray(['stages_released' => 4, 'approved' => 2, 'approved_on_time' => 1, 'pending' => 1, 'rejected' => 0, 'missing' => 1, 'overdue' => 1])
        ->and(array_column($p['outstanding'], 'state'))->toBe(['missing', 'pending'])
        ->and($p['outstanding'][0])->toMatchArray(['campaign' => 'Late', 'stage' => 1, 'amount_myr' => '4000.00', 'overdue' => true, 'proof_id' => null]);
});

it('defaults to the last six months and checks the dates', function () {
    $this->actingAs(admin());
    $this->getJson('/api/v1/admin/reports')->assertOk()
        ->assertJsonPath('data.period', ['from' => '2026-07-01', 'to' => '2026-12-20'])
        ->assertJsonCount(6, 'data.months')
        ->assertJsonPath('data.totals.held_myr', '0.00');

    $this->getJson('/api/v1/admin/reports?from=2026-12-02&to=2026-12-01')->assertStatus(422)->assertJsonValidationErrors('to');
    $this->getJson('/api/v1/admin/reports?from=2026-12-02')->assertStatus(422)->assertJsonValidationErrors('to');
    $this->getJson('/api/v1/admin/reports?from=2024-12-01&to=2026-12-01')->assertStatus(422)->assertJsonValidationErrors('to');
    $this->getJson('/api/v1/admin/reports?from=2024-12-02&to=2026-12-01')->assertOk();
});
