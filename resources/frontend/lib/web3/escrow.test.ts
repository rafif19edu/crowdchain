import { describe, expect, it } from 'vitest';
import artifact from './abi/CrowdChainEscrow.json';
import { CONTRACT_ERRORS, contractErrorName, escrowInterface, toTxError } from './escrow';

describe('escrow ABI (Q97)', () => {
    it('contains every function and error the SPA uses', () => {
        const abi = artifact.abi as { type: string; name?: string }[];
        const names = new Set(abi.map((x) => x.name));
        for (const fn of ['donate', 'createCampaign', 'releaseStage', 'recordProof', 'claimRefund', 'refundableOf', 'paused']) expect(names).toContain(fn);
        const errors = abi.filter((x) => x.type === 'error').map((x) => x.name!);
        for (const error of errors) expect(CONTRACT_ERRORS, `missing a message for ${error}`).toHaveProperty(error);
    });
});

describe('contract errors in plain English', () => {
    it('reads a custom error from revert data', () => {
        const data = escrowInterface.encodeErrorResult('GoalExceeded', []);
        expect(contractErrorName({ data })).toBe('GoalExceeded');
        expect(contractErrorName({ info: { error: { data: { data } } } })).toBe('GoalExceeded');
        expect(toTxError({ data }).message).toMatch(/more than the campaign still needs/);
    });

    it('uses the error ethers already decoded', () => {
        expect(toTxError({ revert: { name: 'DeadlinePassed' } }).message).toMatch(/has ended/);
        expect(toTxError({ revert: { name: 'EnforcedPause' } }).message).toMatch(/paused/);
    });

    it('falls back to wallet errors', () => {
        expect(toTxError({ code: 'ACTION_REJECTED' }).message).toMatch(/cancelled/);
        expect(contractErrorName({ data: '0x12345678' })).toBeNull();
    });
});
