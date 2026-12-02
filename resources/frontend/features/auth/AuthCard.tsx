import type * as React from 'react';

/** Centred card used by every authentication page. */
export function AuthCard({ title, description, children, footer }: { title: string; description?: React.ReactNode; children: React.ReactNode; footer?: React.ReactNode }) {
    return (
        <div className="mx-auto flex w-full max-w-md flex-col gap-6 px-4 py-10 sm:py-16">
            <div className="rounded-2xl border bg-card p-6 sm:p-8">
                <h1 className="text-[28px] leading-9 font-extrabold tracking-tight">{title}</h1>
                {description && <div className="mt-2 text-muted-foreground">{description}</div>}
                <div className="mt-6">{children}</div>
            </div>
            {footer && <div className="text-center text-sm text-muted-foreground">{footer}</div>}
        </div>
    );
}
