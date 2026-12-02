import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw/http';
import { beforeEach, describe, expect, it } from 'vitest';
import { renderRoute } from '@/test/render';
import { api, envelope, loginAs, makeUser, server } from '@/test/server';
import type { Organization } from '@/types/organization';

const pdf = (name: string) => new File(['%PDF-1.4'], name, { type: 'application/pdf' });
const png = (name: string) => new File(['png'], name, { type: 'image/png' });

const ORG: Organization = {
    id: '01JORG000000000000000000000',
    status: 'pending',
    rejection_reason: null,
    registration_authority: 'jkm',
    main_state: null,
    name: 'Rumah Kasih Ipoh',
    registration_no: 'JKM-PRK-001',
    registration_date: '2020-01-01',
    expiry_date: '2030-12-31',
    institution_category: 'childrens_home',
    ros_ssm_no: null,
    address: '12 Jalan Kasih',
    postcode: '30000',
    district: 'Kinta',
    state: 'Perak',
    phone: '05-1234567',
    email: 'info@kasih.test',
    beneficiaries_count: 40,
    bank: { name: 'Maybank', account_no: '123456789', account_holder: 'Rumah Kasih Ipoh', holder_matches_name: true },
    pic: { name: 'Siti', ic_no: '800101-08-1234', position: 'Manager', phone: '012-3456789', email: 'siti@kasih.test' },
    documents: [
        { id: 'd1', type: 'registration_certificate', original_name: 'cert.pdf', mime: 'application/pdf', size_bytes: 2048, sha256: 'a'.repeat(64), visibility: 'private', uploaded_at: null },
    ],
    submitted_at: '2026-12-01T10:00:00+08:00',
    verified_at: null,
};

beforeEach(() => {
    document.cookie = 'XSRF-TOKEN=t; path=/';
    loginAs(makeUser({ role: 'fundraiser' }));
});

const mine = (org: Organization | null) => server.use(http.get(api('organization'), () => envelope(org)));

async function fillStep1() {
    await userEvent.click(await screen.findByRole('radio', { name: /JKM/ }));
    await userEvent.selectOptions(screen.getByLabelText(/^Institution type/), 'childrens_home');
    await userEvent.type(screen.getByLabelText(/^Organisation name/), 'Rumah Kasih Ipoh');
    await userEvent.type(screen.getByLabelText(/^Registration number/), 'JKM-PRK-001');
    await userEvent.type(screen.getByLabelText(/^Registration date/), '2020-01-01');
    await userEvent.type(screen.getByLabelText(/^Certificate expiry date/), '2030-12-31');
    await userEvent.type(screen.getByLabelText(/^Address/), '12 Jalan Kasih');
    await userEvent.type(screen.getByLabelText(/^Postcode/), '30000');
    await userEvent.type(screen.getByLabelText(/^District/), 'Kinta');
    await userEvent.selectOptions(screen.getByLabelText(/^State/), 'Perak');
    await userEvent.type(screen.getByLabelText(/^Phone/), '05-1234567');
    await userEvent.type(screen.getByLabelText(/^Email/), 'info@kasih.test');
    await userEvent.type(screen.getByLabelText(/^Number of beneficiaries/), '40');
    await userEvent.upload(screen.getByLabelText(/^Registration certificate/), pdf('cert.pdf'));
    await userEvent.upload(screen.getByLabelText(/^Photos of the premises/), [png('front.png'), png('hall.png')]);
}

async function fillStep2() {
    await userEvent.type(await screen.findByLabelText(/^Bank\W*$/), 'Maybank');
    await userEvent.type(screen.getByLabelText(/^Account number/), '123456789');
    await userEvent.type(screen.getByLabelText(/^Account holder name/), 'Rumah Kasih Ipoh');
    await userEvent.upload(screen.getByLabelText(/^Bank statement/), pdf('bank.pdf'));
}

async function fillStep3() {
    await userEvent.type(await screen.findByLabelText(/^Full name/), 'Siti');
    await userEvent.type(screen.getByLabelText(/^IC number/), '800101-08-1234');
    await userEvent.type(screen.getByLabelText(/^Position/), 'Manager');
    await userEvent.type(screen.getByLabelText(/^Phone/), '012-3456789');
    await userEvent.type(screen.getByLabelText(/^Email/), 'siti@kasih.test');
    await userEvent.upload(screen.getByLabelText(/^Authorisation letter/), pdf('letter.pdf'));
}

const next = () => userEvent.click(screen.getByRole('button', { name: 'Next' }));

describe('Organisation verification wizard (S08)', () => {
    it('will not move on while the step has errors', async () => {
        mine(null);
        renderRoute('/dashboard/organization');
        await screen.findByRole('heading', { name: 'Verify your organisation' });
        await next();
        expect(await screen.findByText('Choose who registered the organisation.')).toBeInTheDocument();
        expect(screen.getByText('Upload the registration certificate.')).toBeInTheDocument();
        expect(screen.getByRole('heading', { name: 'Organisation' })).toBeInTheDocument();
    });

    it('asks for the council state only for MAIN registrations', async () => {
        mine(null);
        renderRoute('/dashboard/organization');
        await userEvent.click(await screen.findByRole('radio', { name: /MAIN/ }));
        expect(screen.getByLabelText(/^Islamic religious council of/)).toBeInTheDocument();
        await userEvent.click(screen.getByRole('radio', { name: /JKM/ }));
        expect(screen.queryByLabelText(/^Islamic religious council of/)).not.toBeInTheDocument();
    });

    it('rejects a file that is too large or of the wrong type before uploading', async () => {
        mine(null);
        renderRoute('/dashboard/organization');
        const input = await screen.findByLabelText(/^Registration certificate/);
        await userEvent.upload(input, new File(['x'], 'cert.docx'), { applyAccept: false });
        expect(await screen.findByText('cert.docx: use PDF, JPG, JPEG, PNG.')).toBeInTheDocument();
        const big = new File([new Uint8Array(5121 * 1024)], 'big.pdf', { type: 'application/pdf' });
        await userEvent.upload(input, big);
        expect(await screen.findByText('big.pdf is larger than 5.0 MB.')).toBeInTheDocument();
    });

    it('submits all four steps as one multipart request', async () => {
        mine(null);
        let form: FormData | null = null;
        server.use(
            http.post(api('organization'), async ({ request }) => {
                form = await request.formData();
                mine(ORG);
                return HttpResponse.json({ data: ORG, message: 'Submitted for verification.' }, { status: 201 });
            }),
        );
        renderRoute('/dashboard/organization');
        await fillStep1();
        await next();
        await fillStep2();
        await next();
        await fillStep3();
        await next();
        expect(await screen.findByRole('heading', { name: 'Review & submit' })).toBeInTheDocument();
        expect(screen.getByText('Maybank · 123456789 · Rumah Kasih Ipoh')).toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: 'Submit for verification' }));

        expect(await screen.findByText('Waiting for the admin')).toBeInTheDocument();
        const sent = form as unknown as FormData;
        expect(sent.get('registration_authority')).toBe('jkm');
        expect(sent.has('main_state')).toBe(false);
        expect(sent.get('pic_ic_no')).toBe('800101-08-1234');
        expect((sent.get('registration_certificate') as File).name).toBe('cert.pdf');
        expect(sent.getAll('premises_photos[]')).toHaveLength(2);
        expect((sent.get('pic_letter') as File).name).toBe('letter.pdf');
    });

    it('jumps back to the step holding a server error', async () => {
        mine(null);
        server.use(
            http.post(api('organization'), () =>
                HttpResponse.json({ message: 'This registration number is already registered.', errors: { registration_no: ['This registration number is already registered.'] } }, { status: 422 }),
            ),
        );
        renderRoute('/dashboard/organization');
        await fillStep1();
        await next();
        await fillStep2();
        await next();
        await fillStep3();
        await next();
        await userEvent.click(await screen.findByRole('button', { name: 'Submit for verification' }));
        expect(await screen.findByText('This registration number is already registered.')).toBeInTheDocument();
        expect(screen.getByRole('heading', { name: 'Organisation' })).toBeInTheDocument();
        expect(screen.getByLabelText(/^Registration number/)).toHaveValue('JKM-PRK-001');
    });
});

describe('Organisation status', () => {
    it('shows the rejection reason and lets the fundraiser fix it with existing files kept', async () => {
        mine({ ...ORG, status: 'rejected', rejection_reason: 'The certificate is not readable.' });
        renderRoute('/dashboard/organization');
        expect(await screen.findByText('The certificate is not readable.')).toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: 'Fix and resubmit' }));
        expect(await screen.findByRole('heading', { name: 'Edit application' })).toBeInTheDocument();
        expect(screen.getByLabelText(/^Organisation name/)).toHaveValue('Rumah Kasih Ipoh');
        expect(screen.getByText(/Already uploaded: cert.pdf/)).toBeInTheDocument();
    });

    it('offers renewal for an expired registration', async () => {
        mine({ ...ORG, status: 'expired', verified_at: '2025-01-01T00:00:00+08:00' });
        let form: FormData | null = null;
        server.use(
            http.post(api('organization/renewal'), async ({ request }) => {
                form = await request.formData();
                return envelope({ ...ORG, status: 'pending' }, 'Renewal submitted for verification.');
            }),
        );
        renderRoute('/dashboard/organization');
        expect(await screen.findByText('The registration has expired')).toBeInTheDocument();
        await userEvent.type(screen.getByLabelText(/^New expiry date/), '2031-06-30');
        await userEvent.upload(screen.getByLabelText(/^Renewed registration certificate/), pdf('renewed.pdf'));
        await userEvent.click(screen.getByRole('button', { name: 'Submit renewal' }));
        await waitFor(() => expect((form as unknown as FormData | null)?.get('expiry_date')).toBe('2031-06-30'));
        expect(await screen.findByText('Waiting for the admin')).toBeInTheDocument();
    });

    it('asks for a verified email first', async () => {
        loginAs(makeUser({ role: 'fundraiser', email_verified: false }));
        renderRoute('/dashboard/organization');
        expect(await screen.findByText(/Verify your email before submitting your organisation/)).toBeInTheDocument();
    });
});
