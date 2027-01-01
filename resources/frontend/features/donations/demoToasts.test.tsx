import { screen } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { renderWithProviders } from '@/test/render';
import { makeCampaign } from '@/test/fixtures';
import { api, server } from '@/test/server';
import { DEMO_AMOUNTS, DEMO_DONATION_TOASTS_ENABLED, DEMO_NAMES, DemoDonationToastStack, makeDemoToast, nextDelay } from './DemoDonationToasts';

describe('Demo donation bubbles (D-126)', () => {
    it('is switched off in tests and production builds unless VITE_DEMO_DONATION_TOASTS is true', () => {
        expect(DEMO_DONATION_TOASTS_ENABLED).toBe(false);
    });

    it('waits 5 to 10 seconds between bubbles', () => {
        expect(nextDelay(() => 0)).toBe(5000);
        expect(nextDelay(() => 0.999)).toBeLessThan(10000);
    });

    it('picks a random name or Anonymous, an RM amount from the list and one of the given campaigns', () => {
        const titles = ['Sudut bacaan', 'Tangki air'];
        for (let i = 0; i < 50; i++) {
            const t = makeDemoToast(i, titles);
            expect(t.name === 'Anonymous' || DEMO_NAMES.includes(t.name)).toBe(true);
            expect(DEMO_AMOUNTS).toContain(t.amount);
            expect(titles).toContain(t.campaign);
        }
        expect(makeDemoToast(1, titles, () => 0.1).name).toBe('Anonymous');
    });

    it('shows a bubble naming a real active campaign, hidden from screen readers', async () => {
        server.use(
            http.get(api('campaigns'), () =>
                HttpResponse.json({ data: [makeCampaign({ title: 'Sudut bacaan dan 300 buah buku' })], message: null, meta: { current_page: 1, per_page: 24, total: 1, last_page: 1 } }),
            ),
        );
        renderWithProviders(<DemoDonationToastStack />);
        const toast = await screen.findByTestId('demo-donation-toast', {}, { timeout: 3000 });
        expect(toast).toHaveTextContent(/just donated RM \d+/);
        expect(toast).toHaveTextContent('to Sudut bacaan dan 300 buah buku');
        expect(toast.parentElement).toHaveAttribute('aria-hidden', 'true');
        expect(toast).not.toHaveTextContent(/ETH/);
    });
});
