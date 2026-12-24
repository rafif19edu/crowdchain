import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw/http';
import { beforeEach, describe, expect, it } from 'vitest';
import { makeCampaign, makeStage } from '@/test/fixtures';
import { renderRoute } from '@/test/render';
import { api, envelope, loginAs, makeUser, server } from '@/test/server';
import type { Campaign } from '@/types/campaign';

const page = <T,>(rows: T[]) => HttpResponse.json({ data: rows, message: null, meta: { current_page: 1, per_page: 10, total: rows.length, last_page: 1 } });

function manage(c: Campaign) {
    loginAs(makeUser({ role: 'fundraiser', organization_status: 'verified', wallet_address: '0x70997970c51812dc3a010c7d01b50e0d17dc79c8' }));
    server.use(
        http.get(api(`my/campaigns/${c.id}`), () => envelope(c)),
        http.get(api(`my/campaigns/${c.id}/proofs`), () => envelope([])),
        http.get(api(`campaigns/${c.id}/donations`), () => page([])),
    );
    return renderRoute(`/dashboard/campaigns/${c.id}`);
}

const proven = makeStage({ sequence: 0, status: 'released', proof_recorded_at: '2026-12-05T10:00:00+08:00' });

beforeEach(() => {
    document.cookie = 'XSRF-TOKEN=t; path=/';
});

describe('Request release (FR-FR-03)', () => {
    it('lets the fundraiser request the next milestone once the previous proof is on-chain', async () => {
        let called = '';
        const c = makeCampaign({ status: 'funded', stages: [proven, makeStage({ sequence: 1, title: 'Bed frames' })] });
        server.use(
            http.post(api(`my/campaigns/${c.id}/stages/1/release-request`), ({ request }) => {
                called = new URL(request.url).pathname;
                return envelope({}, 'Release requested. The admin will review it.');
            }),
        );
        manage(c);
        await userEvent.click(await screen.findByRole('button', { name: 'Request release' }));
        await waitFor(() => expect(called).toMatch(/stages\/1\/release-request$/));
    });

    it('explains why a milestone cannot be requested yet', async () => {
        // Raised 0.1 ETH of the 0.25 ETH first milestone.
        manage(makeCampaign({ status: 'active', stages: [makeStage({ sequence: 0 }), makeStage({ sequence: 1, title: 'Bed frames' })] }));
        expect(await screen.findByText(/as soon as donations cover it/)).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Request release' })).not.toBeInTheDocument();
    });

    it('lets the fundraiser request M1 early once donations cover it (D-120)', async () => {
        manage(makeCampaign({ status: 'active', raised: { wei: '250000000000000000', eth: '0.25', myr_approx: '2700.00' }, stages: [makeStage({ sequence: 0 }), makeStage({ sequence: 1, title: 'Bed frames' })] }));
        expect(await screen.findByRole('button', { name: 'Request release' })).toBeInTheDocument();
    });

    it('waits for the previous proof', async () => {
        const released = makeStage({ sequence: 0, status: 'released', proof_due_at: new Date(Date.now() + 5 * 86_400_000).toISOString() });
        manage(makeCampaign({ status: 'funded', stages: [released, makeStage({ sequence: 1, title: 'Bed frames' })] }));
        expect(await screen.findByText(/once the proof for the previous milestone is approved/)).toBeInTheDocument();
    });

    it('shows a request already sent', async () => {
        manage(makeCampaign({ status: 'funded', stages: [proven, makeStage({ sequence: 1, title: 'Bed frames', status: 'release_requested' })] }));
        expect(await screen.findByText(/Release requested — waiting for the admin/)).toBeInTheDocument();
    });
});

describe('Extension (FR-CC-15, D-121)', () => {
    it('asks for the number of days and a reason of at least 10 characters', async () => {
        let body: unknown;
        const c = makeCampaign();
        server.use(
            http.post(api(`my/campaigns/${c.id}/extension`), async ({ request }) => {
                body = await request.json();
                return HttpResponse.json({ data: null, message: 'Extension requested. The admin will review it.' }, { status: 201 });
            }),
        );
        manage(c);
        await userEvent.click(await screen.findByRole('button', { name: 'Request an extension' }));
        const dialog = await screen.findByRole('dialog');
        const days = within(dialog).getByLabelText(/Days to add/);
        await userEvent.clear(days);
        await userEvent.type(days, '14');
        await userEvent.type(within(dialog).getByLabelText(/Reason/), 'Floods in December slowed donations.');
        await userEvent.click(within(dialog).getByRole('button', { name: 'Send request' }));
        await waitFor(() => expect(body).toEqual({ reason: 'Floods in December slowed donations.', days: 14 }));
    });

    it('shows a pending request instead of the button', async () => {
        manage(makeCampaign({ extension_request: { status: 'pending', reason: 'x', rejection_reason: null, requested_days: 14, proposed_deadline: 1_800_000_000 } }));
        expect(await screen.findByText(/Extension of 14 days requested/)).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Request an extension' })).not.toBeInTheDocument();
    });

    it('lets the fundraiser ask again after an approved extension', async () => {
        manage(makeCampaign({ extension_used: true, extensions_count: 1, extension_request: { status: 'approved', reason: 'x', rejection_reason: null, requested_days: 30, proposed_deadline: null } }));
        expect(await screen.findByText(/Last extension approved \(30 days\)/)).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Request an extension' })).toBeInTheDocument();
    });
});
