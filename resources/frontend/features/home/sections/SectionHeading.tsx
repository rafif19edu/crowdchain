import type * as React from 'react';
import { Reveal } from '@/components/motion/Reveal';
import { cn } from '@/lib/utils';

/** Eyebrow + heading + optional lead, shared by the landing sections. */
export function SectionHeading({ id, eyebrow, title, lead, className, children }: { id: string; eyebrow: string; title: React.ReactNode; lead?: string; className?: string; children?: React.ReactNode }) {
    return (
        <Reveal className={cn('grid max-w-2xl gap-3', className)}>
            <p className="text-sm font-semibold tracking-[0.18em] text-cc-glow uppercase">{eyebrow}</p>
            <h2 id={id} className="text-[28px] leading-tight font-bold sm:text-[36px]">
                {title}
            </h2>
            {lead && <p className="text-muted-foreground sm:text-lg">{lead}</p>}
            {children}
        </Reveal>
    );
}
