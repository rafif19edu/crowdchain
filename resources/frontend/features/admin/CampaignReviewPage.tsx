import { ArrowLeft, X } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { toast } from 'sonner';
import { ReasonDialog } from '@/components/common/ActionDialogs';
import { ErrorState } from '@/components/common/ErrorState';
import { LoadingSkeleton } from '@/components/common/LoadingSkeleton';
import { PageHeader } from '@/components/common/PageHeader';
import { StatusBadge } from '@/components/common/StatusBadge';
import { TxLink } from '@/components/common/TxLink';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { campaignPath } from '@/features/campaigns/CampaignCard';
import { CampaignImage } from '@/features/campaigns/CampaignImage';
import { StageList } from '@/features/campaigns/StageList';
import { DocumentList } from '@/features/organization/OrganizationDetails';
import { formatDateTime } from '@/lib/utils';
import { CATEGORY_LABELS } from '@/types/campaign';
import { AUTHORITY_SHORT, INSTITUTION_LABELS } from '@/types/organization';
import { CampaignOperations } from './CampaignOperations';
import { CreateOnChain } from './CreateOnChain';
import { useAdminCampaign, useRejectCampaign } from './hooks';

/** /admin/campaigns/:id — review, reject with a reason, or approve & create on-chain (FR-CC-03, FR-CC-04). */
export function CampaignReviewPage() {
    const { id = '' } = useParams();
    const campaign = useAdminCampaign(id);
    const reject = useRejectCampaign(id);
    const [rejecting, setRejecting] = useState(false);

    if (campaign.isPending) return <LoadingSkeleton variant="detail" />;
    if (campaign.isError) return <ErrorState error={campaign.error} onRetry={() => void campaign.refetch()} />;
    const c = campaign.data;
    const pending = c.status === 'pending_review';
    const org = c.organization;

    return (
        <div className="space-y-6">
            <Button asChild variant="ghost" size="sm" className="-ml-2 w-fit">
                <Link to="/admin/campaigns">
                    <ArrowLeft aria-hidden />
                    All campaigns
                </Link>
            </Button>
            <PageHeader
                title={c.title}
                description={
                    <span className="flex flex-wrap items-center gap-2">
                        <StatusBadge kind="campaign" status={c.status} />
                        {c.submitted_at && `Submitted ${formatDateTime(c.submitted_at)}`}
                    </span>
                }
                actions={
                    pending ? (
                        <Button variant="outline" className="text-destructive" onClick={() => setRejecting(true)}>
                            <X aria-hidden />
                            Reject
                        </Button>
                    ) : (
                        c.onchain_id !== null && (
                            <Button asChild variant="outline">
                                <Link to={campaignPath(c)}>Public page</Link>
                            </Button>
                        )
                    )
                }
            />
            {c.status === 'rejected' && c.rejection_reason && (
                <Alert variant="destructive">
                    <AlertDescription>
                        <p>Rejected: {c.rejection_reason}</p>
                    </AlertDescription>
                </Alert>
            )}

            <div className="grid gap-6 xl:grid-cols-[1fr_380px]">
                <div className="grid min-w-0 grid-cols-1 content-start gap-6">
                    <CampaignOperations campaign={c} />
                    <Card>
                        <CardContent className="grid gap-4">
                            <div className="aspect-[16/9] max-w-xl overflow-hidden rounded-xl">
                                <CampaignImage image={c.cover_image} title={c.title} />
                            </div>
                            <p className="text-sm text-muted-foreground">
                                {c.type === 'weekly' ? 'Weekly needs' : 'Project'} · {CATEGORY_LABELS[c.category]}
                                {c.type === 'project' && c.duration_days ? ` · ${c.duration_days} days of fundraising` : ''}
                            </p>
                            <div className="leading-relaxed whitespace-pre-line">{c.description}</div>
                        </CardContent>
                    </Card>
                    <Card>
                        <CardHeader>
                            <CardTitle>{c.type === 'weekly' ? `Weekly plan: RM ${c.weekly?.amount_myr} × ${c.weekly?.weeks} weeks` : `Goal RM ${c.goal.myr_approx}`}</CardTitle>
                        </CardHeader>
                        <CardContent className="grid gap-4">
                            {/* Live campaigns show their stages with release actions above. */}
                            {!['active', 'funded', 'under_review'].includes(c.status) && <StageList campaign={c} stages={c.stages ?? []} />}
                            {c.type === 'weekly' && c.items && (
                                <ul className="grid gap-1 text-sm">
                                    {c.items.map((i) => (
                                        <li key={i.name} className="flex justify-between border-b py-1">
                                            <span>
                                                {i.name} · {i.quantity} {i.unit}
                                            </span>
                                            <span>RM {i.est_price_myr}</span>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </CardContent>
                    </Card>
                    <Card>
                        <CardHeader>
                            <CardTitle>Supporting documents</CardTitle>
                        </CardHeader>
                        <CardContent>
                            <DocumentList documents={c.supporting_documents ?? []} />
                        </CardContent>
                    </Card>
                </div>

                <aside className="grid content-start gap-6">
                    {pending && (
                        <Card>
                            <CardHeader>
                                <CardTitle>Approve</CardTitle>
                            </CardHeader>
                            <CardContent className="grid gap-3 text-sm">
                                <ul className="grid list-disc gap-1 pl-5 text-muted-foreground">
                                    <li>The plan is realistic for the organisation.</li>
                                    <li>Supporting documents back the amounts.</li>
                                    <li>The cover image fits the campaign.</li>
                                </ul>
                                <CreateOnChain campaign={c} />
                            </CardContent>
                        </Card>
                    )}
                    {c.create_tx_hash && (
                        <Card>
                            <CardContent className="grid gap-1 text-sm">
                                <p className="font-semibold">Created on-chain as #{c.onchain_id}</p>
                                <TxLink hash={c.create_tx_hash} />
                            </CardContent>
                        </Card>
                    )}
                    {org && (
                        <Card>
                            <CardHeader>
                                <CardTitle>
                                    <Link to={`/admin/organizations/${org.id}`} className="hover:underline">
                                        {org.name}
                                    </Link>
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="grid gap-1 text-sm text-muted-foreground">
                                <p>
                                    {INSTITUTION_LABELS[org.institution_category]} · {AUTHORITY_SHORT[org.registration_authority]} {org.registration_no}
                                </p>
                                <p>{org.verified ? 'Verified' : 'Registration expired'}</p>
                            </CardContent>
                        </Card>
                    )}
                </aside>
            </div>

            <ReasonDialog
                minLength={10}
                open={rejecting}
                onOpenChange={(open) => {
                    setRejecting(open);
                    if (!open) reject.reset();
                }}
                title="Reject this campaign?"
                description="The fundraiser sees your reason, can fix the campaign and submit it again."
                confirmLabel="Reject"
                pending={reject.isPending}
                error={reject.error}
                onSubmit={(reason) =>
                    reject.mutate(reason, {
                        onSuccess: (res) => {
                            setRejecting(false);
                            toast.success(res.message ?? 'Campaign rejected.');
                        },
                    })
                }
            />
        </div>
    );
}
