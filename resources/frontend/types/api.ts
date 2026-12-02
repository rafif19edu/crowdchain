/** Shapes of the Laravel API (docs/15-api-design.md §1). */

export interface Envelope<T> {
    data: T;
    message: string | null;
    meta?: PageMeta;
}

export interface PageMeta {
    current_page: number;
    per_page: number;
    total: number;
    last_page: number;
}

export interface Paginated<T> {
    data: T[];
    meta: PageMeta;
}

/** 422 validation errors: field → messages. */
export type FieldErrors = Record<string, string[]>;

export type Role = 'donor' | 'fundraiser' | 'admin';

export type CampaignStatus =
    | 'draft'
    | 'pending_review'
    | 'rejected'
    | 'active'
    | 'funded'
    | 'under_review'
    | 'refunding'
    | 'completed'
    | 'cancelled';
export type StageStatus = 'pending' | 'release_requested' | 'released' | 'unfunded' | 'cancelled';
export type ProofStatus = 'pending' | 'approved' | 'rejected';
export type OrganizationStatus = 'pending' | 'verified' | 'rejected' | 'expired';
export type UserStatus = 'active' | 'suspended';
export type RiskLevel = 'low' | 'medium' | 'high';

export interface TrustComponent {
    points: number;
    max: number;
    note: string;
}

export interface Trust {
    score: number;
    risk_level: RiskLevel;
    breakdown: Record<'registration' | 'documents' | 'stages' | 'updates' | 'history', TrustComponent>;
}
