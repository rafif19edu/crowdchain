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
import { NativeSelect } from '@/components/ui/native-select';
import { Textarea } from '@/components/ui/textarea';
import { useMetaOptions } from '@/features/meta/hooks';
import { StageList } from '@/features/campaigns/StageList';
import { ReasonDialog } from '@/components/common/ActionDialogs';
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
 * Request release (Project only, FR-FR-03). Shown on the next milestone once the
 * goal is reached or the deadline has passed and the previous proof is on-chain.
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
    const started = campaign.status === 'funded' || (campaign.deadline_at !== null && new Date(campaign.deadline_at).getTime() <= Date.now());
    const proofDone = !previous || previous.proof_recorded_at !== null;
    if (!started || !proofDone) {
        return (
            <p className="text-sm text-muted-foreground">
                {!started ? 'You can request this milestone once the goal is reached or the fundraising period ends.' : 'Request it once the proof for the previous milestone is approved.'}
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
 * Project campaigns may ask once for 30 more days (FR-CC-15, D-24). The admin
 * approves it on-chain with extendDeadline().
 */
export function ExtensionRequest({ campaign }: { campaign: Campaign }) {
    const request = useRequestExtension(campaign.id);
    const [open, setOpen] = useState(false);
    const existing = campaign.extension_request;

    if (campaign.type !== 'project' || campaign.status !== 'active') return null;

    return (
        <div className="grid gap-3 text-sm">
            {existing?.status === 'pending' && (
                <p className="flex items-center gap-1 text-warning">
                    <Clock className="size-4" aria-hidden /> Extension requested — waiting for the admin
                </p>
            )}
            {existing?.status === 'approved' && <p className="text-success">Extended by 30 days. New deadline {formatDate(campaign.deadline_at)}.</p>}
            {existing?.status === 'rejected' && <p className="text-destructive">Extension not approved: {existing.rejection_reason}</p>}
            {!existing && !campaign.extension_used && (
                <>
                    <p className="text-muted-foreground">Deadline {formatDate(campaign.deadline_at)}. If donations are slow you can ask once for 30 more days.</p>
                    <Button size="sm" variant="outline" className="w-fit" onClick={() => setOpen(true)}>
                        <CalendarPlus aria-hidden />
                        Request a 30-day extension
                    </Button>
                </>
            )}
            <ReasonDialog
                minLength={10}
                open={open}
                onOpenChange={(o) => {
                    setOpen(o);
                    if (!o) request.reset();
                }}
                title="Request a 30-day extension"
                description="Tell the admin why the campaign needs more time. You can ask only once."
                confirmLabel="Send request"
                destructive={false}
                pending={request.isPending}
                error={request.error}
                onSubmit={(reason) =>
                    request.mutate(reason, {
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
