import { type ClassValue, clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

/** Merge Tailwind classes; later classes win (shadcn convention). */
export function cn(...inputs: ClassValue[]): string {
    return twMerge(clsx(inputs));
}

const TIME_ZONE = 'Asia/Kuala_Lumpur';

/** "2 Dec 2026" in Malaysia time, whatever the viewer's own time zone is. */
export function formatDate(iso: string | null | undefined): string {
    if (!iso) return '—';
    return new Intl.DateTimeFormat('en-MY', { day: 'numeric', month: 'short', year: 'numeric', timeZone: TIME_ZONE }).format(new Date(iso));
}

/** "2 Dec 2026, 3:05 pm" in Malaysia time. */
export function formatDateTime(iso: string | null | undefined): string {
    if (!iso) return '—';
    return new Intl.DateTimeFormat('en-MY', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
        timeZone: TIME_ZONE,
    }).format(new Date(iso));
}

/** 0x1234…abcd */
export function shortHash(value: string, head = 6, tail = 4): string {
    if (value.length <= head + tail + 1) return value;
    return `${value.slice(0, head)}…${value.slice(-tail)}`;
}
