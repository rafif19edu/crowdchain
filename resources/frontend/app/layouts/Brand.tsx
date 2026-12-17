import { Link } from 'react-router';
import { LogoMark } from '@/components/brand/LogoMark';
import { cn } from '@/lib/utils';

/** CrowdChain logo: cube mark + Unbounded wordmark. `tone="light"` is for light grounds; the app is dark, so "dark" is the default. */
export function Brand({ tone = 'dark', subtitle, className }: { tone?: 'light' | 'dark'; subtitle?: string; className?: string }) {
    return (
        <Link to="/" className={cn('flex items-center gap-2.5 rounded-md', className)} aria-label="CrowdChain home">
            <LogoMark className="w-8 shrink-0" />
            <span className="flex flex-col leading-tight">
                <span className="font-display text-[17px] font-bold tracking-[-0.03em]">
                    <span className={tone === 'dark' ? 'text-white' : 'text-foreground'}>Crowd</span>
                    <span className={tone === 'dark' ? 'text-cc-glow' : 'text-cc-purple'}>Chain</span>
                </span>
                {subtitle && <span className={cn('text-xs', tone === 'dark' ? 'text-admin-sidebar-foreground' : 'text-muted-foreground')}>{subtitle}</span>}
            </span>
        </Link>
    );
}
