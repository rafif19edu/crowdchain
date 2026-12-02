<?php

use App\Enums\CampaignStatus;
use App\Models\Campaign;
use App\Models\Organization;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Factory;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

/*
| Feature tests boot the Laravel app and use a fresh PostgreSQL test database
| (crowdchain_test, see phpunit.xml) for every test.
|
| Requests carry an Origin header from the app's own domain so Sanctum treats
| them like the real same-origin SPA (session cookies, D-44).
*/

pest()->extend(TestCase::class)
    ->use(RefreshDatabase::class)
    ->beforeEach(fn () => $this->withHeader('Origin', 'http://localhost'))
    ->in('Feature');

function donor(array $attributes = []): User
{
    return User::factory()->donor()->create($attributes);
}

function fundraiser(array $attributes = []): User
{
    return User::factory()->fundraiser()->create($attributes);
}

function admin(array $attributes = []): User
{
    return User::factory()->admin()->create($attributes);
}

/** Real receipts and blocks produced by contracts/scripts/s2-fixtures.ts. */
function chainFixture(string $name = 's2'): array
{
    return json_decode(file_get_contents(__DIR__."/Fixtures/chain/{$name}.json"), true);
}

/**
 * Points the app at a fake JSON-RPC node that answers from the fixture file.
 *
 * @param  array<int, array<string, mixed>>  $logs  logs returned by eth_getLogs
 */
function fakeChain(array $logs = [], int $latestBlock = 100, bool $failLogs = false, string $fixture = 's2', string $ethCallResult = '0x0'): array
{
    $f = chainFixture($fixture);
    config([
        'crowdchain.chain.rpc_url' => 'http://rpc.test',
        'crowdchain.chain.contract_address' => $f['contract'],
        'crowdchain.chain.confirmations' => 0,
        'crowdchain.rates.fixed_myr_per_eth' => '10000',
    ]);

    $receipts = [];
    $blocks = [];
    foreach ($f as $entry) {
        if (is_array($entry) && isset($entry['receipt'])) {
            $receipts[strtolower($entry['hash'])] = $entry['receipt'];
            $blocks[$entry['block']['number']] = $entry['block'];
        }
    }

    // Replace any fake registered earlier in the same test (the first matching stub would win otherwise).
    Http::swap(new Factory(app('events')));

    Http::fake(['rpc.test' => function (Request $request) use ($receipts, $blocks, $logs, $latestBlock, $failLogs, $ethCallResult) {
        $p = $request['params'];
        $result = match ($request['method']) {
            'eth_getTransactionReceipt' => $receipts[strtolower($p[0])] ?? null,
            'eth_getBlockByNumber' => $blocks[$p[0]] ?? ['number' => $p[0], 'timestamp' => '0x6000000'],
            'eth_blockNumber' => '0x'.dechex($latestBlock),
            'eth_getLogs' => $failLogs ? throw new RuntimeException('down') : $logs,
            'eth_call' => $ethCallResult,
        };

        return Http::response(['jsonrpc' => '2.0', 'id' => 1, 'result' => $result]);
    }]);

    return $f;
}

/** Logs of the named fixture transactions, in order. */
function logsOf(array $f, string ...$keys): array
{
    return collect($keys)->flatMap(fn ($k) => $f[$k]['receipt']['logs'])->all();
}

/** A live campaign with a fixed on-chain id owned by the fixture's fundraiser wallet. */
function onchainCampaign(array $f, int $id, ?callable $factory = null): Campaign
{
    $fundraiser = User::where('wallet_address', strtolower($f['fundraiser']))->first()
        ?? User::factory()->fundraiser()->withWallet($f['fundraiser'])->create();
    $organization = $fundraiser->organization ?? Organization::factory()->verified()->for($fundraiser)->create();
    $builder = Campaign::factory()->for($organization);
    $builder = $factory ? $factory($builder) : $builder->live();
    $campaign = $builder->create(['id' => $id]);
    DB::statement("SELECT setval(pg_get_serial_sequence('campaigns', 'id'), (SELECT MAX(id) FROM campaigns))");

    return $campaign->fresh('stages');
}

/** A pending-review campaign whose stored values match the fixture's createProject call. */
function fixtureCampaign(array $f, int $id = 1): Campaign
{
    $fundraiser = User::factory()->fundraiser()->withWallet($f['fundraiser'])->create();
    $organization = Organization::factory()->verified()->for($fundraiser)->create();

    Campaign::factory()->for($organization)->status(CampaignStatus::PendingReview)->create([
        'id' => $id,
        'goal_wei' => '1000000000000000000',
        'deadline_at' => Carbon::createFromTimestampUTC($f['createProject']['deadline']),
        'docs_hash' => '0x'.str_repeat('ab', 32),
        'rate_myr_per_eth' => '10000.00',
    ]);
    // Keep the id sequence ahead of the explicit id.
    DB::statement("SELECT setval(pg_get_serial_sequence('campaigns', 'id'), (SELECT MAX(id) FROM campaigns))");

    return Campaign::find($id);
}
