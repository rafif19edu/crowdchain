import { FileCheck2, Megaphone } from 'lucide-react';
import { useState } from 'react';
import { EmptyState } from '@/components/common/EmptyState';
import { ErrorState } from '@/components/common/ErrorState';
import { LoadingSkeleton } from '@/components/common/LoadingSkeleton';
import { Pagination } from '@/components/common/Pagination';
import { CampaignImage } from '@/features/campaigns/CampaignImage';
import { stageNumber } from '@/features/campaigns/StageList';
import { formatDateTime } from '@/lib/utils';
import type { Campaign } from '@/types/campaign';
import { usePublicProofs, usePublicUpdates } from './hooks';
import { ProofCard } from './ProofCard';

export function stageLabel(campaign: Pick<Campaign, 'type'>, stage: { sequence: number; title: string }): string {
    return campaign.type === 'weekly' ? `Week ${stageNumber(stage.sequence)}` : stage.title;
}

/** Campaign detail tab: approved proofs of spending (FR-PP-07). */
export function ProofsTab({ campaign }: { campaign: Campaign }) {
    const proofs = usePublicProofs(campaign.id);
    if (proofs.isPending) return <LoadingSkeleton variant="table" count={2} />;
    if (proofs.isError) return <ErrorState error={proofs.error} onRetry={() => void proofs.refetch()} />;
    if (proofs.data.length === 0) {
        return <EmptyState icon={FileCheck2} title="No proof of spending yet" description="Each released stage gets a proof within 30 days. It appears here once the admin approves it." />;
    }
    return (
        <div className="grid grid-cols-1 gap-4">
            {proofs.data.map((p) => (
                <ProofCard key={p.id} proof={p} label={stageLabel(campaign, p.stage)} />
            ))}
        </div>
    );
}

/** Campaign detail tab: progress updates (plain text, rendered as text — NFR-SEC-12). */
export function UpdatesTab({ campaign }: { campaign: Campaign }) {
    const [page, setPage] = useState(1);
    const updates = usePublicUpdates(campaign.id, page);
    if (updates.isPending) return <LoadingSkeleton variant="table" count={2} />;
    if (updates.isError) return <ErrorState error={updates.error} onRetry={() => void updates.refetch()} />;
    if (updates.data.data.length === 0) return <EmptyState icon={Megaphone} title="No updates yet" />;
    return (
        <div className="grid gap-4">
            {updates.data.data.map((u) => (
                <article key={u.id} className="grid gap-3 rounded-xl border bg-background p-4">
                    <p className="text-xs text-muted-foreground">
                        {formatDateTime(u.posted_at)}
                        {u.stage && ` · ${stageLabel(campaign, u.stage)}`}
                    </p>
                    <p className="whitespace-pre-line">{u.body}</p>
                    {u.images.length > 0 && (
                        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                            {u.images.map((img, i) => (
                                <div key={img.id} className="aspect-[4/3] overflow-hidden rounded-lg">
                                    <CampaignImage image={img} title={`Update photo ${i + 1}`} />
                                </div>
                            ))}
                        </div>
                    )}
                </article>
            ))}
            <Pagination meta={updates.data.meta} onPageChange={setPage} />
        </div>
    );
}
