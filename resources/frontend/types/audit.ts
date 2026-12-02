/** App\Http\Resources\AuditLogResource */
export interface AuditLog {
    id: number;
    action: string;
    actor: { id: string; name: string } | null;
    target_type: string | null;
    target_id: string | number | null;
    reason: string | null;
    tx_hash: string | null;
    metadata: Record<string, unknown> | null;
    created_at: string | null;
}

/** Actions written by App\Services\Audit\AuditLogger, for the filter. */
export const AUDIT_ACTIONS = [
    'organization.approved',
    'organization.rejected',
    'organization.expired',
    'user.suspended',
    'user.unsuspended',
    'campaign.approved',
    'campaign.rejected',
    'campaign.under_review',
    'campaign.restored',
    'campaign.cancelled',
    'campaign.finalized',
    'campaign.proof_overdue',
    'extension.approved',
    'extension.rejected',
    'stage.released',
    'stage.unfunded',
    'proof.approved',
    'proof.rejected',
    'contract.paused',
    'contract.unpaused',
] as const;
