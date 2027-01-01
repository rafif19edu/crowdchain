import type * as React from 'react';
import { LogoMark } from '@/components/brand/LogoMark';
import { formatMyr } from '@/lib/money';
import { formatDateTime } from '@/lib/utils';
import { longDate, type PlatformReport } from './report';

const STATUS_LABELS: Record<string, string> = {
    draft: 'Draft',
    pending_review: 'Pending review',
    rejected: 'Rejected',
    active: 'Active',
    funded: 'Funded',
    under_review: 'Under review',
    refunding: 'Refunding',
    completed: 'Completed',
    cancelled: 'Cancelled',
};

function PrintTable({ title, head, rows, foot }: { title: string; head: string[]; rows: React.ReactNode[][]; foot?: React.ReactNode[] }) {
    const align = (i: number) => (i === 0 ? 'text-left' : 'text-right tabular-nums');
    return (
        <section className="space-y-1.5">
            <h2 className="text-base font-bold break-after-avoid">{title}</h2>
            <table className="w-full text-[13px]">
                <thead>
                    <tr className="border-b border-neutral-900">
                        {head.map((h, i) => (
                            <th key={h} scope="col" className={`px-1.5 py-1.5 font-bold text-neutral-600 ${align(i)}`}>
                                {h}
                            </th>
                        ))}
                    </tr>
                </thead>
                <tbody>
                    {rows.map((row, r) => (
                        <tr key={r} className="break-inside-avoid border-b border-neutral-300">
                            {row.map((cell, i) => (
                                <td key={i} className={`px-1.5 py-1 ${align(i)}`}>
                                    {cell}
                                </td>
                            ))}
                        </tr>
                    ))}
                    {foot && (
                        <tr className="break-inside-avoid font-bold">
                            {foot.map((cell, i) => (
                                <td key={i} className={`px-1.5 py-1.5 ${align(i)}`}>
                                    {cell}
                                </td>
                            ))}
                        </tr>
                    )}
                </tbody>
            </table>
        </section>
    );
}

/**
 * The A4 version, shown only by the browser's print dialog (D-122: no PDF library).
 * Plain blocks, not a grid: Chrome overlaps grid rows that run over a page break.
 */
export function PrintedReport({ report, admin }: { report: PlatformReport; admin: string }) {
    const t = report.totals;
    const p = report.proofs;
    const totals: [string, string][] = [
        ['Collected', t.collected_myr],
        ['Released', t.released_myr],
        ['Refunded', t.refunded_myr],
        ['Held in the contract', t.held_myr],
    ];

    return (
        <article className="hidden space-y-6 bg-white text-sm text-neutral-900 print:block" data-testid="printed-report">
            <header className="flex items-start justify-between gap-6">
                <div>
                    <p className="font-display text-2xl font-bold tracking-[-0.02em]">Platform report</p>
                    <p className="mt-1">
                        {longDate(report.period.from)} to {longDate(report.period.to)}
                    </p>
                </div>
                <div className="flex items-center gap-2">
                    <LogoMark className="w-7" />
                    <span className="font-display text-[15px] font-bold tracking-[-0.03em]">CrowdChain</span>
                </div>
            </header>
            <dl className="grid grid-cols-4 gap-4 border-t border-b border-neutral-900 py-3">
                {totals.map(([label, value]) => (
                    <div key={label}>
                        <dt className="text-[13px] text-neutral-600">{label}</dt>
                        <dd className="text-base font-bold whitespace-nowrap">RM {formatMyr(value)}</dd>
                    </div>
                ))}
            </dl>
            <PrintTable
                title="Organisations"
                head={['Organisation', 'Campaigns', 'Collected (RM)', 'Released (RM)']}
                rows={report.organizations.map((o) => [o.name, o.campaigns, formatMyr(o.collected_myr), formatMyr(o.released_myr)])}
                foot={['Total', report.organizations.reduce((n, o) => n + o.campaigns, 0), formatMyr(t.collected_myr), formatMyr(t.released_myr)]}
            />
            <div className="grid grid-cols-2 gap-8">
                <PrintTable title="Campaigns by status" head={['Status', 'Campaigns']} rows={report.statuses.map((s) => [STATUS_LABELS[s.status] ?? s.status, s.count])} />
                <PrintTable
                    title="Proofs of spending"
                    head={['Status', 'Proofs']}
                    rows={[
                        ['Approved', p.approved],
                        ['Awaiting review', p.pending],
                        ['Rejected', p.rejected],
                        ['Not submitted', p.missing],
                        ['Overdue (of those not approved)', p.overdue],
                    ]}
                />
            </div>
            <PrintTable
                title="Campaigns"
                head={['Campaign', 'Goal (RM)', 'Collected (RM)', 'Released (RM)', 'Held (RM)']}
                rows={report.campaigns.map((c) => [c.title, formatMyr(c.goal_myr), formatMyr(c.collected_myr), formatMyr(c.released_myr), formatMyr(c.held_myr)])}
            />
            <footer className="border-t border-neutral-300 pt-2 text-xs text-neutral-600">
                Generated on {formatDateTime(report.generated_at)} by {admin}. Amounts use each campaign's own exchange rate.
            </footer>
        </article>
    );
}
