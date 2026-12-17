import { Bell } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useMe } from '@/features/auth/hooks';
import { cn, formatDateTime } from '@/lib/utils';
import { describeNotification } from './describe';
import { useMarkRead, useNotifications } from './hooks';

/** Header bell: unread count and the 5 latest notifications (Q120). */
export function NotificationBell({ tone = 'light' }: { tone?: 'light' | 'dark' }) {
    const { data: user } = useMe();
    const list = useNotifications(1, !!user);
    const { one, all } = useMarkRead();
    const navigate = useNavigate();
    const [open, setOpen] = useState(false);

    if (!user) return null;
    const unread = list.data?.meta.unread_count ?? 0;
    const latest = (list.data?.items ?? []).slice(0, 5);

    return (
        <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
                <Button variant="ghost" size="icon" className={cn('relative', tone === 'dark' && 'text-white hover:bg-white/10')} aria-label={unread > 0 ? `Notifications, ${unread} unread` : 'Notifications'}>
                    <Bell />
                    {unread > 0 && (
                        <span className="absolute top-1.5 right-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-destructive px-1 text-[11px] font-bold text-destructive-foreground" aria-hidden>
                            {unread > 9 ? '9+' : unread}
                        </span>
                    )}
                </Button>
            </PopoverTrigger>
            <PopoverContent>
                <div className="flex items-center justify-between border-b px-4 py-3">
                    <p className="font-semibold">Notifications</p>
                    {unread > 0 && (
                        <Button variant="link" size="sm" className="h-auto p-0" onClick={() => all.mutate()}>
                            Mark all read
                        </Button>
                    )}
                </div>
                {latest.length === 0 ? (
                    <p className="px-4 py-6 text-center text-sm text-muted-foreground">No notifications yet.</p>
                ) : (
                    <ul className="max-h-96 divide-y overflow-y-auto">
                        {latest.map((n) => {
                            const d = describeNotification(n, user.role);
                            return (
                                <li key={n.id}>
                                    <button
                                        type="button"
                                        className={cn('grid w-full gap-0.5 px-4 py-3 text-left hover:bg-muted', !n.read_at && 'bg-accent/50')}
                                        onClick={() => {
                                            if (!n.read_at) one.mutate(n.id);
                                            setOpen(false);
                                            if (d.to) void navigate(d.to);
                                        }}
                                    >
                                        <span className="flex items-center gap-2 text-sm font-semibold">
                                            {!n.read_at && <span className="size-2 shrink-0 rounded-full bg-primary" aria-label="Unread" />}
                                            {d.title}
                                        </span>
                                        {d.body && <span className="line-clamp-2 text-sm text-muted-foreground">{d.body}</span>}
                                        <span className="text-xs text-muted-foreground">{formatDateTime(n.created_at)}</span>
                                    </button>
                                </li>
                            );
                        })}
                    </ul>
                )}
                <div className="border-t px-4 py-2 text-center">
                    <Link to="/notifications" className="text-sm font-semibold text-link hover:underline" onClick={() => setOpen(false)}>
                        See all notifications
                    </Link>
                </div>
            </PopoverContent>
        </Popover>
    );
}
