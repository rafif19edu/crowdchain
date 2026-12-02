import { useState } from 'react';
import { EmptyState } from '@/components/common/EmptyState';
import { ErrorState } from '@/components/common/ErrorState';
import { LoadingSkeleton } from '@/components/common/LoadingSkeleton';
import { MoneyDisplay } from '@/components/common/MoneyDisplay';
import { Pagination } from '@/components/common/Pagination';
import { TxLink } from '@/components/common/TxLink';
import { formatDateTime } from '@/lib/utils';
import { useCampaignDonations } from './hooks';

/** Public donation feed; anonymous donors appear as "Anonymous" (D-37). */
export function DonationFeed({ campaignId }: { campaignId: string }) {
    const [page, setPage] = useState(1);
    const donations = useCampaignDonations(campaignId, page);

    if (donations.isPending) return <LoadingSkeleton variant="table" count={4} />;
    if (donations.isError) return <ErrorState error={donations.error} onRetry={() => void donations.refetch()} />;
    if (donations.data.data.length === 0) return <EmptyState title="No donations yet" description="Be the first to support this campaign." />;

    return (
        <div className="grid gap-4">
            <ul className="divide-y rounded-xl border bg-background">
                {donations.data.data.map((d) => (
                    <li key={d.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                        <span className="grid">
                            <span className="font-medium">{d.donor_name}</span>
                            <span className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                                {formatDateTime(d.confirmed_at)} <TxLink hash={d.tx_hash} />
                            </span>
                        </span>
                        <MoneyDisplay wei={d.amount.wei ?? '0'} myr={d.amount.myr_approx} className="text-right" />
                    </li>
                ))}
            </ul>
            <Pagination meta={donations.data.meta} onPageChange={setPage} />
        </div>
    );
}
