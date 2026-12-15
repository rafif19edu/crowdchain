import { useId } from 'react';
import { cn } from '@/lib/utils';

// Geometry from the brand file CrowdChain-mark.svg: three interlocking C-links on an
// isometric block, each face holding a small data block.
const TOP = 'matrix(6.35 -3.667 6.35 3.667 11.9 28)';
const LEFT = 'matrix(6.35 3.667 0 7.333 11.9 28)';
const RIGHT = 'matrix(6.35 -3.667 0 7.333 50 50)';

/**
 * The CrowdChain cube mark. Gradient ids come from useId, so several marks can
 * share a page. `variant="flat"` is the guide's small-size version (favicon, 16–32 px).
 */
export function LogoMark({ className, variant = 'gradient', title }: { className?: string; variant?: 'gradient' | 'flat'; title?: string }) {
    const id = useId().replace(/:/g, '');
    const flat = variant === 'flat';

    return (
        <svg viewBox="10 4 80 92" className={cn('h-auto', className)} role={title ? 'img' : undefined} aria-hidden={title ? undefined : true} aria-label={title}>
            {!flat && (
                <defs>
                    <linearGradient id={`${id}t`} x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0" stopColor="#F5B8FF" />
                        <stop offset="0.5" stopColor="#E879F9" />
                        <stop offset="1" stopColor="#C026D3" />
                    </linearGradient>
                    <linearGradient id={`${id}l`} x1="0" y1="0" x2="0.3" y2="1">
                        <stop offset="0" stopColor="#8000A0" />
                        <stop offset="1" stopColor="#500060" />
                    </linearGradient>
                    <linearGradient id={`${id}r`} x1="1" y1="0" x2="0" y2="1">
                        <stop offset="0" stopColor="#C026D3" />
                        <stop offset="1" stopColor="#8000A0" />
                    </linearGradient>
                </defs>
            )}
            <path transform={TOP} d="M0.5 0.5 H5.5 V5.5 H4.2 V1.8 H1.8 V5.5 H0.5 Z" fill={flat ? '#E879F9' : `url(#${id}t)`} />
            <path transform={LEFT} d="M0.5 5.5 H5.5 V0.5 H4.2 V4.2 H1.8 V0.5 H0.5 Z" fill={flat ? '#500060' : `url(#${id}l)`} />
            <path transform={RIGHT} d="M0.5 0.5 H5.5 V5.5 H0.5 V4.2 H4.2 V1.8 H0.5 Z" fill={flat ? '#8000A0' : `url(#${id}r)`} />
            <g fill={flat ? '#E879F9' : '#FFFFFF'}>
                <rect x="2.3" y="2.3" width="1.4" height="1.4" transform={TOP} />
                <rect x="2.3" y="2.3" width="1.4" height="1.4" transform={LEFT} />
                <rect x="2.3" y="2.3" width="1.4" height="1.4" transform={RIGHT} />
            </g>
        </svg>
    );
}
