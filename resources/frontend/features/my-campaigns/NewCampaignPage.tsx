import { Navigate } from 'react-router';
import { PageHeader } from '@/components/common/PageHeader';
import { useMe } from '@/features/auth/hooks';
import { CampaignWizard } from './CampaignWizard';

/** /dashboard/campaigns/new — only for a verified organisation with a linked wallet. */
export function NewCampaignPage() {
    const { data: user } = useMe();
    if (user && (user.organization_status !== 'verified' || !user.wallet_address)) return <Navigate to="/dashboard/campaigns" replace />;

    return (
        <div className="space-y-6">
            <PageHeader title="New campaign" description="Your draft is saved after the plan step, so you can come back to it." />
            <CampaignWizard campaign={null} />
        </div>
    );
}
