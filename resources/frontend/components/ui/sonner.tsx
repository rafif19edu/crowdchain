import type * as React from 'react';
import { Toaster as Sonner, type ToasterProps } from 'sonner';

// shadcn/ui toaster (Sonner), light theme only (Option A).
function Toaster(props: ToasterProps) {
    return (
        <Sonner
            theme="light"
            position="top-right"
            richColors
            closeButton
            style={{ '--normal-bg': 'var(--popover)', '--normal-text': 'var(--popover-foreground)', '--normal-border': 'var(--border)' } as React.CSSProperties}
            {...props}
        />
    );
}

export { Toaster };
