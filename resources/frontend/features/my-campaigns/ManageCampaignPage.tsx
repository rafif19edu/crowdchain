import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, Clock, ExternalLink, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import { toast } from 'sonner';
import { z } from 'zod';
import { ConfirmDialog } from '@/components/common/ActionDialogs';
import { ErrorState } from '@/components/common/ErrorState';
import { Field, FormError, fieldA11y } from '@/components/common/Field';
import { LoadingSkeleton } from '@/components/common/LoadingSkeleton';
import { PageHeader } from '@/components/common/PageHeader';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { campaignPath } from '@/features/campaigns/CampaignCard';
import { DonationFeed } from '@/features/campaigns/DonationFeed';
import { FundingProgress } from '@/features/campaigns/FundingProgress';
import { StageList } from '@/features/campaigns/StageList';
import { applyServerErrors } from '@/lib/forms';
import { formatDateTime } from '@/lib/utils';
import type { Campaign } from '@/types/campaign';
import { ExtensionRequest, StagesWithProofs, UpdateForm } from '@/features/progress/FundraiserProgress';
import { CampaignFiles } from './CampaignFiles';
import { CampaignWizard } from './CampaignWizard';
import { useDeleteDraft, useEditLive, useMyCampaign } from './hooks';

const liveSchema = z.object({
    title: z.string().trim().min(10, 'Use at least 10 characters.').max(150, 'Use at most 150 characters.'),
    description: z.string().trim().min(50, 'Use at least 50 characters.').max(10000, 'Use at most 10,000 characters.'),
});

function LiveEdit({ campaign }: { campaign: Campaign }) {
    const edit = useEditLive(campaign.id);
    const [formError, setFormError] = useState<string | null>(null);
    const form = useForm<z.infer<typeof liveSchema>>({ resolver: zodResolver(liveSchema), defaultValues: { title: campaign.title, description: campaign.description } });
    const { errors, isDirty } = form.formState;

    return (
        <form
            noValidate
            className="grid gap-4"
            onSubmit={form.handleSubmit((v) => {
                setFormError(null);
                edit.mutate(v, {
                    onSuccess: (res) => {
                        form.reset(v);
                        toast.success(res.message ?? 'Campaign updated.');
                    },
                    onError: (e) => setFormError(applyServerErrors(form, e, ['title', 'description'])),
                });
            })}
        >
            <FormError message={formError} />
            <Field id="live-title" label="Title" error={errors.title?.message}>
                <Input {...fieldA11y('live-title', errors.title?.message)} {...form.register('title')} />
            </Field>
            <Field id="live-description" label="Story" error={errors.description?.message} hint="Donors see every change in the campaign timeline.">
                <Textarea rows={8} {...fieldA11y('live-description', errors.description?.message, true)} {...form.register('description')} />
            </Field>
            <Button type="submit" className="w-fit" disabled={!isDirty || edit.isPending}>
                {edit.isPending ? 'Saving…' : 'Save changes'}
            </Button>
        </form>
    );
}

/** /dashboard/campaigns/:id — S10 manage (FR-CC-05 to FR-CC-08, FR-CC-17). */
export function ManageCampaignPage() {
    const { id = '' } = useParams();
    const location = useLocation();
    const navigate = useNavigate();
    const query = useMyCampaign(id);
    const del = useDeleteDraft(id);
    const [confirmDelete, setConfirmDelete] = useState(false);

    if (query.isPending) return <LoadingSkeleton variant="detail" />;
    if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
    const c = query.data;
    const initialStep = (location.state as { step?: number } | null)?.step ?? 0;

    const header = (
        <>
            <Button asChild variant="ghost" size="sm" className="-ml-2 w-fit">
                <Link to="/dashboard/campaigns">
                    <ArrowLeft aria-hidden />
                    My campaigns
                </Link>
            </Button>
            <PageHeader
                title={c.title}
                description={<StatusBadge kind="campaign" status={c.status} />}
                actions={
                    <>
                        {c.status === 'draft' && (
                            <Button variant="ghost" className="text-destructive" onClick={() => setConfirmDelete(true)}>
                                <Trash2 aria-hidden />
                                Delete draft
                            </Button>
                        )}
                        {c.onchain_id !== null && (
                            <Button asChild variant="outline">
                                <Link to={campaignPath(c)}>
                                    <ExternalLink aria-hidden />
                                    Public page
                                </Link>
                            </Button>
                        )}
                    </>
                }
            />
        </>
    );

    if (c.status === 'draft' || c.status === 'rejected') {
        return (
            <div className="space-y-6">
                {header}
                <CampaignWizard key={c.id} campaign={c} initialStep={initialStep} />
                <ConfirmDialog
                    open={confirmDelete}
                    onOpenChange={setConfirmDelete}
                    title="Delete this draft?"
                    description="The draft and its uploaded files are removed. This cannot be undone."
                    confirmLabel="Delete draft"
                    destructive
                    pending={del.isPending}
                    error={del.error}
                    onConfirm={() =>
                        del.mutate(undefined, {
                            onSuccess: () => {
                                toast.success('Draft deleted.');
                                void navigate('/dashboard/campaigns', { replace: true });
                            },
                        })
                    }
                />
            </div>
        );
    }

    if (c.status === 'pending_review') {
        return (
            <div className="space-y-6">
                {header}
                <Alert variant="warning">
                    <Clock aria-hidden />
                    <AlertTitle>Waiting for the admin</AlertTitle>
                    <AlertDescription>
                        <p>Submitted {formatDateTime(c.submitted_at)}. You will get an email when it is reviewed. The plan cannot change while it is being reviewed.</p>
                    </AlertDescription>
                </Alert>
                <Card>
                    <CardHeader>
                        <CardTitle>{c.type === 'weekly' ? 'Weeks' : 'Milestones'}</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <StageList campaign={c} stages={c.stages ?? []} />
                    </CardContent>
                </Card>
            </div>
        );
    }

    const editable = c.status === 'active' || c.status === 'funded';
    // Same statuses ProgressController::postUpdate accepts.
    const canPostUpdate = ['active', 'funded', 'under_review', 'completed'].includes(c.status);

    return (
        <div className="space-y-6">
            {header}
            <div className="grid gap-6 xl:grid-cols-[1fr_360px]">
                <div className="grid content-start gap-6">
                    <Card>
                        <CardContent>
                            <FundingProgress campaign={c} />
                        </CardContent>
                    </Card>
                    <Card>
                        <CardHeader>
                            <CardTitle>{c.type === 'weekly' ? 'Weeks' : 'Milestones'} and proofs</CardTitle>
                        </CardHeader>
                        <CardContent>
                            <StagesWithProofs campaign={c} />
                        </CardContent>
                    </Card>
                    <Card>
                        <CardHeader>
                            <CardTitle>Donations</CardTitle>
                        </CardHeader>
                        <CardContent>
                            <DonationFeed campaignId={c.id} />
                        </CardContent>
                    </Card>
                </div>
                <div className="grid content-start gap-6">
                    {c.type === 'project' && c.status === 'active' && (
                        <Card>
                            <CardHeader>
                                <CardTitle>Deadline</CardTitle>
                            </CardHeader>
                            <CardContent>
                                <ExtensionRequest campaign={c} />
                            </CardContent>
                        </Card>
                    )}
                    {canPostUpdate && (
                        <Card>
                            <CardHeader>
                                <CardTitle>Post a progress update</CardTitle>
                            </CardHeader>
                            <CardContent>
                                <UpdateForm campaign={c} />
                            </CardContent>
                        </Card>
                    )}
                    {editable && (
                        <Card>
                            <CardHeader>
                                <CardTitle>Edit story</CardTitle>
                            </CardHeader>
                            <CardContent>
                                <LiveEdit campaign={c} />
                            </CardContent>
                        </Card>
                    )}
                    {editable && (
                        <Card>
                            <CardHeader>
                                <CardTitle>Images</CardTitle>
                            </CardHeader>
                            <CardContent>
                                <CampaignFiles campaign={c} editable={false} />
                            </CardContent>
                        </Card>
                    )}
                </div>
            </div>
        </div>
    );
}
