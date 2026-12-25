import { describe, expect, it } from 'vitest';
import { makeCampaign, makeStage } from '@/test/fixtures';
import { activeStage, stageFunding } from './stageFunding';

const E = (eth: number) => (BigInt(Math.round(eth * 100)) * 10n ** 16n).toString();

describe('stageFunding (D-120)', () => {
    const stages = [makeStage({ sequence: 0, amount_wei: E(0.3) }), makeStage({ sequence: 1, amount_wei: E(0.4) }), makeStage({ sequence: 2, amount_wei: E(0.3) })];

    it('fills milestones in order from the raised amount', () => {
        const c = makeCampaign({ raised: { wei: E(0.5), eth: '0.5', myr_approx: null }, stages });
        const f = stageFunding(c);
        expect(f.map((s) => s.pct)).toEqual([100, 50, 0]);
        expect(f.map((s) => s.funded)).toEqual([true, false, false]);
        expect(f.map((s) => s.active)).toEqual([false, true, false]);
        expect(activeStage(c)?.stage.sequence).toBe(1);
    });

    it('has no active milestone once every one is covered', () => {
        const c = makeCampaign({ raised: { wei: E(1), eth: '1', myr_approx: null }, stages });
        expect(activeStage(c)).toBeNull();
    });

    it('skips unfunded or cancelled milestones when choosing the active one', () => {
        const c = makeCampaign({ raised: { wei: '0', eth: '0', myr_approx: null }, stages: [makeStage({ sequence: 0, status: 'unfunded' }), makeStage({ sequence: 1 })] });
        expect(activeStage(c)?.stage.sequence).toBe(1);
    });
});
