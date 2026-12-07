import { describe, expect, it } from 'vitest';
import { todayInMalaysia } from '@/features/organization/schema';
import { addDays, campaignSchema, DEFAULT_LIMITS, senToRm, toPayload, toSen } from './schema';

const today = todayInMalaysia();
const base = {
    type: 'project' as const,
    title: 'Repair the leaking hostel roof',
    category: 'facilities_maintenance' as const,
    description: 'The hostel roof leaks every monsoon and forty girls must sleep in one room until it is fixed.',
    goal_myr: '10000',
    duration_days: '30',
    stages: [
        { title: 'Remove old roof', description: '', amount_myr: '3000.50', expected_date: addDays(today, 40) },
        { title: 'New roof', description: '', amount_myr: '6999.50', expected_date: addDays(today, 60) },
    ],
    weekly_amount_myr: '',
    weeks_count: '4',
    start_date: '',
    items: [{ name: '', quantity: '', unit: '', est_price_myr: '' }],
};
const schema = campaignSchema(DEFAULT_LIMITS);
const messages = (v: unknown) => {
    const r = schema.safeParse(v);
    return r.success ? [] : r.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`);
};

describe('RM in sen without floats', () => {
    it('parses and formats exactly', () => {
        expect(toSen('0.1')! + toSen('0.2')!).toBe(toSen('0.3'));
        expect(toSen('2500.5')).toBe(250050n);
        expect(toSen('1,000')).toBeNull();
        expect(toSen('1.234')).toBeNull();
        expect(senToRm(123456789n)).toBe('1,234,567.89');
        expect(senToRm(-500n)).toBe('-5.00');
    });
});

describe('campaign plan rules (Q104)', () => {
    it('accepts a valid project plan whose milestones add up to the goal', () => {
        expect(messages(base)).toEqual([]);
    });

    it('reports the difference when milestones do not add up', () => {
        expect(messages({ ...base, goal_myr: '12000' })).toContain('stages: Milestones add up to RM 10,000.00 but the goal is RM 12,000.00.');
    });

    it('needs milestone dates after the fundraising period and in order', () => {
        const stages = [
            { ...base.stages[0]!, expected_date: addDays(today, 10) },
            { ...base.stages[1]!, expected_date: addDays(today, 5) },
        ];
        const m = messages({ ...base, stages });
        expect(m).toContain('stages.0.expected_date: Milestone dates must be after the fundraising deadline.');
        expect(m).toContain('stages.1.expected_date: Milestone dates must be in order.');
    });

    it('enforces the limits from /meta/options', () => {
        const m = messages({ ...base, goal_myr: '50', duration_days: '120', stages: [] });
        expect(m).toContain('goal_myr: The goal must be between RM 100 and RM 100,000.');
        expect(m).toContain('duration_days: Choose 7–90 days.');
        expect(m).toContain('stages: Plan 1–5 milestones.');
    });

    it('checks weekly items against the weekly amount and the start date', () => {
        const weekly = {
            ...base,
            type: 'weekly' as const,
            weekly_amount_myr: '300',
            weeks_count: '4',
            start_date: today,
            items: [
                { name: 'Rice', quantity: '10', unit: 'kg', est_price_myr: '120' },
                { name: 'Fish', quantity: '5', unit: 'kg', est_price_myr: '100' },
            ],
        };
        const m = messages(weekly);
        expect(m).toContain('items: Items add up to RM 220.00 but the weekly amount is RM 300.00.');
        expect(m).toContain('start_date: The first release date must be after today.');
        expect(messages({ ...weekly, start_date: addDays(today, 3), items: [...weekly.items, { name: 'Oil', quantity: '2', unit: 'bottle', est_price_myr: '80' }] })).toEqual([]);
    });

    it('sends only the chosen plan', () => {
        const body = toPayload(base);
        expect(body).toMatchObject({ type: 'project', goal_myr: '10000', duration_days: 30 });
        expect(body).not.toHaveProperty('items');
        expect((body as { stages: { description: unknown }[] }).stages[0]!.description).toBeNull();
    });
});
