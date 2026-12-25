import { ArrowRight, CalendarClock, Target } from 'lucide-react';
import { m } from 'motion/react';
import { Button } from '@/components/ui/button';
import { weiToMyr } from '@/lib/money';
import { formatDate } from '@/lib/utils';
import type { Campaign } from '@/types/campaign';
import { stageNumber } from './StageList';
import { activeStage, scrollToDonate } from './stageFunding';

/**
 * About tab: the milestone (or week) a new donation fills, with its own bar,
 * "Donate now" (scrolls to the donate section) and "See all" (opens the
 * Milestones tab). Needs a Motion LazyMotion parent.
 */
export function ActiveStageCard({ campaign, onSeeAll }: { campaign: Campaign; onSeeAll: () => void }) {
    const weekly = campaign.type === 'weekly';
    const active = activeStage(campaign);
    const rate = campaign.rate_myr_per_eth;
    const total = campaign.stages?.length ?? 0;

    if (total === 0) return null;
    if (!active) {
        return (
            <section className="flex items-center justify-between gap-3 rounded-xl border border-success/30 bg-success-soft/40 p-4">
                <p className="text-sm font-semibold text-success">Every {weekly ? 'week' : 'milestone'} is funded. Thank you, donors!</p>
                <Button variant="ghost" size="sm" onClick={onSeeAll}>
                    See all <ArrowRight aria-hidden />
                </Button>
            </section>
        );
    }

    const { stage, pct, amountWei, filledWei } = active;
    const toGo = rate ? weiToMyr(amountWei - filledWei, rate) : null;
    const amount = rate ? weiToMyr(amountWei, rate) : stage.amount_myr;

    return (
        <section aria-labelledby="active-stage-heading" className="relative grid gap-4 overflow-hidden rounded-2xl border border-cc-magenta/40 bg-gradient-to-br from-cc-purple/30 via-card to-card p-5">
            <div aria-hidden className="pointer-events-none absolute -bottom-20 -left-10 size-48 rounded-full bg-cc-magenta/15 blur-3xl" />
            <div className="relative flex flex-wrap items-center justify-between gap-2">
                <p className="flex items-center gap-2 text-xs font-semibold tracking-[0.16em] text-link uppercase">
                    <Target className="size-4" aria-hidden />
                    Active {weekly ? 'week' : 'milestone'} · {stageNumber(stage.sequence)} of {total}
                </p>
                <Button variant="ghost" size="sm" className="-mr-2" onClick={onSeeAll}>
                    See all <ArrowRight aria-hidden />
                </Button>
            </div>

            <div className="relative flex items-start gap-4">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-cc-magenta/25 font-display text-lg font-bold text-foreground ring-2 ring-cc-magenta/50">
                    {stageNumber(stage.sequence)}
                </span>
                <div className="grid min-w-0 gap-1">
                    <h2 id="active-stage-heading" className="text-lg leading-tight font-bold text-foreground">
                        {weekly ? `Week ${stageNumber(stage.sequence)}` : stage.title}
                    </h2>
                    {!weekly && stage.description && <p className="text-sm text-muted-foreground">{stage.description}</p>}
                    <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
                        <span className="font-semibold text-foreground">≈ RM {amount}</span>
                        <span className="inline-flex items-center gap-1">
                            <CalendarClock className="size-3.5" aria-hidden />
                            {weekly ? `Release ${formatDate(stage.release_at)}` : `Expected ${formatDate(stage.due_date)}`}
                        </span>
                    </p>
                </div>
            </div>

            <div className="relative grid gap-1.5">
                <div className="h-3 overflow-hidden rounded-full bg-track" role="progressbar" aria-label="Active milestone funding" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
                    <m.div
                        className="h-full rounded-full bg-gradient-to-r from-cc-purple via-cc-magenta to-cc-glow"
                        initial={{ width: 0 }}
                        whileInView={{ width: `${pct}%` }}
                        viewport={{ once: true }}
                        transition={{ duration: 1, ease: [0.22, 1, 0.36, 1] }}
                    />
                </div>
                <div className="flex justify-between text-sm">
                    <span className="font-semibold text-foreground">{pct}% funded</span>
                    {toGo && <span className="text-muted-foreground">≈ RM {toGo} to go</span>}
                </div>
            </div>

            {campaign.status === 'active' && (
                <Button className="donate-glow relative w-full sm:w-auto sm:justify-self-start" onClick={scrollToDonate}>
                    Donate now to this {weekly ? 'week' : 'milestone'}
                </Button>
            )}
        </section>
    );
}
