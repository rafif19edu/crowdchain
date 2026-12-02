import { AlertTriangle, RotateCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { toApiError } from '@/lib/api/errors';
import { cn } from '@/lib/utils';

interface ErrorStateProps {
    error?: unknown;
    title?: string;
    onRetry?: () => void;
    className?: string;
}

/** Error pattern (docs/20 §5): red-tinted card, plain-English message, Retry. */
export function ErrorState({ error, title = 'Something went wrong', onRetry, className }: ErrorStateProps) {
    const message = error === undefined ? 'Please try again.' : toApiError(error).message;

    return (
        <div role="alert" className={cn('flex flex-col items-start gap-3 rounded-xl border border-destructive/20 bg-destructive-soft p-5 sm:flex-row sm:items-center', className)}>
            <AlertTriangle className="size-5 shrink-0 text-destructive" aria-hidden />
            <div className="min-w-0 flex-1">
                <p className="font-semibold text-destructive">{title}</p>
                <p className="text-sm text-foreground">{message}</p>
            </div>
            {onRetry && (
                <Button variant="outline" size="sm" onClick={onRetry}>
                    <RotateCw aria-hidden />
                    Retry
                </Button>
            )}
        </div>
    );
}
