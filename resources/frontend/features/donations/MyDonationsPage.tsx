import { HandCoins } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { DataTable } from '@/components/common/DataTable';
import { MoneyDisplay } from '@/components/common/MoneyDisplay';
import { PageHeader } from '@/components/common/PageHeader';
import { Pagination } from '@/components/common/Pagination';
import { StatusBadge } from '@/components/common/StatusBadge';
import { TxLink } from '@/components/common/TxLink';
import { Button } from '@/components/ui/button';
import { apiGetPage } from '@/lib/api/client';
import { formatDateTime } from '@/lib/utils';
import type { Donation } from '@/types/campaign';
import { Refunds } from './Refunds';

/** /dashboard/donations — every donation by this donor (FR-CC-16) and refunds to claim (FR-FR-08). */
export function MyDonationsPage() {
    const [page, setPage] = useState(1);
    const donations = useQuery({
        queryKey: ['my', 'donations', page],
        queryFn: () => apiGetPage<Donation>('my/donations', { page }),
        placeholderData: keepPreviousData,
    });

    return (
        <div className="space-y-6">
            <PageHeader title="My donations" description="Each donation links to its transaction on the blockchain." />
            <Refunds />
            <DataTable
                caption="My donations"
                rows={donations.data?.data}
                rowKey={(d) => d.id}
                isPending={donations.isPending}
                error={donations.error}
                onRetry={() => void donations.refetch()}
                emptyTitle="You have not donated yet"
                emptyAction={
                    <Button asChild variant="soft" size="sm">
                        <Link to="/campaigns">
                            <HandCoins aria-hidden />
                            Browse campaigns
                        </Link>
                    </Button>
                }
                columns={[
                    {
                        header: 'Campaign',
                        cell: (d) =>
                            d.campaign ? (
                                <span className="grid gap-1">
                                    <Link to={`/campaigns/${d.campaign.id}`} className="font-semibold text-link hover:underline">
                                        {d.campaign.title}
                                    </Link>
                                    <StatusBadge kind="campaign" status={d.campaign.status} />
                                </span>
                            ) : (
                                '—'
                            ),
                    },
                    { header: 'Amount', cell: (d) => <MoneyDisplay wei={d.amount.wei ?? '0'} myr={d.amount.myr_approx} /> },
                    { header: 'Shown as', cell: (d) => (d.is_anonymous ? 'Anonymous' : 'Your name') },
                    { header: 'When', cell: (d) => <span className="whitespace-nowrap">{formatDateTime(d.confirmed_at)}</span> },
                    { header: 'Transaction', cell: (d) => <TxLink hash={d.tx_hash} /> },
                    {
                        header: 'Receipt',
                        cell: (d) => (
                            <Link to={`/dashboard/donations/${d.id}/receipt`} className="font-semibold text-link hover:underline">
                                Receipt
                            </Link>
                        ),
                    },
                ]}
            />
            {donations.data && <Pagination meta={donations.data.meta} onPageChange={setPage} />}
        </div>
    );
}
