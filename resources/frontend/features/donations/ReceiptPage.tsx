import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Download } from 'lucide-react';
import { Link, useParams } from 'react-router';
import { LogoMark } from '@/components/brand/LogoMark';
import { ErrorState } from '@/components/common/ErrorState';
import { LoadingSkeleton } from '@/components/common/LoadingSkeleton';
import { Button } from '@/components/ui/button';
import { apiGet } from '@/lib/api/client';
import { formatMyr } from '@/lib/money';
import { formatDateTime } from '@/lib/utils';
import { AUTHORITY_SHORT } from '@/types/organization';
import type { DonationReceipt } from '@/types/campaign';

function Row({ label, children }: { label: string; children: React.ReactNode }) {
    return (
        <div className="grid grid-cols-[150px_minmax(0,1fr)] gap-4 border-b border-black/10 py-2.5 text-sm last:border-0">
            <dt className="text-neutral-500">{label}</dt>
            <dd className="break-all font-medium text-neutral-900">{children}</dd>
        </div>
    );
}

/**
 * Donation receipt (supervisor review). A printable white page: "Save as PDF"
 * uses the browser's print dialog, so no PDF library is needed. Only the donor
 * who made the donation can open it (GET /my/donations/{id}).
 */
export function ReceiptPage() {
    const { id = '' } = useParams();
    const receipt = useQuery({ queryKey: ['my', 'donations', id], queryFn: () => apiGet<DonationReceipt>(`my/donations/${id}`) });

    if (receipt.isPending) return <LoadingSkeleton variant="detail" className="mx-auto max-w-2xl p-6" />;
    if (receipt.isError) return <ErrorState error={receipt.error} onRetry={() => void receipt.refetch()} title="This receipt could not be shown" />;

    const r = receipt.data;
    const org = r.organization;
    const explorer = r.explorer_url ? `${r.explorer_url.replace(/\/$/, '')}/tx/${r.tx_hash}` : null;

    return (
        <div className="mx-auto grid max-w-2xl gap-4 print:max-w-none">
            <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
                <Button asChild variant="ghost" size="sm" className="-ml-2">
                    <Link to="/dashboard/donations">
                        <ArrowLeft aria-hidden /> My donations
                    </Link>
                </Button>
                <Button onClick={() => window.print()}>
                    <Download aria-hidden /> Save as PDF
                </Button>
            </div>

            <article className="rounded-2xl bg-white p-8 text-neutral-900 shadow-raised print:rounded-none print:p-0 print:shadow-none" aria-labelledby="receipt-heading">
                <header className="flex items-start justify-between gap-4 border-b-4 border-[#8000A0] pb-5">
                    <div className="flex items-center gap-3">
                        <LogoMark className="size-11" />
                        <div>
                            <p className="font-display text-xl font-bold tracking-[-0.03em]">CrowdChain</p>
                            <p className="text-xs text-neutral-500">Fund what you trust.</p>
                        </div>
                    </div>
                    <div className="text-right">
                        <h1 id="receipt-heading" className="font-display text-lg font-bold">
                            Donation receipt
                        </h1>
                        <p className="font-mono text-xs text-neutral-500">No. {r.id}</p>
                    </div>
                </header>

                <section className="my-6 rounded-xl bg-[#8000A0]/[0.06] p-5 text-center">
                    <p className="text-sm text-neutral-600">Amount donated</p>
                    <p className="font-display text-4xl font-bold tracking-[-0.03em] text-[#500060]">RM {formatMyr(r.amount_myr)}</p>
                    <p className="mt-1 text-xs text-neutral-500">{formatDateTime(r.confirmed_at)}</p>
                </section>

                <dl>
                    <Row label="Donor">
                        {r.donor_name}
                        <span className="block text-xs font-normal text-neutral-500">{r.donor_email}</span>
                    </Row>
                    <Row label="Campaign">{r.campaign.title}</Row>
                    <Row label="Organisation">
                        {org.name}
                        <span className="block text-xs font-normal text-neutral-500">
                            Registered with {AUTHORITY_SHORT[org.registration_authority]}
                            {org.main_state ? ` (${org.main_state})` : ''}, no. {org.registration_no}
                        </span>
                    </Row>
                    <Row label="From wallet">
                        <span className="font-mono text-xs">{r.wallet_address}</span>
                    </Row>
                    <Row label="Transaction">
                        <span className="font-mono text-xs">{r.tx_hash}</span>
                        {explorer && (
                            <a href={explorer} className="block text-xs font-normal text-[#8000A0] underline print:no-underline" target="_blank" rel="noreferrer">
                                {explorer}
                            </a>
                        )}
                    </Row>
                    <Row label="Block">{r.block_number.toLocaleString('en-MY')}</Row>
                </dl>

                <footer className="mt-6 grid gap-1 border-t border-black/10 pt-4 text-xs text-neutral-500">
                    <p>The donation is held in the CrowdChain escrow smart contract and released to the organisation stage by stage, after the admin approves its proof of spending.</p>
                    <p className="font-semibold text-neutral-700">This receipt confirms an on-chain donation. It is not a tax-exemption receipt.</p>
                </footer>
            </article>
        </div>
    );
}
