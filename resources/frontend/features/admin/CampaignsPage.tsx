import { Link, useSearchParams } from 'react-router';
import { DataTable } from '@/components/common/DataTable';
import { PageHeader } from '@/components/common/PageHeader';
import { Pagination } from '@/components/common/Pagination';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/ui/button';
import { cn, formatDate } from '@/lib/utils';
import { useAdminCampaigns } from './hooks';

const FILTERS = [
    { value: 'pending_review', label: 'Pending review' },
    { value: 'active', label: 'Active' },
    { value: 'funded', label: 'Funded' },
    { value: 'under_review', label: 'Under review' },
    { value: 'rejected', label: 'Rejected' },
    { value: 'completed', label: 'Completed' },
    { value: 'cancelled', label: 'Cancelled' },
    { value: '', label: 'All' },
];

/** /admin/campaigns — oldest submissions first (FR-CC-03). */
export function CampaignsPage() {
    const [params, setParams] = useSearchParams();
    const status = params.get('status') ?? 'pending_review';
    const page = Number(params.get('page') ?? 1);
    const list = useAdminCampaigns({ status, page });

    const set = (changes: Record<string, string>) => {
        const next = new URLSearchParams(params);
        for (const [k, v] of Object.entries(changes)) next.set(k, v);
        setParams(next);
    };

    return (
        <div className="space-y-6">
            <PageHeader title="Campaigns" description="Check each campaign's plan and documents, then create it on the blockchain." />
            <div role="group" aria-label="Filter by status" className="flex flex-wrap gap-2">
                {FILTERS.map((f) => (
                    <Button key={f.label} size="sm" variant={status === f.value ? 'soft' : 'ghost'} aria-pressed={status === f.value} className={cn(status === f.value && 'ring-1 ring-primary/30')} onClick={() => set({ status: f.value, page: '1' })}>
                        {f.label}
                    </Button>
                ))}
            </div>
            <DataTable
                caption="Campaigns"
                rows={list.data?.data}
                rowKey={(c) => c.id}
                isPending={list.isPending}
                error={list.error}
                onRetry={() => void list.refetch()}
                emptyTitle={status === 'pending_review' ? 'No campaigns waiting for review' : 'No campaigns found'}
                columns={[
                    {
                        header: 'Campaign',
                        cell: (c) => (
                            <Link to={`/admin/campaigns/${c.id}`} className="font-semibold text-primary hover:underline">
                                {c.title}
                            </Link>
                        ),
                    },
                    { header: 'Organisation', cell: (c) => c.organization?.name ?? '—' },
                    { header: 'Type', cell: (c) => (c.type === 'weekly' ? 'Weekly' : 'Project') },
                    { header: 'Goal', cell: (c) => (c.goal.myr_approx ? `RM ${Number(c.goal.myr_approx).toLocaleString('en-MY', { minimumFractionDigits: 2 })}` : '—') },
                    { header: 'Submitted', cell: (c) => formatDate(c.submitted_at) },
                    { header: 'Status', cell: (c) => <StatusBadge kind="campaign" status={c.status} /> },
                ]}
            />
            {list.data && <Pagination meta={list.data.meta} onPageChange={(p) => set({ page: String(p) })} />}
        </div>
    );
}
