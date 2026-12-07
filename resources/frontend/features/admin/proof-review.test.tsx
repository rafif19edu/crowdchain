import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw/http';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as escrow from '@/lib/web3/escrow';
import { installFakeEthereum } from '@/test/fakeEthereum';
import { renderRoute } from '@/test/render';
import { api, envelope, loginAs, makeUser, meta, server } from '@/test/server';
import type { Proof } from '@/types/campaign';

const HASH = `0x${'a'.repeat(64)}`;
const TX = `0x${'7'.repeat(64)}`;
const pending: Proof = {
    id: 'p1',
    status: 'pending',
    campaign: { id: 'c1', title: 'New mattresses for Rumah Kasih', slug: 'new-mattresses' },
    stage: { sequence: 0, title: 'Buy new mattresses', amount_myr: '2700.00', amount_eth: '0.25' },
    amount_spent_myr: '2650.00',
    difference_myr: '-50.00',
    description: '40 foam mattresses from Kedai Tilam Ipoh.',
    proof_hash: HASH,
    onchain_hash: null,
    record_tx_hash: null,
    rejection_reason: null,
    documents: [{ id: 'inv', type: 'proof_invoice', original_name: 'invoice.pdf', mime: 'application/pdf', size_bytes: 1000, sha256: 'b'.repeat(64), visibility: 'private', uploaded_at: null }],
    verification: { formula: 'sha256(invoice_sha256 + transfer_slip_sha256 + exchange_statement_sha256?)', parts: ['b'.repeat(64)], matches_onchain: false },
    submitted_at: '2026-12-05T10:00:00+08:00',
    reviewed_at: null,
};

beforeEach(() => {
    document.cookie = 'XSRF-TOKEN=t; path=/';
    loginAs(makeUser({ role: 'admin', wallet_address: meta.chain.admin_wallet }));
    server.use(http.get(api('admin/proofs/p1'), () => envelope(pending)));
});
afterEach(() => {
    delete window.ethereum;
});

describe('Admin proofs (Q111)', () => {
    it('lists proofs waiting for review with their campaign', async () => {
        let status: string | null = null;
        server.use(
            http.get(api('admin/proofs'), ({ request }) => {
                status = new URL(request.url).searchParams.get('status');
                return HttpResponse.json({ data: [pending], message: null, meta: { current_page: 1, per_page: 20, total: 1, last_page: 1 } });
            }),
        );
        renderRoute('/admin/proofs');
        expect(await screen.findByRole('link', { name: 'Stage 1: Buy new mattresses' })).toHaveAttribute('href', '/admin/proofs/p1');
        expect(screen.getByText('New mattresses for Rumah Kasih')).toBeInTheDocument();
        expect(status).toBe('pending');
    });

    it('shows spending against the released amount and rejects with a reason', async () => {
        let reason: unknown;
        server.use(
            http.post(api('admin/proofs/p1/reject'), async ({ request }) => {
                reason = ((await request.json()) as { reason: string }).reason;
                return envelope({ ...pending, status: 'rejected', rejection_reason: reason }, 'Proof rejected.');
            }),
        );
        renderRoute('/admin/proofs/p1');
        expect(await screen.findByText('RM 50.00 less than released')).toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: 'Reject' }));
        const dialog = await screen.findByRole('dialog');
        await userEvent.type(within(dialog).getByLabelText(/Reason/), 'The invoice total is not readable.');
        await userEvent.click(within(dialog).getByRole('button', { name: 'Reject' }));
        await waitFor(() => expect(reason).toBe('The invoice total is not readable.'));
        expect(await screen.findByText('Rejected: The invoice total is not readable.')).toBeInTheDocument();
    });

    it('records the proof hash on-chain and confirms it', async () => {
        installFakeEthereum({ account: meta.chain.admin_wallet! });
        const send = vi.spyOn(escrow, 'sendRecordProof').mockResolvedValue({ hash: TX } as Awaited<ReturnType<typeof escrow.sendRecordProof>>);
        vi.spyOn(escrow, 'waitForReceipt').mockResolvedValue({ hash: TX, blockNumber: 30 });
        let confirmed: unknown;
        server.use(
            http.get(api('admin/proofs/p1/chain-params'), () => envelope({ id: 7, stage: 0, proof_hash: HASH })),
            http.post(api('admin/proofs/p1/confirm'), async ({ request }) => {
                confirmed = await request.json();
                return envelope({ ...pending, status: 'approved', record_tx_hash: TX }, 'Proof approved and recorded on-chain.');
            }),
        );
        renderRoute('/admin/proofs/p1');
        await userEvent.click(await screen.findByRole('button', { name: 'Connect the admin wallet' }));
        await userEvent.click(await screen.findByRole('button', { name: 'Approve & record on blockchain' }));
        const dialog = await screen.findByRole('dialog');
        expect(await within(dialog).findByText('1 (index 0 on-chain)')).toBeInTheDocument();
        expect(within(dialog).getByText(HASH)).toBeInTheDocument();
        await userEvent.click(within(dialog).getByRole('button', { name: 'Sign in MetaMask' }));
        expect(await within(dialog).findByText('Proof approved and recorded on-chain.')).toBeInTheDocument();
        expect(send).toHaveBeenCalledWith(meta.chain.contract_address, { id: 7, stage: 0, proof_hash: HASH });
        expect(confirmed).toEqual({ tx_hash: TX });
    });
});
