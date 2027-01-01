import { Coins, Download, Printer, RotateCcw, Send, Vault } from 'lucide-react';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { type Column, DataTable } from '@/components/common/DataTable';
import { ErrorState } from '@/components/common/ErrorState';
import { LoadingSkeleton } from '@/components/common/LoadingSkeleton';
import { PageHeader } from '@/components/common/PageHeader';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useMe } from '@/features/auth/hooks';
import { stageNumber } from '@/features/campaigns/StageList';
import { formatMyr } from '@/lib/money';
import { cn, formatDate } from '@/lib/utils';
import { CATEGORY_LABELS } from '@/types/campaign';
import { useReport } from '../hooks';
import { MonthChart } from './MonthChart';
import { PrintedReport } from './PrintedReport';
import { downloadCsv, matchPreset, type Period, periodError, type PlatformReport, type Preset, presetPeriod, PRESETS } from './report';

const MONEY = 'text-right whitespace-nowrap tabular-nums';
const FIRST_ROWS = 10;

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
const money = <K extends string>(header: string, key: K): Column<Record<K, string>> => ({ header, cell: (row) => formatMyr(row[key]), className: MONEY });

function Total({ icon: Icon, label, value, hint }: { icon: typeof Coins; label: string; value: string; hint: string }) {
    return (
        <Card className="gap-2 py-5">
            <CardContent className="grid gap-1">
                <p className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Icon className="size-4" aria-hidden /> {label}
                </p>
                <p className="font-display text-lg font-extrabold whitespace-nowrap tabular-nums">RM {formatMyr(value)}</p>
                <p className="text-xs text-muted-foreground">{hint}</p>
            </CardContent>
        </Card>
    );
}

/** A report table that starts with the first rows; the CSV and the printout always have them all. */
function ReportTable<T>({ rows, columns, rowKey, caption, emptyTitle, noun }: { rows: T[]; columns: Column<T>[]; rowKey: (row: T) => string; caption: string; emptyTitle: string; noun: string }) {
    const [all, setAll] = useState(false);
    return (
        <div className="grid gap-3">
            <DataTable caption={caption} rows={all ? rows : rows.slice(0, FIRST_ROWS)} columns={columns} rowKey={rowKey} isPending={false} error={null} onRetry={() => undefined} emptyTitle={emptyTitle} />
            {rows.length > FIRST_ROWS && (
                <Button variant="ghost" size="sm" className="w-fit" onClick={() => setAll(!all)}>
                    {all ? `Show the first ${FIRST_ROWS}` : `Show all ${rows.length} ${noun}`}
                </Button>
            )}
        </div>
    );
}

const PROOF_STATE = { missing: 'Not submitted', pending: 'Awaiting review', rejected: 'Rejected' } as const;

/** The open tab as CSV rows, header first. */
function csvRows(tab: string, r: PlatformReport): (string | number)[][] {
    switch (tab) {
        case 'campaigns':
            return [['Category', 'Campaigns', 'Goal (RM)', 'Collected (RM)', 'Goal reached (%)'], ...r.categories.map((c) => [CATEGORY_LABELS[c.category], c.campaigns, c.goal_myr, c.collected_myr, c.goal_reached_percent])];
        case 'organisations':
            return [['Organisation', 'Status', 'Campaigns', 'Collected (RM)', 'Released (RM)', 'Registered until'], ...r.organizations.map((o) => [o.name, o.status, o.campaigns, o.collected_myr, o.released_myr, o.expiry_date])];
        case 'proofs':
            return [
                ['Campaign', 'Organisation', 'Stage', 'Stage title', 'Released (RM)', 'Proof due', 'Status', 'Overdue'],
                ...r.proofs.outstanding.map((p) => [p.campaign, p.organization, stageNumber(p.stage), p.stage_title, p.amount_myr, formatDate(p.due_at), PROOF_STATE[p.state], p.overdue ? 'Yes' : 'No']),
            ];
        default:
            return [
                ['Campaign', 'Organisation', 'Status', 'Goal (RM)', 'Collected (RM)', 'Released (RM)', 'Refunded (RM)', 'Held (RM)'],
                ...r.campaigns.map((c) => [c.title, c.organization, c.status, c.goal_myr, c.collected_myr, c.released_myr, c.refunded_myr, c.held_myr]),
            ];
    }
}

/** /admin/reports — money, campaigns, organisations and proofs for a period (FR-RP-01, D-128). */
export function ReportsPage() {
    const [params, setParams] = useSearchParams();
    const fallback = presetPeriod('six_months');
    const period: Period = { from: params.get('from') ?? fallback.from, to: params.get('to') ?? fallback.to };
    const invalid = periodError(period);
    const report = useReport(period, invalid === null);
    const { data: me } = useMe();
    const [tab, setTab] = useState('money');
    const [custom, setCustom] = useState(false);
    const preset = custom ? 'custom' : matchPreset(period);

    const setPeriod = (next: Partial<Period>) => setParams({ ...period, ...next }, { replace: true });
    const choose = (value: string) => {
        setCustom(value === 'custom');
        if (value !== 'custom') setPeriod(presetPeriod(value as Preset));
    };

    const r = report.data;
    const ready = r !== undefined && invalid === null && !report.isPlaceholderData && !report.isError;

    return (
        <>
            <div className="space-y-6 print:hidden">
                <PageHeader
                    title="Reports"
                    description="Money, campaigns, organisations and proofs for the chosen period."
                    actions={
                        <>
                            <Button variant="outline" disabled={!ready} onClick={() => r && downloadCsv(`crowdchain-${tab}-${r.period.from}-to-${r.period.to}.csv`, csvRows(tab, r))}>
                                <Download aria-hidden /> Download CSV
                            </Button>
                            <Button disabled={!ready} onClick={() => window.print()}>
                                <Printer aria-hidden /> Print / Save as PDF
                            </Button>
                        </>
                    }
                />
                <div className="grid gap-2">
                    <div className="grid gap-3 sm:grid-cols-3">
                        <div className="grid gap-2">
                            <Label htmlFor="report-period">Period</Label>
                            <NativeSelect id="report-period" value={preset} onChange={(e) => choose(e.target.value)}>
                                {PRESETS.map((p) => (
                                    <option key={p.value} value={p.value}>
                                        {p.label}
                                    </option>
                                ))}
                                <option value="custom">Custom dates</option>
                            </NativeSelect>
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="report-from">From</Label>
                            <Input id="report-from" type="date" value={period.from} onChange={(e) => setPeriod({ from: e.target.value })} aria-invalid={invalid !== null} aria-describedby={invalid ? 'report-error' : undefined} />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="report-to">To</Label>
                            <Input id="report-to" type="date" value={period.to} onChange={(e) => setPeriod({ to: e.target.value })} aria-invalid={invalid !== null} aria-describedby={invalid ? 'report-error' : undefined} />
                        </div>
                    </div>
                    {invalid && (
                        <p id="report-error" role="alert" className="text-sm text-destructive">
                            {invalid}
                        </p>
                    )}
                </div>
                {invalid ? null : report.isError ? (
                    <ErrorState error={report.error} onRetry={() => void report.refetch()} />
                ) : !r ? (
                    <LoadingSkeleton variant="cards" count={4} />
                ) : (
                    <div className={cn('space-y-6 transition-opacity', report.isPlaceholderData && 'opacity-60')} aria-busy={report.isPlaceholderData}>
                        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                            <Total icon={Coins} label="Collected" value={r.totals.collected_myr} hint={`From ${plural(r.totals.campaigns_funded, 'campaign')}`} />
                            <Total icon={Send} label="Released" value={r.totals.released_myr} hint={plural(r.totals.stages_released, 'stage')} />
                            <Total icon={RotateCcw} label="Refunded" value={r.totals.refunded_myr} hint={plural(r.totals.refunds, 'refund')} />
                            <Total icon={Vault} label="Held in the contract" value={r.totals.held_myr} hint="At the end of the period" />
                        </div>
                        <MonthChart months={r.months} />
                        <Tabs value={tab} onValueChange={setTab}>
                            <TabsList aria-label="Report details">
                                <TabsTrigger value="money">Money</TabsTrigger>
                                <TabsTrigger value="campaigns">Campaigns</TabsTrigger>
                                <TabsTrigger value="organisations">Organisations</TabsTrigger>
                                <TabsTrigger value="proofs">Proof compliance</TabsTrigger>
                            </TabsList>
                            <TabsContent value="money">
                                <ReportTable
                                    caption="Money by campaign"
                                    noun="campaigns"
                                    emptyTitle="No approved campaigns in this period"
                                    rows={r.campaigns}
                                    rowKey={(c) => c.id}
                                    columns={[
                                        {
                                            header: 'Campaign',
                                            cell: (c) => (
                                                <div className="min-w-56">
                                                    <Link to={`/admin/campaigns/${c.id}`} className="font-semibold text-link hover:underline">
                                                        {c.title}
                                                    </Link>
                                                    <p className="text-xs text-muted-foreground">{c.organization}</p>
                                                </div>
                                            ),
                                        },
                                        money('Goal (RM)', 'goal_myr'),
                                        money('Collected (RM)', 'collected_myr'),
                                        money('Released (RM)', 'released_myr'),
                                        money('Refunded (RM)', 'refunded_myr'),
                                        money('Held (RM)', 'held_myr'),
                                    ]}
                                />
                            </TabsContent>
                            <TabsContent value="campaigns" className="grid gap-4">
                                <ul className="flex flex-wrap gap-x-5 gap-y-2" aria-label="Campaigns by status now">
                                    {r.statuses.map((s) => (
                                        <li key={s.status} className="flex items-center gap-2">
                                            <StatusBadge kind="campaign" status={s.status} />
                                            <span className="font-semibold tabular-nums">{s.count}</span>
                                        </li>
                                    ))}
                                </ul>
                                <ReportTable
                                    caption="Approved campaigns by category"
                                    noun="categories"
                                    emptyTitle="No approved campaigns in this period"
                                    rows={r.categories}
                                    rowKey={(c) => c.category}
                                    columns={[
                                        { header: 'Category', cell: (c) => CATEGORY_LABELS[c.category] },
                                        { header: 'Approved campaigns', cell: (c) => c.campaigns, className: MONEY },
                                        money('Goal (RM)', 'goal_myr'),
                                        money('Collected (RM)', 'collected_myr'),
                                        { header: 'Goal reached', cell: (c) => `${c.goal_reached_percent}%`, className: MONEY },
                                    ]}
                                />
                            </TabsContent>
                            <TabsContent value="organisations">
                                <ReportTable
                                    caption="Organisations"
                                    noun="organisations"
                                    emptyTitle="No verified organisations in this period"
                                    rows={r.organizations}
                                    rowKey={(o) => o.id}
                                    columns={[
                                        {
                                            header: 'Organisation',
                                            cell: (o) => (
                                                <Link to={`/admin/organizations/${o.id}`} className="font-semibold text-link hover:underline">
                                                    {o.name}
                                                </Link>
                                            ),
                                        },
                                        { header: 'Campaigns', cell: (o) => o.campaigns, className: MONEY },
                                        money('Collected (RM)', 'collected_myr'),
                                        money('Released (RM)', 'released_myr'),
                                        {
                                            header: 'Registered until',
                                            cell: (o) => (
                                                <span className="inline-flex items-center gap-2 whitespace-nowrap">
                                                    {formatDate(o.expiry_date)}
                                                    {o.status === 'expired' && <Badge variant="destructive">Expired</Badge>}
                                                    {o.expires_soon && <Badge variant="warning">Expires soon</Badge>}
                                                </span>
                                            ),
                                        },
                                    ]}
                                />
                            </TabsContent>
                            <TabsContent value="proofs" className="grid gap-4">
                                <p>
                                    {plural(r.proofs.stages_released, 'stage')} released: {r.proofs.approved} with an approved proof ({r.proofs.approved_on_time} submitted on time), {r.proofs.pending} awaiting review, {r.proofs.rejected} rejected, {r.proofs.missing} not submitted.{' '}
                                    {r.proofs.overdue === 0 ? 'No proof is overdue.' : <strong className="text-destructive">{r.proofs.overdue} overdue.</strong>}
                                </p>
                                <ReportTable
                                    caption="Released stages without an approved proof"
                                    noun="stages"
                                    emptyTitle="Every released stage has an approved proof"
                                    rows={r.proofs.outstanding}
                                    rowKey={(p) => `${p.campaign_id}-${p.stage}`}
                                    columns={[
                                        {
                                            header: 'Campaign',
                                            cell: (p) => (
                                                <Link to={p.proof_id ? `/admin/proofs/${p.proof_id}` : `/admin/campaigns/${p.campaign_id}`} className="font-semibold text-link hover:underline">
                                                    {p.campaign}
                                                </Link>
                                            ),
                                        },
                                        { header: 'Stage', cell: (p) => `${stageNumber(p.stage)}. ${p.stage_title}` },
                                        money('Released (RM)', 'amount_myr'),
                                        { header: 'Proof due', cell: (p) => <span className={cn('whitespace-nowrap', p.overdue && 'font-semibold text-destructive')}>{formatDate(p.due_at)}{p.overdue && ' (overdue)'}</span> },
                                        { header: 'Status', cell: (p) => (p.state === 'missing' ? <Badge variant="neutral">Not submitted</Badge> : <StatusBadge kind="proof" status={p.state} />) },
                                    ]}
                                />
                            </TabsContent>
                        </Tabs>
                    </div>
                )}
            </div>
            {ready && <PrintedReport report={r} admin={me?.name ?? 'the admin'} />}
        </>
    );
}
