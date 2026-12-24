import { zodResolver } from '@hookform/resolvers/zod';
import { AlertTriangle, CalendarPlus, CheckCircle2, Clock, FileUp, Send, XCircle } from 'lucide-react';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { Field, FormError, fieldA11y } from '@/components/common/Field';
import { FileUpload } from '@/components/common/FileUpload';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { Textarea } from '@/components/ui/textarea';
import { useMetaOptions } from '@/features/meta/hooks';
import { StageList } from '@/features/campaigns/StageList';
import { stageFunding } from '@/features/campaigns/stageFunding';
import { toApiError } from '@/lib/api/errors';
import { applyServerErrors } from '@/lib/forms';
import { formatDate } from '@/lib/utils';
import type { Campaign, Proof, Stage } from '@/types/campaign';
import { useMyProofs, usePostUpdate, useRequestExtension, useRequestRelease } from './hooks';
import { stageLabel } from './PublicProgress';
import { ProofForm } from './ProofForm';

function daysUntil(iso: string): number {
    return Math.ceil((new Date(iso).getTime() - Date.now()) / 86_400_000);
}

/** What the fundraiser sees under a released stage: due date, proof status, action (Q109). */
function ProofStatus({ campaign, stage, proofs, onSubmit }: { campaign: Campaign; stage: Stage; proofs: Proof[]; onSubmit: () => void }) {
    if (stage.status === 'pending' || stage.status === 'release_requested') return <ReleaseRequest campaign={campaign} stage={stage} />;
    if (stage.status !== 'released') return null;
    const mine = proofs.filter((p) => p.stage.sequence === stage.sequence);
    const latest = mine[0];

    if (stage.proof_recorded_at || latest?.status === 'approved') {
        return (
            <p className="flex items-center gap-1 text-sm text-success">
                <CheckCircle2 className="size-4" aria-hidden /> Proof approved
            </p>
        );
    }
    if (latest?.status === 'pending') {
        return (
            <p className="flex items-center gap-1 text-sm text-warning">
                <Clock className="size-4" aria-hidden /> Proof submitted {formatDate(latest.submitted_at)} — waiting for the admin
            </p>
        );
    }

    const days = stage.proof_due_at ? daysUntil(stage.proof_due_at) : null;
    return (
        <div className="mt-1 grid gap-2 rounded-lg border border-warning/30 bg-warning-soft p-3">
            {latest?.status === 'rejected' && (
                <p className="flex items-start gap-1 text-sm text-destructive">
                    <XCircle className="mt-0.5 size-4 shrink-0" aria-hidden /> Proof not approved: {latest.rejection_reason}
                </p>
            )}
            {days !== null && (
                <p className="flex items-center gap-2 text-sm">
                    {days < 0 ? (
                        <Badge variant="destructive">
                            <AlertTriangle aria-hidden /> Overdue by {-days} day{days === -1 ? '' : 's'}
                        </Badge>
                    ) : (
                        <span>
                            Proof due {formatDate(stage.proof_due_at)} ({days} day{days === 1 ? '' : 's'} left)
                        </span>
                    )}
                </p>
            )}
            <Button size="sm" className="w-fit" onClick={onSubmit}>
                <FileUp aria-hidden />
                {latest?.status === 'rejected' ? 'Submit a new proof' : 'Submit proof'}
            </Button>
        </div>
    );
}

/**
 * Request release (Project only, FR-FR-03). Shown on the next milestone once
 * donations cover it (D-120), the goal is reached or the deadline has passed,
 * and the previous proof is on-chain.
 * The server checks the same rules; its message is shown if it refuses.
 */
function ReleaseRequest({ campaign, stage }: { campaign: Campaign; stage: Stage }) {
    const request = useRequestRelease(campaign.id);
    const stages = campaign.stages ?? [];
    const next = stages.find((s) => s.status === 'pending' || s.status === 'release_requested');

    if (campaign.type === 'weekly') {
        return next?.sequence === stage.sequence && stage.release_at ? <p className="text-sm text-muted-foreground">Released by the admin on {formatDate(stage.release_at)}.</p> : null;
    }
    if (stage.status === 'release_requested') {
        return (
            <p className="flex items-center gap-1 text-sm text-warning">
                <Clock className="size-4" aria-hidden /> Release requested — waiting for the admin
            </p>
        );
    }
    if (next?.sequence !== stage.sequence) return null;

    const previous = stages.find((s) => s.sequence === stage.sequence - 1);
    // D-120: a milestone can be requested once donations cover it and every one before it.
    const covered = stageFunding(campaign, stages).find((f) => f.stage.sequence === stage.sequence)?.funded ?? false;
    const ended = campaign.deadline_at !== null && new Date(campaign.deadline_at).getTime() <= Date.now();
    const started = campaign.status === 'funded' || ended || covered;
    const proofDone = !previous || previous.proof_recorded_at !== null;
    if (!started || !proofDone) {
        return (
            <p className="text-sm text-muted-foreground">
                {!started ? 'You can request this milestone as soon as donations cover it.' : 'Request it once the proof for the previous milestone is approved.'}
            </p>
        );
    }
    return (
        <div className="grid gap-1">
            <Button
                size="sm"
                className="w-fit"
                disabled={request.isPending}
                onClick={() =>
                    request.mutate(stage.sequence, {
                        onSuccess: () => toast.success('Release requested. The admin will review it.'),
                        onError: (e) => toast.error(toApiError(e).message),
                    })
                }
            >
                <Send aria-hidden />
                {request.isPending ? 'Requesting…' : 'Request release'}
            </Button>
        </div>
    );
}

/** S10: stages with their proof status and the proof form (FR-PP-01, FR-PP-03). */
export function StagesWithProofs({ campaign }: { campaign: Campaign }) {
    const proofs = useMyProofs(campaign.id);
    const [proofFor, setProofFor] = useState<Stage | null>(null);

    return (
        <>
            <StageList
                campaign={campaign}
                stages={campaign.stages ?? []}
                renderAction={(stage) => <ProofStatus campaign={campaign} stage={stage} proofs={proofs.data ?? []} onSubmit={() => setProofFor(stage)} />}
            />
            {proofFor && (
                <ProofForm
                    campaignId={campaign.id}
                    stage={proofFor}
                    label={stageLabel(campaign, proofFor)}
                    open
                    onOpenChange={(open) => {
                        if (!open) setProofFor(null);
                    }}
                />
            )}
        </>
    );
}

const updateSchema = z.object({
    body: z.string().trim().min(10, 'Write at least 10 characters.').max(5000, 'Use at most 5,000 characters.'),
    stage_sequence: z.string(),
    images: z.array(z.instanceof(File)).max(5, 'Add at most 5 photos.'),
});
type UpdateValues = z.infer<typeof updateSchema>;

/** Post a progress update: plain text + up to 5 photos (FR-PP-06). */
export function UpdateForm({ campaign }: { campaign: Campaign }) {
    const { data: meta } = useMetaOptions();
    const post = usePostUpdate(campaign.id);
    const [formError, setFormError] = useState<string | null>(null);
    const form = useForm<UpdateValues>({ resolver: zodResolver(updateSchema), defaultValues: { body: '', stage_sequence: '', images: [] } });
    const { errors } = form.formState;

    const onSubmit = form.handleSubmit((v) => {
        setFormError(null);
        const body = new FormData();
        body.append('body', v.body.trim());
        if (v.stage_sequence !== '') body.append('stage_sequence', v.stage_sequence);
        v.images.forEach((img) => body.append('images[]', img));
        post.mutate(body, {
            onSuccess: (res) => {
                toast.success(res.message ?? 'Update posted.');
                form.reset();
            },
            onError: (e) => setFormError(applyServerErrors(form, e, ['body', 'stage_sequence', 'images'])),
        });
    });

    return (
        <form noValidate onSubmit={onSubmit} className="grid gap-4">
            <FormError message={formError} />
            <Field id="update-body" label="What happened?" required error={errors.body?.message} hint="Plain text. Donors see it on the campaign page and in the timeline.">
                <Textarea rows={4} {...fieldA11y('update-body', errors.body?.message, true)} {...form.register('body')} />
            </Field>
            <Field id="update-stage" label="About which stage? (optional)">
                <NativeSelect id="update-stage" {...form.register('stage_sequence')}>
                    <option value="">The whole campaign</option>
                    {(campaign.stages ?? []).map((s) => (
                        <option key={s.sequence} value={s.sequence}>
                            {stageLabel(campaign, s)}
                        </option>
                    ))}
                </NativeSelect>
            </Field>
            <Controller
                control={form.control}
                name="images"
                render={({ field }) => (
                    <FileUpload
                        label="Photos (up to 5)"
                        files={field.value}
                        onChange={field.onChange}
                        rules={{ extensions: ['jpg', 'jpeg', 'png'], maxKb: meta?.uploads.max_kb ?? 5120, maxFiles: 5 }}
                        error={errors.images?.message}
                        visibility="public"
                    />
                )}
            />
            <Button type="submit" className="w-fit" disabled={post.isPending}>
                {post.isPending ? 'Posting…' : 'Post update'}
            </Button>
        </form>
    );
}

/**
 * Project campaigns may ask for more time as often as needed while the goal is
 * not reached, choosing the number of days (FR-CC-15, D-121). The admin
 * approves each request on-chain with extendDeadline().
 */
export function ExtensionRequest({ campaign }: { campaign: Campaign }) {
    const request = useRequestExtension(campaign.id);
    const [open, setOpen] = useState(false);
    const existing = campaign.extension_request;
    const pending = existing?.status === 'pending';

    if (campaign.type !== 'project' || campaign.status !== 'active') return null;

    return (
        <div className="grid gap-3 text-sm">
            {pending && (
                <p className="flex items-center gap-1 text-warning">
                    <Clock className="size-4" aria-hidden /> Extension of {existing.requested_days} days requested — waiting for the admin
                </p>
            )}
            {existing?.status === 'approved' && (
                <p className="text-success">
                    Last extension approved ({existing.requested_days} days). Deadline now {formatDate(campaign.deadline_at)}.
                </p>
            )}
            {existing?.status === 'rejected' && <p className="text-destructive">Last extension not approved: {existing.rejection_reason}</p>}
            {!pending && (
                <>
                    <p className="text-muted-foreground">
                        Deadline {formatDate(campaign.deadline_at)}. If donations are slow you can ask the admin for more time, as many times as needed until the goal is reached.
                    </p>
                    <Button size="sm" variant="outline" className="w-fit" onClick={() => setOpen(true)}>
                        <CalendarPlus aria-hidden />
                        Request an extension
                    </Button>
                </>
            )}
            <ExtensionDialog
                open={open}
                onOpenChange={(o) => {
                    setOpen(o);
                    if (!o) request.reset();
                }}
                deadline={campaign.deadline_at}
                pending={request.isPending}
                error={request.error}
                onSubmit={(body) =>
                    request.mutate(body, {
                        onSuccess: () => {
                            setOpen(false);
                            toast.success('Extension requested. The admin will review it.');
                        },
                    })
                }
            />
        </div>
    );
}

const MAX_EXTENSION_DAYS = 365;

function ExtensionDialog({
    open,
    onOpenChange,
    deadline,
    pending,
    error,
    onSubmit,
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    deadline: string | null;
    pending: boolean;
    error: unknown;
    onSubmit: (body: { reason: string; days: number }) => void;
}) {
    const [days, setDays] = useState('30');
    const [reason, setReason] = useState('');
    const [touched, setTouched] = useState(false);
    const apiError = error ? toApiError(error) : null;
    const n = Number(days);
    const daysError = (touched && (!Number.isInteger(n) || n < 1 || n > MAX_EXTENSION_DAYS) ? `Enter a whole number of days from 1 to ${MAX_EXTENSION_DAYS}.` : undefined) ?? apiError?.fieldError('days');
    const reasonError = (touched && reason.trim().length < 10 ? 'Write at least 10 characters.' : undefined) ?? apiError?.fieldError('reason');
    const newDeadline = deadline && Number.isInteger(n) && n > 0 ? new Date(new Date(deadline).getTime() + n * 86_400_000).toISOString() : null;

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent>
                <form
                    className="grid gap-4"
                    onSubmit={(e) => {
                        e.preventDefault();
                        setTouched(true);
                        if (Number.isInteger(n) && n >= 1 && n <= MAX_EXTENSION_DAYS && reason.trim().length >= 10) onSubmit({ reason: reason.trim(), days: n });
                    }}
                >
                    <DialogHeader>
                        <DialogTitle>Request an extension</DialogTitle>
                        <DialogDescription>Choose how many days to add and tell the admin why the campaign needs more time.</DialogDescription>
                    </DialogHeader>
                    <Field id="extension-days" label="Days to add" required error={daysError} hint={newDeadline ? `New deadline ${formatDate(newDeadline)}` : undefined}>
                        <Input {...fieldA11y('extension-days', daysError)} inputMode="numeric" value={days} onChange={(e) => setDays(e.target.value.replace(/\D/g, ''))} />
                    </Field>
                    <Field id="extension-reason" label="Reason" required error={reasonError}>
                        <Textarea {...fieldA11y('extension-reason', reasonError)} value={reason} maxLength={2000} onChange={(e) => setReason(e.target.value)} />
                    </Field>
                    <FormError message={apiError && !apiError.fieldError('reason') && !apiError.fieldError('days') ? apiError.message : null} />
                    <DialogFooter>
                        <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
                            Cancel
                        </Button>
                        <Button type="submit" disabled={pending}>
                            {pending ? 'Working…' : 'Send request'}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
