<?php

namespace App\Console\Commands;

use App\Models\ChainEvent;
use App\Services\Chain\ChainIngestor;
use App\Services\Chain\ChainReader;
use App\Services\Chain\EventApplier;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Throwable;

/**
 * Safety net (FR-FR-11, docs/16 §5): reads every contract event since the
 * last synced block and records anything the fast path missed. Also retries
 * events recorded earlier that this version can now apply.
 */
#[Signature('chain:sync {--from= : Start block (defaults to the saved cursor)}')]
#[Description('Reconcile the database with CrowdChainEscrow events')]
class ChainSync extends Command
{
    public function handle(ChainReader $reader, ChainIngestor $ingestor, EventApplier $applier): int
    {
        $contract = strtolower((string) config('crowdchain.chain.contract_address'));

        if (! $contract) {
            $this->warn('CONTRACT_ADDRESS is not set; nothing to sync.');

            return self::SUCCESS;
        }

        try {
            $cursor = DB::table('chain_sync_cursors')->where('contract_address', $contract)->value('last_block');
            $from = (int) ($this->option('from') ?? ($cursor !== null ? $cursor + 1 : config('crowdchain.chain.deploy_block')));
            $to = $reader->latestBlock() - config('crowdchain.chain.confirmations');
            $chunk = config('crowdchain.chain.sync_chunk_blocks');
            $recorded = 0;

            for ($start = $from; $start <= $to; $start += $chunk) {
                $end = min($start + $chunk - 1, $to);

                foreach ($reader->logs($contract, $start, $end) as $log) {
                    $recorded += (int) $ingestor->ingestLog($log);
                }

                DB::table('chain_sync_cursors')->updateOrInsert(
                    ['contract_address' => $contract],
                    ['last_block' => $end, 'updated_at' => now(), 'created_at' => now()],
                );
            }
        } catch (Throwable $e) {
            $this->error('Sync failed, will retry next run: '.$e->getMessage());

            return self::FAILURE;
        }

        $retried = 0;
        ChainEvent::whereNull('applied_at')->orderBy('block_number')->orderBy('log_index')->each(
            function (ChainEvent $event) use ($applier, &$retried) {
                if ($applier->apply($event)) {
                    $event->forceFill(['applied_at' => now()])->save();
                    $retried++;
                }
            }
        );

        $this->info("Synced blocks {$from}–".max($from - 1, $to).": {$recorded} new event(s), {$retried} earlier event(s) applied.");

        return self::SUCCESS;
    }
}
