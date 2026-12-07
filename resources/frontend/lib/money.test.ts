import { describe, expect, it } from 'vitest';
import { ethToWei, formatEth, formatMyr, myrToWei, percentOf, weiToMyr } from './money';

describe('money helpers (bigint, no floats)', () => {
    it('formats wei as ETH with 4 decimals, rounding half-up', () => {
        expect(formatEth('250000000000000000')).toBe('0.2500');
        expect(formatEth('0')).toBe('0.0000');
        expect(formatEth('123456789000000000000')).toBe('123.4568');
        expect(formatEth('1234000000000000000000')).toBe('1,234.0000');
        expect(formatEth('1', 18)).toBe('0.000000000000000001');
    });

    it('converts wei to RM with 2 decimals', () => {
        expect(weiToMyr('250000000000000000', '10800.00')).toBe('2,700.00');
        expect(weiToMyr('1000000000000000000', '10800')).toBe('10,800.00');
        // 0.0001 ETH × 10,800.55 = 1.080055 → 1.08
        expect(weiToMyr('100000000000000', '10800.55')).toBe('1.08');
        // 0.1 + 0.2 ETH stays exact.
        expect(weiToMyr((100000000000000000n + 200000000000000000n).toString(), '10000')).toBe('3,000.00');
    });

    it('parses what a user types into wei', () => {
        expect(ethToWei('0.25')).toBe('250000000000000000');
        expect(ethToWei('1')).toBe('1000000000000000000');
        expect(ethToWei('.5')).toBe('500000000000000000');
        expect(ethToWei('0.000000000000000001')).toBe('1');
    });

    it('rejects invalid amounts', () => {
        expect(() => ethToWei('abc')).toThrow();
        expect(() => ethToWei('')).toThrow();
        expect(() => ethToWei('-1')).toThrow();
        expect(() => ethToWei('0.0000000000000000001')).toThrow(/18 decimal/);
        expect(() => formatEth('1.5')).toThrow();
    });

    it('computes a bounded percentage', () => {
        expect(percentOf('50', '200')).toBe(25);
        expect(percentOf('300', '200')).toBe(100);
        expect(percentOf('5', '0')).toBe(0);
    });
});

describe('RM entered by donors', () => {
    it('converts RM to wei, rounding down', () => {
        expect(myrToWei('2700', '10800')).toBe('250000000000000000');
        expect(myrToWei('50', '10800.00')).toBe('4629629629629629');
        expect(myrToWei('0.01', '10800')).toBe('925925925925');
        expect(() => myrToWei('10', '0')).toThrow();
    });

    it('formats server RM amounts', () => {
        expect(formatMyr('2700.5')).toBe('2,700.50');
        expect(formatMyr('1080')).toBe('1,080.00');
        expect(formatMyr('0.00')).toBe('0.00');
    });
});
