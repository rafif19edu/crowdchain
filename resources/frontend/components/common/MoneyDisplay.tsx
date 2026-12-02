import { useEthMyrRate } from '@/features/meta/hooks';
import { formatEth, formatMyr, weiToMyr } from '@/lib/money';
import { cn } from '@/lib/utils';

interface MoneyDisplayProps {
    /** Amount in wei, as the API sends it (string). */
    wei: string;
    /** Use a fixed rate (e.g. the campaign's approval rate) instead of the live one. */
    myrPerEth?: string;
    /** An RM amount already worked out by the server (e.g. stored with a donation). */
    myr?: string | null;
    /** "stacked": RM on top, ETH below (cards). "inline": one line (tables). */
    layout?: 'stacked' | 'inline';
    className?: string;
}

/**
 * Money format (docs/20 §2): "≈ RM 2,700.00" (approximate, from the rate) with
 * the exact ETH amount as secondary text. Without a rate, only ETH is shown.
 */
export function MoneyDisplay({ wei, myrPerEth, myr: fixedMyr, layout = 'stacked', className }: MoneyDisplayProps) {
    const live = useEthMyrRate();
    const rate = myrPerEth ?? live.data?.myr_per_eth;
    const eth = `${formatEth(wei)} ETH`;
    const myr = fixedMyr ? `≈ RM ${formatMyr(fixedMyr)}` : rate ? `≈ RM ${weiToMyr(wei, rate)}` : null;

    if (layout === 'inline') {
        return (
            <span className={cn('tabular-nums', className)}>
                {myr ? (
                    <>
                        <span className="font-semibold">{myr}</span> <span className="text-muted-foreground">· {eth}</span>
                    </>
                ) : (
                    <span className="font-semibold">{eth}</span>
                )}
            </span>
        );
    }

    return (
        <span className={cn('inline-flex flex-col tabular-nums', className)}>
            <span className="font-semibold">{myr ?? eth}</span>
            {myr && <span className="text-sm text-muted-foreground">{eth}</span>}
        </span>
    );
}
