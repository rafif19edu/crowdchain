import { useSearchParams } from 'react-router';
import { DataTable } from '@/components/common/DataTable';
import { PageHeader } from '@/components/common/PageHeader';
import { Pagination } from '@/components/common/Pagination';
import { TxLink } from '@/components/common/TxLink';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { formatDateTime } from '@/lib/utils';
import { AUDIT_ACTIONS } from '@/types/audit';
import { useAuditLogs } from './hooks';

function actionLabel(action: string): string {
    const [subject = '', verb = ''] = action.split('.');
    return `${subject.charAt(0).toUpperCase()}${subject.slice(1)} ${verb.replace(/_/g, ' ')}`;
}

/** /admin/audit-logs — append-only record of every admin decision (FR-AU-02). */
export function AuditLogsPage() {
    const [params, setParams] = useSearchParams();
    const action = params.get('action') ?? '';
    const from = params.get('from') ?? '';
    const to = params.get('to') ?? '';
    const page = Number(params.get('page') ?? 1);
    const logs = useAuditLogs({ action, from, to, page });

    const set = (changes: Record<string, string>) => {
        const next = new URLSearchParams(params);
        for (const [k, v] of Object.entries(changes)) {
            if (v) next.set(k, v);
            else next.delete(k);
        }
        setParams(next, { replace: true });
    };
    const filtered = action || from || to;

    return (
        <div className="space-y-6">
            <PageHeader title="Audit log" description="Every admin decision, newest first. Entries cannot be edited or deleted." />
            <div className="grid gap-3 sm:grid-cols-3">
                <div className="grid gap-2">
                    <Label htmlFor="audit-action">Action</Label>
                    <NativeSelect id="audit-action" value={action} onChange={(e) => set({ action: e.target.value, page: '' })}>
                        <option value="">All actions</option>
                        {AUDIT_ACTIONS.map((a) => (
                            <option key={a} value={a}>
                                {actionLabel(a)}
                            </option>
                        ))}
                    </NativeSelect>
                </div>
                <div className="grid gap-2">
                    <Label htmlFor="audit-from">From</Label>
                    <Input id="audit-from" type="date" value={from} max={to || undefined} onChange={(e) => set({ from: e.target.value, page: '' })} />
                </div>
                <div className="grid gap-2">
                    <Label htmlFor="audit-to">To</Label>
                    <Input id="audit-to" type="date" value={to} min={from || undefined} onChange={(e) => set({ to: e.target.value, page: '' })} />
                </div>
            </div>
            <DataTable
                caption="Audit log entries"
                rows={logs.data?.data}
                rowKey={(l) => l.id}
                isPending={logs.isPending}
                error={logs.error}
                onRetry={() => void logs.refetch()}
                emptyTitle={filtered ? 'No entries match these filters' : 'No admin actions yet'}
                emptyAction={
                    filtered ? (
                        <Button variant="soft" size="sm" onClick={() => setParams(new URLSearchParams(), { replace: true })}>
                            Clear filters
                        </Button>
                    ) : undefined
                }
                columns={[
                    { header: 'When', cell: (l) => <span className="whitespace-nowrap">{formatDateTime(l.created_at)}</span> },
                    { header: 'Action', cell: (l) => <span className="font-medium whitespace-nowrap">{actionLabel(l.action)}</span> },
                    { header: 'By', cell: (l) => l.actor?.name ?? 'System' },
                    { header: 'Target', cell: (l) => (l.target_type ? <span className="text-xs">{`${l.target_type} ${l.target_id ?? ''}`}</span> : '—') },
                    { header: 'Reason', cell: (l) => <span className="block max-w-72 text-sm">{l.reason ?? '—'}</span> },
                    { header: 'Transaction', cell: (l) => (l.tx_hash ? <TxLink hash={l.tx_hash} /> : '—') },
                ]}
            />
            {logs.data && <Pagination meta={logs.data.meta} onPageChange={(p) => set({ page: String(p) })} />}
        </div>
    );
}
