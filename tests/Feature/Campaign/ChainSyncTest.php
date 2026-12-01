<?php

use App\Enums\CampaignStatus;
use App\Models\ChainEvent;
use App\Models\Donation;
use Illuminate\Support\Facades\DB;

function fixtureLogs(array $f, array $keys): array
{
    return collect($keys)->flatMap(fn ($k) => $f[$k]['receipt']['logs'])->all();
}

it('catches up on events the frontend never reported', function () {
    $f = chainFixture();
    fakeChain(fixtureLogs($f, ['createProject', 'donateA', 'donateFunds']));
    $campaign = fixtureCampaign($f);

    $this->artisan('chain:sync', ['--from' => 0])->assertSuccessful();

    $campaign->refresh();
    expect($campaign->status)->toBe(CampaignStatus::Funded)
        ->and($campaign->raised_wei)->toBe('1000000000000000000')
        ->and(Donation::count())->toBe(2)
        ->and(Donation::whereNull('donor_id')->count())->toBe(2) // wallets not linked to accounts
        ->and(DB::table('chain_sync_cursors')->value('last_block'))->toBe(100);
});

it('never double counts when run again', function () {
    $f = chainFixture();
    fakeChain(fixtureLogs($f, ['createProject', 'donateA', 'donateFunds']));
    fixtureCampaign($f);

    $this->artisan('chain:sync', ['--from' => 0]);
    $this->artisan('chain:sync', ['--from' => 0]);

    expect(Donation::count())->toBe(2)->and(ChainEvent::count())->toBe(4);
});

it('keeps events for campaigns it does not know yet and applies them later', function () {
    $f = chainFixture();
    fakeChain(fixtureLogs($f, ['createProject2']));

    $this->artisan('chain:sync', ['--from' => 0]);
    expect(ChainEvent::sole()->applied_at)->toBeNull();

    $campaign = fixtureCampaign($f, id: 2);
    $this->artisan('chain:sync');

    expect(ChainEvent::sole()->applied_at)->not->toBeNull()
        ->and($campaign->fresh()->status)->toBe(CampaignStatus::Active);
});

it('leaves the cursor unchanged when the node is down', function () {
    fakeChain(failLogs: true);

    $this->artisan('chain:sync', ['--from' => 0])->assertFailed();

    expect(DB::table('chain_sync_cursors')->count())->toBe(0);
});
