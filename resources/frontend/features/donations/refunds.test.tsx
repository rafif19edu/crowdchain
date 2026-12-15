import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw/http';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as escrow from '@/lib/web3/escrow';
import { installFakeEthereum } from '@/test/fakeEthereum';
import { renderRoute } from '@/test/render';
import { api, envelope, loginAs, makeUser, meta, server } from '@/test/server';

const LINKED = '0x70997970c51812dc3a010c7d01b50e0d17dc79c8';
const TX = `0x${'6'.repeat(64)}`;
const refund = {
    campaign: { id: 'c9', onchain_id: 9, title: 'Cancelled roof repair', status: 'cancelled', cancel_category: 'fraud', rate_myr_per_eth: '10800.00' },
    refundable_wei: '18000000000000000',
    refundable_eth: '0.018',
};

beforeEach(() => {
    document.cookie = 'XSRF-TOKEN=t; path=/';
    loginAs(makeUser({ role: 'donor', wallet_address: LINKED }));
    server.use(
        http.get(api('my/refunds'), () => envelope([refund])),
        http.get(api('my/donations'), () => HttpResponse.json({ data: [], message: null, meta: { current_page: 1, per_page: 20, total: 0, last_page: 1 } })),
        http.get(api('campaigns/c9/refundable'), () => envelope({ refundable_wei: '18000000000000000', refundable_eth: '0.018' })),
    );
});
afterEach(() => {
    delete window.ethereum;
});

describe('Refunds (Q119)', () => {
    it('claims the exact on-chain amount with claimRefund() and confirms it', async () => {
        installFakeEthereum({ account: LINKED });
        const send = vi.spyOn(escrow, 'sendEscrowCall').mockResolvedValue({ hash: TX } as Awaited<ReturnType<typeof escrow.sendEscrowCall>>);
        vi.spyOn(escrow, 'waitForReceipt').mockResolvedValue({ hash: TX, blockNumber: 70 });
        let confirmed: unknown;
        server.use(
            http.post(api('campaigns/c9/refunds/confirm'), async ({ request }) => {
                confirmed = await request.json();
                return envelope({}, 'Refund recorded.');
            }),
        );
        renderRoute('/dashboard/donations');
        expect(await screen.findByText('The campaign was cancelled.')).toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: 'Connect MetaMask' }));
        await userEvent.click(await screen.findByRole('button', { name: 'Claim RM 194.40' }));
        expect(await screen.findByText(/Refund sent to your wallet/)).toBeInTheDocument();
        expect(send).toHaveBeenCalledWith(meta.chain.contract_address, { fn: 'claimRefund', args: [9] });
        await waitFor(() => expect(confirmed).toEqual({ tx_hash: TX }));
    });

    it('asks for the wallet that donated', async () => {
        installFakeEthereum({ account: '0x1111111111111111111111111111111111111111' });
        renderRoute('/dashboard/donations');
        await userEvent.click(await screen.findByRole('button', { name: 'Connect MetaMask' }));
        expect(await screen.findByText(/Switch MetaMask to your linked wallet 0x7099…79c8/)).toBeInTheDocument();
    });

    it('waits while the contract is paused', async () => {
        server.use(http.get(api('meta/options'), () => envelope({ ...meta, chain: { ...meta.chain, paused: true } })));
        renderRoute('/dashboard/donations');
        expect(await screen.findByText('Refunds are paused by the CrowdChain admin.')).toBeInTheDocument();
    });
});
