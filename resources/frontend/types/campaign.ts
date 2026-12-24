import type { CampaignStatus, StageStatus, Trust } from './api';
import type { DocumentInfo, InstitutionCategory, RegistrationAuthority } from './organization';

export type CampaignType = 'project' | 'weekly';
export type CampaignCategory = 'food_daily_needs' | 'education' | 'healthcare' | 'facilities_maintenance' | 'emergency' | 'others';

/** Amounts as the API sends them: exact wei, display ETH and approximate RM. */
export interface Money {
    wei: string | null;
    eth: string | null;
    myr_approx: string | null;
}

/** App\Http\Resources\PublicOrganizationResource */
export interface PublicOrganization {
    id: string;
    name: string;
    registration_authority: RegistrationAuthority;
    main_state: string | null;
    registration_no: string;
    expiry_date: string;
    institution_category: InstitutionCategory;
    state: string;
    district: string;
    beneficiaries_count: number;
    verified: boolean;
    premises_photos: DocumentInfo[];
}

/** App\Http\Resources\StageResource */
export interface Stage {
    sequence: number;
    title: string;
    description: string | null;
    amount_myr: string | null;
    amount_wei: string | null;
    amount_eth: string | null;
    due_date: string;
    release_at: string | null;
    proof_due_at?: string | null;
    status: StageStatus;
    released_at: string | null;
    release_tx_hash: string | null;
    proof_hash: string | null;
    proof_recorded_at: string | null;
}

/** App\Http\Resources\CampaignResource (public fields). */
export interface Campaign {
    id: string;
    onchain_id: number | null;
    type: CampaignType;
    title: string;
    slug: string;
    description: string;
    category: CampaignCategory;
    status: CampaignStatus;
    organization?: PublicOrganization;
    goal: Money;
    raised: Money;
    released: Money;
    rate_myr_per_eth: string | null;
    deadline_at: string | null;
    duration_days: number | null;
    extension_used: boolean;
    /** How many 30-day extensions were approved (extensions repeat until the goal is reached). */
    extensions_count?: number;
    /** Distinct donor wallets. */
    donors_count?: number;
    weekly: { amount_myr: string; weeks: number; release_weekday: number | null; start_date: string | null } | null;
    trust: Trust | null;
    stages?: Stage[];
    items?: { name: string; quantity: string | number; unit: string; est_price_myr: string }[];
    cover_image?: DocumentInfo | null;
    gallery?: DocumentInfo[];
    docs_hash: string | null;
    refund_pool: Money;
    cancel_category: string | null;
    cancel_label: string | null;
    proof_overdue: boolean;
    awaiting_settlement: boolean;
    create_tx_hash: string | null;
    approved_at: string | null;
    created_at: string | null;
    /** Owner and admin only. */
    supporting_documents?: DocumentInfo[];
    rejection_reason?: string | null;
    extension_request?: {
        status: 'pending' | 'approved' | 'rejected';
        reason: string;
        rejection_reason: string | null;
        requested_days: number;
        /** Unix time the admin signs as extendDeadline(id, newDeadline), while pending. */
        proposed_deadline: number | null;
    };
    submitted_at?: string | null;
}

/** GET /admin/campaigns/{id}/chain-params/create — createCampaign() arguments (CampaignService::prepareCreation). */
export interface CreationParams {
    id: number;
    fundraiser: string;
    ctype: number;
    deadline: number;
    amounts: string[];
    times: number[];
    docs_hash: string;
    goal_wei: string;
    rate_myr_per_eth: string;
}

/** App\Http\Resources\DonationResource */
export interface Donation {
    id: string;
    donor_name: string;
    wallet_address: string;
    amount: Money;
    is_anonymous?: boolean;
    campaign?: { id: string; title: string; status: CampaignStatus };
    tx_hash: string;
    block_number: number;
    confirmed_at: string;
}

/** App\Services\Progress\TimelineService entries. */
export interface TimelineEntry {
    type: string;
    at: string | null;
    title: string;
    detail: string | null;
    tx_hash: string | null;
    stage?: number;
}

export const CATEGORY_LABELS: Record<CampaignCategory, string> = {
    food_daily_needs: 'Food & daily needs',
    education: 'Education',
    healthcare: 'Healthcare',
    facilities_maintenance: 'Facilities & maintenance',
    emergency: 'Emergency',
    others: 'Others',
};

export const TYPE_LABELS: Record<CampaignType, string> = {
    project: 'Project (milestones)',
    weekly: 'Weekly needs',
};

/** App\Http\Resources\ProofResource */
export interface Proof {
    id: string;
    status: 'pending' | 'approved' | 'rejected';
    campaign: { id: string; title: string; slug: string } | null;
    stage: { sequence: number; title: string; amount_myr: string | null; amount_eth: string | null };
    amount_spent_myr: string;
    /** "+" means the organisation added its own money (D-70). */
    difference_myr: string;
    description: string;
    proof_hash: string;
    onchain_hash: string | null;
    record_tx_hash: string | null;
    rejection_reason: string | null;
    documents: DocumentInfo[];
    verification: { formula: string; parts: string[]; matches_onchain: boolean };
    submitted_at: string | null;
    reviewed_at: string | null;
}

/** App\Http\Resources\ProgressUpdateResource — body is plain text (NFR-SEC-12). */
export interface ProgressUpdate {
    id: string;
    body: string;
    stage: { sequence: number; title: string } | null;
    images: DocumentInfo[];
    posted_at: string | null;
}

/** GET /admin/proofs/{id}/chain-params — recordProof() arguments. */
export interface RecordProofParams {
    id: number;
    stage: number;
    proof_hash: string;
}

/** GET /admin/campaigns/{id}/stages/{n}/chain-params (FundReleaseService::stageParams). */
export interface StageParams {
    id: number;
    stage: number;
    amount_wei: string;
    amount_eth: string;
    /** The stage's planned RM amount. */
    amount_myr: string | null;
    fundraiser: string;
    escrow_wei: string;
    /** The contract's rules, checked by the server (Q117). */
    checks: { label: string; ok: boolean }[];
    action: 'release' | 'mark_unfunded' | null;
}

/** GET /admin/pending-actions (PendingActionsService). */
export interface PendingAction {
    type: 'proof_overdue' | 'settle' | 'weekly_due' | 'release_request' | 'proof' | 'campaign' | 'organization' | 'extension';
    due_at: string | null;
    title: string;
    detail: string;
    urgent: boolean;
    action: string | null;
    campaign_id?: string;
    stage?: number;
    proof_id?: string;
    organization_id?: string;
}

/** GET /admin/dashboard */
export interface DashboardStats {
    pending: Record<string, number> & { total: number; urgent: number };
    held_in_contract_eth: string;
    released_total_eth: string;
    released_this_week_eth: string;
    held_in_contract_myr: string;
    released_total_myr: string;
    released_this_week_myr: string;
    campaigns: Record<string, number>;
    contract_paused: boolean;
}

/** GET /proofs/recent — approved proofs for the landing page. */
export interface RecentProof {
    id: string;
    campaign: { id: string; title: string; slug: string };
    organization: { id: string; name: string };
    stage: { sequence: number; title: string };
    amount_spent_myr: string;
    thumbnail: DocumentInfo | null;
    record_tx_hash: string | null;
    reviewed_at: string;
}

/** GET /my/donations/{id} — what the receipt shows. */
export interface DonationReceipt {
    id: string;
    donor_name: string;
    donor_email: string;
    wallet_address: string;
    amount_myr: string;
    rate_myr_per_eth: string;
    campaign: { id: string; title: string; slug: string };
    organization: { name: string; registration_authority: RegistrationAuthority; main_state: string | null; registration_no: string };
    tx_hash: string;
    block_number: number;
    confirmed_at: string;
    explorer_url: string;
}
