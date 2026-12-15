import { formatMyr } from '@/lib/money';
import type { Role } from '@/types/api';
import type { AppNotification } from './hooks';

const str = (v: unknown) => (typeof v === 'string' ? v : '');
const stageNo = (v: unknown) => (typeof v === 'number' ? v + 1 : '');

/**
 * Plain-English text and a link for each notification type (app/Notifications).
 * The link depends on the reader's role: the same campaign opens the
 * fundraiser's Manage page, the donor's public page or the admin review.
 */
export function describeNotification(n: AppNotification, role: Role): { title: string; body: string; to: string | null } {
    const d = n.data;
    const campaignId = str(d.campaign_id);
    const campaignLink = campaignId ? (role === 'fundraiser' ? `/dashboard/campaigns/${campaignId}` : role === 'admin' ? `/admin/campaigns/${campaignId}` : `/campaigns/${campaignId}`) : null;
    const title = str(d.campaign_title);

    switch (d.type) {
        case 'organization_reviewed':
            return d.status === 'verified'
                ? { title: 'Organisation verified', body: 'You can now create campaigns.', to: '/dashboard/organization' }
                : { title: 'Organisation not approved', body: str(d.reason) || 'See the reason and resubmit.', to: '/dashboard/organization' };
        case 'registration_expiring':
            return { title: 'Registration expires soon', body: `Your certificate expires on ${str(d.expiry_date)}. Upload the renewed one.`, to: '/dashboard/organization' };
        case 'registration_expired':
            return { title: 'Registration expired', body: 'Upload the renewed certificate to be verified again.', to: '/dashboard/organization' };
        case 'campaign_reviewed':
            return d.status === 'rejected'
                ? { title: 'Campaign not approved', body: str(d.reason) || 'See the reason, fix it and submit again.', to: campaignLink }
                : { title: 'Campaign is live', body: 'It was created on the blockchain and accepts donations.', to: campaignLink };
        case 'proof_reviewed':
            return d.status === 'rejected'
                ? { title: `Proof for stage ${stageNo(d.stage)} not approved`, body: str(d.reason), to: campaignLink }
                : { title: `Proof for stage ${stageNo(d.stage)} approved`, body: 'Its hash is recorded on the blockchain.', to: campaignLink };
        case 'proof_overdue':
            return { title: `Proof for stage ${stageNo(d.stage)} is overdue`, body: 'Submit the proof of spending as soon as possible; the Trust Score drops while it is late.', to: campaignLink };
        case 'stage_released':
            return {
                title: `${str(d.stage_title) || `Stage ${stageNo(d.stage)}`} released`,
                body: d.amount_myr ? `RM ${formatMyr(str(d.amount_myr))} from “${title}” went to the organisation.` : `Funds from “${title}” went to the organisation.`,
                to: campaignLink,
            };
        case 'refund_available':
            return { title: 'Refund available', body: `${str(d.reason)} Claim it from My donations.`.trim(), to: role === 'donor' ? '/dashboard/donations' : campaignLink };
        case 'campaign_completed':
            return { title: 'Campaign completed', body: `“${title}” finished every stage. Thank you!`, to: campaignLink };
        default:
            return { title: 'Notification', body: '', to: campaignLink };
    }
}
