<?php

namespace App\Services\Rates;

use App\Models\ExchangeRate;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use RuntimeException;
use Throwable;

/**
 * ETH -> MYR rate (D-41). Fixed rate in development (Q72); otherwise CoinGecko,
 * cached for 10 minutes, falling back to the last stored rate (NFR-REL-03).
 */
class EthMyrRateService
{
    private const CACHE_KEY = 'rates.eth_myr';

    /**
     * @return array{myr_per_eth: string, fetched_at: Carbon, source: string, is_stale: bool}
     */
    public function current(): array
    {
        if (filled($fixed = config('crowdchain.rates.fixed_myr_per_eth'))) {
            return ['myr_per_eth' => number_format((float) $fixed, 2, '.', ''), 'fetched_at' => now(), 'source' => 'fixed', 'is_stale' => false];
        }

        $cached = Cache::get(self::CACHE_KEY);
        if ($cached) {
            return $cached + ['is_stale' => false];
        }

        try {
            $rate = $this->fetchFromCoinGecko();
            $stored = ExchangeRate::create(['source' => 'coingecko', 'myr_per_eth' => $rate, 'fetched_at' => now()]);
            $result = ['myr_per_eth' => $stored->myr_per_eth, 'fetched_at' => $stored->fetched_at, 'source' => 'coingecko'];
            Cache::put(self::CACHE_KEY, $result, now()->addMinutes(config('crowdchain.rates.cache_minutes')));

            return $result + ['is_stale' => false];
        } catch (Throwable $e) {
            $last = ExchangeRate::latest('fetched_at')->first();

            if (! $last) {
                throw new RuntimeException('The exchange rate is unavailable right now.', previous: $e);
            }

            return ['myr_per_eth' => $last->myr_per_eth, 'fetched_at' => $last->fetched_at, 'source' => $last->source, 'is_stale' => true];
        }
    }

    public function myrPerEth(): string
    {
        return $this->current()['myr_per_eth'];
    }

    private function fetchFromCoinGecko(): string
    {
        $response = Http::timeout(8)
            ->withHeaders(array_filter(['x-cg-demo-api-key' => config('crowdchain.rates.coingecko_api_key')]))
            ->get('https://api.coingecko.com/api/v3/simple/price', ['ids' => 'ethereum', 'vs_currencies' => 'myr'])
            ->throw();

        $rate = $response->json('ethereum.myr');

        if (! is_numeric($rate) || $rate <= 0) {
            throw new RuntimeException('CoinGecko returned no ETH/MYR rate.');
        }

        return number_format((float) $rate, 2, '.', '');
    }
}
