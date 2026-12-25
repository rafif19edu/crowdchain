import { CalendarClock, HandHeart, Users } from 'lucide-react';
import { m } from 'motion/react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { formatMyr, percentOf, weiToMyr } from '@/lib/money';
import type { Campaign } from '@/types/campaign';
import { daysLeft } from './FundingProgress';
import { scrollToDonate } from './stageFunding';

function Stat({ icon: Icon, value, label }: { icon: typeof Users; value: string; label: string }) {
    return (
        <div className="grid justify-items-start gap-0.5">
            <span className="flex items-center gap-1.5 font-display text-lg font-bold tracking-[-0.02em] text-foreground">
                <Icon className="size-4 text-link" aria-hidden />
                {value}
            </span>
            <span className="text-xs text-muted-foreground">{label}</span>
        </div>
    );
}

/**
 * The big funding card on the campaign page: raised amount, a thick animated
 * bar, % funded, donor count and days left, with a "Donate now" button that
 * scrolls to the donate section at the bottom (needs a Motion LazyMotion parent).
 */
export function FundingHeroCard({ campaign, className }: { campaign: Campaign; className?: string }) {
    const raisedWei = campaign.raised.wei ?? '0';
    const goalWei = campaign.goal.wei ?? '0';
    const pct = percentOf(raisedWei, goalWei);
    const rate = campaign.rate_myr_per_eth;
    const raised = rate ? weiToMyr(raisedWei, rate) : campaign.raised.myr_approx ? formatMyr(campaign.raised.myr_approx) : '—';
    const goal = campaign.goal.myr_approx ? formatMyr(campaign.goal.myr_approx) : '—';
    const days = campaign.status === 'active' ? daysLeft(campaign.deadline_at) : null;
    const donors = campaign.donors_count ?? 0;
    const accepting = campaign.status === 'active';

    return (
        <Card className={`relative overflow-hidden border-cc-magenta/30 bg-gradient-to-b from-cc-purple/25 via-card to-card shadow-[0_0_60px_-20px_rgba(192,38,211,0.55)] ${className ?? ''}`}>
            <div aria-hidden className="pointer-events-none absolute -top-24 -right-16 size-56 rounded-full bg-cc-magenta/20 blur-3xl" />
            <CardContent className="relative grid gap-5">
                <div className="grid gap-1">
                    <span className="text-xs font-semibold tracking-[0.16em] text-link uppercase">Raised so far</span>
                    <span className="font-display text-[34px] leading-tight font-bold tracking-[-0.03em] text-foreground tabular-nums sm:text-[40px]">≈ RM {raised}</span>
                    <span className="text-sm text-muted-foreground">of RM {goal} goal</span>
                </div>

                <div
                    className="h-4 overflow-hidden rounded-full bg-track ring-1 ring-border"
                    role="progressbar"
                    aria-label="Funding progress"
                    aria-valuenow={pct}
                    aria-valuemin={0}
                    aria-valuemax={100}
                >
                    <m.div
                        className="relative h-full rounded-full bg-gradient-to-r from-cc-purple via-cc-magenta to-cc-glow shadow-[0_0_18px_rgba(232,121,249,0.7)]"
                        initial={{ width: 0 }}
                        animate={{ width: `${Math.max(pct, pct > 0 ? 2 : 0)}%` }}
                        transition={{ duration: 1.2, ease: [0.22, 1, 0.36, 1], delay: 0.15 }}
                    >
                        <span className="motion-loop absolute inset-0 animate-[cc-shimmer_2.4s_linear_infinite] bg-[linear-gradient(110deg,transparent_25%,rgba(255,255,255,0.35)_50%,transparent_75%)] bg-[length:200%_100%]" />
                    </m.div>
                </div>

                <div className="grid grid-cols-3 gap-3">
                    <Stat icon={HandHeart} value={`${pct}%`} label="funded" />
                    <Stat icon={Users} value={donors.toLocaleString('en-MY')} label={donors === 1 ? 'donor' : 'donors'} />
                    <Stat icon={CalendarClock} value={days === null ? '—' : String(days)} label={days === null ? 'closed' : days === 1 ? 'day left' : 'days left'} />
                </div>

                <Button size="lg" className="donate-glow w-full text-base" onClick={scrollToDonate} disabled={!accepting}>
                    {accepting ? 'Donate now' : 'Not accepting donations'}
                </Button>
            </CardContent>
        </Card>
    );
}
