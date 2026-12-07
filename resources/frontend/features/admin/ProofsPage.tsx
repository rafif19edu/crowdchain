import { Link, useSearchParams } from 'react-router';
import { DataTable } from '@/components/common/DataTable';
import { PageHeader } from '@/components/common/PageHeader';
import { Pagination } from '@/components/common/Pagination';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/ui/button';
import { stageNumber } from '@/features/campaigns/StageList';
import { cn, formatDate } from '@/lib/utils';
import { useAdminProofs } from './hooks';

const FILTERS = [
    { value: 'pending', label: 'Waiting for review' },
    { value: 'approved', label: 'Approved' },
    { value: 'rejected', label: 'Rejected' },
    { value: '', label: 'All' },
];

/** /admin/proofs — proof review queue, oldest first (Q111, FR-PP-04). */
export function ProofsPage() {
    const [params, setParams] = useSearchParams();
    const status = params.get('status') ?? 'pending';
    const page = Number(params.get('page') ?? 1);
    const list = useAdminProofs({ status, page });
    const set = (changes: Record<string, string>) => {
        const next = new URLSearchParams(params);
        for (const [k, v] of Object.entries(changes)) next.set(k, v);
        setParams(next);
    };

    return (
        <div className="space-y-6">
            <PageHeader title="Proofs of spending" description="Approving a proof records its hash on the blockchain and lets the next stage be released." />
            <div role="group" aria-label="Filter by status" className="flex flex-wrap gap-2">
                {FILTERS.map((f) => (
                    <Button key={f.label} size="sm" variant={status === f.value ? 'soft' : 'ghost'} aria-pressed={status === f.value} className={cn(status === f.value && 'ring-1 ring-primary/30')} onClick={() => set({ status: f.value, page: '1' })}>
                        {f.label}
                    </Button>
                ))}
            </div>
            <DataTable
                caption="Proofs of spending"
                rows={list.data?.data}
                rowKey={(p) => p.id}
                isPending={list.isPending}
                error={list.error}
                onRetry={() => void list.refetch()}
                emptyTitle={status === 'pending' ? 'No proofs waiting for review' : 'No proofs found'}
                columns={[
                    {
                        header: 'Proof',
                        cell: (p) => (
                            <Link to={`/admin/proofs/${p.id}`} className="font-semibold text-primary hover:underline">
                                Stage {stageNumber(p.stage.sequence)}: {p.stage.title}
                            </Link>
                        ),
                    },
                    { header: 'Campaign', cell: (p) => p.campaign?.title ?? '—' },
                    { header: 'Spent', cell: (p) => `RM ${p.amount_spent_myr}` },
                    { header: 'Submitted', cell: (p) => formatDate(p.submitted_at) },
                    { header: 'Status', cell: (p) => <StatusBadge kind="proof" status={p.status} /> },
                ]}
            />
            {list.data && <Pagination meta={list.data.meta} onPageChange={(p) => set({ page: String(p) })} />}
        </div>
    );
}
