import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw/http';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WalletError } from '@/lib/web3/errors';
import * as escrow from '@/lib/web3/escrow';
import { installFakeEthereum } from '@/test/fakeEthereum';
import { makeCampaign } from '@/test/fixtures';
import { renderRoute } from '@/test/render';
import { api, envelope, loginAs, makeUser, meta, server } from '@/test/server';
import type { Campaign } from '@/types/campaign';

const LINKED = '0x70997970c51812dc3a010c7d01b50e0d17dc79c8';
const HASH = `0x${'e'.repeat(64)}`;

function show(campaign: Campaign = makeCampaign()) {
    server.use(http.get(api(`campaigns/${campaign.id}`), () => envelope(campaign)));
    return renderRoute(`/campaigns/${campaign.id}/${campaign.slug}`);
}

const donor = (overrides = {}) => loginAs(makeUser({ role: 'donor', wallet_address: LINKED, ...overrides }));

beforeEach(() => {
    document.cookie = 'XSRF-TOKEN=t; path=/';
});
afterEach(() => {
    delete window.ethereum;
});

describe('Donate guards (S04)', () => {
    it('asks a guest to log in and come back', async () => {
        show();
        expect(await screen.findByRole('link', { name: 'Log in to donate' })).toHaveAttribute('href', `/login?redirect=${encodeURIComponent('/campaigns/01JCAMPAIGN0000000000000000/new-mattresses-for-rumah-kasih')}`);
    });

    it.each([
        ['a fundraiser', () => loginAs(makeUser({ role: 'fundraiser' })), /Only donor accounts can donate/],
        ['an unverified donor', () => donor({ email_verified: false }), /Verify your email before donating/],
        ['a donor without a wallet', () => donor({ wallet_address: null }), /Link your MetaMask wallet first/],
    ])('stops %s', async (_, login, message) => {
        login();
        show();
        expect(await screen.findByText(message)).toBeInTheDocument();
    });

    it('does not take donations while the contract is paused', async () => {
        donor();
        server.use(http.get(api('meta/options'), () => envelope({ ...meta, chain: { ...meta.chain, paused: true } })));
        show();
        expect(await screen.findByText(/Donations are paused/)).toBeInTheDocument();
    });

    it('does not take donations for a funded campaign', async () => {
        donor();
        show(makeCampaign({ status: 'funded' }));
        expect(await screen.findByText(/the goal has been reached/)).toBeInTheDocument();
    });

    it('asks to switch to the linked MetaMask account', async () => {
        donor();
        installFakeEthereum({ account: '0x1111111111111111111111111111111111111111' });
        show();
        await userEvent.click(await screen.findByRole('button', { name: 'Connect MetaMask' }));
        expect(await screen.findByText(/but your linked wallet is 0x7099…79c8/)).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Continue in MetaMask' })).not.toBeInTheDocument();
    });
});

describe('Donate amount', () => {
    beforeEach(() => {
        donor();
        installFakeEthereum({ account: LINKED });
    });

    it('converts RM to ETH and enforces the minimum and the remaining goal', async () => {
        show();
        await userEvent.click(await screen.findByRole('button', { name: 'Connect MetaMask' }));
        const input = await screen.findByLabelText('Other amount in RM');
        expect(screen.getByText('= 0.004630 ETH')).toBeInTheDocument();

        await userEvent.clear(input);
        await userEvent.type(input, '3');
        expect(screen.getByText('The minimum donation is RM 5.')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Continue in MetaMask' })).toBeDisabled();

        await userEvent.clear(input);
        await userEvent.type(input, '5000');
        expect(screen.getByText('The campaign needs only ≈ RM 4,320.00 more.')).toBeInTheDocument();

        await userEvent.click(screen.getByRole('button', { name: 'RM 100' }));
        expect(screen.getByText('= 0.009259 ETH')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Continue in MetaMask' })).toBeEnabled();
    });
});

describe('Donate transaction', () => {
    beforeEach(() => {
        donor();
        installFakeEthereum({ account: LINKED });
    });

    function fakeChain(wait: () => Promise<{ hash: string; blockNumber: number }>) {
        const send = vi.spyOn(escrow, 'sendDonation').mockResolvedValue({ hash: HASH } as Awaited<ReturnType<typeof escrow.sendDonation>>);
        vi.spyOn(escrow, 'waitForReceipt').mockImplementation(wait);
        return send;
    }

    async function donate(amount = 'RM 50') {
        show();
        await userEvent.click(await screen.findByRole('button', { name: 'Connect MetaMask' }));
        await userEvent.click(await screen.findByRole('button', { name: amount }));
        await userEvent.click(screen.getByLabelText(/Donate anonymously/));
        await userEvent.click(screen.getByRole('button', { name: 'Continue in MetaMask' }));
    }

    it('sends donate(), waits for the block and confirms with the API', async () => {
        let release!: () => void;
        const mined = new Promise<void>((r) => (release = r));
        const send = fakeChain(async () => {
            await mined;
            return { hash: HASH, blockNumber: 42 };
        });
        let confirmBody: unknown;
        server.use(
            http.post(api('campaigns/01JCAMPAIGN0000000000000000/donations/confirm'), async ({ request }) => {
                confirmBody = await request.json();
                return envelope({}, 'Donation recorded.');
            }),
        );

        await donate();
        expect(await screen.findByText('Waiting for 1 confirmation…')).toBeInTheDocument();
        expect(screen.getByText(/safe to close this page/)).toBeInTheDocument();
        release();

        expect(await screen.findByText('Thank you for your donation!')).toBeInTheDocument();
        expect(screen.getByText(/block 42/)).toBeInTheDocument();
        expect(send).toHaveBeenCalledWith(meta.chain.contract_address, 7, '4629629629629629');
        expect(confirmBody).toEqual({ tx_hash: HASH, is_anonymous: true });
    });

    it('explains a contract refusal and lets the donor try again', async () => {
        vi.spyOn(escrow, 'sendDonation').mockRejectedValue(new WalletError('This amount is more than the campaign still needs. Choose a smaller amount.', 'GoalExceeded'));
        await donate();
        expect(await screen.findByText('This amount is more than the campaign still needs. Choose a smaller amount.')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Continue in MetaMask' })).toBeEnabled();
    });

    it('reassures the donor when the money is on-chain but the API confirm failed', async () => {
        fakeChain(async () => ({ hash: HASH, blockNumber: 42 }));
        server.use(http.post(api('campaigns/01JCAMPAIGN0000000000000000/donations/confirm'), () => HttpResponse.error()));
        await donate();
        expect(await screen.findByText(/It will appear in your donations within 10 minutes/)).toBeInTheDocument();
    });
});

describe('My donations', () => {
    it('lists the donor’s donations with campaign, amount and transaction', async () => {
        donor();
        server.use(
            http.get(api('my/donations'), () =>
                HttpResponse.json({
                    data: [
                        {
                            id: 'd1',
                            donor_name: 'Aisyah Rahman',
                            wallet_address: LINKED,
                            amount: { wei: '4629629629629629', eth: '0.004629629629629629', myr_approx: '50.00' },
                            is_anonymous: true,
                            campaign: { id: '01JCAMPAIGN0000000000000000', title: 'New mattresses for Rumah Kasih', status: 'active' },
                            tx_hash: HASH,
                            block_number: 42,
                            confirmed_at: '2026-12-02T10:00:00+08:00',
                        },
                    ],
                    message: null,
                    meta: { current_page: 1, per_page: 20, total: 1, last_page: 1 },
                }),
            ),
        );
        renderRoute('/dashboard/donations');
        expect(await screen.findByRole('link', { name: 'New mattresses for Rumah Kasih' })).toBeInTheDocument();
        expect(screen.getByText('≈ RM 50.00')).toBeInTheDocument();
        expect(screen.getByText('Anonymous')).toBeInTheDocument();
        await waitFor(() => expect(screen.getByRole('link', { name: /0xeeee…eeee/ })).toBeInTheDocument());
    });

    it('invites a new donor to browse campaigns', async () => {
        donor();
        server.use(http.get(api('my/donations'), () => HttpResponse.json({ data: [], message: null, meta: { current_page: 1, per_page: 20, total: 0, last_page: 1 } })));
        renderRoute('/dashboard/donations');
        expect(await screen.findByRole('link', { name: 'Browse campaigns' })).toBeInTheDocument();
    });
});
