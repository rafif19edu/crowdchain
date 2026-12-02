import { cva, type VariantProps } from 'class-variance-authority';
import type * as React from 'react';
import { cn } from '@/lib/utils';

const alertVariants = cva('relative grid w-full grid-cols-[0_1fr] items-start gap-y-0.5 rounded-xl border px-4 py-3 text-sm has-[>svg]:grid-cols-[18px_1fr] has-[>svg]:gap-x-3 [&>svg]:size-[18px] [&>svg]:translate-y-0.5', {
    variants: {
        variant: {
            default: 'bg-background text-foreground',
            info: 'border-info/20 bg-info-soft text-foreground [&>svg]:text-info',
            success: 'border-success/20 bg-success-soft text-foreground [&>svg]:text-success',
            warning: 'border-warning/20 bg-warning-soft text-foreground [&>svg]:text-warning',
            destructive: 'border-destructive/20 bg-destructive-soft text-foreground [&>svg]:text-destructive',
            accent: 'border-primary/15 bg-accent text-foreground [&>svg]:text-primary',
        },
    },
    defaultVariants: { variant: 'default' },
});

function Alert({ className, variant, ...props }: React.ComponentProps<'div'> & VariantProps<typeof alertVariants>) {
    return <div data-slot="alert" role="alert" className={cn(alertVariants({ variant }), className)} {...props} />;
}

function AlertTitle({ className, ...props }: React.ComponentProps<'div'>) {
    return <div data-slot="alert-title" className={cn('col-start-2 font-semibold', className)} {...props} />;
}

function AlertDescription({ className, ...props }: React.ComponentProps<'div'>) {
    return <div data-slot="alert-description" className={cn('col-start-2 grid gap-1 text-sm [&_p]:leading-relaxed', className)} {...props} />;
}

export { Alert, AlertDescription, AlertTitle };
