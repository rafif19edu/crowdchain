import { useEthMyrRate } from '@/features/meta/hooks';
import { formatMyr, weiToMyr } from '@/lib/money';
import { cn } from '@/lib/utils';

interface MoneyDisplayProps {
    /** Amount in wei, as the API sends it (string). */
    wei: string;
    /** Use a fixed rate (e.g. the campaign's approval rate) instead of the live one. */
    myrPerEth?: string;
    /** An RM amount already worked out by the server (e.g. stored with a donation). */
    myr?: string | null;
    /** Kept for callers: both layouts now show a single RM line. */
    layout?: 'stacked' | 'inline';
    className?: string;
}

/**
 * Money format (docs/20 §2): "≈ RM 2,700.00". The front end shows money only in
 * ringgit; the crypto amount stays on-chain and in MetaMask. Until the rate has
 * loaded, a dash stands in for the number.
 */
export function MoneyDisplay({ wei, myrPerEth, myr: fixedMyr, className }: MoneyDisplayProps) {
    const live = useEthMyrRate();
    const rate = myrPerEth ?? live.data?.myr_per_eth;
    const myr = fixedMyr ? `≈ RM ${formatMyr(fixedMyr)}` : rate ? `≈ RM ${weiToMyr(wei, rate)}` : 'RM —';

    return <span className={cn('font-semibold tabular-nums', className)}>{myr}</span>;
}
