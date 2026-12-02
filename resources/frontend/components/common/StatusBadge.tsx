import { Ban, Check, CircleDashed, Clock, type LucideIcon, RotateCcw, ShieldCheck, X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import type { CampaignStatus, OrganizationStatus, ProofStatus, StageStatus, UserStatus } from '@/types/api';

type Tone = 'success' | 'warning' | 'destructive' | 'info' | 'accent' | 'neutral';

interface Style {
    label: string;
    tone: Tone;
    icon: LucideIcon;
}

/**
 * One colour mapping for every status (docs/20 §4). Status is never shown by
 * colour alone: each badge also has a text label and an icon.
 */
const STYLES = {
    campaign: {
        draft: { label: 'Draft', tone: 'neutral', icon: CircleDashed },
        pending_review: { label: 'Pending review', tone: 'warning', icon: Clock },
        rejected: { label: 'Rejected', tone: 'destructive', icon: X },
        active: { label: 'Active', tone: 'accent', icon: Clock },
        funded: { label: 'Funded', tone: 'success', icon: Check },
        under_review: { label: 'Under review', tone: 'warning', icon: Clock },
        refunding: { label: 'Refunding', tone: 'info', icon: RotateCcw },
        completed: { label: 'Completed', tone: 'success', icon: Check },
        cancelled: { label: 'Cancelled', tone: 'destructive', icon: Ban },
    } satisfies Record<CampaignStatus, Style>,
    stage: {
        pending: { label: 'Pending', tone: 'neutral', icon: CircleDashed },
        release_requested: { label: 'Release requested', tone: 'warning', icon: Clock },
        released: { label: 'Released', tone: 'success', icon: Check },
        unfunded: { label: 'Unfunded', tone: 'info', icon: RotateCcw },
        cancelled: { label: 'Cancelled', tone: 'destructive', icon: Ban },
    } satisfies Record<StageStatus, Style>,
    proof: {
        pending: { label: 'Awaiting review', tone: 'warning', icon: Clock },
        approved: { label: 'Approved', tone: 'success', icon: Check },
        rejected: { label: 'Rejected', tone: 'destructive', icon: X },
    } satisfies Record<ProofStatus, Style>,
    organization: {
        pending: { label: 'Pending verification', tone: 'warning', icon: Clock },
        verified: { label: 'Verified', tone: 'success', icon: ShieldCheck },
        rejected: { label: 'Rejected', tone: 'destructive', icon: X },
        expired: { label: 'Registration expired', tone: 'destructive', icon: Ban },
    } satisfies Record<OrganizationStatus, Style>,
    user: {
        active: { label: 'Active', tone: 'success', icon: Check },
        suspended: { label: 'Suspended', tone: 'destructive', icon: Ban },
    } satisfies Record<UserStatus, Style>,
} as const;

export type StatusKind = keyof typeof STYLES;

type StatusOf<K extends StatusKind> = keyof (typeof STYLES)[K];

interface StatusBadgeProps<K extends StatusKind> {
    kind: K;
    status: StatusOf<K>;
    className?: string;
}

export function StatusBadge<K extends StatusKind>({ kind, status, className }: StatusBadgeProps<K>) {
    const style = (STYLES[kind] as Record<string, Style>)[status as string];

    if (!style) {
        return (
            <Badge variant="neutral" className={className}>
                {String(status)}
            </Badge>
        );
    }

    const Icon = style.icon;

    return (
        <Badge variant={style.tone} className={className}>
            <Icon aria-hidden />
            {style.label}
        </Badge>
    );
}
