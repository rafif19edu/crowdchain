import { ArrowRight, BadgeCheck, FileCheck2, Lock } from 'lucide-react';
import { m } from 'motion/react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import { useMetaOptions } from '@/features/meta/hooks';
import { networkDescription } from '@/lib/web3/network';
import type { ChainActivity } from '../hooks';
import { HeroChainVisual } from './HeroChainVisual';

const EASE = [0.22, 1, 0.36, 1] as const;
const rise = (delay: number) => ({ initial: { opacity: 0, y: 20 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.7, delay, ease: EASE } });

const PROOF_POINTS = [
    { icon: BadgeCheck, label: 'Verified organisations' },
    { icon: Lock, label: 'Smart-contract escrow' },
    { icon: FileCheck2, label: 'Proof before release' },
];

export function HeroSection({ activity }: { activity: ChainActivity[] }) {
    const { data: meta } = useMetaOptions();

    return (
        <section className="relative overflow-hidden" aria-labelledby="hero-heading">
            {/* Background: brand glows over a faint grid */}
            <div className="pointer-events-none absolute inset-0" aria-hidden>
                <div className="absolute -top-40 -left-40 size-[620px] rounded-full bg-cc-purple/30 blur-[140px]" />
                <div className="absolute top-20 -right-40 size-[520px] rounded-full bg-cc-magenta/20 blur-[140px]" />
                <div className="absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.04)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.04)_1px,transparent_1px)] [mask-image:radial-gradient(ellipse_at_center,black_30%,transparent_75%)] bg-[size:56px_56px]" />
            </div>

            <div className="relative mx-auto grid max-w-[1280px] items-center gap-12 px-4 pt-14 pb-20 sm:px-6 lg:grid-cols-[1.05fr_1fr] lg:pt-20 lg:pb-28">
                <div className="grid max-w-2xl gap-6">
                    <m.p {...rise(0)} className="flex w-fit items-center gap-2 rounded-full border border-cc-glow/30 bg-cc-glow/10 px-3 py-1 text-sm font-medium text-cc-glow">
                        <span className="relative flex size-2">
                            <span className="absolute inline-flex size-full animate-ping rounded-full bg-cc-glow opacity-60 motion-reduce:hidden" />
                            <span className="relative inline-flex size-2 rounded-full bg-cc-glow" />
                        </span>
                        Blockchain-based trusted crowdfunding
                    </m.p>
                    <m.h1 {...rise(0.08)} id="hero-heading" className="text-[40px] leading-[1.05] font-bold sm:text-[60px] lg:text-[68px]">
                        Fund what you <span className="text-brand-gradient">trust.</span>
                    </m.h1>
                    <m.p {...rise(0.16)} className="max-w-xl text-lg text-muted-foreground sm:text-xl">
                        Give to welfare homes and know where every ringgit goes. CrowdChain holds donations in a smart contract and releases them only when the
                        organisation shows proof of spending.
                    </m.p>
                    <m.div {...rise(0.24)} className="flex flex-wrap gap-3">
                        <Button asChild size="lg" className="shadow-[0_10px_30px_rgba(192,38,211,0.35)]">
                            <Link to="/campaigns">
                                Browse campaigns
                                <ArrowRight aria-hidden />
                            </Link>
                        </Button>
                        <Button asChild size="lg" variant="outline" className="border-white/20 bg-white/5 hover:bg-white/10">
                            <Link to="/register">Raise funds for your organisation</Link>
                        </Button>
                    </m.div>
                    <m.ul {...rise(0.32)} className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-white/80">
                        {PROOF_POINTS.map(({ icon: Icon, label }) => (
                            <li key={label} className="flex items-center gap-2">
                                <Icon className="size-4 text-cc-glow" aria-hidden />
                                {label}
                            </li>
                        ))}
                    </m.ul>
                    <m.p {...rise(0.4)} className="text-sm text-white/50">
                        Runs on {networkDescription(meta?.chain.chain_id)}. No real money is involved.
                    </m.p>
                </div>

                <HeroChainVisual activity={activity} />
            </div>
        </section>
    );
}
