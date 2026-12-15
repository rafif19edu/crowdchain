/**
 * Money helpers (docs/20 §2). Amounts travel as wei strings and are handled with
 * BigInt, never floating point, so 0.1 + 0.2 problems cannot happen.
 *   ETH is exact (on-chain). RM is approximate (from the rate) and always shown with "≈".
 */

const WEI_PER_ETH = 10n ** 18n;

function toBigInt(wei: string | bigint): bigint {
    if (typeof wei === 'bigint') return wei;
    if (!/^\d+$/.test(wei)) throw new Error(`Invalid wei amount: "${wei}"`);
    return BigInt(wei);
}

function groupThousands(digits: string): string {
    return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

/** Divide and round half-up to `decimals` places, returning "int.frac". */
function divideRounded(numerator: bigint, denominator: bigint, decimals: number): string {
    const scale = 10n ** BigInt(decimals);
    const scaled = (numerator * scale * 2n + denominator) / (denominator * 2n);
    const intPart = scaled / scale;
    const fracPart = (scaled % scale).toString().padStart(decimals, '0');
    return decimals > 0 ? `${intPart}.${fracPart}` : intPart.toString();
}

/** 250000000000000000 → "0.2500" (4 decimals by default, like the mockups). */
export function formatEth(wei: string | bigint, decimals = 4): string {
    const [intPart = '0', frac] = divideRounded(toBigInt(wei), WEI_PER_ETH, decimals).split('.');
    return frac === undefined ? groupThousands(intPart) : `${groupThousands(intPart)}.${frac}`;
}

/** Parse a decimal rate such as "10800.00" into an exact fraction (numerator, denominator). */
function parseDecimal(value: string): [bigint, bigint] {
    const match = /^(\d+)(?:\.(\d+))?$/.exec(value.trim());
    if (!match) throw new Error(`Invalid decimal: "${value}"`);
    const frac = match[2] ?? '';
    return [BigInt(match[1] + frac), 10n ** BigInt(frac.length)];
}

/** wei × (RM per ETH) → "2,700.00" (2 decimals, half-up). */
export function weiToMyr(wei: string | bigint, myrPerEth: string): string {
    const [rateNum, rateDen] = parseDecimal(myrPerEth);
    const [intPart = '0', frac = '00'] = divideRounded(toBigInt(wei) * rateNum, WEI_PER_ETH * rateDen, 2).split('.');
    return `${groupThousands(intPart)}.${frac}`;
}

/** "0.25" (what a user types) → "250000000000000000". Throws on more than 18 decimals. */
export function ethToWei(eth: string): string {
    const match = /^(\d*)(?:\.(\d*))?$/.exec(eth.trim());
    if (!match || (match[1] === '' && (match[2] ?? '') === '')) throw new Error(`Invalid ETH amount: "${eth}"`);
    const frac = match[2] ?? '';
    if (frac.length > 18) throw new Error('ETH has at most 18 decimal places.');
    return (BigInt(match[1] || '0') * WEI_PER_ETH + BigInt(frac.padEnd(18, '0') || '0')).toString();
}

/** Percentage of `part` over `whole`, 0–100, rounded down (for progress bars). */
export function percentOf(part: string | bigint, whole: string | bigint): number {
    const w = toBigInt(whole);
    if (w === 0n) return 0;
    const pct = Number((toBigInt(part) * 100n) / w);
    return Math.max(0, Math.min(100, pct));
}

/** "2700.5" → "2,700.50" (an RM amount the server already computed). */
export function formatMyr(value: string): string {
    const [intPart = '0', frac = ''] = value.trim().split('.');
    return `${groupThousands(intPart.replace(/^0+(?=\d)/, ''))}.${frac.padEnd(2, '0').slice(0, 2)}`;
}

/** RM typed by a donor → wei at the given rate, rounded down so the donor never sends more than they typed. */
export function myrToWei(myr: string, myrPerEth: string): string {
    const [myrNum, myrDen] = parseDecimal(myr);
    const [rateNum, rateDen] = parseDecimal(myrPerEth);
    if (rateNum === 0n) throw new Error('The exchange rate cannot be zero.');
    return ((myrNum * rateDen * WEI_PER_ETH) / (myrDen * rateNum)).toString();
}

/** wei → "RM 2,700.00" at the given rate (RM per ETH). The front end shows money only in ringgit. */
export function formatRm(wei: string | bigint, myrPerEth: string): string {
    return `RM ${weiToMyr(wei, myrPerEth)}`;
}
