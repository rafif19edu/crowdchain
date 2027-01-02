import { screen, within } from '@testing-library/react';
import { HttpResponse } from 'msw';
import { http } from 'msw/http';
import { describe, expect, it } from 'vitest';
import { makeCampaign } from '@/test/fixtures';
import { renderRoute } from '@/test/render';
import { api, envelope, loginAs, makeUser, server } from '@/test/server';
import type { DonorSummary } from './DonorOverview';

const backed = { ...makeCampaign({ id: 'c1', title: 'Weekly meals for Rumah Kasih', status: 'active' }), my_total_myr: '150.00' };

const summary: DonorSummary = {
    total_myr: '450.00',
    donations_count: 4,
    campaigns_count: 1,
    completed_count: 0,
    released_myr: '2000.00',
    campaigns: [backed],
    recent: [
        {
            id: 'd1',
            donor_name: 'Aisyah',
            wallet_address: '0x70997970c51812dc3a010c7d01b50e0d17dc79c8',
            amount: { wei: '1', eth: null, myr_approx: '50.00' },
            campaign: { id: 'c1', title: 'Weekly meals for Rumah Kasih', status: 'active' },
            tx_hash: `0x${'7'.repeat(64)}`,
            block_number: 1,
            confirmed_at: '2027-01-01T10:00:00+08:00',
        },
    ],
};

const notifications = (items: unknown[]) =>
    http.get(api('notifications'), () => HttpResponse.json({ data: items, message: null, meta: { current_page: 1, total: items.length, last_page: 1, unread_count: items.length } }));

describe('Donor overview (D-129)', () => {
    it('shows the donor their impact in RM, the campaigns they back and their recent donations', async () => {
        loginAs(makeUser({ role: 'donor', email_verified: true, wallet_address: '0x70997970c51812dc3a010c7d01b50e0d17dc79c8' }));
        server.use(http.get(api('my/donations/summary'), () => envelope(summary)));
        renderRoute('/dashboard');

        expect(await screen.findByText('RM 450.00')).toBeInTheDocument();
        expect(screen.getByText('RM 2,000.00')).toBeInTheDocument();
        const backedCard = screen.getByRole('heading', { name: 'Campaigns you back' }).closest('[data-slot="card"]') as HTMLElement;
        expect(within(backedCard).getByText('Weekly meals for Rumah Kasih')).toBeInTheDocument();
        expect(within(backedCard).getByText('RM 150.00')).toBeInTheDocument();
        expect(screen.getByRole('link', { name: 'Receipt' })).toHaveAttribute('href', '/dashboard/donations/d1/receipt');
        expect(screen.getByRole('link', { name: /Donate now/ })).toHaveAttribute('href', '/campaigns');
        expect(screen.getByRole('link', { name: 'All' })).toHaveAttribute('href', '/notifications');
        expect(screen.getByText(/No updates yet/)).toBeInTheDocument();
        expect(screen.queryByText('Finish setting up')).not.toBeInTheDocument();
        expect(screen.queryByText(/ETH/)).not.toBeInTheDocument();
    });

    it('asks a new donor to make a first donation and keeps the setup steps while one is left', async () => {
        loginAs(makeUser({ role: 'donor', email_verified: true, wallet_address: null }));
        renderRoute('/dashboard');

        expect(await screen.findByText('Your impact starts here')).toBeInTheDocument();
        expect(screen.getByText('Finish setting up')).toBeInTheDocument();
        expect(screen.getByRole('link', { name: /Link wallet/ })).toBeInTheDocument();
    });

    it('shows a refund banner when a refund is waiting', async () => {
        loginAs(makeUser({ role: 'donor', email_verified: true, wallet_address: '0x70997970c51812dc3a010c7d01b50e0d17dc79c8' }));
        server.use(
            http.get(api('my/donations/summary'), () => envelope(summary)),
            notifications([{ id: 'n1', data: { type: 'refund_available', reason: 'The campaign was cancelled.' }, read_at: null, created_at: '2027-01-02T08:00:00+08:00' }]),
        );
        renderRoute('/dashboard');

        expect(await screen.findByText('You have a refund to claim')).toBeInTheDocument();
        expect(screen.getByRole('link', { name: /Claim refund/ })).toHaveAttribute('href', '/dashboard/donations');
    });
});
