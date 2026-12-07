import { ArrowDownToLine, BadgeCheck, CalendarPlus, CircleDot, FileCheck2, HandCoins, Megaphone, PencilLine, RotateCcw, Target } from 'lucide-react';
import { useState } from 'react';
import { EmptyState } from '@/components/common/EmptyState';
import { ErrorState } from '@/components/common/ErrorState';
import { LoadingSkeleton } from '@/components/common/LoadingSkeleton';
import { Pagination } from '@/components/common/Pagination';
import { TxLink } from '@/components/common/TxLink';
import { formatDateTime } from '@/lib/utils';
import { useTimeline } from './hooks';

const ICONS = {
    created: BadgeCheck,
    funded: Target,
    extended: CalendarPlus,
    donation: HandCoins,
    release: ArrowDownToLine,
    unfunded: RotateCcw,
    proof: FileCheck2,
    update: Megaphone,
    edit: PencilLine,
} as const;

/** Everything that happened to a campaign, newest first, with transaction links (FR-PM). */
export function Timeline({ campaignId }: { campaignId: string }) {
    const [page, setPage] = useState(1);
    const timeline = useTimeline(campaignId, page);

    if (timeline.isPending) return <LoadingSkeleton variant="table" count={4} />;
    if (timeline.isError) return <ErrorState error={timeline.error} onRetry={() => void timeline.refetch()} />;
    if (timeline.data.data.length === 0) return <EmptyState title="Nothing has happened yet" />;

    return (
        <div className="grid gap-4">
            <ol className="relative grid gap-5 border-l pl-6">
                {timeline.data.data.map((entry, i) => {
                    const Icon = ICONS[entry.type as keyof typeof ICONS] ?? CircleDot;
                    return (
                        <li key={`${entry.type}-${entry.at}-${i}`} className="relative">
                            <span className="absolute top-0.5 -left-[37px] flex size-7 items-center justify-center rounded-full border bg-background text-primary" aria-hidden>
                                <Icon className="size-3.5" />
                            </span>
                            <p className="font-medium">{entry.title}</p>
                            {entry.detail && <p className="text-sm break-words text-muted-foreground">{entry.detail}</p>}
                            <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                                {formatDateTime(entry.at)}
                                {entry.tx_hash && <TxLink hash={entry.tx_hash} />}
                            </p>
                        </li>
                    );
                })}
            </ol>
            <Pagination meta={timeline.data.meta} onPageChange={setPage} />
        </div>
    );
}
