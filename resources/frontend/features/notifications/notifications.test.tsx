import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw/http';
import { beforeEach, describe, expect, it } from 'vitest';
import { renderRoute } from '@/test/render';
import { api, envelope, loginAs, makeUser, server } from '@/test/server';
import type { AppNotification } from './hooks';

const items: AppNotification[] = [
    { id: 'n1', data: { type: 'refund_available', campaign_id: 'c9', campaign_title: 'Roof repair', reason: 'The campaign was cancelled.' }, read_at: null, created_at: '2026-12-07T10:00:00+08:00' },
    {
        id: 'n2',
        data: { type: 'stage_released', campaign_id: 'c1', campaign_title: 'New mattresses', stage: 0, stage_title: 'Buy mattresses', amount_eth: '0.25', amount_myr: '2700.00', tx_hash: null },
        read_at: '2026-12-06T10:00:00+08:00',
        created_at: '2026-12-06T09:00:00+08:00',
    },
];
const list = (unread: number) => HttpResponse.json({ data: items, message: null, meta: { current_page: 1, total: 2, last_page: 1, unread_count: unread } });

beforeEach(() => {
    document.cookie = 'XSRF-TOKEN=t; path=/';
    loginAs(makeUser({ role: 'donor' }));
});

describe('Notifications (Q120)', () => {
    it('shows the unread count in the sidebar and lists notifications in plain English', async () => {
        server.use(http.get(api('notifications'), () => list(1)));
        renderRoute('/notifications');
        expect(await screen.findByRole('heading', { name: 'Notifications' })).toBeInTheDocument();
        expect(screen.getByText('Refund available')).toBeInTheDocument();
        expect(screen.getByText('The campaign was cancelled. Claim it from My donations.')).toBeInTheDocument();
        expect(screen.getByText('Buy mattresses released')).toBeInTheDocument();
        expect(screen.getByText('RM 2,700.00 from “New mattresses” went to the organisation.')).toBeInTheDocument();
        const nav = screen.getByRole('navigation', { name: 'Dashboard' });
        expect(within(nav).getByRole('link', { name: /Notifications/ })).toHaveTextContent('1');
        // A donor's refund notice opens My donations.
        expect(screen.getAllByRole('link', { name: 'Open' })[0]).toHaveAttribute('href', '/dashboard/donations');
    });

    it('marks one and all as read', async () => {
        const marked: string[] = [];
        server.use(
            http.get(api('notifications'), () => list(1)),
            http.post(api('notifications/:id/read'), ({ params }) => {
                marked.push(String(params.id));
                return envelope(null);
            }),
            http.post(api('notifications/read-all'), () => {
                marked.push('all');
                return envelope(null);
            }),
        );
        renderRoute('/notifications');
        await userEvent.click(await screen.findByRole('button', { name: 'Mark “Refund available” as read' }));
        await userEvent.click(screen.getByRole('button', { name: 'Mark all read' }));
        await waitFor(() => expect(marked).toEqual(['n1', 'all']));
    });

    it('shows a bell with the latest notifications in the public header', async () => {
        server.use(http.get(api('notifications'), () => list(1)));
        renderRoute('/campaigns');
        await userEvent.click(await screen.findByRole('button', { name: 'Notifications, 1 unread' }));
        const dialog = await screen.findByRole('dialog');
        expect(within(dialog).getByText('Refund available')).toBeInTheDocument();
        expect(within(dialog).getByRole('link', { name: 'See all notifications' })).toHaveAttribute('href', '/notifications');
    });

    it('explains an empty inbox', async () => {
        renderRoute('/notifications');
        expect(await screen.findByText('No notifications yet')).toBeInTheDocument();
    });
});
