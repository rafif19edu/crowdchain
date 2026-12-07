import { createHash } from 'node:crypto';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw/http';
import { beforeEach, describe, expect, it } from 'vitest';
import { makeCampaign, makeStage } from '@/test/fixtures';
import { renderRoute } from '@/test/render';
import { api, envelope, loginAs, makeUser, server } from '@/test/server';
import type { Proof } from '@/types/campaign';

const sha = (s: string | Buffer) => createHash('sha256').update(s).digest('hex');
const INVOICE = 'invoice bytes';
const SLIP = 'slip bytes';
const PROOF_HASH = `0x${sha(sha(INVOICE) + sha(SLIP))}`;
const page = <T,>(rows: T[]) => HttpResponse.json({ data: rows, message: null, meta: { current_page: 1, per_page: 10, total: rows.length, last_page: 1 } });

const released = makeStage({
    sequence: 0,
    status: 'released',
    amount_myr: '2700.00',
    released_at: '2026-12-01T10:00:00+08:00',
    proof_due_at: new Date(Date.now() + 10 * 86_400_000).toISOString(),
    release_tx_hash: `0x${'1'.repeat(64)}`,
});
const campaign = makeCampaign({ status: 'funded', stages: [released, makeStage({ sequence: 1, title: 'Bed frames' })] });

function proof(o: Partial<Proof> = {}): Proof {
    return {
        id: 'p1',
        status: 'approved',
        campaign: { id: campaign.id, title: campaign.title, slug: campaign.slug },
        stage: { sequence: 0, title: 'Buy new mattresses', amount_myr: '2700.00', amount_eth: '0.25' },
        amount_spent_myr: '2750.00',
        difference_myr: '50.00',
        description: '40 foam mattresses from Kedai Tilam Ipoh.',
        proof_hash: PROOF_HASH,
        onchain_hash: PROOF_HASH,
        record_tx_hash: `0x${'2'.repeat(64)}`,
        rejection_reason: null,
        documents: [
            { id: 'inv', type: 'proof_invoice', original_name: 'invoice.pdf', mime: 'application/pdf', size_bytes: 13, sha256: sha(INVOICE), visibility: 'public', uploaded_at: null },
            { id: 'slip', type: 'proof_transfer_slip', original_name: 'slip.png', mime: 'image/png', size_bytes: 10, sha256: sha(SLIP), visibility: 'public', uploaded_at: null },
        ],
        verification: { formula: 'sha256(invoice_sha256 + transfer_slip_sha256 + exchange_statement_sha256?)', parts: [sha(INVOICE), sha(SLIP)], matches_onchain: true },
        submitted_at: '2026-12-03T10:00:00+08:00',
        reviewed_at: '2026-12-04T10:00:00+08:00',
        ...o,
    };
}

beforeEach(() => {
    document.cookie = 'XSRF-TOKEN=t; path=/';
});

describe('Fundraiser: proof of spending (Q109)', () => {
    function manage(proofs: Proof[], c = campaign) {
        loginAs(makeUser({ role: 'fundraiser', organization_status: 'verified', wallet_address: '0x70997970c51812dc3a010c7d01b50e0d17dc79c8' }));
        server.use(
            http.get(api(`my/campaigns/${c.id}`), () => envelope(c)),
            http.get(api(`my/campaigns/${c.id}/proofs`), () => envelope(proofs)),
            http.get(api(`campaigns/${c.id}/donations`), () => page([])),
        );
        return renderRoute(`/dashboard/campaigns/${c.id}`);
    }

    it('shows the due date and submits a proof with every file and the privacy confirmation', async () => {
        let form: FormData | null = null;
        server.use(
            http.post(api(`my/campaigns/${campaign.id}/stages/0/proofs`), async ({ request }) => {
                form = await request.formData();
                return HttpResponse.json({ data: proof({ status: 'pending' }), message: 'Proof submitted for review.' }, { status: 201 });
            }),
        );
        manage([]);
        expect(await screen.findByText(/days left\)/)).toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: 'Submit proof' }));
        const dialog = await screen.findByRole('dialog');

        await userEvent.click(within(dialog).getByRole('button', { name: 'Submit proof' }));
        expect(await within(dialog).findByText('Upload the invoice or receipt.')).toBeInTheDocument();
        expect(within(dialog).getByText('Confirm that personal data is covered. These files become public.')).toBeInTheDocument();

        await userEvent.type(within(dialog).getByLabelText(/^Amount spent/), '2750');
        expect(within(dialog).getByText('RM 50.00 more than released (your own funds).')).toBeInTheDocument();
        await userEvent.type(within(dialog).getByLabelText(/^What was bought/), '40 foam mattresses from Kedai Tilam Ipoh.');
        await userEvent.upload(within(dialog).getByLabelText(/^Invoice or receipt/, { selector: 'input' }), new File(['inv'], 'invoice.pdf', { type: 'application/pdf' }));
        await userEvent.upload(within(dialog).getByLabelText(/^Bank transfer slip/, { selector: 'input' }), new File(['slip'], 'slip.png', { type: 'image/png' }));
        await userEvent.click(within(dialog).getByLabelText(/I have covered full account numbers/));
        await userEvent.click(within(dialog).getByRole('button', { name: 'Submit proof' }));

        await waitFor(() => expect(form).not.toBeNull());
        const sent = form as unknown as FormData;
        expect(sent.get('amount_spent_myr')).toBe('2750');
        expect((sent.get('invoice') as File).name).toBe('invoice.pdf');
        expect((sent.get('transfer_slip') as File).name).toBe('slip.png');
        expect(sent.has('exchange_statement')).toBe(false);
        expect(sent.get('personal_data_covered')).toBe('1');
    });

    it('shows a rejected proof with its reason and offers a new one', async () => {
        manage([proof({ status: 'rejected', rejection_reason: 'The slip does not show the supplier.' })]);
        expect(await screen.findByText(/The slip does not show the supplier./)).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Submit a new proof' })).toBeInTheDocument();
    });

    it('marks an overdue proof and a pending one', async () => {
        const overdue = { ...released, proof_due_at: new Date(Date.now() - 3 * 86_400_000).toISOString() };
        manage([], { ...campaign, stages: [overdue] });
        expect(await screen.findByText(/Overdue by 3 days/)).toBeInTheDocument();
    });

    it('says a submitted proof is waiting for the admin', async () => {
        manage([proof({ status: 'pending' })]);
        expect(await screen.findByText(/waiting for the admin/)).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Submit proof' })).not.toBeInTheDocument();
    });

    it('posts a plain-text update about a stage with photos', async () => {
        let form: FormData | null = null;
        server.use(
            http.post(api(`my/campaigns/${campaign.id}/updates`), async ({ request }) => {
                form = await request.formData();
                return HttpResponse.json({ data: {}, message: 'Update posted.' }, { status: 201 });
            }),
        );
        manage([proof()]);
        await userEvent.type(await screen.findByLabelText(/^What happened/), 'The new mattresses arrived today.');
        await userEvent.selectOptions(screen.getByLabelText(/^About which stage/), '0');
        await userEvent.upload(screen.getByLabelText(/^Photos/, { selector: 'input' }), new File(['p'], 'room.jpg', { type: 'image/jpeg' }));
        await userEvent.click(screen.getByRole('button', { name: 'Post update' }));
        await waitFor(() => expect(form).not.toBeNull());
        const sent = form as unknown as FormData;
        expect(sent.get('body')).toBe('The new mattresses arrived today.');
        expect(sent.get('stage_sequence')).toBe('0');
        expect(sent.getAll('images[]')).toHaveLength(1);
    });
});

describe('Public: proofs and updates', () => {
    function detail(proofs: Proof[]) {
        server.use(
            http.get(api(`campaigns/${campaign.id}`), () => envelope(campaign)),
            http.get(api(`campaigns/${campaign.id}/proofs`), () => envelope(proofs)),
            http.get(api('documents/:id/url'), ({ params }) => envelope({ url: `http://localhost/signed/${params.id}` })),
            http.get('http://localhost/signed/inv', () => new HttpResponse(INVOICE)),
            http.get('http://localhost/signed/slip', () => new HttpResponse(SLIP)),
        );
        return renderRoute(`/campaigns/${campaign.id}/${campaign.slug}`);
    }

    it('verifies a proof in the browser against the on-chain hash (Q110)', async () => {
        detail([proof()]);
        await userEvent.click(await screen.findByRole('tab', { name: 'Proofs' }));
        expect(await screen.findByText('RM 2,750.00 · RM 50.00 more than released (the organisation\'s own funds)')).toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: 'Verify this proof' }));
        expect(await screen.findByText('Matches the blockchain record')).toBeInTheDocument();
        // Computed in the browser and recorded on-chain: the same value twice.
        expect(screen.getAllByText(PROOF_HASH, { selector: 'code' })).toHaveLength(2);
    });

    it('says so when a file no longer matches', async () => {
        detail([proof({ onchain_hash: `0x${'9'.repeat(64)}` })]);
        await userEvent.click(await screen.findByRole('tab', { name: 'Proofs' }));
        await userEvent.click(await screen.findByRole('button', { name: 'Verify this proof' }));
        expect(await screen.findByText('Does NOT match the blockchain record')).toBeInTheDocument();
    });

    it('explains when there is no proof yet', async () => {
        detail([]);
        await userEvent.click(await screen.findByRole('tab', { name: 'Proofs' }));
        expect(await screen.findByText('No proof of spending yet')).toBeInTheDocument();
    });

    it('shows updates as plain text, never as HTML', async () => {
        server.use(
            http.get(api(`campaigns/${campaign.id}`), () => envelope(campaign)),
            http.get(api(`campaigns/${campaign.id}/updates`), () => page([{ id: 'u1', body: '<b>Mattresses</b> arrived', stage: { sequence: 0, title: 'Buy new mattresses' }, images: [], posted_at: '2026-12-05T10:00:00+08:00' }])),
        );
        renderRoute(`/campaigns/${campaign.id}/${campaign.slug}`);
        await userEvent.click(await screen.findByRole('tab', { name: 'Updates' }));
        expect(await screen.findByText('<b>Mattresses</b> arrived')).toBeInTheDocument();
        expect(document.querySelector('b')).toBeNull();
    });
});
