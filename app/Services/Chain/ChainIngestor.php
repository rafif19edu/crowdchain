<?php

namespace App\Services\Chain;

use App\Models\ChainEvent;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

/**
 * Records each contract log exactly once in chain_events and applies it to
 * the mirror tables. Shared by the confirm endpoints (fast path) and
 * chain:sync (safety net), so both behave identically (docs/10 §5.2).
 */
class ChainIngestor
{
    /** @var array<string, int> block number hex => timestamp */
    private array $blockTimes = [];

    public function __construct(
        private readonly ChainReader $reader,
        private readonly EventDecoder $decoder,
        private readonly EventApplier $applier,
    ) {}

    /** @param  array<string, mixed>  $receipt */
    public function ingestReceipt(array $receipt): void
    {
        $contract = strtolower((string) config('crowdchain.chain.contract_address'));

        foreach ($receipt['logs'] ?? [] as $log) {
            if (strtolower($log['address']) === $contract) {
                $this->ingestLog($log);
            }
        }
    }

    /**
     * @param  array<string, mixed>  $log  JSON-RPC log
     * @return bool true if this call recorded the log for the first time
     */
    public function ingestLog(array $log): bool
    {
        $decoded = $this->decoder->decode($log);

        if (! $decoded) {
            return false;
        }

        return DB::transaction(function () use ($log, $decoded) {
            $inserted = ChainEvent::query()->insertOrIgnore([
                'tx_hash' => strtolower($log['transactionHash']),
                'log_index' => hexdec($log['logIndex']),
                'block_number' => hexdec($log['blockNumber']),
                'event_name' => $decoded['event'],
                'campaign_id' => isset($decoded['args']['id']) ? (int) $decoded['args']['id'] : null,
                'payload' => json_encode($decoded['args']),
                'block_time' => Carbon::createFromTimestampUTC($this->blockTime($log['blockNumber'])),
                'created_at' => now(),
                'updated_at' => now(),
            ]);

            if ($inserted === 0) {
                return false; // already processed by the other path
            }

            $event = ChainEvent::where('tx_hash', strtolower($log['transactionHash']))
                ->where('log_index', hexdec($log['logIndex']))
                ->lockForUpdate()
                ->first();

            if ($this->applier->apply($event)) {
                $event->forceFill(['applied_at' => now()])->save();
            }

            return true;
        });
    }

    private function blockTime(string $blockHex): int
    {
        return $this->blockTimes[$blockHex] ??= $this->reader->blockTimestamp($blockHex);
    }
}
