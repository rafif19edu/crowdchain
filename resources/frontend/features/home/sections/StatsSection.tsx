import { Building2, HandCoins, Megaphone, ShieldCheck } from 'lucide-react';
import { AnimatedNumber } from '@/components/motion/AnimatedNumber';
import { Stagger, StaggerItem } from '@/components/motion/Stagger';
import { Skeleton } from '@/components/ui/skeleton';
import { usePlatformStats } from '../hooks';

const ringgit = (n: number) => `RM ${Math.round(n).toLocaleString('en-MY')}`;

/** Platform totals from the public campaign list. Hidden when they cannot be worked out in full. */
export function StatsSection() {
    const stats = usePlatformStats();

    if (stats.isError || stats.data === null) return null;

    const tiles = stats.data
        ? [
              { icon: HandCoins, value: Number(stats.data.raisedSen) / 100, format: ringgit, label: 'Donated through CrowdChain', note: 'Held in escrow until proof is approved' },
              { icon: ShieldCheck, value: Number(stats.data.releasedSen) / 100, format: ringgit, label: 'Released to organisations', note: 'Only after proof of spending' },
              { icon: Megaphone, value: stats.data.active, label: 'Active campaigns', note: `${stats.data.campaigns} approved in total` },
              { icon: Building2, value: stats.data.organisations, label: 'Organisations raising funds', note: 'Each one checked by the admin' },
          ]
        : null;

    return (
        <section aria-labelledby="stats-heading" className="relative border-y border-white/10 bg-white/[0.02]">
            <h2 id="stats-heading" className="sr-only">
                CrowdChain in numbers
            </h2>
            <div className="mx-auto max-w-[1280px] px-4 py-10 sm:px-6">
                {!tiles ? (
                    <div role="status" className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
                        <span className="sr-only">Loading…</span>
                        {[0, 1, 2, 3].map((i) => (
                            <Skeleton key={i} className="h-24" />
                        ))}
                    </div>
                ) : (
                    <Stagger as="ul" className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
                        {tiles.map(({ icon: Icon, value, format, label, note }) => (
                            <StaggerItem as="li" key={label} className="flex items-start gap-4">
                                <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-accent text-cc-glow">
                                    <Icon className="size-5" aria-hidden />
                                </span>
                                <span className="grid gap-0.5">
                                    <AnimatedNumber value={value} format={format} className="font-display text-2xl font-bold tracking-[-0.02em] sm:text-[28px]" />
                                    <span className="text-sm font-semibold text-white">{label}</span>
                                    <span className="text-xs text-muted-foreground">{note}</span>
                                </span>
                            </StaggerItem>
                        ))}
                    </Stagger>
                )}
            </div>
        </section>
    );
}
