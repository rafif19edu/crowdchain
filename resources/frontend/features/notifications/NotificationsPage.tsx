import { Bell } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { EmptyState } from '@/components/common/EmptyState';
import { ErrorState } from '@/components/common/ErrorState';
import { LoadingSkeleton } from '@/components/common/LoadingSkeleton';
import { PageHeader } from '@/components/common/PageHeader';
import { Pagination } from '@/components/common/Pagination';
import { Button } from '@/components/ui/button';
import { useMe } from '@/features/auth/hooks';
import { cn, formatDateTime } from '@/lib/utils';
import { describeNotification } from './describe';
import { useMarkRead, useNotifications } from './hooks';

/** /notifications — every notification, newest first (FR-NT-01). */
export function NotificationsPage() {
    const { data: user } = useMe();
    const [page, setPage] = useState(1);
    const list = useNotifications(page);
    const { one, all } = useMarkRead();

    if (!user) return null;
    if (list.isPending) return <LoadingSkeleton variant="table" />;
    if (list.isError) return <ErrorState error={list.error} onRetry={() => void list.refetch()} />;
    const { items, meta } = list.data;

    return (
        <div className="space-y-6">
            <PageHeader
                title="Notifications"
                description={meta.unread_count > 0 ? `${meta.unread_count} unread` : 'All read'}
                actions={
                    meta.unread_count > 0 && (
                        <Button variant="outline" onClick={() => all.mutate()} disabled={all.isPending}>
                            Mark all read
                        </Button>
                    )
                }
            />
            {items.length === 0 ? (
                <EmptyState icon={Bell} title="No notifications yet" description="Reviews, releases, proofs and refunds that concern you appear here." />
            ) : (
                <ul className="grid gap-2">
                    {items.map((n) => {
                        const d = describeNotification(n, user.role);
                        return (
                            <li key={n.id} className={cn('flex flex-wrap items-start gap-3 rounded-xl border bg-background p-4', !n.read_at && 'border-primary/30 bg-accent/40')}>
                                <div className="grid min-w-0 flex-1 gap-1">
                                    <p className="flex items-center gap-2 font-semibold">
                                        {!n.read_at && <span className="size-2 shrink-0 rounded-full bg-primary" aria-hidden />}
                                        {d.title}
                                        {!n.read_at && <span className="sr-only">(unread)</span>}
                                    </p>
                                    {d.body && <p className="text-sm text-muted-foreground">{d.body}</p>}
                                    <p className="text-xs text-muted-foreground">{formatDateTime(n.created_at)}</p>
                                </div>
                                <div className="flex gap-2">
                                    {d.to && (
                                        <Button asChild size="sm" variant="soft" onClick={() => !n.read_at && one.mutate(n.id)}>
                                            <Link to={d.to}>Open</Link>
                                        </Button>
                                    )}
                                    {!n.read_at && (
                                        <Button size="sm" variant="ghost" onClick={() => one.mutate(n.id)} aria-label={`Mark “${d.title}” as read`}>
                                            Mark read
                                        </Button>
                                    )}
                                </div>
                            </li>
                        );
                    })}
                </ul>
            )}
            <Pagination meta={{ ...meta, per_page: 20 }} onPageChange={setPage} />
        </div>
    );
}
