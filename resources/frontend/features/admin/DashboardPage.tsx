import { AlertTriangle, ArrowRight, Coins, ListChecks, PauseCircle, Send, Wallet } from 'lucide-react';
import { Link } from 'react-router';
import { ErrorState } from '@/components/common/ErrorState';
import { LoadingSkeleton } from '@/components/common/LoadingSkeleton';
import { PageHeader } from '@/components/common/PageHeader';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { formatMyr } from '@/lib/money';
import { AttentionList, CampaignsByStatus, CampaignsToWatch, EmergencyStop, RecentActivity, StatCard, SystemHealth, timeFromNow } from './DashboardWidgets';
import { useDashboard } from './hooks';

/** "2700.5" → "RM 2,700.50". */
function rm(value: string): string {
    return `RM ${formatMyr(value)}`;
}

function isoDaysAgo(days: number): string {
    const d = new Date(Date.now() - days * 86_400_000);
    return d.toISOString().slice(0, 10);
}

/**
 * /admin — the admin's home. Work first (queue, campaigns to watch), then
 * context (health, activity, status mix). Every number comes from an existing
 * admin API; nothing is estimated in the browser.
 */
export function DashboardPage() {
    const stats = useDashboard();
    if (stats.isPending) return <LoadingSkeleton variant="cards" count={4} />;
    if (stats.isError) return <ErrorState error={stats.error} onRetry={() => void stats.refetch()} />;
    const s = stats.data;
    const today = new Date().toLocaleDateString('en-MY', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

    return (
        <div className="space-y-6">
            <PageHeader
                title="Dashboard"
                description={
                    <>
                        {today} · updated {timeFromNow(new Date(stats.dataUpdatedAt).toISOString())}
                    </>
                }
                actions={
                    <Button asChild>
                        <Link to="/admin/pending">
                            Open work queue ({s.pending.total})
                            <ArrowRight aria-hidden />
                        </Link>
                    </Button>
                }
            />
            {s.contract_paused && (
                <Alert variant="warning">
                    <PauseCircle aria-hidden />
                    <AlertDescription>
                        <p>The escrow contract is paused. Donations, releases and refunds are stopped.</p>
                    </AlertDescription>
                </Alert>
            )}
            {s.pending.urgent > 0 && (
                <Alert variant="destructive">
                    <AlertTriangle aria-hidden />
                    <AlertDescription>
                        <p>
                            {s.pending.urgent} urgent item{s.pending.urgent === 1 ? '' : 's'} (overdue proofs, ended campaigns or weekly releases due).{' '}
                            <Link to="/admin/pending" className="font-semibold text-link hover:underline">
                                Open the queue
                            </Link>
                        </p>
                    </AlertDescription>
                </Alert>
            )}

            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <StatCard
                    icon={ListChecks}
                    label="Pending actions"
                    value={String(s.pending.total)}
                    hint={s.pending.urgent > 0 ? <span className="font-semibold text-destructive">{s.pending.urgent} urgent</span> : 'Nothing urgent'}
                    to="/admin/pending"
                    tone={s.pending.urgent > 0 ? 'alert' : 'default'}
                />
                <StatCard icon={Coins} label="Held in escrow" value={rm(s.held_in_contract_myr)} hint="Donations not yet released or refunded" to="/admin/campaigns?status=active" />
                <StatCard icon={Wallet} label="Released this week" value={rm(s.released_this_week_myr)} hint="Paid out in the last 7 days" to={`/admin/audit-logs?action=stage.released&from=${isoDaysAgo(7)}`} />
                <StatCard icon={Send} label="Released in total" value={rm(s.released_total_myr)} hint="All stage releases since launch" to="/admin/audit-logs?action=stage.released" />
            </div>

            <div className="grid gap-6 lg:grid-cols-3">
                <div className="grid content-start gap-6 lg:col-span-2">
                    <AttentionList />
                    <CampaignsToWatch />
                    <RecentActivity />
                </div>
                <div className="grid content-start gap-6">
                    <SystemHealth paused={s.contract_paused} />
                    <CampaignsByStatus counts={s.campaigns} />
                    <EmergencyStop paused={s.contract_paused} />
                </div>
            </div>
        </div>
    );
}
