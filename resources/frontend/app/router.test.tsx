import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw/http';
import { describe, expect, it } from 'vitest';
import { api, envelope, loginAs, makeUser, meta, server } from '@/test/server';
import { renderRoute } from '@/test/render';

describe('routing and guards', () => {
    it('shows public pages to guests with log-in links', async () => {
        renderRoute('/campaigns');
        expect(await screen.findByRole('heading', { name: 'Campaigns' })).toBeInTheDocument();
        expect(screen.getAllByRole('link', { name: 'Log in' }).length).toBeGreaterThan(0);
    });

    it('sends a guest from a dashboard page to /login and remembers where they were going', async () => {
        const { router } = renderRoute('/dashboard/profile');
        await screen.findByRole('heading', { name: 'Log in' });
        expect(router.state.location.pathname).toBe('/login');
        expect(router.state.location.search).toBe('?redirect=%2Fdashboard%2Fprofile');
    });

    it('gives a donor the light dashboard with donor items only', async () => {
        loginAs(makeUser({ role: 'donor' }));
        renderRoute('/dashboard');
        const nav = await screen.findByRole('navigation', { name: 'Dashboard' });
        expect(within(nav).getByRole('link', { name: 'My donations' })).toBeInTheDocument();
        expect(within(nav).queryByRole('link', { name: 'My campaigns' })).not.toBeInTheDocument();
    });

    it('keeps a donor out of fundraiser and admin pages', async () => {
        loginAs(makeUser({ role: 'donor' }));
        const { router } = renderRoute('/dashboard/campaigns');
        await screen.findByRole('heading', { name: 'Overview' });
        expect(router.state.location.pathname).toBe('/dashboard');

        await router.navigate('/admin/users');
        await waitFor(() => expect(router.state.location.pathname).toBe('/dashboard'));
        expect(screen.getByRole('heading', { name: 'Overview' })).toBeInTheDocument();
    });

    it('gives the admin the admin area and keeps them out of the donor dashboard', async () => {
        loginAs(makeUser({ role: 'admin', name: 'CrowdChain Admin' }));
        const { router } = renderRoute('/dashboard');
        await screen.findByRole('heading', { name: 'Dashboard' });
        expect(router.state.location.pathname).toBe('/admin');
        const nav = screen.getByRole('navigation', { name: 'Dashboard' });
        expect(within(nav).getByRole('link', { name: 'Pending actions' })).toBeInTheDocument();
        expect(within(nav).getByRole('link', { name: 'Audit log' })).toBeInTheDocument();
    });

    it('sends a logged-in user away from the login page', async () => {
        loginAs(makeUser({ role: 'fundraiser' }));
        const { router } = renderRoute('/login');
        await screen.findByRole('heading', { name: 'Overview' });
        expect(router.state.location.pathname).toBe('/dashboard');
        expect(screen.getByRole('link', { name: 'My campaigns' })).toBeInTheDocument();
    });

    it('logs out through the API and returns to the home page', async () => {
        loginAs(makeUser({ role: 'donor' }));
        document.cookie = 'XSRF-TOKEN=t; path=/';
        let loggedOut = false;
        server.use(
            http.post(api('auth/logout'), () => {
                loggedOut = true;
                return envelope(null, 'Logged out.');
            }),
        );
        const { router } = renderRoute('/dashboard');
        await userEvent.click(await screen.findByRole('button', { name: 'Log out' }));
        await screen.findByRole('heading', { name: 'Home' });
        expect(loggedOut).toBe(true);
        expect(router.state.location.pathname).toBe('/');
        expect(screen.getAllByRole('link', { name: 'Log in' }).length).toBeGreaterThan(0);
    });

    it('shows a retryable error when the session check fails', async () => {
        server.use(http.get(api('auth/me'), () => HttpResponse.json({ message: 'Server error', errors: null }, { status: 500 })));
        renderRoute('/dashboard');
        expect(await screen.findByRole('alert')).toHaveTextContent('Server error');
        expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
    });

    it('shows the paused banner while the contract is paused', async () => {
        server.use(http.get(api('meta/options'), () => envelope({ ...meta, chain: { ...meta.chain, paused: true } })));
        renderRoute('/');
        expect(await screen.findByText(/Blockchain actions are paused/)).toBeInTheDocument();
    });

    it('shows a not-found page for unknown paths', async () => {
        renderRoute('/no-such-page');
        expect(await screen.findByText('Page not found')).toBeInTheDocument();
    });
});
