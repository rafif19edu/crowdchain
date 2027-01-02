import { ArrowRight, BadgeCheck, CheckCircle2, Coins, HandCoins, HandHeart, Heart, Receipt, RotateCcw, Sparkles, Target, Wallet } from 'lucide-react';
import type * as React from 'react';
import { Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useCampaigns } from '@/features/campaigns/hooks';
import { CampaignImage } from '@/features/campaigns/CampaignImage';
import { FundingProgress } from '@/features/campaigns/FundingProgress';
import { describeNotification } from '@/features/notifications/describe';
import { useNotifications } from '@/features/notifications/hooks';
import { apiGet } from '@/lib/api/client';
import { formatMyr } from '@/lib/money';
import { cn, formatDate, shortHash } from '@/lib/utils';
import type { User } from '@/types/user';
import type { Campaign, Donation } from '@/types/campaign';

/** Proposed GET /my/donations/summary (read only). */
export interface DonorSummary {
    total_myr: string;
    donations_count: number;
    campaigns_count: number;
    completed_count: number;
    released_myr: string;
    campaigns: Array<Campaign & { my_total_myr: string }>;
    recent: Donation[];
}

const rm = (v: string) => `RM ${formatMyr(v)}`;

function timeAgo(iso: string, now = new Date()): string {
    const mins = Math.max(1, Math.round((now.getTime() - new Date(iso).getTime()) / 60_000));
    if (mins < 60) return `${mins} min ago`;
    const h = Math.round(mins / 60);
    if (h < 24) return `${h} h ago`;
    const d = Math.round(h / 24);
    return d < 30 ? `${d} day${d === 1 ? '' : 's'} ago` : formatDate(iso);
}

export function DonorOverview({ user, setup }: { user: User; setup: React.ReactNode }) {
    const summary = useQuery({ queryKey: ['my', 'donations', 'summary'], queryFn: () => apiGet<DonorSummary>('my/donations/summary') });
    const notes = useNotifications(1);
    const suggested = useCampaigns({ status: 'active', sort: 'ending_soon', per_page: 6 });

    const s = summary.data;
    const first = user.name.split(' ')[0];
    const hasDonated = !!s && s.donations_count > 0;
    const refund = notes.data?.items.find((n) => n.data.type === 'refund_available' && !n.read_at);
    const supportedIds = new Set(s?.campaigns.map((c) => c.id));
    const picks = (suggested.data?.data ?? []).filter((c) => !supportedIds.has(c.id)).slice(0, 3);

    return (
        <div className="space-y-6">
            {/* Header */}
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                <div className="min-w-0">
                    <h1 className="text-[28px] leading-9 font-extrabold tracking-tight sm:text-[32px] sm:leading-10">Hello, {first}</h1>
                    <p className="mt-1 text-muted-foreground">
                        {!s ? 'Donor account' : hasDonated ? `Thank you for backing ${s.campaigns_count} campaign${s.campaigns_count === 1 ? '' : 's'}. Here is where your money went.` : 'Make your first donation and follow every ringgit on the blockchain.'}
                    </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    {user.wallet_address && (
                        <Link to="/dashboard/profile" className="inline-flex h-10 items-center gap-2 rounded-full border px-3 text-sm font-medium text-muted-foreground hover:text-foreground">
                            <Wallet className="size-4" aria-hidden />
                            <code className="font-mono">{shortHash(user.wallet_address)}</code>
                            <BadgeCheck className="size-4 text-success" aria-label="Linked" />
                        </Link>
                    )}
                    <Button asChild className="donate-glow">
                        <Link to="/campaigns">
                            <HandHeart aria-hidden />
                            Donate now
                        </Link>
                    </Button>
                </div>
            </div>

            {setup}

            {refund && (
                <div className="flex flex-wrap items-center gap-3 rounded-xl border border-amber-400/40 bg-amber-400/10 p-4">
                    <RotateCcw className="size-5 shrink-0 text-amber-400" aria-hidden />
                    <div className="min-w-0 flex-1">
                        <p className="font-semibold">You have a refund to claim</p>
                        <p className="text-sm text-muted-foreground">{describeNotification(refund, 'donor').body}</p>
                    </div>
                    <Button asChild size="sm" variant="soft">
                        <Link to="/dashboard/donations">
                            Claim refund <ArrowRight aria-hidden />
                        </Link>
                    </Button>
                </div>
            )}

            {summary.isPending ? (
                <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                    {[0, 1, 2, 3].map((i) => (
                        <Skeleton key={i} className="h-28 rounded-xl" />
                    ))}
                </div>
            ) : hasDonated && s ? (
                <>
                    {/* Impact stats */}
                    <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                        <Stat icon={Coins} label="Total donated" value={rm(s.total_myr)} highlight />
                        <Stat icon={Receipt} label="Donations" value={String(s.donations_count)} />
                        <Stat icon={Heart} label="Campaigns backed" value={String(s.campaigns_count)} />
                        <Stat icon={Target} label="Released from your campaigns" value={rm(s.released_myr)} hint={`${s.completed_count} campaign${s.completed_count === 1 ? '' : 's'} completed`} />
                    </div>

                    <div className="grid gap-6 lg:grid-cols-3">
                        {/* Backed campaigns */}
                        <Card className="min-w-0 lg:col-span-2">
                            <CardHeader className="flex flex-row items-center justify-between gap-2">
                                <CardTitle role="heading" aria-level={2}>Campaigns you back</CardTitle>
                                <Link to="/dashboard/donations" className="text-sm font-semibold text-link hover:underline">
                                    See all
                                </Link>
                            </CardHeader>
                            <CardContent className="grid gap-3">
                                {s.campaigns.slice(0, 3).map((c) => (
                                    <Link key={c.id} to={`/campaigns/${c.id}`} className="flex gap-3 rounded-xl border p-3 sm:gap-4 transition-colors hover:bg-accent/40">
                                        <div className="size-14 shrink-0 overflow-hidden rounded-lg sm:size-20">
                                            <CampaignImage image={c.cover_image} title={c.title} className="text-xl" />
                                        </div>
                                        <div className="min-w-0 flex-1 space-y-2">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <p className="min-w-0 font-semibold">{c.title}</p>
                                                <StatusBadge kind="campaign" status={c.status} />
                                            </div>
                                            <FundingProgress campaign={c} size="sm" />
                                            <p className="text-xs text-muted-foreground">
                                                You gave <b className="text-foreground">{rm(c.my_total_myr)}</b>
                                                {c.stages && (
                                                    <>
                                                        {' · '}
                                                        {c.stages.filter((st) => st.released_at).length} of {c.stages.length} milestones released
                                                    </>
                                                )}
                                            </p>
                                        </div>
                                    </Link>
                                ))}
                            </CardContent>
                        </Card>

                        {/* Activity */}
                        <Card className="min-w-0">
                            <CardHeader className="flex flex-row items-center justify-between gap-2">
                                <CardTitle role="heading" aria-level={2}>Latest updates</CardTitle>
                                <Link to="/notifications" className="text-sm font-semibold text-link hover:underline">
                                    All
                                </Link>
                            </CardHeader>
                            <CardContent>
                                {(notes.data?.items ?? []).length === 0 && (
                                    <p className="text-sm text-muted-foreground">No updates yet. You will see here when a campaign you back releases a milestone or finishes.</p>
                                )}
                                <ol className="relative space-y-4 border-l border-border pl-5 empty:hidden">
                                    {(notes.data?.items ?? []).slice(0, 5).map((n) => {
                                        const d = describeNotification(n, 'donor');
                                        return (
                                            <li key={n.id} className="relative">
                                                <span className={cn('absolute top-1.5 -left-[25px] size-2.5 rounded-full ring-4 ring-card', n.read_at ? 'bg-muted-foreground' : 'bg-cc-magenta')} />
                                                {d.to ? (
                                                    <Link to={d.to} className="font-semibold hover:underline">
                                                        {d.title}
                                                    </Link>
                                                ) : (
                                                    <p className="font-semibold">{d.title}</p>
                                                )}
                                                <p className="line-clamp-2 text-sm text-muted-foreground">{d.body}</p>
                                                <p className="mt-0.5 text-xs text-muted-foreground">{timeAgo(n.created_at)}</p>
                                            </li>
                                        );
                                    })}
                                </ol>
                            </CardContent>
                        </Card>
                    </div>

                    {/* Recent donations */}
                    <Card>
                        <CardHeader className="flex flex-row items-center justify-between gap-2">
                            <CardTitle role="heading" aria-level={2}>Recent donations</CardTitle>
                            <Link to="/dashboard/donations" className="text-sm font-semibold text-link hover:underline">
                                My donations
                            </Link>
                        </CardHeader>
                        <CardContent className="divide-y">
                            {s.recent.slice(0, 4).map((d) => (
                                <div key={d.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3 first:pt-0 last:pb-0">
                                    <span className="flex size-9 items-center justify-center rounded-full bg-accent text-accent-foreground">
                                        <HandCoins className="size-4" aria-hidden />
                                    </span>
                                    <div className="min-w-[60%] flex-1">
                                        <p className="line-clamp-2 font-semibold sm:line-clamp-1">{d.campaign?.title}</p>
                                        <p className="text-xs text-muted-foreground">
                                            {formatDate(d.confirmed_at)} · tx <code className="font-mono">{shortHash(d.tx_hash)}</code>
                                        </p>
                                    </div>
                                    <span className="font-semibold tabular-nums">{d.amount.myr_approx ? rm(d.amount.myr_approx) : 'RM —'}</span>
                                    <Link to={`/dashboard/donations/${d.id}/receipt`} className="text-sm font-semibold text-link hover:underline">
                                        Receipt
                                    </Link>
                                </div>
                            ))}
                        </CardContent>
                    </Card>
                </>
            ) : (
                <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed px-6 py-10 text-center">
                    <span className="flex size-14 items-center justify-center rounded-full bg-accent text-accent-foreground">
                        <Sparkles className="size-7" aria-hidden />
                    </span>
                    <p className="text-lg font-bold">Your impact starts here</p>
                    <p className="max-w-md text-sm text-muted-foreground">
                        Every donation is recorded on the blockchain, and you will see each milestone as the organisation spends it. Start with as little as RM 5.
                    </p>
                </div>
            )}

            {/* Suggestions */}
            {picks.length > 0 && (
                <section className="space-y-3">
                    <div className="flex items-end justify-between gap-2">
                        <div>
                            <h2 className="text-lg font-bold">{hasDonated ? 'Campaigns you may like' : 'Pick your first campaign'}</h2>
                            <p className="text-sm text-muted-foreground">Verified organisations, ending soon.</p>
                        </div>
                        <Link to="/campaigns" className="text-sm font-semibold text-link hover:underline">
                            Browse all
                        </Link>
                    </div>
                    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                        {picks.map((c) => (
                                <Link key={c.id} to={`/campaigns/${c.id}`} className="group overflow-hidden rounded-xl border bg-card transition-colors hover:border-primary/60">
                                    <div className="relative aspect-[16/9] overflow-hidden">
                                        <CampaignImage image={c.cover_image} title={c.title} />
                                    </div>
                                    <div className="space-y-3 p-4">
                                        <p className="line-clamp-2 font-semibold group-hover:underline">{c.title}</p>
                                        <FundingProgress campaign={c} size="sm" />
                                    </div>
                                </Link>
                        ))}
                    </div>
                </section>
            )}

            {!hasDonated && s && (
                <p className="flex items-center gap-2 text-sm text-muted-foreground">
                    <CheckCircle2 className="size-4 text-success" aria-hidden />
                    Your account is ready to donate.
                </p>
            )}
        </div>
    );
}

function Stat({ icon: Icon, label, value, hint, highlight }: { icon: typeof Coins; label: string; value: string; hint?: string; highlight?: boolean }) {
    return (
        <div className={cn('rounded-xl border bg-card p-4', highlight && 'border-primary/50 bg-gradient-to-br from-primary/25 to-card')}>
            <div className="flex items-center justify-between gap-2">
                <p className="text-sm text-muted-foreground">{label}</p>
                <Icon className={cn('size-4', highlight ? 'text-cc-glow' : 'text-muted-foreground')} aria-hidden />
            </div>
            <p className="mt-2 font-display text-xl font-bold tabular-nums sm:text-2xl">{value}</p>
            {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
        </div>
    );
}
