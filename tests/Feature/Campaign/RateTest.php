<?php

use App\Models\ExchangeRate;
use Illuminate\Support\Facades\Http;

it('uses the fixed development rate when configured', function () {
    config(['crowdchain.rates.fixed_myr_per_eth' => '10800']);
    Http::fake();

    $this->getJson('/api/v1/rates/eth-myr')->assertOk()->assertJsonPath('data.myr_per_eth', '10800.00')->assertJsonPath('data.source', 'fixed');
    Http::assertNothingSent();
});

it('fetches CoinGecko once and caches it', function () {
    config(['crowdchain.rates.fixed_myr_per_eth' => null]);
    Http::fake(['api.coingecko.com/*' => Http::response(['ethereum' => ['myr' => 11234.5]])]);

    $this->getJson('/api/v1/rates/eth-myr')->assertJsonPath('data.myr_per_eth', '11234.50')->assertJsonPath('data.is_stale', false);
    $this->getJson('/api/v1/rates/eth-myr')->assertOk();

    Http::assertSentCount(1);
    expect(ExchangeRate::count())->toBe(1);
});

it('falls back to the last stored rate when CoinGecko is down', function () {
    config(['crowdchain.rates.fixed_myr_per_eth' => null]);
    ExchangeRate::create(['source' => 'coingecko', 'myr_per_eth' => '10500.00', 'fetched_at' => now()->subHour()]);
    Http::fake(['api.coingecko.com/*' => Http::response(null, 500)]);

    $this->getJson('/api/v1/rates/eth-myr')->assertOk()->assertJsonPath('data.myr_per_eth', '10500.00')->assertJsonPath('data.is_stale', true);
});

it('returns 503 when no rate has ever been fetched', function () {
    config(['crowdchain.rates.fixed_myr_per_eth' => null]);
    Http::fake(['api.coingecko.com/*' => Http::response(null, 500)]);

    $this->getJson('/api/v1/rates/eth-myr')->assertStatus(503);
});
