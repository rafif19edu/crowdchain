import type * as React from 'react';
import { CalendarClock } from 'lucide-react';
import { MoneyDisplay } from '@/components/common/MoneyDisplay';
import { StatusBadge } from '@/components/common/StatusBadge';
import { TxLink } from '@/components/common/TxLink';
import { cn, formatDate, formatDateTime } from '@/lib/utils';
import type { Campaign, Stage } from '@/types/campaign';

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

    return (
        <ol className="grid gap-3">
            {stages.map((stage) => (
                <li key={stage.sequence} className={cn('flex gap-4 rounded-xl border bg-background p-4', stage.status === 'released' && 'border-success/30')}>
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
                            <StatusBadge kind="stage" status={stage.status} />
                        </div>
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
                        {renderAction?.(stage)}
                    </div>
                </li>
            ))}
        </ol>
    );
}
