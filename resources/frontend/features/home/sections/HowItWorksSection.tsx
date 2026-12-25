import { FileCheck2, HandCoins, ShieldCheck, Wallet } from 'lucide-react';
import { Stagger, StaggerItem } from '@/components/motion/Stagger';
import { SectionHeading } from './SectionHeading';

const STEPS = [
    { icon: ShieldCheck, title: 'Verified organisations', text: 'Only care centres and tahfiz schools registered with JKM or a state Islamic religious council can raise funds. The admin checks every certificate.' },
    { icon: Wallet, title: 'Donate with MetaMask', text: 'Pick a campaign and donate in ringgit. MetaMask signs the transaction, and the confirmation is recorded on Ethereum.' },
    { icon: HandCoins, title: 'Donations held in escrow', text: 'Your donation goes to a smart contract, not to a person. Anyone can check the balance on the blockchain.' },
    { icon: FileCheck2, title: 'Released stage by stage', text: 'Each milestone or week is released only after the proof of spending for the previous one is approved and its fingerprint recorded on-chain.' },
];

export function HowItWorksSection() {
    return (
        <section aria-labelledby="how-heading" className="mx-auto max-w-[1280px] px-4 py-20 sm:px-6 lg:py-28">
            <SectionHeading id="how-heading" eyebrow="How it works" title="How CrowdChain keeps donations accountable" />
            <Stagger as="ol" className="relative mt-12 grid gap-6 md:grid-cols-2 lg:grid-cols-4">
                {/* Connecting line on wide screens */}
                <div className="pointer-events-none absolute top-[34px] right-[12%] left-[12%] hidden h-px bg-gradient-to-r from-cc-purple/0 via-cc-glow/50 to-cc-purple/0 lg:block" aria-hidden />
                {STEPS.map(({ icon: Icon, title, text }, i) => (
                    <StaggerItem as="li" key={title} className="glass relative grid content-start gap-4 rounded-2xl p-6 transition-colors hover:border-cc-glow/40">
                        <div className="flex items-center justify-between">
                            <span className="flex size-12 items-center justify-center rounded-xl bg-gradient-to-br from-cc-purple to-cc-violet text-white shadow-[0_8px_24px_rgba(128,0,160,0.45)]">
                                <Icon className="size-5" aria-hidden />
                            </span>
                            <span className="font-display text-3xl font-bold text-foreground/10" aria-hidden>
                                0{i + 1}
                            </span>
                        </div>
                        <h3 className="text-lg font-semibold">
                            <span className="sr-only">{i + 1}. </span>
                            {title}
                        </h3>
                        <p className="text-sm leading-relaxed text-muted-foreground">{text}</p>
                    </StaggerItem>
                ))}
            </Stagger>
        </section>
    );
}
