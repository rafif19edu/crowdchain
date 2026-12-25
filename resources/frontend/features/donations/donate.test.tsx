import { screen, waitFor, within } from '@testing-library/react';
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

/** The donate section at the bottom of the page (the other "Donate now" buttons only scroll to it). */
const donateSection = () => within(screen.getByRole('region', { name: /Ready to help/ }));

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
        expect(donateSection().queryByRole('button', { name: 'Donate now' })).not.toBeInTheDocument();
    });
});

describe('Donate amount', () => {
    beforeEach(() => {
        donor();
        installFakeEthereum({ account: LINKED });
    });

    it('shows only RM and enforces the minimum and the remaining goal', async () => {
        show();
        await userEvent.click(await screen.findByRole('button', { name: 'Connect MetaMask' }));
        const input = await screen.findByLabelText('Other amount in RM');
        expect(screen.getByText('You donate RM 50.00.')).toBeInTheDocument();

        await userEvent.clear(input);
        await userEvent.type(input, '3');
        expect(screen.getByText('The minimum donation is RM 5.')).toBeInTheDocument();
        expect(donateSection().getByRole('button', { name: 'Donate now' })).toBeDisabled();

        await userEvent.clear(input);
        await userEvent.type(input, '5000');
        expect(screen.getByText('Only ≈ RM 4,320.00 is left. We will send exactly that amount to complete the goal.')).toBeInTheDocument();
        expect(donateSection().getByRole('button', { name: 'Donate now and complete the goal' })).toBeEnabled();

        await userEvent.click(screen.getByRole('button', { name: 'RM 100' }));
        expect(screen.getByText('You donate RM 100.00.')).toBeInTheDocument();
        expect(donateSection().getByRole('button', { name: 'Donate now' })).toBeEnabled();
    });
});

describe('Final donation (D-119)', () => {
    // RM 4,000 at RM 10,800/ETH, locked on approval and rounded down to whole wei.
    const GOAL = '370370370370370370';
    // 80 donations of RM 50, each rounded down to 4629629629629629 wei: 50 wei short.
    const RAISED = (80n * 4629629629629629n).toString();
    const shortCampaign = () =>
        makeCampaign({
            goal: { wei: GOAL, eth: '0.37037037037037037', myr_approx: '4000.00' },
            raised: { wei: RAISED, eth: '0.37037037037037032', myr_approx: '4000.00' },
        });

    beforeEach(() => {
        donor();
        installFakeEthereum({ account: LINKED });
    });

    it('sends exactly the wei that are left when many rounded donations end short of the goal', async () => {
        const send = vi.spyOn(escrow, 'sendDonation').mockResolvedValue({ hash: HASH } as Awaited<ReturnType<typeof escrow.sendDonation>>);
        vi.spyOn(escrow, 'waitForReceipt').mockResolvedValue({ hash: HASH, blockNumber: 43 } as Awaited<ReturnType<typeof escrow.waitForReceipt>>);
        let campaign = shortCampaign();
        server.use(
            http.get(api(`campaigns/${campaign.id}`), () => envelope(campaign)),
            http.post(api('campaigns/01JCAMPAIGN0000000000000000/donations/confirm'), () => {
                // The donation reached the goal, so the refetched campaign is funded.
                campaign = { ...campaign, status: 'funded', raised: campaign.goal };
                return envelope({}, 'Donation recorded.');
            }),
        );

        renderRoute(`/campaigns/${campaign.id}/${campaign.slug}`);
        await userEvent.click(await screen.findByRole('button', { name: 'Connect MetaMask' }));
        await userEvent.click(await screen.findByRole('button', { name: 'RM 50' }));
        expect(screen.getByText('Only ≈ RM 0.00 is left. We will send exactly that amount to complete the goal.')).toBeInTheDocument();
        await userEvent.click(donateSection().getByRole('button', { name: 'Donate now and complete the goal' }));

        expect(await screen.findByText(/Thank you, |You're amazing, |you just brought this campaign closer/)).toBeInTheDocument();
        expect(send).toHaveBeenCalledWith(meta.chain.contract_address, 7, '50');
        // The result stays after the refetch (D-115), even though the campaign is now funded.
        await waitFor(() => expect(screen.getAllByText('Funded').length).toBeGreaterThan(0));
        expect(screen.getByText(/Thank you, |You're amazing, |you just brought this campaign closer/)).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Copy link' })).toBeInTheDocument();
        expect(screen.getByRole('link', { name: 'WhatsApp' })).toHaveAttribute('href', expect.stringContaining('https://wa.me/?text='));
    });

    it('explains how to finish when what is left is below the minimum', async () => {
        show(shortCampaign());
        await userEvent.click(await screen.findByRole('button', { name: 'Connect MetaMask' }));
        const input = await screen.findByLabelText('Other amount in RM');
        await userEvent.clear(input);
        await userEvent.type(input, '0');
        expect(screen.getByText('Only ≈ RM 0.00 is left. Enter RM 5 to complete the goal.')).toBeInTheDocument();
        expect(donateSection().getByRole('button', { name: 'Donate now' })).toBeDisabled();

        await userEvent.clear(input);
        await userEvent.type(input, '5');
        expect(donateSection().getByRole('button', { name: 'Donate now and complete the goal' })).toBeEnabled();
    });

    it('keeps the minimum for ordinary donations below what is left', async () => {
        show();
        await userEvent.click(await screen.findByRole('button', { name: 'Connect MetaMask' }));
        const input = await screen.findByLabelText('Other amount in RM');
        await userEvent.clear(input);
        await userEvent.type(input, '4.99');
        expect(screen.getByText('The minimum donation is RM 5.')).toBeInTheDocument();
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
        await userEvent.click(donateSection().getByRole('button', { name: 'Donate now' }));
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

        expect(await screen.findByText(/Thank you, |You're amazing, |you just brought this campaign closer/)).toBeInTheDocument();
        expect(screen.getByText(/block 42/)).toBeInTheDocument();
        expect(send).toHaveBeenCalledWith(meta.chain.contract_address, 7, '4629629629629629');
        expect(confirmBody).toEqual({ tx_hash: HASH, is_anonymous: true });
    });

    it('explains a contract refusal and lets the donor try again', async () => {
        vi.spyOn(escrow, 'sendDonation').mockRejectedValue(new WalletError('This amount is more than the campaign still needs. Choose a smaller amount.', 'GoalExceeded'));
        await donate();
        expect(await screen.findByText('This amount is more than the campaign still needs. Choose a smaller amount.')).toBeInTheDocument();
        expect(donateSection().getByRole('button', { name: 'Donate now' })).toBeEnabled();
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
