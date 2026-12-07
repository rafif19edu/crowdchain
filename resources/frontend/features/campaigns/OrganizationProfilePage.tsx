import { BadgeCheck, MapPin, Users } from 'lucide-react';
import { useParams } from 'react-router';
import { ErrorState } from '@/components/common/ErrorState';
import { LoadingSkeleton } from '@/components/common/LoadingSkeleton';
import { PageHeader } from '@/components/common/PageHeader';
import { Card, CardContent } from '@/components/ui/card';
import { formatDate } from '@/lib/utils';
import { AUTHORITY_LABELS, INSTITUTION_LABELS } from '@/types/organization';
import { CampaignImage } from './CampaignImage';
import { CampaignCard } from './CampaignCard';
import { useCampaigns, usePublicOrganization } from './hooks';

/** /organizations/:id — public profile of a verified organisation (FR-CC-11). No IC, bank or contact data. */
export function OrganizationProfilePage() {
    const { id = '' } = useParams();
    const org = usePublicOrganization(id);
    // Q106: the organisation's campaigns (every listed status).
    const campaigns = useCampaigns({ organization: id, per_page: 12 });

    if (org.isPending) return <LoadingSkeleton variant="detail" className="mx-auto max-w-[1280px] p-6" />;
    if (org.isError) {
        return (
            <div className="mx-auto max-w-xl px-4 py-16">
                <ErrorState error={org.error} onRetry={() => void org.refetch()} title="This organisation could not be shown" />
            </div>
        );
    }
    const o = org.data;

    return (
        <div className="mx-auto w-full max-w-[1280px] space-y-6 px-4 py-8 sm:px-6">
            <PageHeader
                title={o.name}
                description={
                    <span className="flex items-center gap-1">
                        {o.verified ? (
                            <>
                                <BadgeCheck className="size-4 text-success" aria-hidden /> Verified by the CrowdChain admin
                            </>
                        ) : (
                            'Registration expired'
                        )}
                    </span>
                }
            />
            <Card>
                <CardContent>
                    <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-[200px_1fr]">
                        <dt className="text-muted-foreground">Institution</dt>
                        <dd className="font-medium">{INSTITUTION_LABELS[o.institution_category]}</dd>
                        <dt className="text-muted-foreground">Registered with</dt>
                        <dd className="font-medium">
                            {AUTHORITY_LABELS[o.registration_authority]}
                            {o.main_state ? ` (${o.main_state})` : ''}
                        </dd>
                        <dt className="text-muted-foreground">Registration no.</dt>
                        <dd className="font-medium">{o.registration_no}</dd>
                        <dt className="text-muted-foreground">Valid until</dt>
                        <dd className="font-medium">{formatDate(o.expiry_date)}</dd>
                        <dt className="text-muted-foreground">Location</dt>
                        <dd className="flex items-center gap-1 font-medium">
                            <MapPin className="size-4" aria-hidden /> {o.district}, {o.state}
                        </dd>
                        <dt className="text-muted-foreground">Beneficiaries</dt>
                        <dd className="flex items-center gap-1 font-medium">
                            <Users className="size-4" aria-hidden /> {o.beneficiaries_count.toLocaleString('en-MY')}
                        </dd>
                    </dl>
                </CardContent>
            </Card>
            <section aria-labelledby="org-campaigns-heading" className="grid gap-3">
                <h2 id="org-campaigns-heading" className="text-xl font-bold">
                    Campaigns
                </h2>
                {campaigns.data && campaigns.data.data.length > 0 ? (
                    <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                        {campaigns.data.data.map((c) => (
                            <CampaignCard key={c.id} campaign={c} />
                        ))}
                    </div>
                ) : (
                    campaigns.data && <p className="text-sm text-muted-foreground">No public campaigns yet.</p>
                )}
            </section>
            {o.premises_photos.length > 0 && (
                <section aria-labelledby="premises-heading" className="grid gap-3">
                    <h2 id="premises-heading" className="text-xl font-bold">
                        Premises
                    </h2>
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                        {o.premises_photos.map((p, i) => (
                            <div key={p.id} className="aspect-[4/3] overflow-hidden rounded-xl">
                                <CampaignImage image={p} title={`${o.name} premises photo ${i + 1}`} />
                            </div>
                        ))}
                    </div>
                </section>
            )}
        </div>
    );
}
