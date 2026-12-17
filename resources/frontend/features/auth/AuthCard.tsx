import type * as React from 'react';

/** Centred card used by every authentication page, over the same brand glow and grid backdrop as the landing hero. */
export function AuthCard({ title, description, children, footer }: { title: string; description?: React.ReactNode; children: React.ReactNode; footer?: React.ReactNode }) {
    return (
        <div className="relative isolate flex min-h-[calc(100dvh-4rem)] items-center overflow-hidden">
            <div className="pointer-events-none absolute inset-0 -z-10 [mask-image:linear-gradient(to_bottom,black_70%,transparent)]" aria-hidden>
                <div className="absolute -top-40 -left-40 size-[560px] rounded-full bg-cc-purple/30 blur-[140px]" />
                <div className="absolute top-1/3 -right-40 size-[520px] rounded-full bg-cc-magenta/20 blur-[140px]" />
                <div className="absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.045)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.045)_1px,transparent_1px)] [mask-image:radial-gradient(ellipse_at_center,black_35%,transparent_80%)] bg-[size:56px_56px]" />
            </div>
            <div className="mx-auto flex w-full max-w-md flex-col gap-6 px-4 py-10 sm:py-16">
                <div className="relative rounded-2xl border border-white/10 bg-card/80 p-6 shadow-[0_24px_80px_rgba(128,0,160,0.35)] backdrop-blur-xl sm:p-8">
                    {/* Brand gradient line along the top edge */}
                    <div className="absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-cc-glow/70 to-transparent" aria-hidden />
                    <h1 className="text-[28px] leading-9 font-extrabold tracking-tight">{title}</h1>
                    {description && <div className="mt-2 text-muted-foreground">{description}</div>}
                    <div className="mt-6">{children}</div>
                </div>
                {footer && <div className="text-center text-sm text-muted-foreground">{footer}</div>}
            </div>
        </div>
    );
}
