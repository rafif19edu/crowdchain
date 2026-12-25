import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw/http';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as escrow from '@/lib/web3/escrow';
import { installFakeEthereum } from '@/test/fakeEthereum';
import { makeCampaign, makeStage } from '@/test/fixtures';
import { renderRoute } from '@/test/render';
import { api, emptyCounts, envelope, loginAs, makeUser, meta, server } from '@/test/server';
import type { PendingAction, StageParams } from '@/types/campaign';

const ADMIN = meta.chain.admin_wallet!;
const TX = `0x${'4'.repeat(64)}`;
const campaign = makeCampaign({
    status: 'funded',
    stages: [
        makeStage({ sequence: 0, status: 'released', proof_recorded_at: '2026-12-05T10:00:00+08:00' }),
        makeStage({ sequence: 1, title: 'Bed frames', status: 'release_requested' }),
    ],
});
const params = (o: Partial<StageParams> = {}): StageParams => ({
    id: 7,
    stage: 1,
    amount_wei: '250000000000000000',
    amount_eth: '0.25',
    amount_myr: '2700.00',
    fundraiser: '0x70997970c51812dc3a010c7d01b50e0d17dc79c8',
    escrow_wei: '250000000000000000',
    checks: [
        { label: 'Goal reached or deadline passed', ok: true },
        { label: 'Previous proof is recorded on-chain', ok: true },
    ],
    action: 'release',
    ...o,
});

beforeEach(() => {
    document.cookie = 'XSRF-TOKEN=t; path=/';
    loginAs(makeUser({ role: 'admin', wallet_address: ADMIN }));
    server.use(http.get(api(`admin/campaigns/${campaign.id}`), () => envelope(campaign)));
});
afterEach(() => {
    delete window.ethereum;
});

async function openRelease() {
    renderRoute(`/admin/campaigns/${campaign.id}`);
    await userEvent.click(await screen.findByRole('button', { name: 'Review release request' }));
    return screen.findByRole('dialog');
}

describe('Release dialog (Q117)', () => {
    it('shows failed contract rules and offers nothing to sign', async () => {
        installFakeEthereum({ account: ADMIN });
        server.use(
            http.get(api(`admin/campaigns/${campaign.id}/stages/1/chain-params`), () =>
                envelope(params({ action: null, checks: [{ label: 'Previous proof is recorded on-chain', ok: false }] })),
            ),
        );
        const dialog = await openRelease();
        expect(await within(dialog).findByText('Previous proof is recorded on-chain')).toBeInTheDocument();
        expect(within(dialog).getByText('(not met)')).toBeInTheDocument();
        expect(within(dialog).getByText(/Nothing can be signed/)).toBeInTheDocument();
        expect(within(dialog).queryByRole('button', { name: /in MetaMask/ })).not.toBeInTheDocument();
    });

    it('releases the stage with releaseStage() and confirms it', async () => {
        installFakeEthereum({ account: ADMIN });
        const send = vi.spyOn(escrow, 'sendEscrowCall').mockResolvedValue({ hash: TX } as Awaited<ReturnType<typeof escrow.sendEscrowCall>>);
        vi.spyOn(escrow, 'waitForReceipt').mockResolvedValue({ hash: TX, blockNumber: 50 });
        let confirmed: unknown;
        server.use(
            http.get(api(`admin/campaigns/${campaign.id}/stages/1/chain-params`), () => envelope(params())),
            http.post(api(`admin/campaigns/${campaign.id}/stages/1/release/confirm`), async ({ request }) => {
                confirmed = await request.json();
                return envelope({}, 'Bed frames released.');
            }),
        );
        const dialog = await openRelease();
        expect(await within(dialog).findAllByText('RM 2,700.00')).toHaveLength(2);
        expect(within(dialog).queryByText(/ETH/)).not.toBeInTheDocument();
        await userEvent.click(within(dialog).getByRole('button', { name: 'Connect the admin wallet' }));
        await userEvent.click(await within(dialog).findByRole('button', { name: 'Release in MetaMask' }));
        expect(await within(dialog).findByText('Released to the organisation wallet.')).toBeInTheDocument();
        expect(send).toHaveBeenCalledWith(meta.chain.contract_address, { fn: 'releaseStage', args: [7, 1] });
        expect(confirmed).toEqual({ tx_hash: TX });
    });

    it('marks a weekly stage unfunded when the server says the escrow is short', async () => {
        installFakeEthereum({ account: ADMIN });
        const send = vi.spyOn(escrow, 'sendEscrowCall').mockResolvedValue({ hash: TX } as Awaited<ReturnType<typeof escrow.sendEscrowCall>>);
        vi.spyOn(escrow, 'waitForReceipt').mockResolvedValue({ hash: TX, blockNumber: 51 });
        let path = '';
        server.use(
            http.get(api(`admin/campaigns/${campaign.id}/stages/1/chain-params`), () => envelope(params({ action: 'mark_unfunded', escrow_wei: '0' }))),
            http.post(api(`admin/campaigns/${campaign.id}/stages/1/unfunded/confirm`), ({ request }) => {
                path = new URL(request.url).pathname;
                return envelope({}, 'Week 2 marked unfunded.');
            }),
        );
        const dialog = await openRelease();
        await userEvent.click(await within(dialog).findByRole('button', { name: 'Connect the admin wallet' }));
        await userEvent.click(await within(dialog).findByRole('button', { name: 'Mark unfunded in MetaMask' }));
        expect(await within(dialog).findByText(/marked unfunded/)).toBeInTheDocument();
        expect(send).toHaveBeenCalledWith(meta.chain.contract_address, { fn: 'markUnfunded', args: [7, 1] });
        expect(path).toMatch(/unfunded\/confirm$/);
    });

    it('opens the settle dialog from a Pending Actions link and calls finalize()', async () => {
        installFakeEthereum({ account: ADMIN });
        const ended = { ...campaign, status: 'active' as const, awaiting_settlement: true, deadline_at: '2026-12-01T00:00:00+08:00' };
        server.use(
            http.get(api(`admin/campaigns/${campaign.id}`), () => envelope(ended)),
            http.post(api(`admin/campaigns/${campaign.id}/finalize/confirm`), () => envelope({}, 'Campaign settled.')),
        );
        const send = vi.spyOn(escrow, 'sendEscrowCall').mockResolvedValue({ hash: TX } as Awaited<ReturnType<typeof escrow.sendEscrowCall>>);
        vi.spyOn(escrow, 'waitForReceipt').mockResolvedValue({ hash: TX, blockNumber: 52 });
        renderRoute(`/admin/campaigns/${campaign.id}?settle=1`);
        const dialog = await screen.findByRole('dialog', { name: 'Settle this campaign' });
        await userEvent.click(within(dialog).getByRole('button', { name: 'Connect the admin wallet' }));
        await userEvent.click(await within(dialog).findByRole('button', { name: 'Settle in MetaMask' }));
        expect(await within(dialog).findByText('Campaign settled.')).toBeInTheDocument();
        expect(send).toHaveBeenCalledWith(meta.chain.contract_address, { fn: 'finalize', args: [7] });
    });

    it('approves an extension with extendDeadline() or rejects it with a 10-character reason', async () => {
        installFakeEthereum({ account: ADMIN });
        const withRequest = { ...campaign, status: 'active' as const, extension_request: { status: 'pending' as const, reason: 'Donations slowed during the floods.', rejection_reason: null, requested_days: 14, proposed_deadline: 1_800_000_000 } };
        let reason: unknown;
        server.use(
            http.get(api(`admin/campaigns/${campaign.id}`), () => envelope(withRequest)),
            http.post(api(`admin/campaigns/${campaign.id}/extension/reject`), async ({ request }) => {
                reason = ((await request.json()) as { reason: string }).reason;
                return envelope(null, 'Extension rejected.');
            }),
        );
        renderRoute(`/admin/campaigns/${campaign.id}`);
        expect(await screen.findByText('Donations slowed during the floods.')).toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: 'Reject' }));
        const dialog = await screen.findByRole('dialog');
        await userEvent.type(within(dialog).getByLabelText(/Reason/), 'Too short');
        await userEvent.click(within(dialog).getByRole('button', { name: 'Reject' }));
        expect(await within(dialog).findByText('Write at least 10 characters.')).toBeInTheDocument();
        await userEvent.type(within(dialog).getByLabelText(/Reason/), ' to justify');
        await userEvent.click(within(dialog).getByRole('button', { name: 'Reject' }));
        await waitFor(() => expect(reason).toBe('Too short to justify'));
    });
});

describe('Extension approval (D-121)', () => {
    it('signs extendDeadline() with the deadline the server proposes for the requested days', async () => {
        installFakeEthereum({ account: ADMIN });
        const withRequest = { ...campaign, status: 'active' as const, extension_request: { status: 'pending' as const, reason: 'Donations slowed during the floods.', rejection_reason: null, requested_days: 14, proposed_deadline: 1_800_000_000 } };
        server.use(
            http.get(api(`admin/campaigns/${campaign.id}`), () => envelope(withRequest)),
            http.post(api(`admin/campaigns/${campaign.id}/extension/confirm`), () => envelope({}, 'Extension approved.')),
        );
        const send = vi.spyOn(escrow, 'sendEscrowCall').mockResolvedValue({ hash: TX } as Awaited<ReturnType<typeof escrow.sendEscrowCall>>);
        vi.spyOn(escrow, 'waitForReceipt').mockResolvedValue({ hash: TX, blockNumber: 52 });
        renderRoute(`/admin/campaigns/${campaign.id}`);
        expect(await screen.findByText(/Asks for 14 more days/)).toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: 'Approve extension' }));
        const dialog = await screen.findByRole('dialog');
        await userEvent.click(await within(dialog).findByRole('button', { name: 'Connect the admin wallet' }));
        await userEvent.click(await within(dialog).findByRole('button', { name: 'Extend in MetaMask' }));
        expect(await within(dialog).findByText('Deadline extended by 14 days.')).toBeInTheDocument();
        expect(send).toHaveBeenCalledWith(meta.chain.contract_address, { fn: 'extendDeadline', args: [7, 1_800_000_000] });
    });
});

describe('Pending actions (Q116)', () => {
    const items: PendingAction[] = [
        { type: 'proof_overdue', due_at: '2026-12-01T00:00:00+08:00', title: 'Rumah Kasih · Buy new mattresses', detail: 'No proof 31 days after release', urgent: true, action: 'review_case', campaign_id: 'c1', stage: 0 },
        { type: 'release_request', due_at: '2026-12-05T00:00:00+08:00', title: 'Release · Bed frames', detail: 'RM 2,700.00', urgent: false, action: 'release', campaign_id: 'c1', stage: 1 },
        { type: 'proof', due_at: '2026-12-06T00:00:00+08:00', title: 'Proof · Rumah Kasih', detail: 'RM 2,700', urgent: false, action: 'review_proof', campaign_id: 'c1', proof_id: 'p9' },
        { type: 'organization', due_at: null, title: 'Pusat Harapan', detail: 'JKM', urgent: false, action: 'verify', organization_id: 'o5' },
    ];
    const counts = { ...emptyCounts, total: 4, urgent: 1, proof_overdue: 1, release_request: 1, proof: 1, organization: 1 };

    it('lists urgent items first, links each to where it is resolved, and counts them in the sidebar', async () => {
        server.use(http.get(api('admin/pending-actions'), () => HttpResponse.json({ data: items, message: null, meta: { counts } })));
        renderRoute('/admin/pending');
        expect(await screen.findByText('4 items, 1 urgent. Urgent items come first.')).toBeInTheDocument();
        expect(screen.getByRole('link', { name: /Review release/ })).toHaveAttribute('href', '/admin/campaigns/c1?release=1');
        expect(screen.getByRole('link', { name: /Review proof/ })).toHaveAttribute('href', '/admin/proofs/p9');
        expect(screen.getByRole('link', { name: /Verify/ })).toHaveAttribute('href', '/admin/organizations/o5');
        const nav = screen.getByRole('navigation', { name: 'Dashboard' });
        expect(within(nav).getByRole('link', { name: /Pending actions/ })).toHaveTextContent('4');

        await userEvent.click(screen.getByRole('button', { name: 'Proofs (1)' }));
        expect(screen.queryByText('Pusat Harapan')).not.toBeInTheDocument();
        expect(screen.getByText('Proof · Rumah Kasih')).toBeInTheDocument();
    });

    it('says when there is nothing to do', async () => {
        renderRoute('/admin/pending');
        expect(await screen.findByText('Nothing to do right now')).toBeInTheDocument();
    });
});

describe('Admin dashboard (Q121)', () => {
    it('shows the real totals and campaigns per status', async () => {
        server.use(
            http.get(api('admin/dashboard'), () =>
                envelope({
                    pending: { ...emptyCounts, total: 3, urgent: 2 },
                    held_in_contract_eth: '1.2',
                    released_total_eth: '0.75',
                    released_this_week_eth: '0.25',
                    held_in_contract_myr: '12960.00',
                    released_total_myr: '8100.00',
                    released_this_week_myr: '2700.00',
                    campaigns: { active: 2, funded: 1, completed: 0 },
                    contract_paused: true,
                }),
            ),
        );
        renderRoute('/admin');
        expect(await screen.findByText('RM 12,960.00')).toBeInTheDocument();
        expect(screen.getByText('RM 8,100.00')).toBeInTheDocument();
        expect(screen.getByText('2 urgent')).toBeInTheDocument();
        expect(screen.getByText(/The escrow contract is paused/)).toBeInTheDocument();
        expect(screen.getByRole('link', { name: /Active\s*2/ })).toHaveAttribute('href', '/admin/campaigns?status=active');
        expect(screen.queryByText('Completed')).not.toBeInTheDocument();
    });
});
