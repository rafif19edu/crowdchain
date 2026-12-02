import { z } from 'zod';

/** Today in Malaysia (YYYY-MM-DD), whatever the device's own time zone is. */
export function todayInMalaysia(): string {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kuala_Lumpur', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}

const phone = z.string().trim().regex(/^[0-9+\-\s]{7,20}$/, 'Use 7–20 digits; spaces, + and - are allowed.');
const email = z.string().trim().min(1, 'Enter an email address.').email('Enter a valid email address.');
const text = (max: number, label: string) => z.string().trim().min(1, `Enter the ${label}.`).max(max, `Use at most ${max} characters.`);
const files = z.array(z.instanceof(File));

/**
 * Mirrors App\Http\Requests\Organization\SubmitOrganizationRequest (Q90).
 * Files are required for a new application and optional when editing one.
 */
export function organizationSchema(isNew: boolean) {
    const requiredFile = (label: string) => (isNew ? files.min(1, `Upload the ${label}.`) : files);

    return z
        .object({
            registration_authority: z.enum(['jkm', 'main'], { message: 'Choose who registered the organisation.' }),
            main_state: z.string(),
            institution_category: z.enum(['childrens_home', 'elderly_care', 'oku', 'tahfiz', 'other_care_centre'], { message: 'Choose the type of institution.' }),
            name: text(200, 'organisation name'),
            registration_no: text(60, 'registration number'),
            ros_ssm_no: z.string().trim().max(60, 'Use at most 60 characters.'),
            registration_date: z.string().min(1, 'Enter the registration date.'),
            expiry_date: z.string().min(1, 'Enter the expiry date.'),
            address: text(500, 'address'),
            postcode: z.string().trim().regex(/^\d{5}$/, 'Enter a 5-digit postcode.'),
            district: text(60, 'district'),
            state: z.string().min(1, 'Choose the state.'),
            phone,
            email,
            beneficiaries_count: z.string().trim().regex(/^\d+$/, 'Enter a whole number.').refine((v) => Number(v) >= 1 && Number(v) <= 100000, 'Enter a number from 1 to 100,000.'),
            registration_certificate: requiredFile('registration certificate').max(1),
            premises_photos: (isNew ? files.min(1, 'Upload at least one photo of the premises.') : files).max(3, 'Upload at most 3 photos.'),

            bank_name: text(60, 'bank name'),
            bank_account_no: z.string().trim().regex(/^\d{6,20}$/, 'Enter 6–20 digits, without spaces or dashes.'),
            bank_account_holder: text(200, 'account holder name'),
            bank_proof: requiredFile('bank account proof').max(1),

            pic_name: text(120, 'name'),
            pic_ic_no: z.string().trim().regex(/^\d{6}-?\d{2}-?\d{4}$/, 'Enter the IC number as 12 digits, e.g. 800101-10-1234.'),
            pic_position: text(80, 'position'),
            pic_phone: phone,
            pic_email: email,
            pic_letter: requiredFile('authorisation letter').max(1),
        })
        .superRefine((v, ctx) => {
            const today = todayInMalaysia();
            if (v.registration_authority === 'main' && !v.main_state) {
                ctx.addIssue({ code: 'custom', path: ['main_state'], message: 'Choose the state of the Islamic religious council.' });
            }
            if (v.registration_date && v.registration_date > today) {
                ctx.addIssue({ code: 'custom', path: ['registration_date'], message: 'The registration date cannot be in the future.' });
            }
            if (v.expiry_date && v.expiry_date <= today) {
                ctx.addIssue({ code: 'custom', path: ['expiry_date'], message: 'The certificate has expired. Upload a valid certificate.' });
            }
        });
}

export type OrganizationValues = z.infer<ReturnType<typeof organizationSchema>>;

/** Which wizard step owns each field, so a server error can send the user back there. */
export const STEP_FIELDS: readonly (readonly (keyof OrganizationValues)[])[] = [
    [
        'registration_authority',
        'main_state',
        'institution_category',
        'name',
        'registration_no',
        'ros_ssm_no',
        'registration_date',
        'expiry_date',
        'address',
        'postcode',
        'district',
        'state',
        'phone',
        'email',
        'beneficiaries_count',
        'registration_certificate',
        'premises_photos',
    ],
    ['bank_name', 'bank_account_no', 'bank_account_holder', 'bank_proof'],
    ['pic_name', 'pic_ic_no', 'pic_position', 'pic_phone', 'pic_email', 'pic_letter'],
];

export const ALL_FIELDS = STEP_FIELDS.flat();

const FILE_FIELDS = ['registration_certificate', 'bank_proof', 'pic_letter'] as const;

/** The multipart body POST /organization expects. */
export function toFormData(v: OrganizationValues): FormData {
    const body = new FormData();
    for (const [key, value] of Object.entries(v)) {
        if (Array.isArray(value) || key === 'main_state') continue;
        body.append(key, String(value).trim());
    }
    // JKM applications must not send a council state (prohibited_if:registration_authority,jkm).
    if (v.registration_authority === 'main') body.append('main_state', v.main_state);
    for (const key of FILE_FIELDS) {
        const file = v[key][0];
        if (file) body.append(key, file);
    }
    v.premises_photos.forEach((photo) => body.append('premises_photos[]', photo));
    return body;
}
