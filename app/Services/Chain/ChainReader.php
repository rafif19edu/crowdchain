<?php

namespace App\Services\Chain;

use Illuminate\Support\Facades\Http;
use RuntimeException;

/**
 * Read-only JSON-RPC client for the Ethereum node (Hardhat locally, Sepolia via
 * Alchemy/Infura in production). It never signs anything (NFR-SEC-08).
 */
class ChainReader
{
    /** @return array<string, mixed>|null the receipt, or null if not mined yet */
    public function receipt(string $txHash): ?array
    {
        return $this->call('eth_getTransactionReceipt', [$txHash]);
    }

    public function blockTimestamp(string $blockNumberHex): int
    {
        $block = $this->call('eth_getBlockByNumber', [$blockNumberHex, false]);

        if (! $block) {
            throw new RuntimeException("Block {$blockNumberHex} not found.");
        }

        return hexdec($block['timestamp']);
    }

    public function latestBlock(): int
    {
        return hexdec($this->call('eth_blockNumber', []));
    }

    /** @return array<int, array<string, mixed>> */
    public function logs(string $address, int $fromBlock, int $toBlock): array
    {
        return $this->call('eth_getLogs', [[
            'address' => $address,
            'fromBlock' => '0x'.dechex($fromBlock),
            'toBlock' => '0x'.dechex($toBlock),
        ]]) ?? [];
    }

    /** @param  array<int, mixed>  $params */
    protected function call(string $method, array $params): mixed
    {
        $url = config('crowdchain.chain.rpc_url');

        if (blank($url)) {
            throw new RuntimeException('CHAIN_RPC_URL is not configured.');
        }

        $response = Http::timeout(15)->retry(2, 500, throw: false)->acceptJson()->post($url, [
            'jsonrpc' => '2.0',
            'id' => 1,
            'method' => $method,
            'params' => $params,
        ]);

        if ($response->failed() || $response->json('error')) {
            throw new RuntimeException("RPC {$method} failed: ".($response->json('error.message') ?? $response->status()));
        }

        return $response->json('result');
    }
}
