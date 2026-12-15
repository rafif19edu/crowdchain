import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw/http';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as escrow from '@/lib/web3/escrow';
import { installFakeEthereum } from '@/test/fakeEthereum';
import { makeCampaign } from '@/test/fixtures';
import { renderRoute } from '@/test/render';
import { api, emptyCounts, envelope, loginAs, makeUser, meta, server } from '@/test/server';

const ADMIN = meta.chain.admin_wallet!;
const TX = `0x${'5'.repeat(64)}`;
const campaign = makeCampaign({ status: 'active' });

beforeEach(() => {
    document.cookie = 'XSRF-TOKEN=t; path=/';
    loginAs(makeUser({ role: 'admin', wallet_address: ADMIN }));
    server.use(http.get(api(`admin/campaigns/${campaign.id}`), () => envelope(campaign)));
});
afterEach(() => {
    delete window.ethereum;
});

function fakeTx() {
    const send = vi.spyOn(escrow, 'sendEscrowCall').mockResolvedValue({ hash: TX } as Awaited<ReturnType<typeof escrow.sendEscrowCall>>);
    vi.spyOn(escrow, 'waitForReceipt').mockResolvedValue({ hash: TX, blockNumber: 60 });
    return send;
}

describe('Cancel campaign (Q118)', () => {
    it('needs a category, a 10-character reason and the typed title, then cancels on-chain', async () => {
        installFakeEthereum({ account: ADMIN });
        const send = fakeTx();
        let body: unknown;
        server.use(
            http.post(api(`admin/campaigns/${campaign.id}/cancel/confirm`), async ({ request }) => {
                body = await request.json();
                return envelope({}, 'Campaign cancelled. Donors can claim their refunds.');
            }),
        );
        renderRoute(`/admin/campaigns/${campaign.id}`);
        await userEvent.click(await screen.findByRole('button', { name: 'Cancel campaign' }));
        const form = await screen.findByRole('dialog');
        expect(within(form).getByText('RM 1,080.00 becomes claimable by donors.')).toBeInTheDocument();

        await userEvent.click(within(form).getByRole('button', { name: 'Continue' }));
        expect(within(form).getByText('Choose why the campaign is cancelled.')).toBeInTheDocument();
        expect(within(form).getByText('Type the campaign title exactly as shown.')).toBeInTheDocument();

        await userEvent.selectOptions(within(form).getByLabelText(/^Why/), 'fraud');
        expect(within(form).getByText(/loses its campaign-history points/)).toBeInTheDocument();
        await userEvent.type(within(form).getByLabelText(/^Reason/), 'The certificate was forged.');
        await userEvent.type(within(form).getByLabelText(/^Type the campaign title/), 'New mattresses');
        await userEvent.click(within(form).getByRole('button', { name: 'Continue' }));
        expect(within(form).getByText('Type the campaign title exactly as shown.')).toBeInTheDocument();
        await userEvent.clear(within(form).getByLabelText(/^Type the campaign title/));
        await userEvent.type(within(form).getByLabelText(/^Type the campaign title/), campaign.title);
        await userEvent.click(within(form).getByRole('button', { name: 'Continue' }));

        const chain = await screen.findByRole('dialog', { name: 'Cancel on the blockchain' });
        await userEvent.click(within(chain).getByRole('button', { name: 'Connect the admin wallet' }));
        await userEvent.click(await within(chain).findByRole('button', { name: 'Cancel in MetaMask' }));
        expect(await within(chain).findByText('Campaign cancelled. Donors can claim their refunds.')).toBeInTheDocument();
        expect(send).toHaveBeenCalledWith(meta.chain.contract_address, { fn: 'cancelCampaign', args: [7] });
        expect(body).toEqual({ tx_hash: TX, category: 'fraud', reason: 'The certificate was forged.' });
    });
});

describe('Restore', () => {
    it('restores a campaign placed under review', async () => {
        let restored = false;
        server.use(
            http.get(api(`admin/campaigns/${campaign.id}`), () => envelope({ ...campaign, status: 'under_review' })),
            http.post(api(`admin/campaigns/${campaign.id}/restore`), () => {
                restored = true;
                return envelope({ ...campaign, status: 'active' }, 'Campaign restored.');
            }),
        );
        renderRoute(`/admin/campaigns/${campaign.id}`);
        await userEvent.click(await screen.findByRole('button', { name: 'Restore campaign' }));
        await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Restore' }));
        await waitFor(() => expect(restored).toBe(true));
    });
});

describe('Emergency stop (FR-FR-09)', () => {
    const dashboard = (paused: boolean) =>
        envelope({ pending: emptyCounts, held_in_contract_eth: '0', released_total_eth: '0', released_this_week_eth: '0', held_in_contract_myr: '0.00', released_total_myr: '0.00', released_this_week_myr: '0.00', campaigns: {}, contract_paused: paused });

    it('pauses the contract', async () => {
        installFakeEthereum({ account: ADMIN });
        const send = fakeTx();
        let path = '';
        server.use(
            http.get(api('admin/dashboard'), () => dashboard(false)),
            http.post(api('admin/contract/pause/confirm'), ({ request }) => {
                path = new URL(request.url).pathname;
                return envelope(null, 'Contract paused.');
            }),
        );
        renderRoute('/admin');
        await userEvent.click(await screen.findByRole('button', { name: 'Pause contract' }));
        const dialog = await screen.findByRole('dialog');
        await userEvent.click(within(dialog).getByRole('button', { name: 'Connect the admin wallet' }));
        await userEvent.click(await within(dialog).findByRole('button', { name: 'Pause in MetaMask' }));
        expect(await within(dialog).findByText('The contract is paused.')).toBeInTheDocument();
        expect(send).toHaveBeenCalledWith(meta.chain.contract_address, { fn: 'pause', args: [] });
        expect(path).toMatch(/pause\/confirm$/);
    });

    it('can unpause even though every other admin action is blocked while paused', async () => {
        installFakeEthereum({ account: ADMIN });
        const send = fakeTx();
        server.use(
            http.get(api('meta/options'), () => envelope({ ...meta, chain: { ...meta.chain, paused: true } })),
            http.get(api('admin/dashboard'), () => dashboard(true)),
            http.post(api('admin/contract/unpause/confirm'), () => envelope(null, 'Contract running.')),
        );
        renderRoute('/admin');
        await userEvent.click(await screen.findByRole('button', { name: 'Unpause contract' }));
        const dialog = await screen.findByRole('dialog');
        await userEvent.click(within(dialog).getByRole('button', { name: 'Connect the admin wallet' }));
        await userEvent.click(await within(dialog).findByRole('button', { name: 'Unpause in MetaMask' }));
        expect(await within(dialog).findByText('The contract is running again.')).toBeInTheDocument();
        expect(send).toHaveBeenCalledWith(meta.chain.contract_address, { fn: 'unpause', args: [] });
    });
});
