import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router';
import { EmptyState } from '@/components/common/EmptyState';
import { ErrorState } from '@/components/common/ErrorState';
import { LoadingSkeleton } from '@/components/common/LoadingSkeleton';
import { Stagger, StaggerItem } from '@/components/motion/Stagger';
import { Button } from '@/components/ui/button';
import { CampaignCard } from '@/features/campaigns/CampaignCard';
import type { useCampaigns } from '@/features/campaigns/hooks';
import { SectionHeading } from './SectionHeading';

/** The three most-funded active campaigns, from the API (no made-up campaigns). */
export function FeaturedCampaignsSection({ featured }: { featured: ReturnType<typeof useCampaigns> }) {
    return (
        <section aria-labelledby="featured-heading" className="relative">
            <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/10 to-transparent" aria-hidden />
            <div className="mx-auto max-w-[1280px] px-4 py-20 sm:px-6 lg:py-28">
                <div className="flex flex-wrap items-end justify-between gap-4">
                    <SectionHeading id="featured-heading" eyebrow="Featured campaigns" title="Campaigns that need you now" />
                    <Button asChild variant="link" className="px-0 text-cc-glow">
                        <Link to="/campaigns">
                            See all campaigns
                            <ArrowRight aria-hidden />
                        </Link>
                    </Button>
                </div>
                <div className="mt-10">
                    {featured.isPending ? (
                        <LoadingSkeleton variant="cards" count={3} />
                    ) : featured.isError ? (
                        <ErrorState error={featured.error} onRetry={() => void featured.refetch()} />
                    ) : featured.data.data.length === 0 ? (
                        <EmptyState title="No active campaigns right now" description="Check back soon, or register your organisation to start one." />
                    ) : (
                        <Stagger className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                            {featured.data.data.map((c) => (
                                <StaggerItem key={c.id} className="h-full">
                                    <CampaignCard campaign={c} animateProgress className="glass h-full transition-[transform,box-shadow,border-color] duration-300 hover:-translate-y-1 hover:border-cc-glow/40 motion-reduce:hover:translate-y-0" />
                                </StaggerItem>
                            ))}
                        </Stagger>
                    )}
                </div>
            </div>
        </section>
    );
}
