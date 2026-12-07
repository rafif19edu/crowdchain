import { Plus } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { DataTable } from '@/components/common/DataTable';
import { MoneyDisplay } from '@/components/common/MoneyDisplay';
import { PageHeader } from '@/components/common/PageHeader';
import { Pagination } from '@/components/common/Pagination';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { useMe } from '@/features/auth/hooks';
import type { Campaign } from '@/types/campaign';
import { useMyCampaigns } from './hooks';

/** What the fundraiser should do next, in a few words. */
export function nextStep(c: Campaign): string {
    switch (c.status) {
        case 'draft':
            return 'Finish and submit';
        case 'rejected':
            return 'Fix and resubmit';
        case 'pending_review':
            return 'Waiting for the admin';
        case 'active':
            return c.awaiting_settlement ? 'Ended — waiting for settlement' : 'Collecting donations';
        case 'funded':
            return 'Goal reached — releases follow';
        case 'under_review':
            return 'Placed under review by the admin';
        case 'refunding':
            return 'Donors are being refunded';
        case 'completed':
            return 'Completed';
        case 'cancelled':
            return 'Cancelled';
    }
}

/** /dashboard/campaigns — S10 list (FR-CC-17). */
export function MyCampaignsPage() {
    const { data: user } = useMe();
    const [page, setPage] = useState(1);
    const campaigns = useMyCampaigns(page);
    const verified = user?.organization_status === 'verified';
    const canCreate = verified && !!user?.wallet_address;

    return (
        <div className="space-y-6">
            <PageHeader
                title="My campaigns"
                actions={
                    canCreate ? (
                        <Button asChild>
                            <Link to="/dashboard/campaigns/new">
                                <Plus aria-hidden />
                                New campaign
                            </Link>
                        </Button>
                    ) : (
                        <Button disabled>
                            <Plus aria-hidden />
                            New campaign
                        </Button>
                    )
                }
            />
            {!canCreate && (
                <Alert variant="warning">
                    <AlertDescription>
                        <p>
                            Before creating a campaign:{' '}
                            {!verified && (
                                <Link to="/dashboard/organization" className="font-semibold text-primary hover:underline">
                                    get your organisation verified
                                </Link>
                            )}
                            {!verified && !user?.wallet_address && ' and '}
                            {!user?.wallet_address && (
                                <Link to="/dashboard/profile" className="font-semibold text-primary hover:underline">
                                    link the wallet that receives the funds
                                </Link>
                            )}
                            .
                        </p>
                    </AlertDescription>
                </Alert>
            )}
            <DataTable
                caption="My campaigns"
                rows={campaigns.data?.data}
                rowKey={(c) => c.id}
                isPending={campaigns.isPending}
                error={campaigns.error}
                onRetry={() => void campaigns.refetch()}
                emptyTitle="You have no campaigns yet"
                emptyAction={
                    canCreate ? (
                        <Button asChild variant="soft" size="sm">
                            <Link to="/dashboard/campaigns/new">Create your first campaign</Link>
                        </Button>
                    ) : undefined
                }
                columns={[
                    {
                        header: 'Campaign',
                        cell: (c) => (
                            <Link to={`/dashboard/campaigns/${c.id}`} className="font-semibold text-primary hover:underline">
                                {c.title}
                            </Link>
                        ),
                    },
                    { header: 'Type', cell: (c) => (c.type === 'weekly' ? 'Weekly' : 'Project') },
                    { header: 'Status', cell: (c) => <StatusBadge kind="campaign" status={c.status} /> },
                    {
                        header: 'Raised',
                        cell: (c) => (c.onchain_id !== null ? <MoneyDisplay wei={c.raised.wei ?? '0'} myrPerEth={c.rate_myr_per_eth ?? undefined} layout="inline" /> : '—'),
                    },
                    { header: 'Next step', cell: (c) => <span className="text-sm text-muted-foreground">{nextStep(c)}</span> },
                ]}
            />
            {campaigns.data && <Pagination meta={campaigns.data.meta} onPageChange={setPage} />}
        </div>
    );
}
