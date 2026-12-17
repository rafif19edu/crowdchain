import { AlertTriangle, ArrowRight, CheckCircle2 } from 'lucide-react';
import { Link, useSearchParams } from 'react-router';
import { EmptyState } from '@/components/common/EmptyState';
import { ErrorState } from '@/components/common/ErrorState';
import { LoadingSkeleton } from '@/components/common/LoadingSkeleton';
import { PageHeader } from '@/components/common/PageHeader';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn, formatDateTime } from '@/lib/utils';
import type { PendingAction } from '@/types/campaign';
import { usePendingActions } from './hooks';

const TYPES: { type: PendingAction['type']; label: string }[] = [
    { type: 'proof_overdue', label: 'Proof overdue' },
    { type: 'settle', label: 'Settle' },
    { type: 'weekly_due', label: 'Weekly due' },
    { type: 'release_request', label: 'Release requests' },
    { type: 'proof', label: 'Proofs' },
    { type: 'campaign', label: 'Campaigns' },
    { type: 'organization', label: 'Organisations' },
    { type: 'extension', label: 'Extensions' },
];

export const PENDING_TYPE_LABELS: Record<string, string> = Object.fromEntries(TYPES.map((t) => [t.type, t.label]));

/** Where each item is resolved (Q116). Release and settle open their dialog directly. */
export function actionLink(item: PendingAction): { to: string; label: string } {
    const campaign = `/admin/campaigns/${item.campaign_id}`;
    switch (item.type) {
        case 'settle':
            return { to: `${campaign}?settle=1`, label: 'Settle' };
        case 'weekly_due':
            return item.action === 'release' || item.action === 'mark_unfunded'
                ? { to: `${campaign}?release=${item.stage}`, label: item.action === 'release' ? 'Release' : 'Mark unfunded' }
                : { to: campaign, label: 'Open campaign' };
        case 'release_request':
            return { to: `${campaign}?release=${item.stage}`, label: 'Review release' };
        case 'proof':
            return { to: `/admin/proofs/${item.proof_id}`, label: 'Review proof' };
        case 'organization':
            return { to: `/admin/organizations/${item.organization_id}`, label: 'Verify' };
        case 'extension':
            return { to: campaign, label: 'Review extension' };
        case 'campaign':
            return { to: campaign, label: 'Review campaign' };
        default:
            return { to: campaign, label: 'Open campaign' };
    }
}

/** /admin/pending — S12, the admin's work queue, urgent first (FR-FR-12). */
export function PendingActionsPage() {
    const [params, setParams] = useSearchParams();
    const type = params.get('type') ?? '';
    const pending = usePendingActions();

    if (pending.isPending) return <LoadingSkeleton variant="table" />;
    if (pending.isError) return <ErrorState error={pending.error} onRetry={() => void pending.refetch()} />;
    const { items, counts } = pending.data;
    const shown = type ? items.filter((i) => i.type === type) : items;

    return (
        <div className="space-y-6">
            <PageHeader title="Pending actions" description={`${counts.total} item${counts.total === 1 ? '' : 's'}, ${counts.urgent} urgent. Urgent items come first.`} />
            <div role="group" aria-label="Filter by type" className="flex flex-wrap gap-2">
                <Button size="sm" variant={type === '' ? 'soft' : 'ghost'} aria-pressed={type === ''} onClick={() => setParams({})}>
                    All ({counts.total})
                </Button>
                {TYPES.filter((t) => (counts[t.type] ?? 0) > 0).map((t) => (
                    <Button key={t.type} size="sm" variant={type === t.type ? 'soft' : 'ghost'} aria-pressed={type === t.type} onClick={() => setParams({ type: t.type })}>
                        {t.label} ({counts[t.type]})
                    </Button>
                ))}
            </div>
            {shown.length === 0 ? (
                <EmptyState icon={CheckCircle2} title="Nothing to do right now" description="New submissions, due releases and overdue proofs appear here." />
            ) : (
                <ul className="grid gap-3">
                    {shown.map((item, i) => {
                        const link = actionLink(item);
                        return (
                            <li key={`${item.type}-${item.campaign_id ?? item.organization_id}-${item.stage ?? item.proof_id ?? i}`} className={cn('flex flex-wrap items-center gap-4 rounded-xl border bg-card p-4', item.urgent && 'border-destructive/30')}>
                                <div className="grid min-w-0 flex-1 gap-1">
                                    <p className="flex flex-wrap items-center gap-2">
                                        <Badge variant={item.urgent ? 'destructive' : 'neutral'}>
                                            {item.urgent && <AlertTriangle aria-hidden />}
                                            {TYPES.find((t) => t.type === item.type)?.label ?? item.type}
                                        </Badge>
                                        <span className="font-semibold">{item.title}</span>
                                    </p>
                                    <p className="text-sm text-muted-foreground">{item.detail}</p>
                                    {item.due_at && <p className="text-xs text-muted-foreground">{formatDateTime(item.due_at)}</p>}
                                </div>
                                <Button asChild size="sm" variant={item.urgent ? 'default' : 'outline'}>
                                    <Link to={link.to}>
                                        {link.label}
                                        <ArrowRight aria-hidden />
                                    </Link>
                                </Button>
                            </li>
                        );
                    })}
                </ul>
            )}
        </div>
    );
}
