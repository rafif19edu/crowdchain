import type { CampaignCategory } from '@/types/campaign';
import type { CampaignStatus, OrganizationStatus } from '@/types/api';

/** First and last day (YYYY-MM-DD, Malaysia), both included. */
export interface Period {
    from: string;
    to: string;
}

/** App\Services\Reports\PlatformReport. Amounts are RM strings with 2 decimals. */
export interface PlatformReport {
    period: Period;
    generated_at: string;
    totals: {
        collected_myr: string;
        released_myr: string;
        refunded_myr: string;
        held_myr: string;
        campaigns_funded: number;
        stages_released: number;
        refunds: number;
    };
    months: { month: string; collected_myr: string; released_myr: string }[];
    campaigns: {
        id: string;
        title: string;
        organization: string;
        status: CampaignStatus;
        goal_myr: string;
        collected_myr: string;
        released_myr: string;
        refunded_myr: string;
        held_myr: string;
    }[];
    statuses: { status: CampaignStatus; count: number }[];
    categories: { category: CampaignCategory; campaigns: number; goal_myr: string; collected_myr: string; goal_reached_percent: number }[];
    organizations: {
        id: string;
        name: string;
        status: OrganizationStatus;
        campaigns: number;
        collected_myr: string;
        released_myr: string;
        expiry_date: string;
        expires_soon: boolean;
    }[];
    proofs: {
        stages_released: number;
        approved: number;
        approved_on_time: number;
        pending: number;
        rejected: number;
        missing: number;
        overdue: number;
        outstanding: {
            proof_id: string | null;
            campaign_id: string;
            campaign: string;
            organization: string;
            stage: number;
            stage_title: string;
            amount_myr: string;
            due_at: string | null;
            state: 'pending' | 'rejected' | 'missing';
            overdue: boolean;
        }[];
    };
}

export const PRESETS = [
    { value: 'six_months', label: 'Last 6 months' },
    { value: 'this_month', label: 'This month' },
    { value: 'this_year', label: 'This year' },
] as const;
export type Preset = (typeof PRESETS)[number]['value'];

/** Today's date in Malaysia, whatever the viewer's own time zone is. */
export function today(now = new Date()): string {
    return new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'Asia/Kuala_Lumpur' }).format(now);
}

export function presetPeriod(preset: Preset, to = today()): Period {
    const year = Number(to.slice(0, 4));
    const month = Number(to.slice(5, 7));
    if (preset === 'this_month') return { from: `${to.slice(0, 7)}-01`, to };
    if (preset === 'this_year') return { from: `${year}-01-01`, to };
    const first = new Date(Date.UTC(year, month - 6, 1));
    return { from: first.toISOString().slice(0, 10), to };
}

/** Which preset these dates are, or "custom". */
export function matchPreset(period: Period, to = today()): Preset | 'custom' {
    return PRESETS.find((p) => presetPeriod(p.value, to).from === period.from && period.to === to)?.value ?? 'custom';
}

/** Why the server would refuse these dates, or null when they are fine. */
export function periodError({ from, to }: Period): string | null {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) return 'Choose both dates.';
    if (from > to) return 'The first date must be before the last date.';
    const limit = `${Number(from.slice(0, 4)) + 2}${from.slice(4)}`;
    return to >= limit ? 'A report covers at most 24 months.' : null;
}

/** "2026-12-01" → "1 December 2026". */
export function longDate(date: string): string {
    return new Intl.DateTimeFormat('en-MY', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`));
}

/** "2026-12" → "Dec 2026". */
export function shortMonth(month: string): string {
    return new Intl.DateTimeFormat('en-MY', { month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${month}-01T00:00:00Z`));
}

/** "128600.00" → "128.6k", for labels on the chart. The tables have the exact amounts. */
export function compactMyr(value: string): string {
    const n = Number(value);
    if (n < 1000) return String(Math.round(n));
    return `${Number((n / 1000).toFixed(1))}k`;
}

type Cell = string | number;

/**
 * Rows → CSV text. Campaign titles are typed by fundraisers, and a spreadsheet
 * runs a cell that starts with = + - or @ as a formula, so those get a leading '.
 */
export function toCsv(rows: Cell[][]): string {
    const cell = (value: Cell) => {
        const text = typeof value === 'string' && /^[=+\-@\t\r]/.test(value) ? `'${value}` : String(value);
        return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
    };
    return rows.map((row) => row.map(cell).join(',')).join('\r\n');
}

/** Saves text as a CSV file. The BOM makes Excel read it as UTF-8. */
export function downloadCsv(name: string, rows: Cell[][]): void {
    const url = URL.createObjectURL(new Blob([`\uFEFF${toCsv(rows)}`], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    link.click();
    URL.revokeObjectURL(url);
}
