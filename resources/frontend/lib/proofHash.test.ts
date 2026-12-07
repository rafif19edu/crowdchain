import { describe, expect, it } from 'vitest';
import { combinedProofHash, sha256Hex } from './proofHash';

describe('proof hash in the browser (D-69)', () => {
    it('hashes bytes like sha256sum', async () => {
        expect(await sha256Hex(new TextEncoder().encode('abc'))).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
    });

    it('matches the PHP formula: sha256 of the joined lower-case hex strings', async () => {
        // php -r "echo '0x'.hash('sha256', strtolower('ABC'.'def'));"
        expect(await combinedProofHash(['ABC', 'def'])).toBe(`0x${await sha256Hex(new TextEncoder().encode('abcdef'))}`);
        // Reference value computed by PHP: '0x'.hash('sha256', str_repeat('a',64).str_repeat('b',64))
        expect(await combinedProofHash(['a'.repeat(64), 'B'.repeat(64)])).toBe('0xfa0dafbf43f1f551e536353e9d1a942a8e86e41a0b58dfeaf264ef217f6b862a');
    });
});
