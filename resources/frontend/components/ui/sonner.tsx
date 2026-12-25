import type * as React from 'react';
import { Toaster as Sonner, type ToasterProps } from 'sonner';
import { useTheme } from '@/lib/theme';

// shadcn/ui toaster (Sonner), follows the user's light or dark theme.
function Toaster(props: ToasterProps) {
    const [theme] = useTheme();
    return (
        <Sonner
            theme={theme}
            position="top-right"
            richColors
            closeButton
            style={{ '--normal-bg': 'var(--popover)', '--normal-text': 'var(--popover-foreground)', '--normal-border': 'var(--border)' } as React.CSSProperties}
            {...props}
        />
    );
}

export { Toaster };
