import { ArrowLeft, BadgeCheck, CalendarDays, MapPin, Users } from 'lucide-react';
import { domAnimation, LazyMotion, MotionConfig } from 'motion/react';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { ErrorState } from '@/components/common/ErrorState';
import { LoadingSkeleton } from '@/components/common/LoadingSkeleton';
import { StatusBadge } from '@/components/common/StatusBadge';
import { TrustScoreBadge } from '@/components/common/TrustScoreBadge';
import { TxLink } from '@/components/common/TxLink';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { DonatePanel } from '@/features/donations/DonatePanel';
import { ImpactMeter } from '@/features/donations/ImpactMeter';
import { ProofsTab, UpdatesTab } from '@/features/progress/PublicProgress';
import { formatDate } from '@/lib/utils';
import { AUTHORITY_SHORT, INSTITUTION_LABELS } from '@/types/organization';
import { CATEGORY_LABELS, type Campaign } from '@/types/campaign';
import { CampaignImage } from './CampaignImage';
import { campaignPath } from './CampaignCard';
import { DonationFeed } from './DonationFeed';
import { ActiveStageCard } from './ActiveStageCard';
import { FundingHeroCard } from './FundingHeroCard';
import { scrollToDonate } from './stageFunding';
import { useCampaign } from './hooks';
import { StageList } from './StageList';
import { Timeline } from './Timeline';

function OrganizationBox({ campaign }: { campaign: Campaign }) {
    const org = campaign.organization;
    if (!org) return null;
    return (
        <Card className="gap-3 py-5">
            <CardHeader>
                <CardTitle className="flex items-center gap-2">
                    {org.verified && <BadgeCheck className="size-5 text-success" aria-hidden />}
                    <Link to={`/organizations/${org.id}`} className="hover:underline">
                        {org.name}
                    </Link>
                </CardTitle>
            </CardHeader>
            <CardContent className="grid gap-2 text-sm text-muted-foreground">
                <p>
                    {INSTITUTION_LABELS[org.institution_category]} · registered with {AUTHORITY_SHORT[org.registration_authority]}
                    {org.main_state ? ` (${org.main_state})` : ''}, no. {org.registration_no}
                </p>
                <p className="flex items-center gap-1">
                    <MapPin className="size-4" aria-hidden /> {org.district}, {org.state}
                </p>
                <p className="flex items-center gap-1">
                    <Users className="size-4" aria-hidden /> {org.beneficiaries_count.toLocaleString('en-MY')} beneficiaries
                </p>
                <p>{org.verified ? `Verified · registration valid until ${formatDate(org.expiry_date)}` : 'Registration expired — not accepting new campaigns'}</p>
            </CardContent>
        </Card>
    );
}

/** S03 Campaign detail (FR-CC-11): big funding card, details, then the S04 donate section at the very end. */
export function CampaignDetailPage() {
    const { id = '', slug } = useParams();
    const navigate = useNavigate();
    const campaign = useCampaign(id);
    const [tab, setTab] = useState('about');
    const [myr, setMyr] = useState('50');

    // Keep the address readable: /campaigns/:id/:slug.
    useEffect(() => {
        if (campaign.data && slug !== campaign.data.slug) void navigate(campaignPath(campaign.data), { replace: true });
    }, [campaign.data, slug, navigate]);

    if (campaign.isPending) return <LoadingSkeleton variant="detail" className="mx-auto max-w-[1280px] p-6" />;
    if (campaign.isError) {
        return (
            <div className="mx-auto max-w-xl px-4 py-16">
                <ErrorState error={campaign.error} onRetry={() => void campaign.refetch()} title="This campaign could not be shown" />
            </div>
        );
    }

    const c = campaign.data;
    const stages = c.stages ?? [];
    const accepting = c.status === 'active';

    return (
        <MotionConfig reducedMotion="user">
        <LazyMotion features={domAnimation} strict>
        <div className="mx-auto w-full max-w-[1280px] px-4 py-6 pb-28 sm:px-6 lg:pb-10">
            <Button asChild variant="ghost" size="sm" className="-ml-2 mb-4">
                <Link to="/campaigns">
                    <ArrowLeft aria-hidden />
                    All campaigns
                </Link>
            </Button>

            <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_380px]">
                <div className="grid min-w-0 grid-cols-1 content-start gap-6">
                    <div className="aspect-[16/9] overflow-hidden rounded-xl">
                        <CampaignImage image={c.cover_image} title={c.title} />
                    </div>
                    <div className="grid gap-3">
                        <div className="flex flex-wrap gap-2">
                            <StatusBadge kind="campaign" status={c.status} />
                            <Badge variant="neutral">{c.type === 'weekly' ? 'Weekly needs' : 'Project'}</Badge>
                            <Badge variant="neutral">{CATEGORY_LABELS[c.category]}</Badge>
                            {c.proof_overdue && <Badge variant="destructive">Proof overdue</Badge>}
                        </div>
                        <h1 className="text-[28px] leading-9 font-extrabold tracking-tight sm:text-[34px] sm:leading-[42px]">{c.title}</h1>
                        {c.organization && <p className="text-muted-foreground">by {c.organization.name}</p>}
                    </div>

                    {c.status === 'cancelled' && (
                        <Alert variant="destructive">
                            <AlertDescription>
                                <p>This campaign was cancelled by the admin{c.cancel_label ? ` (${c.cancel_label})` : ''}. Donors can claim back what was not released.</p>
                            </AlertDescription>
                        </Alert>
                    )}

                    <FundingHeroCard campaign={c} className="lg:hidden" />

                    <Tabs value={tab} onValueChange={setTab}>
                        <TabsList>
                            <TabsTrigger value="about">About</TabsTrigger>
                            <TabsTrigger value="stages">{c.type === 'weekly' ? 'Weeks' : 'Milestones'}</TabsTrigger>
                            <TabsTrigger value="proofs">Proofs</TabsTrigger>
                            <TabsTrigger value="updates">Updates</TabsTrigger>
                            <TabsTrigger value="timeline">Timeline</TabsTrigger>
                            <TabsTrigger value="donations">Donations</TabsTrigger>
                        </TabsList>
                        <TabsContent value="about" className="grid gap-6">
                            <ActiveStageCard campaign={c} onSeeAll={() => setTab('stages')} />
                            <div className="grid gap-3 leading-relaxed whitespace-pre-line">{c.description}</div>
                            {c.type === 'weekly' && c.items && c.items.length > 0 && (
                                <section className="grid gap-2">
                                    <h2 className="text-lg font-semibold">Each week buys</h2>
                                    <ul className="grid gap-1 text-sm">
                                        {c.items.map((item) => (
                                            <li key={item.name} className="flex justify-between gap-4 border-b py-2">
                                                <span>
                                                    {item.name} · {item.quantity} {item.unit}
                                                </span>
                                                <span className="text-muted-foreground">≈ RM {item.est_price_myr}</span>
                                            </li>
                                        ))}
                                    </ul>
                                </section>
                            )}
                            {c.gallery && c.gallery.length > 0 && (
                                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                                    {c.gallery.map((img) => (
                                        <div key={img.id} className="aspect-square overflow-hidden rounded-lg">
                                            <CampaignImage image={img} title={`${c.title} photo`} />
                                        </div>
                                    ))}
                                </div>
                            )}
                            <section className="grid gap-2 rounded-xl border bg-muted/50 p-4 text-sm">
                                <h2 className="font-semibold">On the blockchain</h2>
                                <p className="flex flex-wrap items-center gap-2 text-muted-foreground">
                                    Campaign #{c.onchain_id ?? '—'} created {formatDate(c.approved_at)} {c.create_tx_hash && <TxLink hash={c.create_tx_hash} />}
                                </p>
                                {c.docs_hash && (
                                    <p className="break-all text-muted-foreground">
                                        Documents fingerprint (SHA-256): <code className="font-mono text-xs">{c.docs_hash}</code>
                                    </p>
                                )}
                                {c.deadline_at && (
                                    <p className="flex items-center gap-1 text-muted-foreground">
                                        <CalendarDays className="size-4" aria-hidden /> {c.type === 'weekly' ? 'Last release' : 'Deadline'} {formatDate(c.deadline_at)}
                                    </p>
                                )}
                            </section>
                        </TabsContent>
                        <TabsContent value="stages">
                            <StageList campaign={c} stages={stages} />
                        </TabsContent>
                        <TabsContent value="proofs">
                            <ProofsTab campaign={c} />
                        </TabsContent>
                        <TabsContent value="updates">
                            <UpdatesTab campaign={c} />
                        </TabsContent>
                        <TabsContent value="timeline">
                            <Timeline campaignId={c.id} />
                        </TabsContent>
                        <TabsContent value="donations">
                            <DonationFeed campaignId={c.id} />
                        </TabsContent>
                    </Tabs>
                </div>

                <aside className="grid content-start gap-6 lg:sticky lg:top-24 lg:self-start">
                    <FundingHeroCard campaign={c} className="hidden lg:flex" />
                    <Card>
                        <CardHeader>
                            <CardTitle>Trust Score</CardTitle>
                        </CardHeader>
                        <CardContent>
                            <TrustScoreBadge trust={c.trust} showBreakdown />
                        </CardContent>
                    </Card>
                    <OrganizationBox campaign={c} />
                </aside>
            </div>

            {/* Donate at the very end, after the visitor has read the details. */}
            <section id="donate" aria-labelledby="donate-heading" className="mt-12 scroll-mt-24 grid gap-4">
                <h2 id="donate-heading" className="text-2xl font-bold sm:text-[28px]">
                    Ready to help? <span className="text-brand-gradient">Donate now</span>
                </h2>
                <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_420px]">
                    <ImpactMeter campaign={c} myr={myr} />
                    <Card className="shadow-raised">
                        <CardHeader>
                            <CardTitle>Donate to {c.title}</CardTitle>
                        </CardHeader>
                        <CardContent>
                            <DonatePanel campaign={c} myr={myr} onMyrChange={setMyr} />
                        </CardContent>
                    </Card>
                </div>
            </section>

            <div className="fixed inset-x-0 bottom-0 z-30 border-t bg-background/95 p-3 backdrop-blur lg:hidden">
                <Button size="lg" className="donate-glow w-full" onClick={scrollToDonate} disabled={!accepting}>
                    {accepting ? 'Donate now' : 'Not accepting donations'}
                </Button>
            </div>
        </div>
        </LazyMotion>
        </MotionConfig>
    );
}
