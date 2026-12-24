import type * as React from 'react';
import { CalendarClock } from 'lucide-react';
import { MoneyDisplay } from '@/components/common/MoneyDisplay';
import { StatusBadge } from '@/components/common/StatusBadge';
import { TxLink } from '@/components/common/TxLink';
import { Button } from '@/components/ui/button';
import { weiToMyr } from '@/lib/money';
import { cn, formatDate, formatDateTime } from '@/lib/utils';
import type { Campaign, Stage } from '@/types/campaign';
import { scrollToDonate, stageFunding } from './stageFunding';

/** Stage numbers from the API start at 0 (on-chain index); people count from 1. */
export function stageNumber(sequence: number): number {
    return sequence + 1;
}

/**
 * Milestones (project) or weeks (weekly) with their release state (docs/20 §4
 * StageList). Shared by the public, fundraiser and admin screens.
 */
export function StageList({ campaign, stages, renderAction }: { campaign: Campaign; stages: Stage[]; renderAction?: (stage: Stage) => React.ReactNode }) {
    const weekly = campaign.type === 'weekly';

    if (stages.length === 0) return <p className="text-sm text-muted-foreground">No stages.</p>;

    // Project milestones fill in order from the raised amount (released once covered).
    const funding = weekly ? null : stageFunding(campaign, stages);

    return (
        <ol className="grid gap-3">
            {stages.map((stage, i) => {
                const f = funding?.[i];
                return (
                <li
                    key={stage.sequence}
                    id={`stage-${stage.sequence}`}
                    className={cn(
                        'flex gap-4 rounded-xl border bg-card p-4',
                        stage.status === 'released' && 'border-success/30',
                        f?.active && 'border-cc-magenta/50 shadow-[0_0_30px_-12px_rgba(192,38,211,0.7)]',
                    )}
                >
                    <span
                        className={cn(
                            'flex size-9 shrink-0 items-center justify-center rounded-full text-sm font-bold',
                            stage.status === 'released' ? 'bg-success-soft text-success' : 'bg-accent text-accent-foreground',
                        )}
                        aria-hidden
                    >
                        {stageNumber(stage.sequence)}
                    </span>
                    <div className="grid min-w-0 flex-1 gap-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="font-semibold">{weekly ? `Week ${stageNumber(stage.sequence)}` : stage.title}</p>
                            <span className="flex flex-wrap items-center gap-2">
                                {f?.active && !renderAction && <span className="rounded-full bg-cc-magenta/20 px-2.5 py-0.5 text-xs font-semibold text-cc-glow">Your donation goes here</span>}
                                {f?.funded && stage.status === 'pending' ? (
                                    <span className="rounded-full bg-success-soft px-2.5 py-0.5 text-xs font-semibold text-success">Funded · ready to release</span>
                                ) : (
                                    <StatusBadge kind="stage" status={stage.status} />
                                )}
                            </span>
                        </div>
                        {f && stage.status !== 'unfunded' && stage.status !== 'cancelled' && (
                            <div className="mt-1 grid gap-1">
                                <div className="h-2 overflow-hidden rounded-full bg-white/10" role="progressbar" aria-label={`${stage.title} funding`} aria-valuenow={f.pct} aria-valuemin={0} aria-valuemax={100}>
                                    <div
                                        className={cn('h-full rounded-full transition-[width] duration-700', f.funded ? 'bg-success' : 'bg-gradient-to-r from-cc-purple via-cc-magenta to-cc-glow')}
                                        style={{ width: `${f.pct}%` }}
                                    />
                                </div>
                                <span className="text-xs text-muted-foreground">
                                    {f.funded
                                        ? 'Fully funded'
                                        : campaign.rate_myr_per_eth
                                          ? `${f.pct}% funded · ≈ RM ${weiToMyr(f.amountWei - f.filledWei, campaign.rate_myr_per_eth)} to go`
                                          : `${f.pct}% funded`}
                                </span>
                            </div>
                        )}
                        {!weekly && stage.description && <p className="text-sm text-muted-foreground">{stage.description}</p>}
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
                            {stage.amount_wei ? (
                                <MoneyDisplay wei={stage.amount_wei} myrPerEth={campaign.rate_myr_per_eth ?? undefined} layout="inline" />
                            ) : (
                                stage.amount_myr && <span className="font-semibold text-foreground">RM {stage.amount_myr}</span>
                            )}
                            <span className="inline-flex items-center gap-1">
                                <CalendarClock className="size-3.5" aria-hidden />
                                {weekly ? `Release ${formatDate(stage.release_at)}` : `Expected ${formatDate(stage.due_date)}`}
                            </span>
                        </div>
                        {stage.released_at && (
                            <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                                Released {formatDateTime(stage.released_at)}
                                {stage.release_tx_hash && <TxLink hash={stage.release_tx_hash} />}
                            </p>
                        )}
                        {stage.proof_recorded_at && <p className="text-xs text-success">Proof of spending recorded on-chain {formatDate(stage.proof_recorded_at)}</p>}
                        {f?.active && !renderAction && campaign.status === 'active' && (
                            <Button size="sm" className="mt-2 justify-self-start" onClick={scrollToDonate}>
                                Donate now to this milestone
                            </Button>
                        )}
                        {renderAction?.(stage)}
                    </div>
                </li>
                );
            })}
        </ol>
    );
}
