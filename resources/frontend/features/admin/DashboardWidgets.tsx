import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
    AlertTriangle,
    ArrowRight,
    Ban,
    Building2,
    CheckCircle2,
    CircleDot,
    Clock,
    FileCheck2,
    Flag,
    HeartPulse,
    PauseCircle,
    PlayCircle,
    RotateCcw,
    Send,
    ShieldAlert,
    TrendingUp,
    UserX,
    Wallet,
} from 'lucide-react';
import type * as React from 'react';
import { useState } from 'react';
import { Link } from 'react-router';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useEthMyrRate } from '@/features/meta/hooks';
import { apiGetPage } from '@/lib/api/client';
import { formatRm, percentOf } from '@/lib/money';
import { cn } from '@/lib/utils';
import { useAdminWallet } from '@/lib/web3/useAdminWallet';
import type { CampaignStatus } from '@/types/api';
import type { AuditLog } from '@/types/audit';
import type { Campaign, PendingAction } from '@/types/campaign';
import { ChainActionDialog } from './ChainActionDialog';
import { confirmPause, useAuditLogs, usePendingActions, useRefreshAdmin } from './hooks';
import { actionLink, PENDING_TYPE_LABELS } from './PendingActionsPage';

// --- Small helpers ------------------------------------------------------------

const rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });

/** "3 minutes ago", "in 2 days". */
export function timeFromNow(iso: string | null | undefined, now = Date.now()): string {
    if (!iso) return '';
    const diff = (new Date(iso).getTime() - now) / 1000;
    const abs = Math.abs(diff);
    if (abs < 60) return 'just now';
    if (abs < 3600) return rtf.format(Math.round(diff / 60), 'minute');
    if (abs < 86400) return rtf.format(Math.round(diff / 3600), 'hour');
    return rtf.format(Math.round(diff / 86400), 'day');
}

function SectionCard({ title, description, action, className, children }: { title: string; description?: string; action?: React.ReactNode; className?: string; children: React.ReactNode }) {
    return (
        <Card className={cn('gap-4 py-5', className)}>
            <CardHeader className="flex items-start justify-between gap-3 px-5">
                <div className="grid gap-1">
                    <CardTitle className="text-base">{title}</CardTitle>
                    {description && <CardDescription>{description}</CardDescription>}
                </div>
                {action}
            </CardHeader>
            <CardContent className="px-5">{children}</CardContent>
        </Card>
    );
}

function ViewAll({ to, label = 'View all' }: { to: string; label?: string }) {
    return (
        <Link to={to} className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-link hover:underline">
            {label}
            <ArrowRight className="size-3.5" aria-hidden />
        </Link>
    );
}

function RowsSkeleton({ rows = 3 }: { rows?: number }) {
    return (
        <div className="grid gap-2">
            {Array.from({ length: rows }, (_, i) => (
                <Skeleton key={i} className="h-14 w-full" />
            ))}
        </div>
    );
}

// --- Stat card ----------------------------------------------------------------

export function StatCard({ icon: Icon, label, value, hint, to, tone = 'default' }: { icon: typeof Send; label: string; value: string; hint?: React.ReactNode; to: string; tone?: 'default' | 'alert' }) {
    return (
        <Link
            to={to}
            className={cn(
                'group grid gap-2 rounded-xl border bg-card p-5 transition-colors hover:border-link/40 hover:bg-accent/40 focus-visible:ring-[3px] focus-visible:ring-ring/40 focus-visible:outline-none',
                tone === 'alert' && 'border-destructive/40',
            )}
        >
            <span className="flex items-center justify-between text-sm text-muted-foreground">
                <span className="flex items-center gap-2">
                    <span className={cn('grid size-8 place-items-center rounded-lg bg-accent text-accent-foreground', tone === 'alert' && 'bg-destructive-soft text-destructive')}>
                        <Icon className="size-4" aria-hidden />
                    </span>
                    {label}
                </span>
                <ArrowRight className="size-4 opacity-0 transition-opacity group-hover:opacity-100" aria-hidden />
            </span>
            <span className="font-display text-2xl font-extrabold break-words tabular-nums">{value}</span>
            {hint && <span className="text-xs text-muted-foreground">{hint}</span>}
        </Link>
    );
}

// --- 1. Needs your attention --------------------------------------------------

export function AttentionList({ limit = 5 }: { limit?: number }) {
    const pending = usePendingActions();
    const items = pending.data?.items ?? [];
    const counts = pending.data?.counts;

    return (
        <SectionCard
            title="Needs your attention"
            description={counts ? `${counts.total} open item${counts.total === 1 ? '' : 's'}, ${counts.urgent} urgent. Urgent first.` : 'Your work queue, urgent first.'}
            action={counts && counts.total > limit ? <ViewAll to="/admin/pending" label={`All ${counts.total}`} /> : undefined}
        >
            {pending.isPending ? (
                <RowsSkeleton />
            ) : pending.isError ? (
                <p className="text-sm text-destructive">Could not load the queue.</p>
            ) : items.length === 0 ? (
                <div className="flex items-center gap-3 rounded-lg border border-dashed p-4">
                    <CheckCircle2 className="size-5 text-success" aria-hidden />
                    <div>
                        <p className="font-semibold">All clear</p>
                        <p className="text-sm text-muted-foreground">New organisations, campaigns, proofs and due releases will appear here.</p>
                    </div>
                </div>
            ) : (
                <ul className="divide-y rounded-lg border">
                    {items.slice(0, limit).map((item, i) => (
                        <AttentionRow key={`${item.type}-${item.campaign_id ?? item.organization_id}-${item.stage ?? item.proof_id ?? i}`} item={item} />
                    ))}
                </ul>
            )}
        </SectionCard>
    );
}

function AttentionRow({ item }: { item: PendingAction }) {
    const link = actionLink(item);
    return (
        <li className={cn('flex flex-col gap-3 p-3 sm:flex-row sm:items-center', item.urgent && 'bg-destructive-soft/40')}>
            <div className="grid min-w-0 flex-1 gap-0.5">
                <p className="flex flex-wrap items-center gap-2">
                    <Badge variant={item.urgent ? 'destructive' : 'neutral'}>
                        {item.urgent && <AlertTriangle aria-hidden />}
                        {PENDING_TYPE_LABELS[item.type] ?? item.type}
                    </Badge>
                    <span className="font-semibold sm:truncate">{item.title}</span>
                </p>
                <p className="text-sm text-muted-foreground sm:truncate">
                    {item.detail}
                    {item.due_at && <span> · due {timeFromNow(item.due_at)}</span>}
                </p>
            </div>
            <Button asChild size="sm" variant={item.urgent ? 'default' : 'outline'} className="w-full sm:w-auto">
                <Link to={link.to}>
                    {link.label}
                    <ArrowRight aria-hidden />
                </Link>
            </Button>
        </li>
    );
}

// --- 5. Campaigns to watch ------------------------------------------------------

type WatchReason = { kind: 'overdue' | 'ending' | 'almost'; label: string };

/** Active campaigns that need an eye on them, worked out from GET /admin/campaigns?status=active. */
export function watchReasons(c: Campaign, now = Date.now()): WatchReason | null {
    const pct = c.raised.wei && c.goal.wei ? percentOf(c.raised.wei, c.goal.wei) : 0;
    if (c.proof_overdue) return { kind: 'overdue', label: 'Proof overdue' };
    if (c.deadline_at) {
        const days = Math.ceil((new Date(c.deadline_at).getTime() - now) / 86_400_000);
        if (days >= 0 && days <= 7 && pct < 100) return { kind: 'ending', label: days === 0 ? 'Ends today' : `Ends in ${days} day${days === 1 ? '' : 's'}` };
    }
    if (pct >= 80 && pct < 100) return { kind: 'almost', label: 'Almost funded' };
    return null;
}

const WATCH_ORDER = { overdue: 0, ending: 1, almost: 2 } as const;
const WATCH_TONE = { overdue: 'destructive', ending: 'warning', almost: 'success' } as const;
const WATCH_ICON = { overdue: ShieldAlert, ending: Clock, almost: TrendingUp } as const;

export function CampaignsToWatch({ limit = 4 }: { limit?: number }) {
    const active = useQuery({
        queryKey: ['admin', 'campaigns', { status: 'active', per_page: 50 }],
        queryFn: () => apiGetPage<Campaign>('admin/campaigns', { status: 'active', per_page: 50 }),
        refetchInterval: 60_000,
    });
    const rows = (active.data?.data ?? [])
        .map((c) => ({ c, reason: watchReasons(c) }))
        .filter((r): r is { c: Campaign; reason: WatchReason } => r.reason !== null)
        .sort((a, b) => WATCH_ORDER[a.reason.kind] - WATCH_ORDER[b.reason.kind] || (a.c.deadline_at ?? '').localeCompare(b.c.deadline_at ?? ''));

    return (
        <SectionCard
            title="Campaigns to watch"
            description="Active campaigns that are ending soon, almost funded or late with a proof."
            action={<ViewAll to="/admin/campaigns?status=active" label="Active campaigns" />}
        >
            {active.isPending ? (
                <RowsSkeleton rows={2} />
            ) : active.isError ? (
                <p className="text-sm text-destructive">Could not load campaigns.</p>
            ) : rows.length === 0 ? (
                <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">No active campaign needs watching right now.</p>
            ) : (
                <ul className="grid gap-3 sm:grid-cols-2">
                    {rows.slice(0, limit).map(({ c, reason }) => {
                        const Icon = WATCH_ICON[reason.kind];
                        const pct = c.raised.wei && c.goal.wei ? percentOf(c.raised.wei, c.goal.wei) : 0;
                        const rate = c.rate_myr_per_eth;
                        return (
                            <li key={c.id}>
                                <Link to={`/admin/campaigns/${c.id}`} className="grid gap-3 rounded-lg border p-4 transition-colors hover:border-link/40 hover:bg-accent/40">
                                    <div className="flex items-start justify-between gap-2">
                                        <p className="line-clamp-2 font-semibold">{c.title}</p>
                                        <Badge variant={WATCH_TONE[reason.kind]}>
                                            <Icon aria-hidden />
                                            {reason.label}
                                        </Badge>
                                    </div>
                                    {c.organization && <p className="-mt-2 truncate text-xs text-muted-foreground">{c.organization.name}</p>}
                                    <div className="grid gap-1.5">
                                        <div className="h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={`${pct}% raised`}>
                                            <div className="h-full rounded-full bg-gradient-to-r from-primary to-link" style={{ width: `${pct}%` }} />
                                        </div>
                                        <p className="flex justify-between text-xs text-muted-foreground tabular-nums">
                                            <span>
                                                {rate && c.raised.wei ? formatRm(c.raised.wei, rate) : 'RM —'} of {rate && c.goal.wei ? formatRm(c.goal.wei, rate) : 'RM —'}
                                            </span>
                                            <span className="font-semibold text-foreground">{pct}%</span>
                                        </p>
                                    </div>
                                </Link>
                            </li>
                        );
                    })}
                </ul>
            )}
        </SectionCard>
    );
}

// --- 3. Recent activity -----------------------------------------------------------

const ACTIVITY: Record<string, { text: string; icon: typeof Send; tone: string }> = {
    'organization.approved': { text: 'approved an organisation', icon: Building2, tone: 'text-success' },
    'organization.rejected': { text: 'rejected an organisation', icon: Building2, tone: 'text-destructive' },
    'organization.expired': { text: 'Organisation registration expired', icon: Clock, tone: 'text-warning' },
    'user.suspended': { text: 'suspended a user', icon: UserX, tone: 'text-destructive' },
    'user.unsuspended': { text: 'reinstated a user', icon: UserX, tone: 'text-success' },
    'campaign.approved': { text: 'approved a campaign', icon: Flag, tone: 'text-success' },
    'campaign.rejected': { text: 'rejected a campaign', icon: Flag, tone: 'text-destructive' },
    'campaign.under_review': { text: 'put a campaign under review', icon: ShieldAlert, tone: 'text-warning' },
    'campaign.restored': { text: 'restored a campaign', icon: RotateCcw, tone: 'text-success' },
    'campaign.cancelled': { text: 'cancelled a campaign', icon: Ban, tone: 'text-destructive' },
    'campaign.finalized': { text: 'settled an ended campaign', icon: CheckCircle2, tone: 'text-info' },
    'campaign.proof_overdue': { text: 'A campaign proof became overdue', icon: AlertTriangle, tone: 'text-warning' },
    'extension.approved': { text: 'approved a deadline extension', icon: Clock, tone: 'text-success' },
    'extension.rejected': { text: 'rejected a deadline extension', icon: Clock, tone: 'text-destructive' },
    'stage.released': { text: 'released funds for a stage', icon: Send, tone: 'text-link' },
    'stage.unfunded': { text: 'marked a stage unfunded', icon: RotateCcw, tone: 'text-info' },
    'proof.approved': { text: 'approved a proof', icon: FileCheck2, tone: 'text-success' },
    'proof.rejected': { text: 'rejected a proof', icon: FileCheck2, tone: 'text-destructive' },
    'contract.paused': { text: 'paused the contract', icon: PauseCircle, tone: 'text-destructive' },
    'contract.unpaused': { text: 'unpaused the contract', icon: PlayCircle, tone: 'text-success' },
};

function activityLink(log: AuditLog): string | null {
    const type = log.target_type?.split('\\').pop();
    const campaign = typeof log.metadata?.campaign === 'string' ? log.metadata.campaign : null;
    if (campaign) return `/admin/campaigns/${campaign}`;
    if (!log.target_id) return null;
    if (type === 'Campaign') return `/admin/campaigns/${log.target_id}`;
    if (type === 'Organization') return `/admin/organizations/${log.target_id}`;
    if (type === 'Proof') return `/admin/proofs/${log.target_id}`;
    return null;
}

export function RecentActivity({ limit = 6 }: { limit?: number }) {
    const logs = useAuditLogs({ page: 1 });
    const rows = logs.data?.data.slice(0, limit) ?? [];

    return (
        <SectionCard title="Recent activity" description="Latest entries in the audit log." action={<ViewAll to="/admin/audit-logs" />}>
            {logs.isPending ? (
                <RowsSkeleton rows={4} />
            ) : logs.isError ? (
                <p className="text-sm text-destructive">Could not load the audit log.</p>
            ) : rows.length === 0 ? (
                <p className="text-sm text-muted-foreground">No admin activity yet.</p>
            ) : (
                <ol className="relative grid gap-4 before:absolute before:top-2 before:bottom-2 before:left-[15px] before:w-px before:bg-border">
                    {rows.map((log) => {
                        const meta = ACTIVITY[log.action] ?? { text: log.action.replace('.', ' ').replace(/_/g, ' '), icon: CircleDot, tone: 'text-muted-foreground' };
                        const Icon = meta.icon;
                        const actor = log.actor?.name ?? 'System';
                        const sentence = log.actor ? `${actor} ${meta.text}` : meta.text;
                        const to = activityLink(log);
                        return (
                            <li key={log.id} className="relative flex gap-3">
                                <span className="z-10 grid size-8 shrink-0 place-items-center rounded-full border bg-background">
                                    <Icon className={cn('size-4', meta.tone)} aria-hidden />
                                </span>
                                <div className="grid min-w-0 gap-0.5">
                                    <p className="text-sm">
                                        {to ? (
                                            <Link to={to} className="hover:underline">
                                                {sentence}
                                            </Link>
                                        ) : (
                                            sentence
                                        )}
                                    </p>
                                    {log.reason && <p className="truncate text-xs text-muted-foreground">“{log.reason}”</p>}
                                    <p className="text-xs text-muted-foreground" title={log.created_at ?? undefined}>
                                        {timeFromNow(log.created_at)}
                                    </p>
                                </div>
                            </li>
                        );
                    })}
                </ol>
            )}
        </SectionCard>
    );
}

// --- 4. System health -------------------------------------------------------------

type Health = 'ok' | 'warn' | 'bad';
const DOT: Record<Health, string> = { ok: 'bg-success', warn: 'bg-warning', bad: 'bg-destructive' };

function HealthRow({ icon: Icon, label, status, detail }: { icon: typeof Send; label: string; status: Health; detail: string }) {
    return (
        <li className="flex items-start gap-3">
            <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
            <div className="grid min-w-0 flex-1 gap-0.5">
                <p className="flex items-center justify-between gap-2 text-sm font-semibold">
                    {label}
                    <span className={cn('size-2.5 shrink-0 rounded-full', DOT[status], status !== 'ok' && 'animate-pulse')} aria-hidden />
                </p>
                <p className="text-xs text-muted-foreground">{detail}</p>
            </div>
        </li>
    );
}

export function SystemHealth({ paused }: { paused: boolean }) {
    const rate = useEthMyrRate();
    const { wallet, isAdminAccount, onNetwork } = useAdminWallet({ allowWhilePaused: true });

    const rateStatus: Health = rate.isError ? 'bad' : rate.data?.is_stale ? 'warn' : 'ok';
    const rateDetail = rate.isPending
        ? 'Checking…'
        : rate.isError
          ? 'Unavailable. RM amounts for new donations cannot be worked out.'
          : `${rate.data.is_stale ? 'Stale, last' : 'Live, updated'} ${timeFromNow(rate.data.fetched_at)} (${rate.data.source})`;

    const walletStatus: Health = isAdminAccount && onNetwork ? 'ok' : 'warn';
    const walletDetail = !wallet.account
        ? 'MetaMask is not connected. Needed only to sign releases and approvals.'
        : !isAdminAccount
          ? 'Connected account is not the admin wallet.'
          : !onNetwork
            ? 'Admin wallet connected, but on the wrong network.'
            : 'Admin wallet connected on the right network.';

    return (
        <SectionCard title="System health" description="Checked every minute.">
            <ul className="grid gap-4">
                <HealthRow icon={HeartPulse} label="Escrow contract" status={paused ? 'bad' : 'ok'} detail={paused ? 'Paused. Donations, releases and refunds are stopped.' : 'Running. Donations, releases and refunds are open.'} />
                <HealthRow icon={TrendingUp} label="RM exchange rate" status={rateStatus} detail={rateDetail} />
                <HealthRow icon={Wallet} label="Admin wallet" status={walletStatus} detail={walletDetail} />
            </ul>
        </SectionCard>
    );
}

// --- Campaigns by status ------------------------------------------------------------

const STATUS_ORDER: CampaignStatus[] = ['pending_review', 'active', 'funded', 'under_review', 'refunding', 'completed', 'cancelled', 'rejected', 'draft'];
const STATUS_BAR: Record<CampaignStatus, string> = {
    pending_review: 'bg-warning',
    active: 'bg-link',
    funded: 'bg-success',
    under_review: 'bg-warning/60',
    refunding: 'bg-info',
    completed: 'bg-success/60',
    cancelled: 'bg-destructive',
    rejected: 'bg-destructive/60',
    draft: 'bg-muted-foreground/40',
};

export function CampaignsByStatus({ counts }: { counts: Record<string, number> }) {
    const shown = STATUS_ORDER.filter((s) => (counts[s] ?? 0) > 0);
    const total = shown.reduce((n, s) => n + (counts[s] ?? 0), 0);

    return (
        <SectionCard title="Campaigns by status" description={`${total} campaign${total === 1 ? '' : 's'} in total.`} action={<ViewAll to="/admin/campaigns" />}>
            {total === 0 ? (
                <p className="text-sm text-muted-foreground">No campaigns yet.</p>
            ) : (
                <div className="grid gap-4">
                    <div className="flex h-2.5 overflow-hidden rounded-full bg-muted" aria-hidden>
                        {shown.map((s) => (
                            <div key={s} className={cn('h-full', STATUS_BAR[s])} style={{ width: `${((counts[s] ?? 0) / total) * 100}%` }} />
                        ))}
                    </div>
                    <ul className="grid gap-1">
                        {shown.map((s) => (
                            <li key={s}>
                                <Link to={`/admin/campaigns?status=${s}`} className="flex items-center justify-between rounded-md px-2 py-1.5 hover:bg-muted">
                                    <StatusBadge kind="campaign" status={s} />
                                    <span className="font-semibold tabular-nums">{counts[s]}</span>
                                </Link>
                            </li>
                        ))}
                    </ul>
                </div>
            )}
        </SectionCard>
    );
}

// --- 6. Emergency stop (demoted) -----------------------------------------------------

/** Emergency stop (FR-FR-09): pause() stops donations, releases and refunds; unpause() resumes them. */
export function EmergencyStop({ paused }: { paused: boolean }) {
    const [open, setOpen] = useState(false);
    const refresh = useRefreshAdmin();
    const queryClient = useQueryClient();

    return (
        <Card className={cn('gap-3 py-4', paused ? 'border-warning/40' : 'border-destructive/25 bg-destructive-soft/20')}>
            <CardContent className="grid gap-3 px-5">
                <div className="flex items-start gap-3">
                    <ShieldAlert className={cn('mt-0.5 size-5 shrink-0', paused ? 'text-warning' : 'text-destructive')} aria-hidden />
                    <div className="grid gap-1">
                        <p className="font-semibold">Emergency stop</p>
                        <p className="text-xs text-muted-foreground">
                            {paused ? 'The contract is paused. Nobody can donate, release or claim refunds until you unpause it.' : 'Use only if something is wrong, such as a suspected attack. Stops every donation, release and refund.'}
                        </p>
                    </div>
                </div>
                <Button size="sm" variant={paused ? 'default' : 'outline'} className={cn('w-full', !paused && 'border-destructive/50 text-destructive hover:bg-destructive-soft')} onClick={() => setOpen(true)}>
                    {paused ? <PlayCircle aria-hidden /> : <PauseCircle aria-hidden />}
                    {paused ? 'Unpause contract' : 'Pause contract'}
                </Button>
            </CardContent>
            <ChainActionDialog
                open={open}
                allowWhilePaused={paused}
                onClose={(completed) => {
                    setOpen(false);
                    if (completed) {
                        refresh();
                        void queryClient.invalidateQueries({ queryKey: ['meta'] });
                    }
                }}
                title={paused ? 'Unpause the contract' : 'Pause the contract'}
                description={paused ? 'unpause() lets donations, releases and refunds continue.' : 'pause() stops every donation, release and refund at once. Donors see a banner on every page.'}
                prepare={async () => ({
                    call: paused ? { fn: 'unpause', args: [] } : { fn: 'pause', args: [] },
                    summary: [['Function', paused ? 'unpause()' : 'pause()']],
                    signLabel: paused ? 'Unpause in MetaMask' : 'Pause in MetaMask',
                    confirm: (hash) => confirmPause(!paused, hash),
                    successText: paused ? 'The contract is running again.' : 'The contract is paused.',
                })}
            />
        </Card>
    );
}
