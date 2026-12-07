import type { OrganizationStatus } from './api';
import type { User } from './user';

export type RegistrationAuthority = 'jkm' | 'main';
export type InstitutionCategory = 'childrens_home' | 'elderly_care' | 'oku' | 'tahfiz' | 'other_care_centre';

/** App\Http\Resources\DocumentResource */
export interface DocumentInfo {
    id: string;
    type: string;
    original_name: string;
    mime: string;
    size_bytes: number;
    sha256: string;
    visibility: 'private' | 'public';
    uploaded_at: string | null;
}

/** App\Http\Resources\OrganizationResource (owner and admin only). */
export interface Organization {
    id: string;
    status: OrganizationStatus;
    rejection_reason: string | null;
    registration_authority: RegistrationAuthority;
    main_state: string | null;
    name: string;
    registration_no: string;
    registration_date: string;
    expiry_date: string;
    institution_category: InstitutionCategory;
    ros_ssm_no: string | null;
    address: string;
    postcode: string;
    district: string;
    state: string;
    phone: string;
    email: string;
    beneficiaries_count: number;
    bank: { name: string; account_no: string; account_holder: string; holder_matches_name: boolean | null };
    pic: { name: string; ic_no: string; position: string; phone: string; email: string };
    documents?: DocumentInfo[];
    owner?: User;
    submitted_at: string | null;
    verified_at: string | null;
}

export const AUTHORITY_LABELS: Record<RegistrationAuthority, string> = {
    jkm: 'Jabatan Kebajikan Masyarakat (JKM)',
    main: 'Majlis Agama Islam Negeri (MAIN)',
};

export const INSTITUTION_LABELS: Record<InstitutionCategory, string> = {
    childrens_home: "Children's home",
    elderly_care: 'Elderly care centre',
    oku: 'OKU (disability) care centre',
    tahfiz: 'Tahfiz school',
    other_care_centre: 'Other care centre',
};

export const DOCUMENT_LABELS: Record<string, string> = {
    registration_certificate: 'Registration certificate',
    bank_proof: 'Bank account proof',
    pic_letter: 'Person-in-charge authorisation letter',
    premises_photo: 'Premises photo',
    proof_invoice: 'Invoice or receipt',
    proof_transfer_slip: 'Bank transfer slip',
    proof_exchange_statement: 'ETH to RM exchange statement',
    campaign_support: 'Supporting document',
};

export const AUTHORITY_SHORT: Record<RegistrationAuthority, string> = { jkm: 'JKM', main: 'MAIN' };
