import { animate, m, useReducedMotion } from 'motion/react';
import { useEffect, useState } from 'react';

interface AnimatedNumberProps {
    value: number;
    /** Turns the in-between number into text, e.g. ringgit with no decimals. */
    format?: (n: number) => string;
    duration?: number;
    className?: string;
}

/**
 * Counts up from 0 to `value` the first time it scrolls into view. With reduced
 * motion the final number is shown straight away. Screen readers always get the final value.
 */
export function AnimatedNumber({ value, format = (n) => Math.round(n).toLocaleString('en-MY'), duration = 1.4, className }: AnimatedNumberProps) {
    const reduce = useReducedMotion();
    const [inView, setInView] = useState(false);
    const [shown, setShown] = useState(0);

    useEffect(() => {
        if (reduce || !inView) return;
        const controls = animate(0, value, { duration, ease: [0.22, 1, 0.36, 1], onUpdate: setShown });
        return () => controls.stop();
    }, [inView, reduce, value, duration]);

    return (
        <m.span className={className} viewport={{ once: true }} onViewportEnter={() => setInView(true)}>
            <span aria-hidden>{format(reduce ? value : shown)}</span>
            <span className="sr-only">{format(value)}</span>
        </m.span>
    );
}
