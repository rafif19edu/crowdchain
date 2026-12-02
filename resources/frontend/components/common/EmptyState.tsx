import { Inbox, type LucideIcon } from 'lucide-react';
import type * as React from 'react';
import { cn } from '@/lib/utils';

interface EmptyStateProps {
    title: string;
    description?: string;
    icon?: LucideIcon;
    action?: React.ReactNode;
    className?: string;
}

/** Empty pattern (docs/20 §5): icon + one-line message + one action. */
export function EmptyState({ title, description, icon: Icon = Inbox, action, className }: EmptyStateProps) {
    return (
        <div className={cn('flex flex-col items-center gap-3 rounded-xl border border-dashed px-6 py-12 text-center', className)}>
            <span className="flex size-12 items-center justify-center rounded-full bg-accent text-accent-foreground">
                <Icon className="size-6" aria-hidden />
            </span>
            <p className="font-semibold">{title}</p>
            {description && <p className="max-w-md text-sm text-muted-foreground">{description}</p>}
            {action}
        </div>
    );
}
