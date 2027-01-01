import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw/http';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderRoute } from '@/test/render';
import { api, envelope, loginAs, makeUser, server } from '@/test/server';
import { compactMyr, matchPreset, periodError, type PlatformReport, presetPeriod, today, toCsv } from './report';

const REPORT: PlatformReport = {
    period: { from: '2026-08-01', to: '2027-01-01' },
    generated_at: '2027-01-01T23:10:00+08:00',
    totals: { collected_myr: '4500.00', released_myr: '3000.00', refunded_myr: '100.00', held_myr: '1400.00', campaigns_funded: 2, stages_released: 1, refunds: 1 },
    months: [
        { month: '2026-11', collected_myr: '4000.00', released_myr: '0.00' },
        { month: '2026-12', collected_myr: '500.00', released_myr: '3000.00' },
    ],
    campaigns: [
        { id: 'C1', title: 'Roof', organization: 'Rumah Kasih', status: 'funded', goal_myr: '10000.00', collected_myr: '4000.00', released_myr: '3000.00', refunded_myr: '0.00', held_myr: '1000.00' },
        { id: 'C2', title: '=Books, and "more"', organization: 'Rumah Kasih', status: 'active', goal_myr: '900.00', collected_myr: '500.00', released_myr: '0.00', refunded_myr: '100.00', held_myr: '400.00' },
    ],
    statuses: [
        { status: 'active', count: 1 },
        { status: 'funded', count: 1 },
    ],
    categories: [{ category: 'education', campaigns: 2, goal_myr: '10900.00', collected_myr: '4500.00', goal_reached_percent: 41 }],
    organizations: [{ id: 'O1', name: 'Rumah Kasih', status: 'verified', campaigns: 2, collected_myr: '4500.00', released_myr: '3000.00', expiry_date: '2027-01-20', expires_soon: true }],
    proofs: {
        stages_released: 1,
        approved: 0,
        approved_on_time: 0,
        pending: 1,
        rejected: 0,
        missing: 0,
        overdue: 0,
        outstanding: [{ proof_id: 'P1', campaign_id: 'C1', campaign: 'Roof', organization: 'Rumah Kasih', stage: 0, stage_title: 'Remove old roof', amount_myr: '3000.00', due_at: '2027-01-10T00:00:00+08:00', state: 'pending', overdue: false }],
    },
};

describe('report helpers', () => {
    it('works out the preset periods in Malaysian days', () => {
        expect(today(new Date('2026-12-31T16:30:00Z'))).toBe('2027-01-01');
        expect(presetPeriod('six_months', '2027-01-01')).toEqual({ from: '2026-08-01', to: '2027-01-01' });
        expect(presetPeriod('this_month', '2027-01-15')).toEqual({ from: '2027-01-01', to: '2027-01-15' });
        expect(matchPreset({ from: '2026-01-01', to: '2026-12-15' }, '2026-12-15')).toBe('this_year');
        expect(matchPreset({ from: '2026-02-01', to: '2026-12-15' }, '2026-12-15')).toBe('custom');
    });

    it('explains dates the server would refuse', () => {
        expect(periodError({ from: '2026-12-02', to: '2026-12-01' })).toMatch(/before/);
        expect(periodError({ from: '', to: '2026-12-01' })).toMatch(/both/);
        expect(periodError({ from: '2024-12-01', to: '2026-12-01' })).toMatch(/24 months/);
        expect(periodError({ from: '2024-12-02', to: '2026-12-01' })).toBeNull();
    });

    it('quotes CSV cells and stops titles from running as formulas', () => {
        expect(toCsv([['a', 1], ['=SUM(A1), "x"', '-5']])).toBe('a,1\r\n"\'=SUM(A1), ""x""",\'-5');
        expect(compactMyr('450.40')).toBe('450');
        expect(compactMyr('128600.00')).toBe('128.6k');
        expect(compactMyr('2000.00')).toBe('2k');
    });
});

describe('Admin reports page', () => {
    let asked: string[] = [];
    beforeEach(() => {
        document.cookie = 'XSRF-TOKEN=t; path=/';
        loginAs(makeUser({ role: 'admin', name: 'CrowdChain Admin' }));
        asked = [];
        server.use(
            http.get(api('admin/reports'), ({ request }) => {
                asked.push(new URL(request.url).search);
                return envelope(REPORT);
            }),
        );
    });
    afterEach(() => vi.restoreAllMocks());

    it('shows the totals, the months and the four tables', async () => {
        renderRoute('/admin/reports?from=2026-08-01&to=2027-01-01');
        expect(await screen.findByText('From 2 campaigns')).toBeInTheDocument();
        expect(asked).toEqual(['?from=2026-08-01&to=2027-01-01']);
        expect(screen.getByText('collected RM 4,000.00, released RM 0.00')).toBeInTheDocument();
        expect(within(screen.getByRole('table', { name: 'Money by campaign' })).getByRole('link', { name: 'Roof' })).toHaveAttribute('href', '/admin/campaigns/C1');

        await userEvent.click(screen.getByRole('tab', { name: 'Campaigns' }));
        expect(within(screen.getByRole('table', { name: 'Approved campaigns by category' })).getByText('41%')).toBeInTheDocument();
        await userEvent.click(screen.getByRole('tab', { name: 'Organisations' }));
        expect(screen.getByText('Expires soon')).toBeInTheDocument();
        await userEvent.click(screen.getByRole('tab', { name: 'Proof compliance' }));
        expect(within(screen.getByRole('table', { name: 'Released stages without an approved proof' })).getByRole('link', { name: 'Roof' })).toHaveAttribute('href', '/admin/proofs/P1');
    });

    it('asks again when the period changes and waits while the dates are wrong', async () => {
        const { router } = renderRoute('/admin/reports?from=2026-08-01&to=2027-01-01');
        await screen.findByText('From 2 campaigns');
        await userEvent.selectOptions(screen.getByLabelText('Period'), 'This month');
        await waitFor(() => expect(asked).toHaveLength(2));
        expect(asked[1]).toBe(`?from=${today().slice(0, 7)}-01&to=${today()}`);

        await router.navigate('/admin/reports?from=2026-12-02&to=2026-12-01');
        expect(await screen.findByRole('alert')).toHaveTextContent('The first date must be before the last date.');
        expect(screen.getByRole('button', { name: 'Download CSV' })).toBeDisabled();
        expect(asked).toHaveLength(2);
    });

    it('downloads the open tab and prints a full report', async () => {
        let blob: Blob | undefined;
        URL.createObjectURL = vi.fn((b: Blob) => ((blob = b), 'blob:x'));
        URL.revokeObjectURL = vi.fn();
        const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
        const print = vi.spyOn(window, 'print').mockImplementation(() => undefined);
        renderRoute('/admin/reports?from=2026-08-01&to=2027-01-01');
        await screen.findByText('From 2 campaigns');

        await userEvent.click(screen.getByRole('button', { name: 'Download CSV' }));
        expect(click).toHaveBeenCalledOnce();
        const text = await new Promise((done) => {
            const reader = new FileReader();
            reader.onload = () => done(reader.result);
            reader.readAsText(blob!);
        });
        expect(text).toContain('Roof,Rumah Kasih,funded,10000.00,4000.00,3000.00,0.00,1000.00');
        expect(text).toContain(`"'=Books, and ""more"""`);

        await userEvent.click(screen.getByRole('button', { name: 'Print / Save as PDF' }));
        expect(print).toHaveBeenCalledOnce();
        const printed = screen.getByTestId('printed-report');
        expect(printed).toHaveTextContent('1 August 2026 to 1 January 2027');
        expect(printed).toHaveTextContent('by CrowdChain Admin');
    });
});
