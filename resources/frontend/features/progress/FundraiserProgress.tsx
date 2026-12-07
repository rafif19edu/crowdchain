import { zodResolver } from '@hookform/resolvers/zod';
import { AlertTriangle, CheckCircle2, Clock, FileUp, XCircle } from 'lucide-react';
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
import { applyServerErrors } from '@/lib/forms';
import { formatDate } from '@/lib/utils';
import type { Campaign, Proof, Stage } from '@/types/campaign';
import { useMyProofs, usePostUpdate } from './hooks';
import { stageLabel } from './PublicProgress';
import { ProofForm } from './ProofForm';

function daysUntil(iso: string): number {
    return Math.ceil((new Date(iso).getTime() - Date.now()) / 86_400_000);
}

/** What the fundraiser sees under a released stage: due date, proof status, action (Q109). */
function ProofStatus({ stage, proofs, onSubmit }: { stage: Stage; proofs: Proof[]; onSubmit: () => void }) {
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

/** S10: stages with their proof status and the proof form (FR-PP-01, FR-PP-03). */
export function StagesWithProofs({ campaign }: { campaign: Campaign }) {
    const proofs = useMyProofs(campaign.id);
    const [proofFor, setProofFor] = useState<Stage | null>(null);

    return (
        <>
            <StageList
                campaign={campaign}
                stages={campaign.stages ?? []}
                renderAction={(stage) => <ProofStatus stage={stage} proofs={proofs.data ?? []} onSubmit={() => setProofFor(stage)} />}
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
