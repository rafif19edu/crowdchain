import { zodResolver } from '@hookform/resolvers/zod';
import { ShieldAlert } from 'lucide-react';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { Field, FormError, fieldA11y } from '@/components/common/Field';
import { FileUpload } from '@/components/common/FileUpload';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useMetaOptions } from '@/features/meta/hooks';
import { senToRm, toSen } from '@/features/my-campaigns/schema';
import { applyServerErrors } from '@/lib/forms';
import type { Stage } from '@/types/campaign';
import { useSubmitProof } from './hooks';

/** Mirrors App\Http\Requests\Progress\SubmitProofRequest. */
const schema = z.object({
    amount_spent_myr: z
        .string()
        .trim()
        .regex(/^\d+(\.\d{1,2})?$/, 'Enter the amount in ringgit, e.g. 2700 or 2700.50.')
        .refine((v) => (toSen(v) ?? 0n) > 0n && (toSen(v) ?? 0n) <= 100_000_000n, 'Enter an amount above zero and up to RM 1,000,000.'),
    description: z.string().trim().min(10, 'Describe what was bought, in at least 10 characters.').max(2000, 'Use at most 2,000 characters.'),
    invoice: z.array(z.instanceof(File)).length(1, 'Upload the invoice or receipt.'),
    transfer_slip: z.array(z.instanceof(File)).length(1, 'Upload the bank transfer slip.'),
    exchange_statement: z.array(z.instanceof(File)).max(1),
    personal_data_covered: z.boolean().refine((v) => v, 'Confirm that personal data is covered. These files become public.'),
});
type Values = z.infer<typeof schema>;
const FIELDS = ['amount_spent_myr', 'description', 'invoice', 'transfer_slip', 'exchange_statement', 'personal_data_covered'] as const;

interface ProofFormProps {
    campaignId: string;
    stage: Stage;
    label: string;
    open: boolean;
    onOpenChange: (open: boolean) => void;
}

/** Q109: proof of spending for one released stage (FR-PP-01, D-68, D-70). */
export function ProofForm({ campaignId, stage, label, open, onOpenChange }: ProofFormProps) {
    const { data: meta } = useMetaOptions();
    const submit = useSubmitProof(campaignId);
    const [formError, setFormError] = useState<string | null>(null);
    const form = useForm<Values>({
        resolver: zodResolver(schema),
        defaultValues: { amount_spent_myr: '', description: '', invoice: [], transfer_slip: [], exchange_statement: [], personal_data_covered: false },
    });
    const { errors } = form.formState;
    const rules = { extensions: meta?.uploads.mimes ?? ['pdf', 'jpg', 'jpeg', 'png'], maxKb: meta?.uploads.max_kb ?? 5120 };

    const released = toSen(stage.amount_myr ?? '');
    const spent = toSen(form.watch('amount_spent_myr') ?? '');
    const difference = released !== null && spent !== null ? spent - released : null;

    const close = (next: boolean) => {
        if (!next) {
            form.reset();
            setFormError(null);
        }
        onOpenChange(next);
    };

    const onSubmit = form.handleSubmit((v) => {
        setFormError(null);
        const body = new FormData();
        body.append('amount_spent_myr', v.amount_spent_myr.trim());
        body.append('description', v.description.trim());
        body.append('invoice', v.invoice[0]!);
        body.append('transfer_slip', v.transfer_slip[0]!);
        if (v.exchange_statement[0]) body.append('exchange_statement', v.exchange_statement[0]);
        body.append('personal_data_covered', '1');
        submit.mutate(
            { sequence: stage.sequence, body },
            {
                onSuccess: (res) => {
                    toast.success(res.message ?? 'Proof submitted for review.');
                    close(false);
                },
                onError: (e) => setFormError(applyServerErrors(form, e, FIELDS)),
            },
        );
    });

    const file = (name: 'invoice' | 'transfer_slip' | 'exchange_statement', title: string, required: boolean, hint?: string) => (
        <Controller
            control={form.control}
            name={name}
            render={({ field }) => <FileUpload label={title} files={field.value} onChange={field.onChange} rules={rules} error={errors[name]?.message} required={required} hint={hint} visibility="public" />}
        />
    );

    return (
        <Dialog open={open} onOpenChange={close}>
            <DialogContent className="max-w-2xl">
                <form noValidate onSubmit={onSubmit} className="grid gap-5">
                    <DialogHeader>
                        <DialogTitle>Proof of spending: {label}</DialogTitle>
                        <DialogDescription>
                            Released: RM {stage.amount_myr ?? '—'}
                            {stage.amount_eth ? ` (${stage.amount_eth} ETH)` : ''}. The next stage can be released only after this proof is approved and recorded on the blockchain.
                        </DialogDescription>
                    </DialogHeader>
                    <FormError message={formError} />
                    <div className="grid gap-5 sm:grid-cols-2">
                        <Field id="amount_spent_myr" label="Amount spent (RM)" required error={errors.amount_spent_myr?.message}>
                            <Input inputMode="decimal" {...fieldA11y('amount_spent_myr', errors.amount_spent_myr?.message)} {...form.register('amount_spent_myr')} />
                        </Field>
                        {difference !== null && (
                            <p className="self-end pb-3 text-sm text-muted-foreground" aria-live="polite">
                                {difference === 0n
                                    ? 'Exactly the released amount.'
                                    : difference > 0n
                                      ? `RM ${senToRm(difference)} more than released (your own funds).`
                                      : `RM ${senToRm(-difference)} less than released.`}
                            </p>
                        )}
                    </div>
                    <Field id="proof-description" label="What was bought" required error={errors.description?.message} hint="Supplier, items and quantities, e.g. “20 foam mattresses from Kedai Tilam Ipoh”.">
                        <Textarea rows={3} {...fieldA11y('proof-description', errors.description?.message, true)} {...form.register('description')} />
                    </Field>
                    {file('invoice', 'Invoice or receipt', true)}
                    {file('transfer_slip', 'Bank transfer slip', true)}
                    {file('exchange_statement', 'ETH to RM exchange statement (optional)', false, 'If you converted the released ETH to ringgit.')}
                    <Alert variant="warning">
                        <ShieldAlert aria-hidden />
                        <AlertDescription>
                            <p>Once approved, these files are public so donors can check them. Cover full bank account numbers, IC numbers and other personal data before uploading.</p>
                        </AlertDescription>
                    </Alert>
                    <Controller
                        control={form.control}
                        name="personal_data_covered"
                        render={({ field }) => (
                            <div className="grid gap-1">
                                <div className="flex items-start gap-3">
                                    <Checkbox id="personal_data_covered" checked={field.value} onCheckedChange={(v) => field.onChange(v === true)} className="mt-0.5" aria-invalid={errors.personal_data_covered ? true : undefined} />
                                    <Label htmlFor="personal_data_covered" className="leading-snug font-normal">
                                        I have covered full account numbers, IC numbers and other personal data in these files.
                                    </Label>
                                </div>
                                {errors.personal_data_covered && <p className="text-sm text-destructive">{errors.personal_data_covered.message}</p>}
                            </div>
                        )}
                    />
                    <div className="flex justify-end gap-2">
                        <Button type="button" variant="outline" onClick={() => close(false)} disabled={submit.isPending}>
                            Cancel
                        </Button>
                        <Button type="submit" disabled={submit.isPending}>
                            {submit.isPending ? 'Uploading…' : 'Submit proof'}
                        </Button>
                    </div>
                </form>
            </DialogContent>
        </Dialog>
    );
}
