import { AlertCircle } from 'lucide-react';
import type * as React from 'react';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';

interface FieldProps {
    id: string;
    label: React.ReactNode;
    error?: string;
    hint?: React.ReactNode;
    required?: boolean;
    className?: string;
    children: React.ReactNode;
}

/**
 * Label + input + hint + error. Errors are red text WITH an icon (never colour
 * alone, docs/20 §4). Give the input {...fieldA11y(id, error)} so screen readers
 * announce the error.
 */
export function Field({ id, label, error, hint, required, className, children }: FieldProps) {
    return (
        <div className={cn('grid gap-2', className)}>
            <Label htmlFor={id}>
                {label}
                {required && (
                    <span className="text-destructive" aria-hidden>
                        *
                    </span>
                )}
            </Label>
            {children}
            {hint && !error && (
                <p id={`${id}-hint`} className="text-xs text-muted-foreground">
                    {hint}
                </p>
            )}
            {error && (
                <p id={`${id}-error`} className="flex items-start gap-1.5 text-sm text-destructive">
                    <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
                    {error}
                </p>
            )}
        </div>
    );
}

export function fieldA11y(id: string, error?: string, hasHint = false) {
    return {
        id,
        'aria-invalid': error ? true : undefined,
        'aria-describedby': error ? `${id}-error` : hasHint ? `${id}-hint` : undefined,
    } as const;
}

/** A message above a form for errors no input can show (e.g. "Too many attempts"). */
export function FormError({ message }: { message: string | null | undefined }) {
    if (!message) return null;
    return (
        <p role="alert" className="flex items-start gap-2 rounded-md border border-destructive/20 bg-destructive-soft px-3 py-2 text-sm text-destructive">
            <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
            {message}
        </p>
    );
}
