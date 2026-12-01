<?php

namespace App\Services\Chain;

use Illuminate\Validation\ValidationException;

/**
 * The backend never trusts a txHash from the browser (docs/16 §4, FR-FR-10).
 * A receipt is accepted only if it was mined successfully, was sent to our
 * contract, and contains the expected event.
 */
class TransactionVerifier
{
    public function __construct(private readonly ChainReader $reader, private readonly EventDecoder $decoder) {}

    /**
     * @return array{receipt: array<string, mixed>, events: array<int, array{event: string, args: array<string, string>, log: array<string, mixed>}>}
     *
     * @throws ValidationException
     */
    public function verify(string $txHash, string $expectedEvent): array
    {
        $contract = strtolower((string) config('crowdchain.chain.contract_address'));
        $receipt = $this->reader->receipt($txHash);

        $fail = fn (string $message) => throw ValidationException::withMessages(['tx_hash' => $message]);

        if (! $receipt) {
            $fail('This transaction is not confirmed yet. Wait a few seconds and try again.');
        }

        if (($receipt['status'] ?? null) !== '0x1') {
            $fail('This transaction failed on the blockchain.');
        }

        if (strtolower((string) ($receipt['to'] ?? '')) !== $contract) {
            $fail('This transaction was not sent to the CrowdChain contract.');
        }

        $events = collect($receipt['logs'] ?? [])
            ->filter(fn (array $log) => strtolower($log['address']) === $contract)
            ->map(fn (array $log) => ($decoded = $this->decoder->decode($log)) ? $decoded + ['log' => $log] : null)
            ->filter()
            ->values()
            ->all();

        if (! collect($events)->contains(fn (array $e) => $e['event'] === $expectedEvent)) {
            $fail("This transaction did not emit {$expectedEvent}.");
        }

        return ['receipt' => $receipt, 'events' => $events];
    }
}
