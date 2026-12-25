import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router';
import { homePathFor } from '@/app/guards';
import { LogoMark } from '@/components/brand/LogoMark';
import { Reveal } from '@/components/motion/Reveal';
import { Button } from '@/components/ui/button';
import { useMe } from '@/features/auth/hooks';

export function CtaSection() {
    const { data: user } = useMe();

    return (
        <section aria-labelledby="cta-heading" className="mx-auto max-w-[1280px] px-4 pb-24 sm:px-6">
            <Reveal className="theme-dark relative overflow-hidden rounded-3xl border border-border bg-gradient-to-br from-cc-purple via-cc-violet to-cc-deep px-6 py-14 sm:px-12 lg:py-20">
                <div className="pointer-events-none absolute -top-24 -right-24 size-80 rounded-full bg-cc-magenta/40 blur-[100px]" aria-hidden />
                <LogoMark className="pointer-events-none absolute -right-10 -bottom-16 w-72 opacity-20 sm:w-96" />
                <div className="relative grid max-w-2xl gap-5">
                    <h2 id="cta-heading" className="text-[30px] leading-tight font-bold sm:text-[44px]">
                        Ready to give with proof?
                    </h2>
                    <p className="text-lg text-white/80">Choose a verified campaign, donate in ringgit, and follow every release on the blockchain.</p>
                    <div className="flex flex-wrap gap-3">
                        <Button asChild size="lg" className="bg-white text-cc-deep hover:bg-white/90">
                            <Link to="/campaigns">
                                Browse campaigns
                                <ArrowRight aria-hidden />
                            </Link>
                        </Button>
                        {user ? (
                            <Button asChild size="lg" variant="outline" className="border-white/30 bg-transparent hover:bg-track">
                                <Link to={homePathFor(user.role)}>Go to my dashboard</Link>
                            </Button>
                        ) : (
                            <Button asChild size="lg" variant="outline" className="border-white/30 bg-transparent hover:bg-track">
                                <Link to="/register">Register your organisation</Link>
                            </Button>
                        )}
                    </div>
                </div>
            </Reveal>
        </section>
    );
}
