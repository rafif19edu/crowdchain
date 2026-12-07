import { ArrowRight, FileCheck2, HandCoins, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router';
import { EmptyState } from '@/components/common/EmptyState';
import { ErrorState } from '@/components/common/ErrorState';
import { LoadingSkeleton } from '@/components/common/LoadingSkeleton';
import { Button } from '@/components/ui/button';
import { CampaignCard } from './CampaignCard';
import { useCampaigns } from './hooks';

const STEPS = [
    { icon: ShieldCheck, title: 'Verified organisations', text: 'Only care centres and tahfiz schools registered with JKM or a state Islamic religious council can raise funds. The admin checks every certificate.' },
    { icon: HandCoins, title: 'Donations held in escrow', text: 'Your test ETH goes to a smart contract on Ethereum, not to a person. Anyone can check the balance on the blockchain.' },
    { icon: FileCheck2, title: 'Released stage by stage', text: 'Each milestone or week is released only after the proof of spending for the previous one is approved and its fingerprint recorded on-chain.' },
];

/** S01 Home (FR-CC-10). Featured campaigns come from the API; there are no made-up numbers. */
export function HomePage() {
    const featured = useCampaigns({ sort: 'most_funded', status: 'active', per_page: 3 });

    return (
        <>
            <section className="bg-brand-night text-white">
                <div className="mx-auto grid max-w-[1280px] gap-8 px-4 py-16 sm:px-6 lg:py-24">
                    <div className="grid max-w-3xl gap-5">
                        <p className="w-fit rounded-full border border-white/20 px-3 py-1 text-sm text-white/80">Blockchain-based trusted crowdfunding</p>
                        <h1 className="text-[40px] leading-[1.1] font-extrabold tracking-tight sm:text-[56px]">Give to welfare homes and know where every ringgit goes.</h1>
                        <p className="text-lg text-white/80">
                            CrowdChain holds donations in a smart contract and releases them only when the organisation shows proof of spending.
                        </p>
                        <div className="flex flex-wrap gap-3">
                            <Button asChild size="lg" className="bg-white text-brand-night hover:bg-white/90">
                                <Link to="/campaigns">
                                    Browse campaigns
                                    <ArrowRight aria-hidden />
                                </Link>
                            </Button>
                            <Button asChild size="lg" variant="outline" className="border-white/30 bg-transparent text-white hover:bg-white/10">
                                <Link to="/register">Raise funds for your organisation</Link>
                            </Button>
                        </div>
                        <p className="text-sm text-white/60">Runs on the Ethereum Sepolia test network. No real money is involved.</p>
                    </div>
                </div>
            </section>

            <section aria-labelledby="how-heading" className="mx-auto max-w-[1280px] px-4 py-14 sm:px-6">
                <h2 id="how-heading" className="text-2xl font-bold sm:text-[26px]">
                    How CrowdChain keeps donations accountable
                </h2>
                <ol className="mt-8 grid gap-6 md:grid-cols-3">
                    {STEPS.map(({ icon: Icon, title, text }, i) => (
                        <li key={title} className="grid content-start gap-3 rounded-xl border p-6">
                            <span className="flex size-11 items-center justify-center rounded-xl bg-accent text-primary">
                                <Icon className="size-5" aria-hidden />
                            </span>
                            <h3 className="font-semibold">
                                <span className="text-muted-foreground">{i + 1}. </span>
                                {title}
                            </h3>
                            <p className="text-sm text-muted-foreground">{text}</p>
                        </li>
                    ))}
                </ol>
            </section>

            <section aria-labelledby="featured-heading" className="bg-muted">
                <div className="mx-auto max-w-[1280px] px-4 py-14 sm:px-6">
                    <div className="flex flex-wrap items-end justify-between gap-4">
                        <h2 id="featured-heading" className="text-2xl font-bold sm:text-[26px]">
                            Campaigns that need you now
                        </h2>
                        <Button asChild variant="link" className="px-0">
                            <Link to="/campaigns">See all campaigns</Link>
                        </Button>
                    </div>
                    <div className="mt-8">
                        {featured.isPending ? (
                            <LoadingSkeleton variant="cards" count={3} />
                        ) : featured.isError ? (
                            <ErrorState error={featured.error} onRetry={() => void featured.refetch()} />
                        ) : featured.data.data.length === 0 ? (
                            <EmptyState title="No active campaigns right now" description="Check back soon, or register your organisation to start one." />
                        ) : (
                            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                                {featured.data.data.map((c) => (
                                    <CampaignCard key={c.id} campaign={c} />
                                ))}
                            </div>
                        )}
                    </div>
                </div>
            </section>
        </>
    );
}
