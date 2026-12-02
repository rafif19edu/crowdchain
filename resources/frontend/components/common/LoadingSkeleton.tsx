import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

interface LoadingSkeletonProps {
    variant?: 'cards' | 'table' | 'detail' | 'page';
    count?: number;
    className?: string;
}

/** Loading pattern (docs/20 §5): skeleton blocks shaped like the content. */
export function LoadingSkeleton({ variant = 'page', count = 3, className }: LoadingSkeletonProps) {
    const items = Array.from({ length: count }, (_, i) => i);

    return (
        <div role="status" aria-live="polite" className={className}>
            <span className="sr-only">Loading…</span>
            {variant === 'cards' && (
                <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                    {items.map((i) => (
                        <div key={i} className="overflow-hidden rounded-xl border">
                            <Skeleton className="h-40 rounded-none" />
                            <div className="space-y-3 p-4">
                                <Skeleton className="h-5 w-3/4" />
                                <Skeleton className="h-4 w-1/2" />
                                <Skeleton className="h-2 w-full" />
                            </div>
                        </div>
                    ))}
                </div>
            )}
            {variant === 'table' && (
                <div className="overflow-hidden rounded-xl border">
                    <Skeleton className="h-11 rounded-none" />
                    {items.map((i) => (
                        <div key={i} className="flex gap-4 border-t px-4 py-3">
                            <Skeleton className="h-5 flex-1" />
                            <Skeleton className="h-5 w-24" />
                            <Skeleton className="h-5 w-20" />
                        </div>
                    ))}
                </div>
            )}
            {(variant === 'detail' || variant === 'page') && (
                <div className={cn('space-y-4', variant === 'detail' && 'rounded-xl border p-6')}>
                    <Skeleton className="h-8 w-1/3" />
                    <Skeleton className="h-4 w-2/3" />
                    {items.map((i) => (
                        <Skeleton key={i} className="h-20 w-full" />
                    ))}
                </div>
            )}
        </div>
    );
}
