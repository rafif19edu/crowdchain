import { useQuery } from '@tanstack/react-query';
import { FileText, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router';
import { TxLink } from '@/components/common/TxLink';
import { Stagger, StaggerItem } from '@/components/motion/Stagger';
import { CampaignImage } from '@/features/campaigns/CampaignImage';
import { apiGet } from '@/lib/api/client';
import { formatMyr } from '@/lib/money';
import { formatDate } from '@/lib/utils';
import type { RecentProof } from '@/types/campaign';
import { SectionHeading } from './SectionHeading';

function useRecentProofs() {
    return useQuery({ queryKey: ['proofs', 'recent'], queryFn: () => apiGet<RecentProof[]>('proofs/recent', { limit: 6 }), staleTime: 60_000 });
}

/**
 * Landing: recent proofs of spending approved by the admin (GET /proofs/recent),
 * to show new visitors that donations are really used. Hidden when there is none:
 * nothing is made up.
 */
export function ProofShowcaseSection() {
    const proofs = useRecentProofs();
    if (!proofs.data || proofs.data.length === 0) return null;

    return (
        <section aria-labelledby="proofs-heading" className="relative">
            <div className="mx-auto max-w-[1280px] px-4 py-20 sm:px-6 lg:py-24">
                <SectionHeading
                    id="proofs-heading"
                    eyebrow="Proof of spending"
                    title={
                        <>
                            See where the money <span className="text-brand-gradient">actually went</span>
                        </>
                    }
                    lead="Organisations upload invoices and receipts after every release. The admin checks them and the proof's fingerprint is recorded on-chain."
                />
                <Stagger className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                    {proofs.data.map((p) => (
                        <StaggerItem key={p.id} className="h-full">
                            <Link
                                to={`/campaigns/${p.campaign.id}/${p.campaign.slug}`}
                                className="glass group grid h-full overflow-hidden rounded-2xl transition-[transform,border-color] duration-300 hover:-translate-y-1 hover:border-cc-glow/40 motion-reduce:hover:translate-y-0"
                            >
                                <div className="relative aspect-[16/9] overflow-hidden bg-white/5">
                                    {p.thumbnail ? (
                                        <CampaignImage image={p.thumbnail} title={`Proof for ${p.stage.title}`} />
                                    ) : (
                                        <span className="flex h-full items-center justify-center text-muted-foreground">
                                            <FileText className="size-10" aria-hidden />
                                        </span>
                                    )}
                                    <span className="absolute top-3 left-3 inline-flex items-center gap-1 rounded-full bg-success/90 px-2.5 py-1 text-xs font-semibold text-white">
                                        <ShieldCheck className="size-3.5" aria-hidden /> Proof approved
                                    </span>
                                </div>
                                <div className="grid gap-2 p-5">
                                    <p className="font-display text-xl font-bold tracking-[-0.02em] text-white">RM {formatMyr(p.amount_spent_myr)} spent</p>
                                    <p className="text-sm text-white/90">
                                        on <span className="font-semibold">{p.stage.title}</span>
                                    </p>
                                    <p className="text-sm text-muted-foreground">
                                        {p.campaign.title} · {p.organization.name}
                                    </p>
                                    <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                                        <span>Approved {formatDate(p.reviewed_at)}</span>
                                        {p.record_tx_hash && (
                                            <span className="inline-flex items-center gap-1 text-success">
                                                On-chain <TxLink hash={p.record_tx_hash} />
                                            </span>
                                        )}
                                    </div>
                                </div>
                            </Link>
                        </StaggerItem>
                    ))}
                </Stagger>
            </div>
        </section>
    );
}
