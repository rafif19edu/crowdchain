import { AlertTriangle, Clock, RefreshCw, ShieldCheck, XCircle } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { ErrorState } from '@/components/common/ErrorState';
import { LoadingSkeleton } from '@/components/common/LoadingSkeleton';
import { PageHeader } from '@/components/common/PageHeader';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useMe } from '@/features/auth/hooks';
import { formatDate, formatDateTime } from '@/lib/utils';
import type { Organization } from '@/types/organization';
import { useMyOrganization } from './hooks';
import { OrganizationDetails } from './OrganizationDetails';
import { OrganizationWizard } from './OrganizationWizard';
import { RenewalForm } from './RenewalForm';

function StatusAlert({ org }: { org: Organization }) {
    switch (org.status) {
        case 'pending':
            return (
                <Alert variant="warning">
                    <Clock aria-hidden />
                    <AlertTitle>Waiting for the admin</AlertTitle>
                    <AlertDescription>
                        <p>Submitted on {formatDateTime(org.submitted_at)}. You can still edit the application until it is reviewed.</p>
                    </AlertDescription>
                </Alert>
            );
        case 'rejected':
            return (
                <Alert variant="destructive">
                    <XCircle aria-hidden />
                    <AlertTitle>The application was not approved</AlertTitle>
                    <AlertDescription>
                        <p>
                            <span className="font-medium">Reason from the admin:</span> {org.rejection_reason ?? 'No reason given.'}
                        </p>
                        <p>Fix the details or documents and submit again.</p>
                    </AlertDescription>
                </Alert>
            );
        case 'verified':
            return (
                <Alert variant="success">
                    <ShieldCheck aria-hidden />
                    <AlertTitle>Verified</AlertTitle>
                    <AlertDescription>
                        <p>
                            Verified on {formatDate(org.verified_at)}. The registration is valid until {formatDate(org.expiry_date)}. You can now{' '}
                            <Link to="/dashboard/campaigns" className="font-semibold text-primary hover:underline">
                                create campaigns
                            </Link>
                            .
                        </p>
                    </AlertDescription>
                </Alert>
            );
        case 'expired':
            return (
                <Alert variant="destructive">
                    <AlertTriangle aria-hidden />
                    <AlertTitle>The registration has expired</AlertTitle>
                    <AlertDescription>
                        <p>It expired on {formatDate(org.expiry_date)}. Upload the renewed certificate below to be verified again.</p>
                    </AlertDescription>
                </Alert>
            );
    }
}

/** /dashboard/organization — S08 (FR-UM-06 to FR-UM-12). */
export function OrganizationPage() {
    const { data: user } = useMe();
    const verified = user?.email_verified ?? false;
    const org = useMyOrganization(verified);
    const [editing, setEditing] = useState(false);
    const [renewing, setRenewing] = useState(false);

    if (!verified) {
        return (
            <div className="space-y-6">
                <PageHeader title="Organisation" />
                <Alert variant="warning">
                    <AlertTriangle aria-hidden />
                    <AlertDescription>
                        <p>
                            Verify your email before submitting your organisation.{' '}
                            <Link to="/verify-email" className="font-semibold text-primary hover:underline">
                                Verify email
                            </Link>
                        </p>
                    </AlertDescription>
                </Alert>
            </div>
        );
    }

    if (org.isPending) return <LoadingSkeleton variant="detail" />;
    if (org.isError) return <ErrorState error={org.error} onRetry={() => void org.refetch()} />;

    const data = org.data;

    if (!data || editing) {
        return (
            <div className="space-y-6">
                <PageHeader
                    title={data ? 'Edit application' : 'Verify your organisation'}
                    description="Only organisations registered with JKM or a state Islamic religious council (MAIN) can raise funds on CrowdChain."
                />
                <OrganizationWizard existing={data ?? null} onDone={() => setEditing(false)} onCancel={data ? () => setEditing(false) : undefined} />
            </div>
        );
    }

    const canEdit = data.status === 'pending' || data.status === 'rejected';
    const canRenew = data.status === 'verified' || data.status === 'expired';

    return (
        <div className="space-y-6">
            <PageHeader
                title={data.name}
                description={<StatusBadge kind="organization" status={data.status} />}
                actions={
                    canEdit && (
                        <Button onClick={() => setEditing(true)} variant={data.status === 'rejected' ? 'default' : 'outline'}>
                            {data.status === 'rejected' ? 'Fix and resubmit' : 'Edit application'}
                        </Button>
                    )
                }
            />
            <StatusAlert org={data} />

            {canRenew && (
                <Card>
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                            <RefreshCw className="size-5 text-primary" aria-hidden />
                            Renew registration
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="grid gap-4">
                        <p className="text-sm text-muted-foreground">
                            When your certificate is renewed, upload it here. The organisation goes back to the admin for review, and new campaigns wait until it is verified again.
                        </p>
                        {renewing || data.status === 'expired' ? (
                            <RenewalForm onDone={() => setRenewing(false)} />
                        ) : (
                            <Button variant="outline" className="w-fit" onClick={() => setRenewing(true)}>
                                Upload renewed certificate
                            </Button>
                        )}
                    </CardContent>
                </Card>
            )}

            <Card>
                <CardContent>
                    <OrganizationDetails org={data} />
                </CardContent>
            </Card>
        </div>
    );
}
