import { screen, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw/http';
import { describe, expect, it } from 'vitest';
import { makeCampaign } from '@/test/fixtures';
import { renderRoute } from '@/test/render';
import { api, envelope, server } from '@/test/server';
import type { Donation } from '@/types/campaign';
import { myrToSen, summarise } from './hooks';

const page = <T,>(rows: T[], meta: Partial<{ total: number; last_page: number; current_page: number }> = {}) =>
    HttpResponse.json({ data: rows, message: null, meta: { current_page: 1, per_page: 12, total: rows.length, last_page: 1, ...meta } });

const donation: Donation = {
    id: '01JDONATION0000000000000000',
    donor_name: 'Aisyah Rahman',
    wallet_address: '0x70997970c51812dc3a010c7d01b50e0d17dc79c8',
    amount: { wei: '4629629629629630', eth: null, myr_approx: '50.00' },
    tx_hash: '0xabc1230000000000000000000000000000000000000000000000000000def456',
    block_number: 42,
    confirmed_at: new Date(Date.now() - 5 * 60_000).toISOString(),
};

describe('Home (S01)', () => {
    it('shows the Trusted by strip with JKM and the state councils, and the platform scope', async () => {
        renderRoute('/');
        expect(await screen.findByText('Trusted by')).toBeInTheDocument();
        const strip = screen.getByRole('list', { name: 'Registration authorities' });
        expect(within(strip).getAllByText('JKM').length).toBeGreaterThan(0);
        expect(within(strip).getAllByText('Majlis Agama Islam Selangor').length).toBeGreaterThan(0);
        expect(screen.getByRole('heading', { name: /only for organisations registered with JKM/ })).toBeInTheDocument();
    });

    it('shows recent approved proofs of spending, and hides the section when there are none', async () => {
        server.use(
            http.get(api('proofs/recent'), () =>
                envelope([
                    { id: 'p1', campaign: { id: 'c1', title: 'New mattresses', slug: 'new-mattresses' }, organization: { id: 'o1', name: 'Rumah Kasih Ipoh' }, stage: { sequence: 0, title: 'Buy new mattresses' }, amount_spent_myr: '2680.00', thumbnail: null, record_tx_hash: null, reviewed_at: '2026-12-20T10:00:00+08:00' },
                ]),
            ),
        );
        renderRoute('/');
        expect(await screen.findByText('RM 2,680.00 spent')).toBeInTheDocument();
        expect(screen.getByRole('link', { name: /RM 2,680.00 spent/ })).toHaveAttribute('href', '/campaigns/c1/new-mattresses');
    });

    it('shows featured active campaigns from the API', async () => {
        const queries: string[] = [];
        server.use(
            http.get(api('campaigns'), ({ request }) => {
                queries.push(decodeURIComponent(new URL(request.url).search));
                return page([makeCampaign()]);
            }),
            http.get(api('campaigns/:id/donations'), () => page([])),
        );
        renderRoute('/');
        expect(await screen.findByRole('link', { name: 'New mattresses for Rumah Kasih' })).toHaveAttribute('href', '/campaigns/01JCAMPAIGN0000000000000000/new-mattresses-for-rumah-kasih');
        expect(queries.some((q) => q.includes('filter[status]=active') && q.includes('sort=most_funded'))).toBe(true);
    });

    it('says so when there are no active campaigns', async () => {
        renderRoute('/');
        expect(await screen.findByText('No active campaigns right now')).toBeInTheDocument();
        expect(await screen.findByText('No donations recorded yet. The first one will appear here as soon as it is confirmed.')).toBeInTheDocument();
    });

    it('shows totals worked out from the public campaign list', async () => {
        server.use(
            http.get(api('campaigns'), () =>
                page([
                    makeCampaign(),
                    makeCampaign({ id: '01JCAMPAIGN0000000000000002', status: 'completed', raised: { wei: '0', eth: null, myr_approx: '2000.00' }, released: { wei: '0', eth: null, myr_approx: '2000.00' } }),
                ]),
            ),
            http.get(api('campaigns/:id/donations'), () => page([])),
        );
        renderRoute('/');
        const stats = within(await screen.findByRole('region', { name: 'CrowdChain in numbers' }));
        expect(await stats.findByText('RM 3,080')).toBeInTheDocument();
        expect(stats.getByText('RM 2,000')).toBeInTheDocument();
        expect(stats.getByText('2 approved in total')).toBeInTheDocument();
    });

    it('hides the totals rather than show part of them', async () => {
        server.use(
            http.get(api('campaigns'), () => page([makeCampaign()], { last_page: 9, total: 400 })),
            http.get(api('campaigns/:id/donations'), () => page([])),
        );
        renderRoute('/');
        await screen.findByRole('link', { name: 'New mattresses for Rumah Kasih' });
        expect(screen.queryByRole('region', { name: 'CrowdChain in numbers' })).not.toBeInTheDocument();
    });

    it('shows the escrow contract and real recent donations with their transactions', async () => {
        server.use(
            http.get(api('campaigns'), () => page([makeCampaign()])),
            http.get(api('campaigns/:id/donations'), () => page([donation])),
        );
        renderRoute('/');
        const section = within(await screen.findByRole('region', { name: 'Every ringgit leaves a trail' }));
        expect(await section.findByText('Aisyah Rahman · 5 minutes ago')).toBeInTheDocument();
        expect(section.getByText('≈ RM 50.00')).toBeInTheDocument();
        expect(section.getByRole('link', { name: /0x5fbd/ })).toHaveAttribute('href', 'https://sepolia.etherscan.io/address/0x5fbdb2315678afecb367f032d93f642f64180aa3');
        expect(section.getByRole('link', { name: /0xabc1/ })).toHaveAttribute('href', `https://sepolia.etherscan.io/tx/${donation.tx_hash}`);
    });
});

describe('platform totals', () => {
    it('reads RM strings exactly', () => {
        expect(myrToSen('1,080.50')).toBe(108050n);
        expect(myrToSen('7')).toBe(700n);
        expect(myrToSen('0.1')).toBe(10n);
        expect(myrToSen(null)).toBe(0n);
    });

    it('counts organisations once and only active campaigns as active', () => {
        const stats = summarise([makeCampaign(), makeCampaign({ id: 'b', status: 'completed' })]);
        expect(stats).toMatchObject({ campaigns: 2, active: 1, organisations: 1, raisedSen: 216000n });
    });
});
