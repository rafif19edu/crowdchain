import { Link } from 'react-router';
import { LogoMark } from '@/components/brand/LogoMark';
import { cn } from '@/lib/utils';

/** CrowdChain logo: cube mark + Unbounded wordmark. Colours come from the theme tokens, so it reads on light and dark grounds. */
export function Brand({ subtitle, className }: { subtitle?: string; className?: string }) {
    return (
        <Link to="/" className={cn('flex items-center gap-2.5 rounded-md', className)} aria-label="CrowdChain home">
            <LogoMark className="w-8 shrink-0" />
            <span className="flex flex-col leading-tight">
                <span className="font-display text-[17px] font-bold tracking-[-0.03em]">
                    <span className="text-foreground">Crowd</span>
                    <span className="text-link">Chain</span>
                </span>
                {subtitle && <span className={cn('text-xs', 'text-muted-foreground')}>{subtitle}</span>}
            </span>
        </Link>
    );
}
