import { CheckCircle2, FileLock2 } from 'lucide-react';
import { m, useReducedMotion } from 'motion/react';
import type * as React from 'react';
import { MoneyDisplay } from '@/components/common/MoneyDisplay';
import { TxLink } from '@/components/common/TxLink';
import { cn } from '@/lib/utils';
import type { ChainActivity } from '../hooks';

/** "3 min ago" for a recent ISO time. */
export function timeAgo(iso: string, now = Date.now()): string {
    const seconds = Math.round((new Date(iso).getTime() - now) / 1000);
    const rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
    const steps: [Intl.RelativeTimeFormatUnit, number][] = [
        ['day', 86_400],
        ['hour', 3_600],
        ['minute', 60],
    ];
    for (const [unit, size] of steps) {
        if (Math.abs(seconds) >= size) return rtf.format(Math.round(seconds / size), unit);
    }
    return 'just now';
}

/** A glass card that floats gently (it stays still with reduced motion). */
export function FloatingCard({ children, className, delay = 0 }: { children: React.ReactNode; className?: string; delay?: number }) {
    const reduce = useReducedMotion();
    return (
        <m.div
            className={cn('glass w-64 rounded-2xl p-4 text-left shadow-[0_20px_50px_rgba(15,10,31,0.6)]', className)}
            initial={{ opacity: 0, y: 16, scale: 0.96 }}
            animate={reduce ? { opacity: 1, y: 0, scale: 1 } : { opacity: 1, y: [0, -10, 0], scale: 1 }}
            transition={
                reduce
                    ? { duration: 0.4, delay }
                    : { opacity: { duration: 0.6, delay }, scale: { duration: 0.6, delay }, y: { duration: 6, delay, repeat: Infinity, ease: 'easeInOut' } }
            }
        >
            {children}
        </m.div>
    );
}

/** One real, confirmed donation: amount in RM, campaign, and its transaction hash. */
export function DonationTxCard({ activity, className, delay }: { activity: ChainActivity; className?: string; delay?: number }) {
    return (
        <FloatingCard className={className} delay={delay}>
            <p className="flex items-center gap-1.5 text-xs font-semibold text-success">
                <CheckCircle2 className="size-3.5" aria-hidden />
                Donation confirmed
            </p>
            <MoneyDisplay wei={activity.amount.wei ?? '0'} myr={activity.amount.myr_approx} className="mt-2 block font-display text-lg text-foreground" />
            <p className="mt-1 truncate text-xs text-muted-foreground" title={activity.campaignTitle}>
                {activity.campaignTitle}
            </p>
            <p className="mt-2 flex items-center justify-between gap-2 text-xs">
                <TxLink hash={activity.tx_hash} className="text-xs text-link" />
                <span className="text-muted-foreground">{timeAgo(activity.confirmed_at)}</span>
            </p>
        </FloatingCard>
    );
}

/** The escrow contract that holds every donation. */
export function ContractCard({ address, network, className, delay }: { address: string; network: string; className?: string; delay?: number }) {
    return (
        <FloatingCard className={className} delay={delay}>
            <p className="flex items-center gap-1.5 text-xs font-semibold text-link">
                <FileLock2 className="size-3.5" aria-hidden />
                Escrow smart contract
            </p>
            <p className="mt-2">
                <TxLink hash={address} kind="address" className="text-sm text-foreground" />
            </p>
            <p className="mt-1 text-xs text-muted-foreground">{network}</p>
        </FloatingCard>
    );
}
