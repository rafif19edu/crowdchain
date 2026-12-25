import { LogOut } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { useLogout, useMe } from '@/features/auth/hooks';
import { toApiError } from '@/lib/api/errors';
import { cn } from '@/lib/utils';

/** Name, role and a log-out button. */
export function UserMenu({ className }: { className?: string }) {
    const { data: user } = useMe();
    const logout = useLogout();

    if (!user) return null;

    const onLogout = () => logout.mutate(undefined, { onError: (error) => toast.error(toApiError(error).message) });

    return (
        <div className={cn('flex items-center gap-3', className)}>
            <div className="min-w-0 flex-1 leading-tight">
                <p className={cn('truncate text-sm font-semibold', 'text-foreground')}>{user.name}</p>
                <p className={cn('text-xs capitalize', 'text-muted-foreground')}>{user.role}</p>
            </div>
            <Button
                variant="ghost"
                size="icon"
                onClick={onLogout}
                disabled={logout.isPending}
                aria-label="Log out"
                className="text-muted-foreground hover:bg-sidebar-hover hover:text-foreground"
            >
                <LogOut />
            </Button>
        </div>
    );
}
