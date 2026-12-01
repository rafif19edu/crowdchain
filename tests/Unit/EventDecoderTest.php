<?php

use App\Services\Chain\EventDecoder;

it('decodes CampaignCreated from a real receipt', function () {
    $f = chainFixture();
    $event = (new EventDecoder)->decode($f['createProject']['receipt']['logs'][0]);

    expect($event['event'])->toBe('CampaignCreated')
        ->and($event['args'])->toBe([
            'id' => '1',
            'fundraiser' => strtolower($f['fundraiser']),
            'ctype' => '0',
            'goal' => '1000000000000000000',
            'deadline' => (string) $f['createProject']['deadline'],
            'docsHash' => '0x'.str_repeat('ab', 32),
        ]);
});

it('decodes DonationReceived and CampaignFunded from one receipt', function () {
    $f = chainFixture();
    $decoder = new EventDecoder;
    [$donation, $funded] = array_map(fn ($log) => $decoder->decode($log), $f['donateFunds']['receipt']['logs']);

    expect($donation)->toBe(['event' => 'DonationReceived', 'args' => [
        'id' => '1', 'donor' => strtolower($f['donorB']), 'amount' => '750000000000000000',
    ]])->and($funded)->toBe(['event' => 'CampaignFunded', 'args' => ['id' => '1']]);
});

it('decodes DeadlineExtended and ignores unknown events', function () {
    $f = chainFixture();
    $extended = (new EventDecoder)->decode($f['extend']['receipt']['logs'][0]);

    expect($extended['event'])->toBe('DeadlineExtended')
        ->and($extended['args']['newDeadline'])->toBe((string) ($f['createProject']['deadline'] + 30 * 86400))
        ->and((new EventDecoder)->decode(['topics' => ['0x'.str_repeat('0', 64)], 'data' => '0x']))->toBeNull();
});
