import { domAnimation, LazyMotion, MotionConfig } from 'motion/react';
import { useCampaigns } from '@/features/campaigns/hooks';
import { useRecentChainActivity } from './hooks';
import { AuthoritiesSection } from './sections/AuthoritiesSection';
import { CtaSection } from './sections/CtaSection';
import { FeaturedCampaignsSection } from './sections/FeaturedCampaignsSection';
import { FeaturesSection } from './sections/FeaturesSection';
import { HeroSection } from './sections/HeroSection';
import { HowItWorksSection } from './sections/HowItWorksSection';
import { ProofShowcaseSection } from './sections/ProofShowcaseSection';
import { StatsSection } from './sections/StatsSection';
import { TransparencySection } from './sections/TransparencySection';

/**
 * S01 Home (FR-CC-10), dark brand landing page. Everything shown comes from the
 * public API: featured campaigns, totals and on-chain activity. There are no made-up numbers.
 * Motion follows the visitor's reduced-motion setting.
 */
export function HomePage() {
    const featured = useCampaigns({ sort: 'most_funded', status: 'active', per_page: 3 });
    const activity = useRecentChainActivity(featured.data?.data);

    return (
        <MotionConfig reducedMotion="user">
            <LazyMotion features={domAnimation} strict>
                <HeroSection activity={activity} />
                <AuthoritiesSection />
                <StatsSection />
                <HowItWorksSection />
                <FeaturedCampaignsSection featured={featured} />
                <ProofShowcaseSection />
                <TransparencySection activity={activity} />
                <FeaturesSection />
                <CtaSection />
            </LazyMotion>
        </MotionConfig>
    );
}
