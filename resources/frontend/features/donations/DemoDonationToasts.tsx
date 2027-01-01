import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { useCampaigns } from '@/features/campaigns/hooks';

/**
 * Demo-only "someone just donated" bubbles (D-126). Names and amounts are random and made up, so this
 * only runs under `npm run dev` or when VITE_DEMO_DONATION_TOASTS=true; a normal production build drops it.
 * Campaign titles come from the real active campaigns. Hidden from screen readers because it is decoration.
 */
export const DEMO_DONATION_TOASTS_ENABLED =
    import.meta.env.MODE !== 'test' && (import.meta.env.DEV || import.meta.env.VITE_DEMO_DONATION_TOASTS === 'true');

export const DEMO_NAMES = ['Aiman', 'Nurul', 'Hafiz', 'Siti', 'Daniel', 'Kavitha', 'Farah', 'Amirul', 'Mei Ling', 'Syafiq', 'Aisyah', 'Rajesh', 'Izzah', 'Haziq'];
export const DEMO_AMOUNTS = [10, 20, 25, 50, 50, 100, 100, 150, 200, 300, 500];
const BUBBLES = ['💜', '✨', '💖', '💜'];

/** How long one toast stays on screen (ms): pops in from the right, rises, floats away. */
export const TOAST_LIFETIME_MS = 3000;
const LEAVE_AFTER_MS = 2200;

/** Wait before the next toast: 5 to 10 seconds. */
export function nextDelay(random: () => number = Math.random): number {
    return 5000 + Math.floor(random() * 5000);
}

export interface DemoToast {
    id: number;
    name: string;
    amount: number;
    campaign: string;
}

const pick = <T,>(items: readonly T[], random: () => number): T => items[Math.floor(random() * items.length)]!;

export function makeDemoToast(id: number, campaigns: readonly string[], random: () => number = Math.random): DemoToast {
    return {
        id,
        name: random() < 0.2 ? 'Anonymous' : pick(DEMO_NAMES, random),
        amount: pick(DEMO_AMOUNTS, random),
        campaign: pick(campaigns, random),
    };
}

export function DemoDonationToasts() {
    return DEMO_DONATION_TOASTS_ENABLED ? <DemoDonationToastStack /> : null;
}

export function DemoDonationToastStack() {
    const { data } = useCampaigns({ status: 'active', per_page: 24 });
    const titles = data?.data.map((c) => c.title) ?? [];
    const titlesKey = titles.join('|');
    const [toasts, setToasts] = useState<Array<DemoToast & { leaving: boolean }>>([]);
    const nextId = useRef(1);

    useEffect(() => {
        if (titles.length === 0) return;
        const timers: number[] = [];
        const show = () => {
            const toast = { ...makeDemoToast(nextId.current++, titles), leaving: false };
            setToasts((list) => [...list.slice(-2), toast]);
            timers.push(window.setTimeout(() => setToasts((list) => list.map((t) => (t.id === toast.id ? { ...t, leaving: true } : t))), LEAVE_AFTER_MS));
            timers.push(window.setTimeout(() => setToasts((list) => list.filter((t) => t.id !== toast.id)), TOAST_LIFETIME_MS));
            timers.push(window.setTimeout(show, nextDelay()));
        };
        timers.push(window.setTimeout(show, 1500));
        return () => timers.forEach((t) => window.clearTimeout(t));
    }, [titlesKey]);

    if (toasts.length === 0) return null;

    return (
        <div aria-hidden="true" className="pointer-events-none fixed right-4 bottom-24 z-50 h-80 w-[280px] md:right-5 md:bottom-5">
            {toasts.map((t) => (
                <div key={t.id} data-testid="demo-donation-toast" className={`cc-toast theme-dark${t.leaving ? ' cc-toast-out' : ''}`}>
                    <span className="cc-toast-avatar">{t.name === 'Anonymous' ? '?' : t.name[0]}</span>
                    <div className="min-w-0">
                        <p className="text-[12.5px] leading-snug text-foreground">
                            <b className="font-bold">{t.name}</b> just donated <b className="font-bold text-[#f0abfc]">RM {t.amount}</b>
                        </p>
                        <p className="truncate text-[11px] text-muted-foreground">to {t.campaign} · just now</p>
                    </div>
                    {BUBBLES.concat(BUBBLES.slice(0, 3)).map((b, i) => (
                        <span
                            key={i}
                            className="cc-toast-bubble"
                            style={{ '--x': `${(i * 37) % 90 - 30}px`, '--d': `${1.4 + ((i * 0.31) % 1)}s`, animationDelay: `${i * 0.12}s` } as CSSProperties}
                        >
                            {b}
                        </span>
                    ))}
                </div>
            ))}
        </div>
    );
}
