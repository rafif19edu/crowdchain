import { Link, useSearchParams } from 'react-router';
import { DataTable } from '@/components/common/DataTable';
import { PageHeader } from '@/components/common/PageHeader';
import { Pagination } from '@/components/common/Pagination';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/ui/button';
import { cn, formatDate } from '@/lib/utils';
import type { OrganizationStatus } from '@/types/api';
import { AUTHORITY_SHORT } from '@/types/organization';
import { useAdminOrganizations } from './hooks';

const FILTERS: { value: OrganizationStatus | ''; label: string }[] = [
    { value: 'pending', label: 'Pending' },
    { value: 'verified', label: 'Verified' },
    { value: 'rejected', label: 'Rejected' },
    { value: 'expired', label: 'Expired' },
    { value: '', label: 'All' },
];

/** /admin/organizations — oldest pending applications first (FR-UM-09). */
export function OrganizationsPage() {
    const [params, setParams] = useSearchParams();
    const status = params.get('status') ?? 'pending';
    const page = Number(params.get('page') ?? 1);
    const list = useAdminOrganizations({ status, page });

    const set = (changes: Record<string, string>) => {
        const next = new URLSearchParams(params);
        for (const [k, v] of Object.entries(changes)) next.set(k, v);
        setParams(next);
    };

    return (
        <div className="space-y-6">
            <PageHeader title="Organisations" description="Check each application against its certificate before approving." />
            <div role="group" aria-label="Filter by status" className="flex flex-wrap gap-2">
                {FILTERS.map((f) => (
                    <Button
                        key={f.label}
                        size="sm"
                        variant={status === f.value ? 'soft' : 'ghost'}
                        aria-pressed={status === f.value}
                        className={cn(status === f.value && 'ring-1 ring-primary/30')}
                        onClick={() => set({ status: f.value, page: '1' })}
                    >
                        {f.label}
                    </Button>
                ))}
            </div>
            <DataTable
                caption="Organisation applications"
                rows={list.data?.data}
                rowKey={(o) => o.id}
                isPending={list.isPending}
                error={list.error}
                onRetry={() => void list.refetch()}
                emptyTitle={status === 'pending' ? 'No applications waiting for review' : 'No organisations found'}
                columns={[
                    {
                        header: 'Organisation',
                        cell: (o) => (
                            <Link to={`/admin/organizations/${o.id}`} className="font-semibold text-primary hover:underline">
                                {o.name}
                            </Link>
                        ),
                    },
                    { header: 'Registered with', cell: (o) => AUTHORITY_SHORT[o.registration_authority] + (o.main_state ? ` (${o.main_state})` : '') },
                    { header: 'Registration no.', cell: (o) => o.registration_no },
                    { header: 'State', cell: (o) => o.state },
                    { header: 'Submitted', cell: (o) => formatDate(o.submitted_at) },
                    { header: 'Status', cell: (o) => <StatusBadge kind="organization" status={o.status} /> },
                ]}
            />
            {list.data && <Pagination meta={list.data.meta} onPageChange={(p) => set({ page: String(p) })} />}
        </div>
    );
}
