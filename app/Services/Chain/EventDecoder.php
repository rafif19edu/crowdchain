<?php

namespace App\Services\Chain;

use App\Support\Wei;
use kornrunner\Keccak;

/**
 * Decodes CrowdChainEscrow event logs (docs/12 §3). Only the event types the
 * contract emits are listed; anything else (e.g. OpenZeppelin's Paused) is
 * ignored by returning null.
 */
class EventDecoder
{
    /** name => [signature, [[argName, type, indexed], ...]] */
    private const EVENTS = [
        'CampaignCreated' => ['CampaignCreated(uint256,address,uint8,uint256,uint64,bytes32)', [
            ['id', 'uint', true], ['fundraiser', 'address', true], ['ctype', 'uint', false],
            ['goal', 'uint', false], ['deadline', 'uint', false], ['docsHash', 'bytes32', false],
        ]],
        'DonationReceived' => ['DonationReceived(uint256,address,uint256)', [
            ['id', 'uint', true], ['donor', 'address', true], ['amount', 'uint', false],
        ]],
        'CampaignFunded' => ['CampaignFunded(uint256)', [['id', 'uint', true]]],
        'DeadlineExtended' => ['DeadlineExtended(uint256,uint64)', [['id', 'uint', true], ['newDeadline', 'uint', false]]],
        'CampaignFinalized' => ['CampaignFinalized(uint256,uint8,uint8,uint256)', [
            ['id', 'uint', true], ['state', 'uint', false], ['fundableStages', 'uint', false], ['refundPool', 'uint', false],
        ]],
        'StageReleased' => ['StageReleased(uint256,uint8,uint256,address)', [
            ['id', 'uint', true], ['stage', 'uint', true], ['amount', 'uint', false], ['fundraiser', 'address', false],
        ]],
        'StageUnfunded' => ['StageUnfunded(uint256,uint8)', [['id', 'uint', true], ['stage', 'uint', true]]],
        'ProofRecorded' => ['ProofRecorded(uint256,uint8,bytes32)', [['id', 'uint', true], ['stage', 'uint', true], ['proofHash', 'bytes32', false]]],
        'CampaignCancelled' => ['CampaignCancelled(uint256,uint256)', [['id', 'uint', true], ['refundPool', 'uint', false]]],
        'CampaignCompleted' => ['CampaignCompleted(uint256,uint256)', [['id', 'uint', true], ['refundPool', 'uint', false]]],
        'RefundClaimed' => ['RefundClaimed(uint256,address,uint256)', [['id', 'uint', true], ['donor', 'address', true], ['amount', 'uint', false]]],
        // OpenZeppelin Pausable (contract-wide, no campaign id)
        'Paused' => ['Paused(address)', [['account', 'address', false]]],
        'Unpaused' => ['Unpaused(address)', [['account', 'address', false]]],
    ];

    /** @var array<string, string>|null topic0 => name */
    private ?array $topics = null;

    public static function topic(string $eventName): string
    {
        return '0x'.Keccak::hash(self::EVENTS[$eventName][0], 256);
    }

    /**
     * @param  array{topics: array<int, string>, data: string}  $log  a JSON-RPC log object
     * @return array{event: string, args: array<string, string>}|null
     */
    public function decode(array $log): ?array
    {
        $name = $this->names()[strtolower($log['topics'][0] ?? '')] ?? null;

        if ($name === null) {
            return null;
        }

        $topics = array_slice($log['topics'], 1);
        $words = str_split(preg_replace('/^0x/i', '', $log['data'] ?? '') ?: '', 64);
        $args = [];

        foreach (self::EVENTS[$name][1] as [$arg, $type, $indexed]) {
            $raw = $indexed ? array_shift($topics) : '0x'.array_shift($words);
            $args[$arg] = $this->value($type, (string) $raw);
        }

        return ['event' => $name, 'args' => $args];
    }

    private function value(string $type, string $word): string
    {
        $hex = strtolower(preg_replace('/^0x/i', '', $word) ?: '');

        return match ($type) {
            'address' => '0x'.substr(str_pad($hex, 64, '0', STR_PAD_LEFT), -40),
            'bytes32' => '0x'.str_pad($hex, 64, '0', STR_PAD_LEFT),
            default => Wei::fromHex($hex),
        };
    }

    /** @return array<string, string> */
    private function names(): array
    {
        return $this->topics ??= collect(array_keys(self::EVENTS))
            ->mapWithKeys(fn (string $name) => [self::topic($name) => $name])
            ->all();
    }
}
