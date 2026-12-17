import { BadgePercent, Coins, Gauge, Layers, RotateCcw, Users } from 'lucide-react';
import { Stagger, StaggerItem } from '@/components/motion/Stagger';
import { SectionHeading } from './SectionHeading';

const FEATURES = [
    { icon: Layers, title: 'Project and weekly campaigns', text: 'Fund a one-off project in milestones, or regular weekly needs such as food and utilities.' },
    { icon: Gauge, title: 'Trust score', text: 'Each campaign shows a score built from registration, documents, proof on time and updates.' },
    { icon: RotateCcw, title: 'Refunds if a campaign stops', text: 'When a campaign is cancelled, the money still in escrow can be claimed back by its donors.' },
    { icon: Coins, title: 'Amounts in ringgit', text: 'Goals, donations and releases are shown in RM. MetaMask handles the crypto for you.' },
    { icon: Users, title: 'Built for welfare homes', text: 'Care centres and tahfiz schools get a simple wizard to register and plan their campaign.' },
    { icon: BadgePercent, title: 'No middleman holding funds', text: 'Releases go straight from the contract to the organisation’s wallet.' },
];

export function FeaturesSection() {
    return (
        <section aria-labelledby="features-heading" className="mx-auto max-w-[1280px] px-4 py-20 sm:px-6 lg:py-28">
            <SectionHeading id="features-heading" eyebrow="Platform features" title="Made for giving you can check" className="mx-auto text-center" />
            <Stagger className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3" gap={0.07}>
                {FEATURES.map(({ icon: Icon, title, text }) => (
                    <StaggerItem
                        key={title}
                        className="glass group grid content-start gap-3 rounded-2xl p-6 transition-[transform,border-color,box-shadow] duration-300 hover:-translate-y-1 hover:border-cc-glow/40 hover:shadow-raised motion-reduce:hover:translate-y-0"
                    >
                        <span className="flex size-11 items-center justify-center rounded-xl bg-accent text-cc-glow transition-colors group-hover:bg-cc-purple group-hover:text-white">
                            <Icon className="size-5" aria-hidden />
                        </span>
                        <h3 className="font-semibold">{title}</h3>
                        <p className="text-sm leading-relaxed text-muted-foreground">{text}</p>
                    </StaggerItem>
                ))}
            </Stagger>
        </section>
    );
}
