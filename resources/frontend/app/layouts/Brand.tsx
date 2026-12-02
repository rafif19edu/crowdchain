import { Link } from 'react-router';
import { cn } from '@/lib/utils';

/** CrowdChain wordmark. `tone="dark"` is for the admin sidebar and landing hero. */
export function Brand({ tone = 'light', subtitle, className }: { tone?: 'light' | 'dark'; subtitle?: string; className?: string }) {
    return (
        <Link to="/" className={cn('flex items-center gap-2 rounded-md', className)} aria-label="CrowdChain home">
            <span className="flex size-9 items-center justify-center rounded-lg bg-primary font-display text-lg font-extrabold text-primary-foreground" aria-hidden>
                C
            </span>
            <span className="flex flex-col leading-tight">
                <span className={cn('font-display text-lg font-extrabold', tone === 'dark' ? 'text-white' : 'text-foreground')}>CrowdChain</span>
                {subtitle && <span className={cn('text-xs', tone === 'dark' ? 'text-admin-sidebar-foreground' : 'text-muted-foreground')}>{subtitle}</span>}
            </span>
        </Link>
    );
}
