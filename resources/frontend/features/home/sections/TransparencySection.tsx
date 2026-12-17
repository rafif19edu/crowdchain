import { Activity, Fingerprint, Landmark, ReceiptText } from 'lucide-react';
import { Link } from 'react-router';
import { MoneyDisplay } from '@/components/common/MoneyDisplay';
import { TxLink } from '@/components/common/TxLink';
import { Reveal } from '@/components/motion/Reveal';
import { Stagger, StaggerItem } from '@/components/motion/Stagger';
import { useMetaOptions } from '@/features/meta/hooks';
import { networkName } from '@/lib/web3/network';
import type { ChainActivity } from '../hooks';
import { timeAgo } from './FloatingTxCard';
import { SectionHeading } from './SectionHeading';

const POINTS = [
    { icon: Landmark, title: 'One public escrow contract', text: 'Every donation sits in the same smart contract until a stage is released. Its balance is open to anyone.' },
    { icon: Fingerprint, title: 'Proof fingerprints on-chain', text: 'Invoices and payment slips stay on CrowdChain, and their SHA-256 fingerprint is written to the blockchain, so nobody can swap them later.' },
    { icon: ReceiptText, title: 'Every release has a receipt', text: 'Each release and refund is a blockchain transaction you can look up by its hash.' },
];

/** On-chain transparency: the contract address and the latest real transactions. */
export function TransparencySection({ activity }: { activity: ChainActivity[] }) {
    const { data: meta } = useMetaOptions();
    const contract = meta?.chain.contract_address;

    return (
        <section aria-labelledby="transparency-heading" className="relative overflow-hidden">
            <div className="pointer-events-none absolute top-1/2 left-1/2 size-[720px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-cc-violet/40 blur-[160px]" aria-hidden />
            <div className="relative mx-auto grid max-w-[1280px] gap-12 px-4 py-20 sm:px-6 lg:grid-cols-2 lg:py-28">
                <div className="grid content-start gap-8">
                    <SectionHeading
                        id="transparency-heading"
                        eyebrow="Blockchain transparency"
                        title="Every ringgit leaves a trail"
                        lead="You do not have to take our word for it. The money, the releases and the proof are all recorded where anyone can check them."
                    />
                    <Stagger as="ul" className="grid gap-5">
                        {POINTS.map(({ icon: Icon, title, text }) => (
                            <StaggerItem as="li" key={title} className="flex gap-4">
                                <span className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-cc-glow/25 bg-cc-glow/10 text-cc-glow">
                                    <Icon className="size-5" aria-hidden />
                                </span>
                                <span className="grid gap-1">
                                    <span className="font-semibold">{title}</span>
                                    <span className="text-sm text-muted-foreground">{text}</span>
                                </span>
                            </StaggerItem>
                        ))}
                    </Stagger>
                </div>

                <Reveal className="glass grid content-start gap-5 self-start rounded-3xl p-6 sm:p-8" delay={0.1}>
                    {contract && meta && (
                        <div className="grid gap-1 rounded-2xl border border-white/10 bg-cc-deep/60 p-4">
                            <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Escrow contract · {networkName(meta.chain.chain_id)}</p>
                            <TxLink hash={contract} kind="address" className="text-base text-white" />
                        </div>
                    )}
                    <div className="grid gap-3">
                        <h3 className="flex items-center gap-2 font-semibold">
                            <Activity className="size-4 text-cc-glow" aria-hidden />
                            Latest donations on-chain
                        </h3>
                        {activity.length === 0 ? (
                            <p className="rounded-xl border border-dashed border-white/15 p-4 text-sm text-muted-foreground">
                                No donations recorded yet. The first one will appear here as soon as it is confirmed.
                            </p>
                        ) : (
                            <ul className="grid divide-y divide-white/10">
                                {activity.map((a) => (
                                    <li key={a.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3">
                                        <span className="grid min-w-0">
                                            <span className="truncate text-sm font-medium">{a.campaignTitle}</span>
                                            <span className="text-xs text-muted-foreground">
                                                {a.donor_name} · {timeAgo(a.confirmed_at)}
                                            </span>
                                        </span>
                                        <span className="grid justify-items-end">
                                            <MoneyDisplay wei={a.amount.wei ?? '0'} myr={a.amount.myr_approx} className="text-sm" />
                                            <TxLink hash={a.tx_hash} className="text-xs text-cc-glow" />
                                        </span>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>
                    <p className="text-xs text-muted-foreground">
                        New to wallets?{' '}
                        <Link to="/guide/metamask" className="font-semibold text-cc-glow hover:underline">
                            Read the MetaMask guide
                        </Link>
                    </p>
                </Reveal>
            </div>
        </section>
    );
}
