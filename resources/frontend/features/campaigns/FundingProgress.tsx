import { m } from 'motion/react';
import { MoneyDisplay } from '@/components/common/MoneyDisplay';
import { percentOf } from '@/lib/money';
import { cn } from '@/lib/utils';
import type { Campaign } from '@/types/campaign';

/** Whole days until the deadline (0 when passed). */
export function daysLeft(deadline: string | null, now = new Date()): number | null {
    if (!deadline) return null;
    return Math.max(0, Math.ceil((new Date(deadline).getTime() - now.getTime()) / 86_400_000));
}

/** Raised vs goal with a progress bar (in ringgit). `animated` grows the bar into view (inside a Motion LazyMotion). */
export function FundingProgress({ campaign, size = 'md', animated = false }: { campaign: Campaign; size?: 'sm' | 'md'; animated?: boolean }) {
    const raised = campaign.raised.wei ?? '0';
    const goal = campaign.goal.wei ?? '0';
    const pct = percentOf(raised, goal);
    const days = campaign.status === 'active' ? daysLeft(campaign.deadline_at) : null;

    return (
        <div className="grid gap-2">
            <div
                className={cn('overflow-hidden rounded-full bg-accent', size === 'sm' ? 'h-2' : 'h-3')}
                role="progressbar"
                aria-label="Funding progress"
                aria-valuenow={pct}
                aria-valuemin={0}
                aria-valuemax={100}
            >
                {animated ? (
                    <m.div
                        className="h-full rounded-full bg-gradient-to-r from-cc-purple via-cc-magenta to-cc-glow"
                        initial={{ width: 0 }}
                        whileInView={{ width: `${pct}%` }}
                        viewport={{ once: true }}
                        transition={{ duration: 1.1, ease: [0.22, 1, 0.36, 1], delay: 0.2 }}
                    />
                ) : (
                    <div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${pct}%` }} />
                )}
            </div>
            <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
                <span className="grid">
                    <MoneyDisplay wei={raised} myrPerEth={campaign.rate_myr_per_eth ?? undefined} layout="inline" className={size === 'sm' ? 'text-sm' : ''} />
                    <span className="text-xs text-muted-foreground">
                        {pct}% of {campaign.goal.myr_approx ? `≈ RM ${Number(campaign.goal.myr_approx).toLocaleString('en-MY', { minimumFractionDigits: 2 })}` : 'RM —'} goal
                    </span>
                </span>
                {days !== null && <span className="text-xs font-medium text-muted-foreground">{days === 0 ? 'Ends today' : `${days} day${days === 1 ? '' : 's'} left`}</span>}
            </div>
        </div>
    );
}
