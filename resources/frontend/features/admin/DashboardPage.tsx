import { AlertTriangle, ArrowRight, Coins, ListChecks, PauseCircle, Send } from 'lucide-react';
import { Link } from 'react-router';
import { ErrorState } from '@/components/common/ErrorState';
import { LoadingSkeleton } from '@/components/common/LoadingSkeleton';
import { PageHeader } from '@/components/common/PageHeader';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ethToWei, formatEth } from '@/lib/money';
import type { CampaignStatus } from '@/types/api';
import { useDashboard } from './hooks';

const ORDER: CampaignStatus[] = ['pending_review', 'active', 'funded', 'under_review', 'refunding', 'completed', 'cancelled', 'rejected', 'draft'];

/** "0.004629629629629629" → "0.0046 ETH" (exact value in the tooltip). */
function eth(value: string): string {
    try {
        return `${formatEth(ethToWei(value))} ETH`;
    } catch {
        return `${value} ETH`;
    }
}

function Stat({ icon: Icon, label, value, hint, exact }: { icon: typeof Coins; label: string; value: string; hint?: string; exact?: string }) {
    return (
        <Card className="gap-2 py-5">
            <CardContent className="grid gap-1">
                <p className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Icon className="size-4" aria-hidden /> {label}
                </p>
                <p className="font-display text-2xl font-extrabold break-words tabular-nums" title={exact}>
                    {value}
                </p>
                {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
            </CardContent>
        </Card>
    );
}

/** /admin — numbers from the API, no charts (Q121). */
export function DashboardPage() {
    const stats = useDashboard();
    if (stats.isPending) return <LoadingSkeleton variant="cards" count={4} />;
    if (stats.isError) return <ErrorState error={stats.error} onRetry={() => void stats.refetch()} />;
    const s = stats.data;

    return (
        <div className="space-y-6">
            <PageHeader
                title="Dashboard"
                actions={
                    <Button asChild>
                        <Link to="/admin/pending">
                            Pending actions ({s.pending.total})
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
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <Stat icon={ListChecks} label="Pending actions" value={String(s.pending.total)} hint={`${s.pending.urgent} urgent`} />
                <Stat icon={Coins} label="Held in the contract" value={eth(s.held_in_contract_eth)} exact={`${s.held_in_contract_eth} ETH`} hint="Donations not yet released or refunded" />
                <Stat icon={Send} label="Released in total" value={eth(s.released_total_eth)} exact={`${s.released_total_eth} ETH`} />
                <Stat icon={Send} label="Released this week" value={eth(s.released_this_week_eth)} exact={`${s.released_this_week_eth} ETH`} />
            </div>
            {s.pending.urgent > 0 && (
                <Alert variant="destructive">
                    <AlertTriangle aria-hidden />
                    <AlertDescription>
                        <p>
                            {s.pending.urgent} urgent item{s.pending.urgent === 1 ? '' : 's'} (overdue proofs, ended campaigns or weekly releases due).{' '}
                            <Link to="/admin/pending" className="font-semibold text-primary hover:underline">
                                Open the queue
                            </Link>
                        </p>
                    </AlertDescription>
                </Alert>
            )}
            <Card>
                <CardHeader>
                    <CardTitle>Campaigns by status</CardTitle>
                </CardHeader>
                <CardContent>
                    <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                        {ORDER.filter((st) => (s.campaigns[st] ?? 0) > 0).map((st) => (
                            <li key={st}>
                                <Link to={`/admin/campaigns?status=${st}`} className="flex items-center justify-between rounded-lg border px-3 py-2 hover:bg-muted">
                                    <StatusBadge kind="campaign" status={st} />
                                    <span className="font-semibold tabular-nums">{s.campaigns[st]}</span>
                                </Link>
                            </li>
                        ))}
                    </ul>
                </CardContent>
            </Card>
        </div>
    );
}
