import { m } from 'motion/react';
import type * as React from 'react';
import { revealVariants } from './Reveal';

type StaggerProps = { children: React.ReactNode; className?: string; as?: 'div' | 'ol' | 'ul'; gap?: number };

/** Parent that reveals its StaggerItem children one after another when scrolled into view. */
export function Stagger({ children, className, as = 'div', gap = 0.1 }: StaggerProps) {
    const Comp = m[as];
    return (
        <Comp
            className={className}
            initial="hidden"
            whileInView="shown"
            viewport={{ once: true, margin: '0px 0px -80px 0px' }}
            variants={{ hidden: {}, shown: { transition: { staggerChildren: gap } } }}
        >
            {children}
        </Comp>
    );
}

export function StaggerItem({ children, className, as = 'div' }: { children: React.ReactNode; className?: string; as?: 'div' | 'li' }) {
    const Comp = m[as];
    return (
        <Comp className={className} variants={revealVariants}>
            {children}
        </Comp>
    );
}
