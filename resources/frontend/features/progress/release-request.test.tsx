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
        manage(makeCampaign({ status: 'active', stages: [makeStage({ sequence: 0 }), makeStage({ sequence: 1, title: 'Bed frames' })] }));
        expect(await screen.findByText(/once the goal is reached or the fundraising period ends/)).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Request release' })).not.toBeInTheDocument();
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

describe('Extension (FR-CC-15)', () => {
    it('asks once for 30 more days with a reason of at least 10 characters', async () => {
        let reason: unknown;
        const c = makeCampaign();
        server.use(
            http.post(api(`my/campaigns/${c.id}/extension`), async ({ request }) => {
                reason = ((await request.json()) as { reason: string }).reason;
                return HttpResponse.json({ data: null, message: 'Extension requested. The admin will review it.' }, { status: 201 });
            }),
        );
        manage(c);
        await userEvent.click(await screen.findByRole('button', { name: 'Request a 30-day extension' }));
        const dialog = await screen.findByRole('dialog');
        await userEvent.type(within(dialog).getByLabelText(/Reason/), 'Floods in December slowed donations.');
        await userEvent.click(within(dialog).getByRole('button', { name: 'Send request' }));
        await waitFor(() => expect(reason).toBe('Floods in December slowed donations.'));
    });

    it('shows a pending or used extension instead of the button', async () => {
        manage(makeCampaign({ extension_used: true, extension_request: { status: 'approved', reason: 'x', rejection_reason: null } }));
        expect(await screen.findByText(/Extended by 30 days/)).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Request a 30-day extension' })).not.toBeInTheDocument();
    });
});
