import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw/http';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as escrow from '@/lib/web3/escrow';
import { WalletError } from '@/lib/web3/errors';
import { installFakeEthereum } from '@/test/fakeEthereum';
import { makeCampaign } from '@/test/fixtures';
import { renderRoute } from '@/test/render';
import { api, envelope, loginAs, makeUser, meta, server } from '@/test/server';

const ADMIN = meta.chain.admin_wallet!;
const HASH = `0x${'f'.repeat(64)}`;
const pending = makeCampaign({
    id: '01JPENDING000000000000000000',
    status: 'pending_review',
    onchain_id: null,
    trust: null,
    submitted_at: '2026-12-06T09:00:00+08:00',
    supporting_documents: [{ id: 'doc1', type: 'campaign_support', original_name: 'quotation.pdf', mime: 'application/pdf', size_bytes: 4096, sha256: 'c'.repeat(64), visibility: 'private', uploaded_at: null }],
});
const params = {
    id: 9,
    fundraiser: '0x70997970c51812dc3a010c7d01b50e0d17dc79c8',
    ctype: 0,
    deadline: 1_800_000_000,
    amounts: ['250000000000000000', '250000000000000000'],
    times: [],
    docs_hash: `0x${'d'.repeat(64)}`,
    goal_wei: '500000000000000000',
    rate_myr_per_eth: '10800.00',
};

beforeEach(() => {
    document.cookie = 'XSRF-TOKEN=t; path=/';
    loginAs(makeUser({ role: 'admin', wallet_address: ADMIN }));
    server.use(http.get(api(`admin/campaigns/${pending.id}`), () => envelope(pending)));
});
afterEach(() => {
    delete window.ethereum;
});

describe('Admin campaign list', () => {
    it('shows pending campaigns in the admin area (not the public list)', async () => {
        let status: string | null = null;
        server.use(
            http.get(api('admin/campaigns'), ({ request }) => {
                status = new URL(request.url).searchParams.get('status');
                return HttpResponse.json({ data: [pending], message: null, meta: { current_page: 1, per_page: 20, total: 1, last_page: 1 } });
            }),
        );
        renderRoute('/admin/campaigns');
        expect(await screen.findByRole('link', { name: pending.title })).toHaveAttribute('href', `/admin/campaigns/${pending.id}`);
        expect(screen.getByText(/Check each campaign's plan and documents/)).toBeInTheDocument();
        expect(status).toBe('pending_review');
    });
});

describe('Admin campaign review', () => {
    it('rejects with a reason', async () => {
        let reason: unknown;
        server.use(
            http.post(api(`admin/campaigns/${pending.id}/reject`), async ({ request }) => {
                reason = ((await request.json()) as { reason: string }).reason;
                return envelope({ ...pending, status: 'rejected', rejection_reason: reason }, 'Campaign rejected.');
            }),
        );
        renderRoute(`/admin/campaigns/${pending.id}`);
        expect(await screen.findByText('quotation.pdf', { exact: false })).toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: 'Reject' }));
        const dialog = await screen.findByRole('dialog');
        await userEvent.type(within(dialog).getByLabelText(/Reason/), 'Quotation has no supplier name.');
        await userEvent.click(within(dialog).getByRole('button', { name: 'Reject' }));
        await waitFor(() => expect(reason).toBe('Quotation has no supplier name.'));
        expect(await screen.findByText('Rejected: Quotation has no supplier name.')).toBeInTheDocument();
    });

    it('asks for MetaMask on the admin wallet before approving (Q89)', async () => {
        installFakeEthereum({ account: '0x1111111111111111111111111111111111111111' });
        renderRoute(`/admin/campaigns/${pending.id}`);
        await userEvent.click(await screen.findByRole('button', { name: 'Connect the admin wallet' }));
        expect(await screen.findByText(/Switch MetaMask to the admin wallet 0xf39f…2266/)).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: /Approve & create/ })).not.toBeInTheDocument();
    });

    it('shows the fixed parameters, signs createCampaign and confirms (Q100)', async () => {
        installFakeEthereum({ account: ADMIN });
        const send = vi.spyOn(escrow, 'sendCreateCampaign').mockResolvedValue({ hash: HASH } as Awaited<ReturnType<typeof escrow.sendCreateCampaign>>);
        vi.spyOn(escrow, 'waitForReceipt').mockResolvedValue({ hash: HASH, blockNumber: 12 });
        let confirmed: unknown;
        server.use(
            http.get(api(`admin/campaigns/${pending.id}/chain-params/create`), () => envelope(params)),
            http.post(api(`admin/campaigns/${pending.id}/confirm-create`), async ({ request }) => {
                confirmed = await request.json();
                return envelope({ ...pending, status: 'active', onchain_id: 9 }, 'Campaign is live.');
            }),
        );
        renderRoute(`/admin/campaigns/${pending.id}`);
        await userEvent.click(await screen.findByRole('button', { name: 'Connect the admin wallet' }));
        await userEvent.click(await screen.findByRole('button', { name: 'Approve & create on blockchain' }));

        const dialog = await screen.findByRole('dialog');
        expect(await within(dialog).findByText('#9')).toBeInTheDocument();
        expect(within(dialog).getByText('0.500000 ETH (rate RM 10,800 / ETH)')).toBeInTheDocument();
        expect(within(dialog).getAllByText('0.250000 ETH')).toHaveLength(2);
        expect(within(dialog).getByText(params.docs_hash)).toBeInTheDocument();

        await userEvent.click(within(dialog).getByRole('button', { name: 'Sign in MetaMask' }));
        expect(await within(dialog).findByText('Campaign is live.')).toBeInTheDocument();
        expect(send).toHaveBeenCalledWith(meta.chain.contract_address, params);
        expect(confirmed).toEqual({ tx_hash: HASH });
    });

    it('keeps the summary open with a plain message when the contract refuses', async () => {
        installFakeEthereum({ account: ADMIN });
        vi.spyOn(escrow, 'sendCreateCampaign').mockRejectedValue(new WalletError('This campaign has already been created on the blockchain.', 'CampaignExists'));
        server.use(http.get(api(`admin/campaigns/${pending.id}/chain-params/create`), () => envelope(params)));
        renderRoute(`/admin/campaigns/${pending.id}`);
        await userEvent.click(await screen.findByRole('button', { name: 'Connect the admin wallet' }));
        await userEvent.click(await screen.findByRole('button', { name: 'Approve & create on blockchain' }));
        const dialog = await screen.findByRole('dialog');
        await userEvent.click(await within(dialog).findByRole('button', { name: 'Sign in MetaMask' }));
        expect(await within(dialog).findByText('This campaign has already been created on the blockchain.')).toBeInTheDocument();
        expect(within(dialog).getByRole('button', { name: 'Sign in MetaMask' })).toBeEnabled();
    });

    it('reports a server refusal before MetaMask opens', async () => {
        installFakeEthereum({ account: ADMIN });
        const send = vi.spyOn(escrow, 'sendCreateCampaign');
        server.use(
            http.get(api(`admin/campaigns/${pending.id}/chain-params/create`), () =>
                HttpResponse.json({ message: 'The fundraiser has no linked wallet.', errors: { wallet: ['The fundraiser has no linked wallet.'] } }, { status: 422 }),
            ),
        );
        renderRoute(`/admin/campaigns/${pending.id}`);
        await userEvent.click(await screen.findByRole('button', { name: 'Connect the admin wallet' }));
        await userEvent.click(await screen.findByRole('button', { name: 'Approve & create on blockchain' }));
        expect(await screen.findByText('The fundraiser has no linked wallet.')).toBeInTheDocument();
        expect(send).not.toHaveBeenCalled();
    });
});

describe('Organisation profile campaigns (Q106)', () => {
    it('asks the API for this organisation only', async () => {
        let org: string | null = null;
        server.use(
            http.get(api('organizations/o1'), () => envelope(makeCampaign().organization)),
            http.get(api('campaigns'), ({ request }) => {
                org = new URL(request.url).searchParams.get('filter[organization]');
                return HttpResponse.json({ data: [makeCampaign()], message: null, meta: { current_page: 1, per_page: 12, total: 1, last_page: 1 } });
            }),
        );
        renderRoute('/organizations/o1');
        expect(await screen.findByRole('link', { name: 'New mattresses for Rumah Kasih' })).toBeInTheDocument();
        expect(org).toBe('o1');
    });
});
