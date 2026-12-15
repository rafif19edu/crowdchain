import { BadgeCheck } from 'lucide-react';
import { Link } from 'react-router';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { CATEGORY_LABELS, type Campaign } from '@/types/campaign';
import { CampaignImage } from './CampaignImage';
import { FundingProgress } from './FundingProgress';

const RISK_TONE = { low: 'success', medium: 'warning', high: 'destructive' } as const;

export function campaignPath(c: Pick<Campaign, 'id' | 'slug'>): string {
    return `/campaigns/${c.id}/${c.slug}`;
}

/** Card for lists and the home page (S01, S02). */
/** `animateProgress` fills the bar when it scrolls into view (landing page; needs a Motion LazyMotion parent). */
export function CampaignCard({ campaign, className, animateProgress = false }: { campaign: Campaign; className?: string; animateProgress?: boolean }) {
    return (
        <article className={cn('group relative flex flex-col overflow-hidden rounded-xl border bg-card transition-shadow hover:shadow-raised', className)}>
            <div className="relative aspect-[16/9] overflow-hidden">
                <CampaignImage image={campaign.cover_image} title={campaign.title} />
                <div className="absolute top-3 left-3 flex flex-wrap gap-2">
                    <Badge variant="neutral" className="bg-background/90">
                        {campaign.type === 'weekly' ? 'Weekly' : 'Project'}
                    </Badge>
                    {campaign.status !== 'active' && <StatusBadge kind="campaign" status={campaign.status} className="bg-background/90" />}
                </div>
            </div>
            <div className="flex flex-1 flex-col gap-3 p-4">
                <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{CATEGORY_LABELS[campaign.category]}</p>
                <h3 className="text-lg leading-snug font-semibold">
                    <Link to={campaignPath(campaign)} className="after:absolute after:inset-0 focus-visible:outline-none group-focus-within:underline hover:underline">
                        {campaign.title}
                    </Link>
                </h3>
                {campaign.organization && (
                    <p className="flex items-center gap-1 text-sm text-muted-foreground">
                        {campaign.organization.verified && <BadgeCheck className="size-4 text-success" aria-label="Verified organisation" />}
                        {campaign.organization.name}
                    </p>
                )}
                <div className="mt-auto grid gap-3">
                    <FundingProgress campaign={campaign} size="sm" animated={animateProgress} />
                    {campaign.trust && (
                        <Badge variant={RISK_TONE[campaign.trust.risk_level]} className="w-fit">
                            Trust {campaign.trust.score} · {campaign.trust.risk_level === 'low' ? 'Low' : campaign.trust.risk_level === 'medium' ? 'Medium' : 'High'} risk
                        </Badge>
                    )}
                </div>
            </div>
        </article>
    );
}
