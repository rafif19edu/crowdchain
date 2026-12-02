import { ArrowLeft, Check, X } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { toast } from 'sonner';
import { ConfirmDialog, ReasonDialog } from '@/components/common/ActionDialogs';
import { ErrorState } from '@/components/common/ErrorState';
import { LoadingSkeleton } from '@/components/common/LoadingSkeleton';
import { PageHeader } from '@/components/common/PageHeader';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { OrganizationDetails } from '@/features/organization/OrganizationDetails';
import { formatDate, formatDateTime } from '@/lib/utils';
import { useAdminOrganization, useReviewOrganization } from './hooks';

/** /admin/organizations/:id — approve or reject with a reason (FR-UM-09, FR-UM-10). */
export function OrganizationReviewPage() {
    const { id = '' } = useParams();
    const org = useAdminOrganization(id);
    const review = useReviewOrganization(id);
    const [dialog, setDialog] = useState<'approve' | 'reject' | null>(null);

    if (org.isPending) return <LoadingSkeleton variant="detail" />;
    if (org.isError) return <ErrorState error={org.error} onRetry={() => void org.refetch()} />;
    const data = org.data;

    const close = (open: boolean) => {
        if (!open) {
            setDialog(null);
            review.reset();
        }
    };

    return (
        <div className="space-y-6">
            <Button asChild variant="ghost" size="sm" className="-ml-2 w-fit">
                <Link to="/admin/organizations">
                    <ArrowLeft aria-hidden />
                    All organisations
                </Link>
            </Button>
            <PageHeader
                title={data.name}
                description={
                    <span className="flex flex-wrap items-center gap-2">
                        <StatusBadge kind="organization" status={data.status} /> Submitted {formatDateTime(data.submitted_at)}
                    </span>
                }
                actions={
                    data.status === 'pending' && (
                        <>
                            <Button variant="outline" className="text-destructive" onClick={() => setDialog('reject')}>
                                <X aria-hidden />
                                Reject
                            </Button>
                            <Button onClick={() => setDialog('approve')}>
                                <Check aria-hidden />
                                Approve
                            </Button>
                        </>
                    )
                }
            />
            {data.status === 'rejected' && data.rejection_reason && (
                <Alert variant="destructive">
                    <X aria-hidden />
                    <AlertDescription>
                        <p>Rejected: {data.rejection_reason}</p>
                    </AlertDescription>
                </Alert>
            )}

            <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
                <Card>
                    <CardContent>
                        <OrganizationDetails org={data} />
                    </CardContent>
                </Card>
                <aside className="grid content-start gap-4">
                    <Card className="gap-3 py-5">
                        <CardHeader>
                            <CardTitle>Checklist</CardTitle>
                        </CardHeader>
                        <CardContent>
                            <ul className="grid list-disc gap-1 pl-5 text-sm text-muted-foreground">
                                <li>Name and number match the certificate.</li>
                                <li>The certificate is valid until {formatDate(data.expiry_date)}.</li>
                                <li>The bank account is in the organisation&apos;s name.</li>
                                <li>The authorisation letter names the person in charge.</li>
                                <li>The premises photos look genuine.</li>
                            </ul>
                        </CardContent>
                    </Card>
                    {data.owner && (
                        <Card className="gap-3 py-5">
                            <CardHeader>
                                <CardTitle>Account</CardTitle>
                            </CardHeader>
                            <CardContent className="grid gap-1 text-sm">
                                <p className="font-medium">{data.owner.name}</p>
                                <p className="text-muted-foreground">{data.owner.email}</p>
                                <p className="text-muted-foreground">Joined {formatDate(data.owner.created_at)}</p>
                            </CardContent>
                        </Card>
                    )}
                </aside>
            </div>

            <ConfirmDialog
                open={dialog === 'approve'}
                onOpenChange={close}
                title="Approve this organisation?"
                description="The fundraiser can then create campaigns. The approval is recorded in the audit log and the fundraiser is emailed."
                confirmLabel="Approve"
                pending={review.isPending}
                error={review.error}
                onConfirm={() =>
                    review.mutate(
                        { approve: true },
                        {
                            onSuccess: (res) => {
                                setDialog(null);
                                toast.success(res.message ?? 'Organisation verified.');
                            },
                        },
                    )
                }
            />
            <ReasonDialog
                open={dialog === 'reject'}
                onOpenChange={close}
                title="Reject this application?"
                description="The fundraiser sees your reason and can fix the application and submit again."
                confirmLabel="Reject"
                pending={review.isPending}
                error={review.error}
                onSubmit={(reason) =>
                    review.mutate(
                        { approve: false, reason },
                        {
                            onSuccess: (res) => {
                                setDialog(null);
                                toast.success(res.message ?? 'Application rejected.');
                            },
                        },
                    )
                }
            />
        </div>
    );
}
