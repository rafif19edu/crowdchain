import { z } from 'zod';
import { todayInMalaysia } from '@/features/organization/schema';

/** Limits from /meta/options (config/crowdchain.php, D-22). */
export interface PlanLimits {
    project_goal_myr: { min: number; max: number };
    project_duration_days: { min: number; max: number };
    project_stages: { min: number; max: number };
    weekly_amount_myr: { min: number; max: number };
    weekly_weeks: { min: number; max: number };
}

export const DEFAULT_LIMITS: PlanLimits = {
    project_goal_myr: { min: 100, max: 100000 },
    project_duration_days: { min: 7, max: 90 },
    project_stages: { min: 1, max: 5 },
    weekly_amount_myr: { min: 100, max: 5000 },
    weekly_weeks: { min: 4, max: 12 },
};

const MONEY = /^\d+(\.\d{1,2})?$/;

/** "1,234.5" style input is not accepted; "1234.50" → 123450 sen, exactly (no floats). */
export function toSen(value: string): bigint | null {
    const v = value.trim();
    if (!MONEY.test(v)) return null;
    const [int = '0', frac = ''] = v.split('.');
    return BigInt(int) * 100n + BigInt(frac.padEnd(2, '0'));
}

export function senToRm(sen: bigint): string {
    const sign = sen < 0n ? '-' : '';
    const abs = sen < 0n ? -sen : sen;
    return `${sign}${(abs / 100n).toLocaleString('en-MY')}.${(abs % 100n).toString().padStart(2, '0')}`;
}

export function addDays(isoDate: string, days: number): string {
    const d = new Date(`${isoDate}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString().slice(0, 10);
}

export const detailsSchema = z.object({
    type: z.enum(['project', 'weekly'], { message: 'Choose the type of campaign.' }),
    title: z.string().trim().min(10, 'Use at least 10 characters.').max(150, 'Use at most 150 characters.'),
    category: z.enum(['food_daily_needs', 'education', 'healthcare', 'facilities_maintenance', 'emergency', 'others'], { message: 'Choose a category.' }),
    description: z.string().trim().min(50, 'Tell donors more: at least 50 characters.').max(10000, 'Use at most 10,000 characters.'),
});

/**
 * One schema for both plans, mirroring SaveCampaignRequest (Q104): limits,
 * milestones adding up to the goal, items adding up to the weekly amount,
 * milestone dates after the fundraising period and in order.
 */
export function campaignSchema(limits: PlanLimits) {
    const L = limits;
    return detailsSchema
        .extend({
            goal_myr: z.string(),
            duration_days: z.string(),
            stages: z.array(z.object({ title: z.string(), description: z.string(), amount_myr: z.string(), expected_date: z.string() })),
            weekly_amount_myr: z.string(),
            weeks_count: z.string(),
            start_date: z.string(),
            items: z.array(z.object({ name: z.string(), quantity: z.string(), unit: z.string(), est_price_myr: z.string() })),
        })
        .superRefine((v, ctx) => {
            const issue = (path: (string | number)[], message: string) => ctx.addIssue({ code: 'custom', path, message });
            const inRange = (path: string, value: string, range: { min: number; max: number }, unit: string, label: string) => {
                const sen = toSen(value);
                if (sen === null) return issue([path], `Enter the ${label} in ringgit, e.g. 2500 or 2500.50.`);
                if (sen < BigInt(range.min) * 100n || sen > BigInt(range.max) * 100n)
                    issue([path], `The ${label} must be between ${unit}${range.min.toLocaleString('en-MY')} and ${unit}${range.max.toLocaleString('en-MY')}.`);
                return sen;
            };
            const today = todayInMalaysia();

            if (v.type === 'project') {
                const goal = inRange('goal_myr', v.goal_myr, L.project_goal_myr, 'RM ', 'goal');
                const days = Number(v.duration_days);
                if (!/^\d+$/.test(v.duration_days) || days < L.project_duration_days.min || days > L.project_duration_days.max) {
                    issue(['duration_days'], `Choose ${L.project_duration_days.min}–${L.project_duration_days.max} days.`);
                }
                if (v.stages.length < L.project_stages.min || v.stages.length > L.project_stages.max) {
                    issue(['stages'], `Plan ${L.project_stages.min}–${L.project_stages.max} milestones.`);
                }
                const deadline = /^\d+$/.test(v.duration_days) ? addDays(today, days) : null;
                let total = 0n;
                let previous: string | null = null;
                v.stages.forEach((s, i) => {
                    if (!s.title.trim()) issue(['stages', i, 'title'], 'Name this milestone.');
                    else if (s.title.length > 150) issue(['stages', i, 'title'], 'Use at most 150 characters.');
                    const sen = toSen(s.amount_myr);
                    if (sen === null || sen === 0n) issue(['stages', i, 'amount_myr'], 'Enter an amount above zero, e.g. 1500.');
                    else total += sen;
                    if (!s.expected_date) issue(['stages', i, 'expected_date'], 'Choose the date you expect to need it.');
                    else {
                        if (deadline && s.expected_date <= deadline) issue(['stages', i, 'expected_date'], 'Milestone dates must be after the fundraising deadline.');
                        if (previous && s.expected_date <= previous) issue(['stages', i, 'expected_date'], 'Milestone dates must be in order.');
                        previous = s.expected_date;
                    }
                });
                if (typeof goal === 'bigint' && total !== goal) {
                    issue(['stages'], `Milestones add up to RM ${senToRm(total)} but the goal is RM ${senToRm(goal)}.`);
                }
                return;
            }

            const weekly = inRange('weekly_amount_myr', v.weekly_amount_myr, L.weekly_amount_myr, 'RM ', 'weekly amount');
            const weeks = Number(v.weeks_count);
            if (!/^\d+$/.test(v.weeks_count) || weeks < L.weekly_weeks.min || weeks > L.weekly_weeks.max) {
                issue(['weeks_count'], `Choose ${L.weekly_weeks.min}–${L.weekly_weeks.max} weeks.`);
            }
            if (!v.start_date) issue(['start_date'], 'Choose the first release date.');
            else if (v.start_date <= today) issue(['start_date'], 'The first release date must be after today.');
            if (v.items.length < 1 || v.items.length > 30) issue(['items'], 'List 1–30 items bought each week.');
            let total = 0n;
            v.items.forEach((item, i) => {
                if (!item.name.trim()) issue(['items', i, 'name'], 'Name the item.');
                if (!/^\d+(\.\d+)?$/.test(item.quantity.trim()) || Number(item.quantity) <= 0 || Number(item.quantity) > 99999) issue(['items', i, 'quantity'], 'Enter a quantity above zero.');
                if (!item.unit.trim()) issue(['items', i, 'unit'], 'Enter a unit, e.g. kg or pack.');
                const sen = toSen(item.est_price_myr);
                if (sen === null || sen === 0n) issue(['items', i, 'est_price_myr'], 'Enter a price above zero.');
                else total += sen;
            });
            if (typeof weekly === 'bigint' && total !== weekly) {
                issue(['items'], `Items add up to RM ${senToRm(total)} but the weekly amount is RM ${senToRm(weekly)}.`);
            }
        });
}

export type CampaignValues = z.infer<ReturnType<typeof campaignSchema>>;

export const DETAIL_FIELDS = ['type', 'title', 'category', 'description'] as const;
export const PROJECT_FIELDS = ['goal_myr', 'duration_days', 'stages'] as const;
export const WEEKLY_FIELDS = ['weekly_amount_myr', 'weeks_count', 'start_date', 'items'] as const;

/** The JSON body SaveCampaignRequest expects (only the chosen plan's fields). */
export function toPayload(v: CampaignValues) {
    const base = { type: v.type, title: v.title.trim(), category: v.category, description: v.description.trim() };
    if (v.type === 'project') {
        return {
            ...base,
            goal_myr: v.goal_myr.trim(),
            duration_days: Number(v.duration_days),
            stages: v.stages.map((s) => ({ title: s.title.trim(), description: s.description.trim() || null, amount_myr: s.amount_myr.trim(), expected_date: s.expected_date })),
        };
    }
    return {
        ...base,
        weekly_amount_myr: v.weekly_amount_myr.trim(),
        weeks_count: Number(v.weeks_count),
        start_date: v.start_date,
        items: v.items.map((i) => ({ name: i.name.trim(), quantity: i.quantity.trim(), unit: i.unit.trim(), est_price_myr: i.est_price_myr.trim() })),
    };
}
