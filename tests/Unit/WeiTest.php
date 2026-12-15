<?php

use App\Support\Wei;

it('converts RM to wei and back without floating-point error', function () {
    expect(Wei::fromMyr('10800', '10800'))->toBe('1000000000000000000')
        ->and(Wei::fromMyr('50', '10800'))->toBe('4629629629629629')   // rounded down
        ->and(Wei::toMyr('4629629629629629', '10800'))->toBe('50.00')
        ->and(Wei::toEth('250000000000000000'))->toBe('0.25')
        ->and(Wei::toEth('1000000000000000000'))->toBe('1.0');
});

it('does exact big-number arithmetic and hex conversion', function () {
    expect(Wei::add('1', '2', '3'))->toBe('6')
        ->and(Wei::sub('1000000000000000000', '1'))->toBe('999999999999999999')
        ->and(Wei::compare('2', '10'))->toBe(-1)
        ->and(Wei::fromHex('0x0de0b6b3a7640000'))->toBe('1000000000000000000')
        ->and(Wei::fromHex('0x0'))->toBe('0')
        ->and(Wei::toHex('255'))->toBe('0xff');
});

it('formats amounts as ringgit for text users read', function () {
    expect(Wei::rm('1234.5'))->toBe('RM 1,234.50')
        ->and(Wei::rm('0'))->toBe('RM 0.00')
        ->and(Wei::toRm('250000000000000000', '10800.00'))->toBe('RM 2,700.00')
        ->and(Wei::toRm('250000000000000000', null))->toBe('RM —');
});
