import { LogOut } from 'lucide-react';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { useLogout, useMe } from '@/features/auth/hooks';
import { toApiError } from '@/lib/api/errors';
import { cn } from '@/lib/utils';

/** Name, role and a log-out button. */
export function UserMenu({ tone = 'light', className }: { tone?: 'light' | 'dark'; className?: string }) {
    const { data: user } = useMe();
    const logout = useLogout();
    const navigate = useNavigate();

    if (!user) return null;

    const onLogout = async () => {
        try {
            await logout.mutateAsync();
        } catch (error) {
            toast.error(toApiError(error).message);
            return;
        }
        await navigate('/', { replace: true });
        logout.clearSession();
        toast.success('You have logged out.');
    };

    return (
        <div className={cn('flex items-center gap-3', className)}>
            <div className="min-w-0 flex-1 leading-tight">
                <p className={cn('truncate text-sm font-semibold', tone === 'dark' && 'text-white')}>{user.name}</p>
                <p className={cn('text-xs capitalize', tone === 'dark' ? 'text-admin-sidebar-foreground' : 'text-muted-foreground')}>{user.role}</p>
            </div>
            <Button
                variant="ghost"
                size="icon"
                onClick={() => void onLogout()}
                disabled={logout.isPending}
                aria-label="Log out"
                className={cn(tone === 'dark' && 'text-admin-sidebar-foreground hover:bg-white/10 hover:text-white')}
            >
                <LogOut />
            </Button>
        </div>
    );
}
