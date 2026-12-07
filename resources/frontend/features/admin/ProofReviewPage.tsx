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
import { stageNumber } from '@/features/campaigns/StageList';
import { senToRm, toSen } from '@/features/my-campaigns/schema';
import { DocumentList } from '@/features/organization/OrganizationDetails';
import { differenceText } from '@/features/progress/ProofCard';
import { formatDateTime } from '@/lib/utils';
import { useAdminProof, useRejectProof } from './hooks';
import { RecordProofOnChain } from './RecordProofOnChain';

/** /admin/proofs/:id — S13 review proof (FR-PP-04, FR-PP-05). */
export function ProofReviewPage() {
    const { id = '' } = useParams();
    const proof = useAdminProof(id);
    const reject = useRejectProof(id);
    const [rejecting, setRejecting] = useState(false);

    if (proof.isPending) return <LoadingSkeleton variant="detail" />;
    if (proof.isError) return <ErrorState error={proof.error} onRetry={() => void proof.refetch()} />;
    const p = proof.data;
    const pending = p.status === 'pending';

    return (
        <div className="space-y-6">
            <Button asChild variant="ghost" size="sm" className="-ml-2 w-fit">
                <Link to="/admin/proofs">
                    <ArrowLeft aria-hidden />
                    All proofs
                </Link>
            </Button>
            <PageHeader
                title={`Stage ${stageNumber(p.stage.sequence)}: ${p.stage.title}`}
                description={
                    <span className="flex flex-wrap items-center gap-2">
                        <StatusBadge kind="proof" status={p.status} />
                        {p.campaign && (
                            <Link to={`/admin/campaigns/${p.campaign.id}`} className="text-primary hover:underline">
                                {p.campaign.title}
                            </Link>
                        )}
                        · submitted {formatDateTime(p.submitted_at)}
                    </span>
                }
                actions={
                    pending && (
                        <Button variant="outline" className="text-destructive" onClick={() => setRejecting(true)}>
                            <X aria-hidden />
                            Reject
                        </Button>
                    )
                }
            />
            {p.status === 'rejected' && p.rejection_reason && (
                <Alert variant="destructive">
                    <AlertDescription>
                        <p>Rejected: {p.rejection_reason}</p>
                    </AlertDescription>
                </Alert>
            )}

            <div className="grid gap-6 xl:grid-cols-[1fr_380px]">
                <div className="grid content-start gap-6">
                    <Card>
                        <CardHeader>
                            <CardTitle>Spending</CardTitle>
                        </CardHeader>
                        <CardContent className="grid gap-4 text-sm">
                            <dl className="grid gap-x-4 gap-y-2 sm:grid-cols-[160px_1fr]">
                                <dt className="text-muted-foreground">Released</dt>
                                <dd>
                                    RM {p.stage.amount_myr ?? '—'}
                                    {p.stage.amount_eth ? ` (${p.stage.amount_eth} ETH)` : ''}
                                </dd>
                                <dt className="text-muted-foreground">Spent</dt>
                                <dd className="font-medium">RM {senToRm(toSen(p.amount_spent_myr) ?? 0n)}</dd>
                                <dt className="text-muted-foreground">Difference</dt>
                                <dd>{differenceText(p)}</dd>
                            </dl>
                            <p className="whitespace-pre-line">{p.description}</p>
                        </CardContent>
                    </Card>
                    <Card>
                        <CardHeader>
                            <CardTitle>Files</CardTitle>
                        </CardHeader>
                        <CardContent>
                            <DocumentList documents={p.documents} />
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
                                    <li>The invoice matches the description and the amount.</li>
                                    <li>The transfer slip shows payment to the supplier.</li>
                                    <li>Personal data is covered: the files become public.</li>
                                </ul>
                                <RecordProofOnChain proof={p} />
                            </CardContent>
                        </Card>
                    )}
                    <Card>
                        <CardHeader>
                            <CardTitle>Hash</CardTitle>
                        </CardHeader>
                        <CardContent className="grid gap-2 text-sm">
                            <p className="text-muted-foreground">{p.verification.formula}</p>
                            <ul className="grid gap-1 font-mono text-xs break-all">
                                {p.verification.parts.map((part) => (
                                    <li key={part}>{part}</li>
                                ))}
                            </ul>
                            <p className="font-mono text-xs break-all">= {p.proof_hash}</p>
                            {p.record_tx_hash && <TxLink hash={p.record_tx_hash} />}
                        </CardContent>
                    </Card>
                </aside>
            </div>

            <ReasonDialog
                minLength={10}
                open={rejecting}
                onOpenChange={(open) => {
                    setRejecting(open);
                    if (!open) reject.reset();
                }}
                title="Reject this proof?"
                description="The fundraiser sees your reason and can submit a new proof. The next stage stays locked until a proof is approved."
                confirmLabel="Reject"
                pending={reject.isPending}
                error={reject.error}
                onSubmit={(reason) =>
                    reject.mutate(reason, {
                        onSuccess: (res) => {
                            setRejecting(false);
                            toast.success(res.message ?? 'Proof rejected.');
                        },
                    })
                }
            />
        </div>
    );
}
