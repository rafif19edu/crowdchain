import { Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { ConfirmDialog, ReasonDialog } from '@/components/common/ActionDialogs';
import { DataTable } from '@/components/common/DataTable';
import { PageHeader } from '@/components/common/PageHeader';
import { Pagination } from '@/components/common/Pagination';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { formatDate, shortHash } from '@/lib/utils';
import { useDebounced } from '@/lib/useDebounced';
import type { User } from '@/types/user';
import { useAdminUsers, useSuspendUser } from './hooks';

/** /admin/users — search, filter, suspend and reactivate (FR-UM-15, FR-UM-16). */
export function UsersPage() {
    const [params, setParams] = useSearchParams();
    const [search, setSearch] = useState(params.get('q') ?? '');
    const q = useDebounced(search.trim());
    const role = params.get('role') ?? '';
    const status = params.get('status') ?? '';
    const page = Number(params.get('page') ?? 1);
    const users = useAdminUsers({ q, role, status, page });
    const action = useSuspendUser();
    const [target, setTarget] = useState<{ user: User; suspend: boolean } | null>(null);

    const set = (changes: Record<string, string>) => {
        const next = new URLSearchParams(params);
        for (const [k, v] of Object.entries(changes)) {
            if (v) next.set(k, v);
            else next.delete(k);
        }
        setParams(next, { replace: true });
    };

    useEffect(() => {
        if (q !== (params.get('q') ?? '')) set({ q, page: '' });
        // Only react to the debounced search text, not to every params change.
    }, [q]);

    const close = (open: boolean) => {
        if (!open) {
            setTarget(null);
            action.reset();
        }
    };

    const filtered = q || role || status;

    return (
        <div className="space-y-6">
            <PageHeader title="Users" description="Suspending a user logs them out at once. A suspended fundraiser's live campaigns are placed under review." />
            <div className="grid gap-3 sm:grid-cols-[1fr_180px_180px]">
                <div className="relative">
                    <Label htmlFor="user-search" className="sr-only">
                        Search by name or email
                    </Label>
                    <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
                    <Input id="user-search" type="search" placeholder="Search name or email" className="pl-9" value={search} onChange={(e) => setSearch(e.target.value)} />
                </div>
                <div>
                    <Label htmlFor="user-role" className="sr-only">
                        Role
                    </Label>
                    <NativeSelect id="user-role" value={role} onChange={(e) => set({ role: e.target.value, page: '' })}>
                        <option value="">All roles</option>
                        <option value="donor">Donors</option>
                        <option value="fundraiser">Fundraisers</option>
                        <option value="admin">Admin</option>
                    </NativeSelect>
                </div>
                <div>
                    <Label htmlFor="user-status" className="sr-only">
                        Status
                    </Label>
                    <NativeSelect id="user-status" value={status} onChange={(e) => set({ status: e.target.value, page: '' })}>
                        <option value="">All statuses</option>
                        <option value="active">Active</option>
                        <option value="suspended">Suspended</option>
                    </NativeSelect>
                </div>
            </div>

            <DataTable
                caption="Users"
                rows={users.data?.data}
                rowKey={(u) => u.id}
                isPending={users.isPending}
                error={users.error}
                onRetry={() => void users.refetch()}
                emptyTitle={filtered ? 'No users match these filters' : 'No users yet'}
                emptyAction={
                    filtered ? (
                        <Button
                            variant="soft"
                            size="sm"
                            onClick={() => {
                                setSearch('');
                                setParams(new URLSearchParams(), { replace: true });
                            }}
                        >
                            Clear filters
                        </Button>
                    ) : undefined
                }
                columns={[
                    {
                        header: 'User',
                        cell: (u) => (
                            <span className="grid">
                                <span className="font-medium">{u.name}</span>
                                <span className="text-xs text-muted-foreground">{u.email}</span>
                            </span>
                        ),
                    },
                    { header: 'Role', cell: (u) => <span className="capitalize">{u.role}</span> },
                    { header: 'Wallet', cell: (u) => (u.wallet_address ? <span className="font-mono text-xs">{shortHash(u.wallet_address)}</span> : '—') },
                    { header: 'Joined', cell: (u) => formatDate(u.created_at) },
                    {
                        header: 'Status',
                        cell: (u) => (
                            <span className="grid gap-1">
                                <StatusBadge kind="user" status={u.status} />
                                {u.status === 'suspended' && u.suspended_reason && <span className="max-w-56 text-xs text-muted-foreground">{u.suspended_reason}</span>}
                            </span>
                        ),
                    },
                    {
                        header: 'Actions',
                        className: 'text-right',
                        cell: (u) =>
                            u.role === 'admin' ? null : u.status === 'active' ? (
                                <Button size="sm" variant="ghost" className="text-destructive" aria-label={`Suspend ${u.name}`} onClick={() => setTarget({ user: u, suspend: true })}>
                                    Suspend
                                </Button>
                            ) : (
                                <Button size="sm" variant="outline" aria-label={`Reactivate ${u.name}`} onClick={() => setTarget({ user: u, suspend: false })}>
                                    Reactivate
                                </Button>
                            ),
                    },
                ]}
            />
            {users.data && <Pagination meta={users.data.meta} onPageChange={(p) => set({ page: String(p) })} />}

            <ReasonDialog
                open={!!target?.suspend}
                onOpenChange={close}
                title={`Suspend ${target?.user.name ?? ''}?`}
                description="They are logged out and cannot log in until you reactivate them. The reason is stored in the audit log."
                confirmLabel="Suspend"
                pending={action.isPending}
                error={action.error}
                onSubmit={(reason) =>
                    target &&
                    action.mutate(
                        { id: target.user.id, suspend: true, reason },
                        {
                            onSuccess: (res) => {
                                setTarget(null);
                                toast.success(res.message ?? 'User suspended.');
                            },
                        },
                    )
                }
            />
            <ConfirmDialog
                open={target?.suspend === false}
                onOpenChange={close}
                title={`Reactivate ${target?.user.name ?? ''}?`}
                description="They can log in again. Campaigns placed under review stay under review until you restore them."
                confirmLabel="Reactivate"
                pending={action.isPending}
                error={action.error}
                onConfirm={() =>
                    target &&
                    action.mutate(
                        { id: target.user.id, suspend: false },
                        {
                            onSuccess: (res) => {
                                setTarget(null);
                                toast.success(res.message ?? 'User reactivated.');
                            },
                        },
                    )
                }
            />
        </div>
    );
}
