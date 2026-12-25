import { screen } from '@testing-library/react';
import { http } from 'msw/http';
import { describe, expect, it } from 'vitest';
import { renderRoute } from '@/test/render';
import { api, envelope, loginAs, makeUser, server } from '@/test/server';
import type { DonationReceipt } from '@/types/campaign';

const receipt: DonationReceipt = {
    id: '01JRECEIPT0000000000000000',
    donor_name: 'Aisyah Rahman',
    donor_email: 'aisyah@example.test',
    wallet_address: '0x70997970c51812dc3a010c7d01b50e0d17dc79c8',
    amount_myr: '100.00',
    rate_myr_per_eth: '10800.00',
    campaign: { id: 'c1', title: 'New mattresses for Rumah Kasih', slug: 'new-mattresses' },
    organization: { name: 'Rumah Kasih Ipoh', registration_authority: 'jkm', main_state: null, registration_no: 'JKM-PRK-001' },
    tx_hash: `0x${'9'.repeat(64)}`,
    block_number: 7412093,
    confirmed_at: '2026-12-24T11:00:00+08:00',
    explorer_url: 'https://sepolia.etherscan.io',
};

describe('Donation receipt (D-122)', () => {
    it('shows the amount in RM, the organisation registration and the transaction, and says it is not a tax receipt', async () => {
        loginAs(makeUser({ role: 'donor' }));
        server.use(http.get(api(`my/donations/${receipt.id}`), () => envelope(receipt)));
        renderRoute(`/dashboard/donations/${receipt.id}/receipt`);
        expect(await screen.findByRole('heading', { name: 'Donation receipt' })).toBeInTheDocument();
        expect(screen.getByText('RM 100.00')).toBeInTheDocument();
        expect(screen.getByText(/Registered with JKM, no. JKM-PRK-001/)).toBeInTheDocument();
        expect(screen.getByText(receipt.tx_hash)).toBeInTheDocument();
        expect(screen.getByText(/not a tax-exemption receipt/)).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Save as PDF' })).toBeInTheDocument();
        expect(screen.queryByText(/ETH/)).not.toBeInTheDocument();
    });
});
