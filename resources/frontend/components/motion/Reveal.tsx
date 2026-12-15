import { m, type Variants } from 'motion/react';
import type * as React from 'react';

const EASE = [0.22, 1, 0.36, 1] as const;

/** Fade and rise once when the element scrolls into view. Reduced motion keeps only the fade (MotionConfig reducedMotion="user"). */
export const revealVariants: Variants = {
    hidden: { opacity: 0, y: 24 },
    shown: { opacity: 1, y: 0, transition: { duration: 0.6, ease: EASE } },
};

type RevealProps = { children: React.ReactNode; className?: string; delay?: number; as?: 'div' | 'section' | 'li' };

export function Reveal({ children, className, delay = 0, as = 'div' }: RevealProps) {
    const Comp = m[as];
    return (
        <Comp
            className={className}
            initial="hidden"
            whileInView="shown"
            viewport={{ once: true, margin: '0px 0px -80px 0px' }}
            variants={revealVariants}
            transition={{ delay }}
        >
            {children}
        </Comp>
    );
}
