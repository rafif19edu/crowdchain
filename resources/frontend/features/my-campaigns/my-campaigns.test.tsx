import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw/http';
import { beforeEach, describe, expect, it } from 'vitest';
import { todayInMalaysia } from '@/features/organization/schema';
import { makeCampaign } from '@/test/fixtures';
import { renderRoute } from '@/test/render';
import { api, envelope, loginAs, makeUser, server } from '@/test/server';
import type { Campaign } from '@/types/campaign';
import { addDays } from './schema';

const WALLET = '0x70997970c51812dc3a010c7d01b50e0d17dc79c8';
const fundraiser = (o = {}) => loginAs(makeUser({ role: 'fundraiser', organization_status: 'verified', wallet_address: WALLET, ...o }));
const page = <T,>(rows: T[]) => HttpResponse.json({ data: rows, message: null, meta: { current_page: 1, per_page: 20, total: rows.length, last_page: 1 } });

const draft = (o: Partial<Campaign> = {}) =>
    makeCampaign({
        id: '01JDRAFT00000000000000000000',
        status: 'draft',
        onchain_id: null,
        goal: { wei: null, eth: null, myr_approx: '10000.00' },
        raised: { wei: '0', eth: '0', myr_approx: null },
        trust: null,
        cover_image: null,
        gallery: [],
        supporting_documents: [],
        stages: [
            { sequence: 0, title: 'Remove old roof', description: null, amount_myr: '4000.00', amount_wei: null, amount_eth: null, due_date: addDays(todayInMalaysia(), 40), release_at: null, status: 'pending', released_at: null, release_tx_hash: null, proof_hash: null, proof_recorded_at: null },
            { sequence: 1, title: 'New roof', description: null, amount_myr: '6000.00', amount_wei: null, amount_eth: null, due_date: addDays(todayInMalaysia(), 60), release_at: null, status: 'pending', released_at: null, release_tx_hash: null, proof_hash: null, proof_recorded_at: null },
        ],
        ...o,
    });

beforeEach(() => {
    document.cookie = 'XSRF-TOKEN=t; path=/';
});

describe('My campaigns list', () => {
    it('blocks new campaigns until the organisation is verified and a wallet is linked', async () => {
        fundraiser({ organization_status: 'pending', wallet_address: null });
        server.use(http.get(api('my/campaigns'), () => page([])));
        renderRoute('/dashboard/campaigns');
        expect(await screen.findByRole('button', { name: 'New campaign' })).toBeDisabled();
        expect(screen.getByRole('link', { name: 'get your organisation verified' })).toBeInTheDocument();
        expect(screen.getByRole('link', { name: 'link the wallet that receives the funds' })).toBeInTheDocument();
    });

    it('lists campaigns with what to do next', async () => {
        fundraiser();
        server.use(http.get(api('my/campaigns'), () => page([draft(), makeCampaign({ id: 'live1', title: 'Live campaign for the kids' }), draft({ id: 'rej1', title: 'Rejected one for now', status: 'rejected' })])));
        renderRoute('/dashboard/campaigns');
        expect(await screen.findByRole('link', { name: 'New campaign' })).toHaveAttribute('href', '/dashboard/campaigns/new');
        expect(await screen.findByText('Finish and submit')).toBeInTheDocument();
        expect(screen.getByText('Collecting donations')).toBeInTheDocument();
        expect(screen.getByText('Fix and resubmit')).toBeInTheDocument();
    });
});

describe('Campaign wizard (S09)', () => {
    it('checks each step, saves the draft and continues to the files step', async () => {
        fundraiser();
        let body: Record<string, unknown> = {};
        const saved = draft();
        server.use(
            http.post(api('my/campaigns'), async ({ request }) => {
                body = (await request.json()) as Record<string, unknown>;
                return HttpResponse.json({ data: saved, message: 'Draft saved.' }, { status: 201 });
            }),
            http.get(api(`my/campaigns/${saved.id}`), () => envelope(saved)),
        );
        const { router } = renderRoute('/dashboard/campaigns/new');

        await userEvent.click(await screen.findByRole('button', { name: 'Next' }));
        expect(await screen.findByText('Choose the type of campaign.')).toBeInTheDocument();
        await userEvent.click(screen.getByRole('radio', { name: /Project/ }));
        await userEvent.click(screen.getByRole('button', { name: 'Next' }));

        await userEvent.type(await screen.findByLabelText(/^Title/), 'Repair the leaking hostel roof');
        await userEvent.selectOptions(screen.getByLabelText(/^Category/), 'facilities_maintenance');
        await userEvent.type(screen.getByLabelText(/^Story/), 'The hostel roof leaks every monsoon and forty girls must sleep in one room.');
        await userEvent.click(screen.getByRole('button', { name: 'Next' }));

        await userEvent.type(await screen.findByLabelText(/^Goal \(RM\)/), '10000');
        await userEvent.type(screen.getByLabelText(/^What will this milestone pay for/), 'Remove old roof');
        await userEvent.type(screen.getByLabelText(/^Amount \(RM\)/), '4000');
        expect(screen.getByText('Still to allocate: RM 6,000.00')).toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: 'Add milestone' }));
        const titles = screen.getAllByLabelText(/^What will this milestone pay for/);
        await userEvent.type(titles[1]!, 'New roof');
        await userEvent.type(screen.getAllByLabelText(/^Amount \(RM\)/)[1]!, '6000');
        expect(screen.getByText('Milestones and goal match exactly.')).toBeInTheDocument();
        const dates = screen.getAllByLabelText(/^Expected date/);
        await userEvent.type(dates[0]!, addDays(todayInMalaysia(), 40));
        await userEvent.type(dates[1]!, addDays(todayInMalaysia(), 60));
        await userEvent.click(screen.getByRole('button', { name: 'Save draft & continue' }));

        await waitFor(() => expect(router.state.location.pathname).toBe(`/dashboard/campaigns/${saved.id}`));
        expect(await screen.findByRole('heading', { name: 'Images & documents' })).toBeInTheDocument();
        expect(body).toMatchObject({ type: 'project', goal_myr: '10000', duration_days: 30, stages: [{ title: 'Remove old roof', amount_myr: '4000' }, { title: 'New roof', amount_myr: '6000' }] });
    });

    it('puts a server error on the exact milestone field', async () => {
        fundraiser();
        const d = draft();
        server.use(
            http.get(api(`my/campaigns/${d.id}`), () => envelope(d)),
            http.patch(api(`my/campaigns/${d.id}`), () =>
                HttpResponse.json({ message: 'Milestone dates must be in order.', errors: { 'stages.1.expected_date': ['Milestone dates must be in order.'] } }, { status: 422 }),
            ),
        );
        renderRoute(`/dashboard/campaigns/${d.id}`);
        await userEvent.click(await screen.findByRole('button', { name: 'Next' }));
        await userEvent.click(screen.getByRole('button', { name: 'Next' }));
        await userEvent.click(await screen.findByRole('button', { name: 'Save draft & continue' }));
        expect(await screen.findByText('Milestone dates must be in order.')).toBeInTheDocument();
        expect(screen.getAllByLabelText(/^Expected date/)[1]).toHaveAttribute('aria-invalid', 'true');
    });

    it('uploads and removes files, then shows what is missing on submit', async () => {
        fundraiser();
        let current = draft({ gallery: [{ id: 'g1', type: 'gallery_image', original_name: 'hall.jpg', mime: 'image/jpeg', size_bytes: 2048, sha256: 'a'.repeat(64), visibility: 'public', uploaded_at: null }] });
        const uploads: string[] = [];
        let removed = '';
        server.use(
            http.get(api(`my/campaigns/${current.id}`), () => envelope(current)),
            http.post(api(`my/campaigns/${current.id}/documents`), async ({ request }) => {
                const form = await request.formData();
                uploads.push(`${form.get('type')}:${(form.get('file') as File).name}`);
                current = { ...current, cover_image: { id: 'c1', type: 'cover_image', original_name: 'cover.png', mime: 'image/png', size_bytes: 10, sha256: 'b'.repeat(64), visibility: 'public', uploaded_at: null } };
                return HttpResponse.json({ data: current.cover_image, message: 'File uploaded.' }, { status: 201 });
            }),
            http.delete(api(`my/campaigns/${current.id}/documents/:doc`), ({ params }) => {
                removed = String(params.doc);
                current = { ...current, gallery: [] };
                return envelope(null, 'File removed.');
            }),
            http.post(api(`my/campaigns/${current.id}/submit`), () =>
                HttpResponse.json({ message: 'Upload at least one supporting document.', errors: { documents: ['Upload at least one supporting document.'] } }, { status: 422 }),
            ),
        );
        renderRoute(`/dashboard/campaigns/${current.id}`);
        for (let i = 0; i < 2; i++) await userEvent.click(await screen.findByRole('button', { name: 'Next' }));
        // Existing drafts open at Type; go to the files step through the plan save.
        server.use(http.patch(api(`my/campaigns/${current.id}`), () => envelope(current, 'Draft updated.')));
        await userEvent.click(await screen.findByRole('button', { name: 'Save draft & continue' }));

        await userEvent.upload(await screen.findByLabelText(/^Cover image/, { selector: 'input' }), new File(['png'], 'cover.png', { type: 'image/png' }));
        await waitFor(() => expect(uploads).toEqual(['cover_image:cover.png']));
        expect(await screen.findByText('cover.png')).toBeInTheDocument();

        await userEvent.click(screen.getByRole('button', { name: 'Remove hall.jpg' }));
        await waitFor(() => expect(removed).toBe('g1'));

        await userEvent.click(screen.getByRole('button', { name: 'Review' }));
        await userEvent.click(await screen.findByRole('button', { name: 'Submit for review' }));
        expect(await screen.findByText('Upload at least one supporting document.')).toBeInTheDocument();
    });

    it('shows the rejection reason on a rejected campaign', async () => {
        fundraiser();
        const d = draft({ status: 'rejected', rejection_reason: 'The quotation is missing the supplier name.' });
        server.use(http.get(api(`my/campaigns/${d.id}`), () => envelope(d)));
        renderRoute(`/dashboard/campaigns/${d.id}`);
        expect(await screen.findByText('The quotation is missing the supplier name.')).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: /Delete draft/ })).not.toBeInTheDocument();
    });

    it('deletes a draft after confirmation', async () => {
        fundraiser();
        const d = draft();
        let deleted = false;
        server.use(
            http.get(api(`my/campaigns/${d.id}`), () => envelope(d)),
            http.delete(api(`my/campaigns/${d.id}`), () => {
                deleted = true;
                return envelope(null, 'Draft deleted.');
            }),
            http.get(api('my/campaigns'), () => page([])),
        );
        const { router } = renderRoute(`/dashboard/campaigns/${d.id}`);
        await userEvent.click(await screen.findByRole('button', { name: /Delete draft/ }));
        await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Delete draft' }));
        await waitFor(() => expect(router.state.location.pathname).toBe('/dashboard/campaigns'));
        expect(deleted).toBe(true);
        // Let the list on the destination page finish loading inside this test.
        expect(await screen.findByText('You have no campaigns yet')).toBeInTheDocument();
    });
});

describe('Live campaign', () => {
    it('edits the story only', async () => {
        fundraiser();
        const live = makeCampaign();
        let body: unknown;
        server.use(
            http.get(api(`my/campaigns/${live.id}`), () => envelope(live)),
            http.get(api(`campaigns/${live.id}/donations`), () => page([])),
            http.get(api(`my/campaigns/${live.id}/proofs`), () => envelope([])),
            http.patch(api(`my/campaigns/${live.id}`), async ({ request }) => {
                body = await request.json();
                return envelope(live, 'Campaign updated.');
            }),
        );
        renderRoute(`/dashboard/campaigns/${live.id}`);
        const title = await screen.findByLabelText('Title');
        await userEvent.clear(title);
        await userEvent.type(title, 'New mattresses for forty children');
        await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
        await waitFor(() => expect(body).toMatchObject({ title: 'New mattresses for forty children' }));
        expect(screen.queryByLabelText(/Supporting documents/)).not.toBeInTheDocument();
    });

    it('shows a submitted campaign as waiting', async () => {
        fundraiser();
        const d = draft({ status: 'pending_review', submitted_at: '2026-12-07T09:00:00+08:00' });
        server.use(http.get(api(`my/campaigns/${d.id}`), () => envelope(d)));
        renderRoute(`/dashboard/campaigns/${d.id}`);
        expect(await screen.findByText('Waiting for the admin')).toBeInTheDocument();
    });
});
