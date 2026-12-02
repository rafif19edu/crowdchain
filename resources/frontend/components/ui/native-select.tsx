import { ChevronDown } from 'lucide-react';
import type * as React from 'react';
import { cn } from '@/lib/utils';

// shadcn/ui native-select: a real <select>, so it works with the keyboard,
// screen readers and the phone's own picker.
function NativeSelect({ className, children, ...props }: React.ComponentProps<'select'>) {
    return (
        <div className="relative">
            <select
                data-slot="native-select"
                className={cn(
                    'flex h-11 w-full appearance-none rounded-md border border-input bg-background py-2 pr-9 pl-3 text-base outline-none disabled:cursor-not-allowed disabled:opacity-50 sm:text-sm',
                    'focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30 aria-invalid:border-destructive',
                    className,
                )}
                {...props}
            >
                {children}
            </select>
            <ChevronDown className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
        </div>
    );
}

export { NativeSelect };
