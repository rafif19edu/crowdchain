import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw/http';
import { beforeEach, describe, expect, it } from 'vitest';
import { renderRoute } from '@/test/render';
import { api, envelope, loginAs, makeUser, server } from '@/test/server';
import type { AuditLog } from '@/types/audit';
import type { Organization } from '@/types/organization';

const meta = (total: number) => ({ current_page: 1, per_page: 20, total, last_page: 1 });
const page = <T,>(rows: T[]) => HttpResponse.json({ data: rows, message: null, meta: meta(rows.length) });

const ORG = {
    id: '01JORG000000000000000000000',
    status: 'pending',
    rejection_reason: null,
    registration_authority: 'main',
    main_state: 'Perak',
    name: 'Maahad Tahfiz Al-Amin',
    registration_no: 'MAIPk-77',
    registration_date: '2019-05-01',
    expiry_date: '2030-05-01',
    institution_category: 'tahfiz',
    ros_ssm_no: null,
    address: 'Lot 5',
    postcode: '31000',
    district: 'Batu Gajah',
    state: 'Perak',
    phone: '05-1112222',
    email: 'amin@tahfiz.test',
    beneficiaries_count: 80,
    bank: { name: 'Bank Islam', account_no: '1234567', account_holder: 'Maahad Tahfiz Al-Amin', holder_matches_name: true },
    pic: { name: 'Ustaz Amin', ic_no: '750505-08-5555', position: 'Mudir', phone: '019-1112222', email: 'mudir@tahfiz.test' },
    documents: [],
    owner: makeUser({ role: 'fundraiser', name: 'Ustaz Amin', email: 'mudir@tahfiz.test' }),
    submitted_at: '2026-11-30T09:00:00+08:00',
    verified_at: null,
} satisfies Organization;

beforeEach(() => {
    document.cookie = 'XSRF-TOKEN=t; path=/';
    loginAs(makeUser({ role: 'admin', name: 'CrowdChain Admin' }));
});

describe('Admin organisations', () => {
    it('lists pending applications first and links to the review', async () => {
        let status: string | null = null;
        server.use(
            http.get(api('admin/organizations'), ({ request }) => {
                status = new URL(request.url).searchParams.get('status');
                return page([ORG]);
            }),
        );
        renderRoute('/admin/organizations');
        const link = await screen.findByRole('link', { name: 'Maahad Tahfiz Al-Amin' });
        expect(link).toHaveAttribute('href', `/admin/organizations/${ORG.id}`);
        expect(screen.getByText('MAIN (Perak)')).toBeInTheDocument();
        expect(status).toBe('pending');
    });

    it('shows an empty state when nothing is waiting', async () => {
        server.use(http.get(api('admin/organizations'), () => page([])));
        renderRoute('/admin/organizations');
        expect(await screen.findByText('No applications waiting for review')).toBeInTheDocument();
    });

    it('approves after confirmation', async () => {
        let approved = false;
        server.use(
            http.get(api(`admin/organizations/${ORG.id}`), () => envelope(ORG)),
            http.post(api(`admin/organizations/${ORG.id}/approve`), () => {
                approved = true;
                return envelope({ ...ORG, status: 'verified' }, 'Organisation verified.');
            }),
        );
        renderRoute(`/admin/organizations/${ORG.id}`);
        await userEvent.click(await screen.findByRole('button', { name: 'Approve' }));
        const dialog = await screen.findByRole('dialog', { name: 'Approve this organisation?' });
        await userEvent.click(within(dialog).getByRole('button', { name: 'Approve' }));
        await waitFor(() => expect(approved).toBe(true));
        expect(await screen.findByText('Verified')).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Approve' })).not.toBeInTheDocument();
    });

    it('needs a reason of at least 5 characters to reject', async () => {
        let reason: unknown;
        server.use(
            http.get(api(`admin/organizations/${ORG.id}`), () => envelope(ORG)),
            http.post(api(`admin/organizations/${ORG.id}/reject`), async ({ request }) => {
                reason = ((await request.json()) as { reason: string }).reason;
                return envelope({ ...ORG, status: 'rejected', rejection_reason: reason }, 'Application rejected.');
            }),
        );
        renderRoute(`/admin/organizations/${ORG.id}`);
        await userEvent.click(await screen.findByRole('button', { name: 'Reject' }));
        const dialog = await screen.findByRole('dialog', { name: 'Reject this application?' });
        await userEvent.type(within(dialog).getByLabelText(/Reason/), 'bad');
        await userEvent.click(within(dialog).getByRole('button', { name: 'Reject' }));
        expect(await within(dialog).findByText('Write at least 5 characters.')).toBeInTheDocument();
        expect(reason).toBeUndefined();

        await userEvent.type(within(dialog).getByLabelText(/Reason/), ' certificate photo');
        await userEvent.click(within(dialog).getByRole('button', { name: 'Reject' }));
        await waitFor(() => expect(reason).toBe('bad certificate photo'));
    });
});

describe('Admin users', () => {
    const donor = makeUser({ id: '01JDONOR00000000000000000000', name: 'Hafiz', email: 'hafiz@example.test' });

    it('searches after typing stops and filters by role', async () => {
        const seen: string[] = [];
        server.use(
            http.get(api('admin/users'), ({ request }) => {
                seen.push(new URL(request.url).search);
                return page([donor]);
            }),
        );
        renderRoute('/admin/users');
        expect(await screen.findByText('hafiz@example.test')).toBeInTheDocument();
        await userEvent.type(screen.getByLabelText('Search by name or email'), 'haf');
        await userEvent.selectOptions(screen.getByLabelText('Role'), 'donor');
        await waitFor(() => expect(seen.at(-1)).toContain('q=haf'));
        expect(seen.at(-1)).toContain('role=donor');
        expect(seen.some((s) => s.includes('q=h&') || s.endsWith('q=h'))).toBe(false);
    });

    it('suspends a user with a reason and never offers it for the admin', async () => {
        let body: unknown;
        server.use(
            http.get(api('admin/users'), () => page([donor, makeUser({ id: '01JADMIN00000000000000000000', role: 'admin', name: 'Admin', email: 'admin@example.test' })])),
            http.post(api(`admin/users/${donor.id}/suspend`), async ({ request }) => {
                body = await request.json();
                return envelope({ ...donor, status: 'suspended' }, 'User suspended.');
            }),
        );
        renderRoute('/admin/users');
        expect(await screen.findAllByRole('button', { name: /Suspend/ })).toHaveLength(1);
        await userEvent.click(screen.getByRole('button', { name: 'Suspend Hafiz' }));
        const dialog = await screen.findByRole('dialog', { name: 'Suspend Hafiz?' });
        await userEvent.type(within(dialog).getByLabelText(/Reason/), 'Fake donations reported');
        await userEvent.click(within(dialog).getByRole('button', { name: 'Suspend' }));
        await waitFor(() => expect(body).toEqual({ reason: 'Fake donations reported' }));
    });
});

describe('Audit log', () => {
    it('lists entries and filters by action', async () => {
        const entry: AuditLog = {
            id: 7,
            action: 'organization.rejected',
            actor: { id: 'a', name: 'CrowdChain Admin' },
            target_type: 'organization',
            target_id: ORG.id,
            reason: 'Certificate unreadable',
            tx_hash: null,
            metadata: null,
            created_at: '2026-12-01T10:00:00+08:00',
        };
        let action: string | null = null;
        server.use(
            http.get(api('admin/audit-logs'), ({ request }) => {
                action = new URL(request.url).searchParams.get('action');
                return page([entry]);
            }),
        );
        renderRoute('/admin/audit-logs');
        expect(await screen.findByText('Certificate unreadable')).toBeInTheDocument();
        expect(screen.getByRole('cell', { name: 'Organization rejected' })).toBeInTheDocument();
        await userEvent.selectOptions(screen.getByLabelText('Action'), 'user.suspended');
        await waitFor(() => expect(action).toBe('user.suspended'));
    });
});
