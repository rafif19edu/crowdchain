import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';

interface StepperProps {
    steps: string[];
    /** Zero-based index of the current step. */
    current: number;
    /** Steps that have an error, shown in red so the user knows where to go back to. */
    invalid?: number[];
    className?: string;
}

/** Numbered progress for multi-step forms (organisation verification, campaign wizard). */
export function Stepper({ steps, current, invalid = [], className }: StepperProps) {
    return (
        <ol className={cn('flex flex-wrap gap-x-2 gap-y-3', className)} aria-label="Progress">
            {steps.map((label, index) => {
                const done = index < current;
                const active = index === current;
                const bad = invalid.includes(index);
                return (
                    <li key={label} className="flex items-center gap-2" aria-current={active ? 'step' : undefined}>
                        <span
                            className={cn(
                                'flex size-8 shrink-0 items-center justify-center rounded-full border text-sm font-semibold',
                                bad && 'border-destructive bg-destructive-soft text-destructive',
                                !bad && active && 'border-primary bg-primary text-primary-foreground',
                                !bad && done && 'border-primary bg-accent text-accent-foreground',
                                !bad && !active && !done && 'bg-background text-muted-foreground',
                            )}
                        >
                            {done && !bad ? <Check className="size-4" aria-hidden /> : index + 1}
                        </span>
                        <span className={cn('text-sm', active ? 'font-semibold' : 'text-muted-foreground')}>
                            {label}
                            {done && !bad && <span className="sr-only"> (completed)</span>}
                            {bad && <span className="sr-only"> (has errors)</span>}
                        </span>
                        {index < steps.length - 1 && <span className="mx-1 hidden h-px w-6 bg-border sm:block" aria-hidden />}
                    </li>
                );
            })}
        </ol>
    );
}
