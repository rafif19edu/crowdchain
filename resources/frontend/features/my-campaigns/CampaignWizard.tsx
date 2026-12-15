import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, ArrowRight, CheckCircle2, Circle, Save, Send } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Controller, type FieldPath, useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router';
import { toast } from 'sonner';
import { Field, FormError, fieldA11y } from '@/components/common/Field';
import { Stepper } from '@/components/common/Stepper';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Textarea } from '@/components/ui/textarea';
import { useMe } from '@/features/auth/hooks';
import { useMetaOptions } from '@/features/meta/hooks';
import { toApiError } from '@/lib/api/errors';
import { cn, formatDate } from '@/lib/utils';
import { CATEGORY_LABELS, type Campaign } from '@/types/campaign';
import { CampaignFiles } from './CampaignFiles';
import { useSaveDraft, useSubmitCampaign } from './hooks';
import { ProjectPlan, WeeklyPlan } from './PlanFields';
import { type CampaignValues, campaignSchema, DEFAULT_LIMITS, DETAIL_FIELDS, type PlanLimits, PROJECT_FIELDS, senToRm, toPayload, toSen, WEEKLY_FIELDS } from './schema';

const STEPS = ['Type', 'Details', 'Plan', 'Images & documents', 'Review & submit'];

const TYPES = [
    { value: 'project', title: 'Project', text: 'A one-off need with 1–5 milestones, e.g. repairing a roof. Each milestone is released after proof of the previous one.' },
    { value: 'weekly', title: 'Weekly needs', text: 'The same amount every week for 4–12 weeks, e.g. food. Each week is released on its date after proof of the previous week.' },
] as const;

function defaults(c: Campaign | null): CampaignValues {
    return {
        type: c?.type ?? (undefined as unknown as 'project'),
        title: c?.title ?? '',
        category: c?.category ?? (undefined as unknown as 'education'),
        description: c?.description ?? '',
        goal_myr: c?.type === 'project' ? (c.goal.myr_approx ?? '') : '',
        duration_days: c?.duration_days ? String(c.duration_days) : '30',
        stages:
            c?.type === 'project' && c.stages?.length
                ? c.stages.map((s) => ({ title: s.title, description: s.description ?? '', amount_myr: s.amount_myr ?? '', expected_date: s.due_date }))
                : [{ title: '', description: '', amount_myr: '', expected_date: '' }],
        weekly_amount_myr: c?.weekly?.amount_myr ?? '',
        weeks_count: c?.weekly ? String(c.weekly.weeks) : '4',
        start_date: c?.weekly?.start_date ?? '',
        items: c?.items?.length
            ? c.items.map((i) => ({ name: i.name, quantity: String(i.quantity), unit: i.unit, est_price_myr: i.est_price_myr }))
            : [{ name: '', quantity: '', unit: '', est_price_myr: '' }],
    };
}

/** Put a 422 from SaveCampaignRequest on its field ("stages.1.amount_myr" included). */
function placeServerErrors(form: ReturnType<typeof useForm<CampaignValues>>, error: unknown): string | null {
    const api = toApiError(error);
    if (!api.isValidation) return api.message;
    let unplaced: string | null = null;
    for (const [key, messages] of Object.entries(api.errors)) {
        const root = key.split('.')[0] ?? key;
        if ([...DETAIL_FIELDS, ...PROJECT_FIELDS, ...WEEKLY_FIELDS].includes(root as never)) {
            form.setError(key as FieldPath<CampaignValues>, { type: 'server', message: messages[0] });
        } else {
            unplaced = messages[0] ?? api.message;
        }
    }
    return unplaced;
}

interface WizardProps {
    /** null = a new campaign; otherwise a draft or rejected campaign. */
    campaign: Campaign | null;
    initialStep?: number;
}

/** S09 Create campaign (FR-CC-01 to FR-CC-08). */
export function CampaignWizard({ campaign, initialStep = 0 }: WizardProps) {
    const { data: meta } = useMetaOptions();
    const { data: user } = useMe();
    const navigate = useNavigate();
    // Server limits win; defaults fill any key the server does not send.
    const limits = useMemo<PlanLimits>(() => ({ ...DEFAULT_LIMITS, ...(meta?.limits as Partial<PlanLimits> | undefined) }), [meta?.limits]);
    const schema = useMemo(() => campaignSchema(limits), [limits]);
    const form = useForm<CampaignValues>({ resolver: zodResolver(schema), defaultValues: defaults(campaign), mode: 'onTouched' });
    const save = useSaveDraft();
    const submit = useSubmitCampaign(campaign?.id ?? '');
    const [step, setStep] = useState(campaign ? initialStep : 0);
    const [formError, setFormError] = useState<string | null>(null);
    const [submitErrors, setSubmitErrors] = useState<string[]>([]);
    const { errors } = form.formState;
    const type = form.watch('type');

    const planFields = type === 'weekly' ? WEEKLY_FIELDS : PROJECT_FIELDS;
    const stepFields: readonly (readonly string[])[] = [['type'], ['title', 'category', 'description'], planFields];

    const next = async () => {
        if (await form.trigger(stepFields[step] as FieldPath<CampaignValues>[], { shouldFocus: true })) setStep((s) => s + 1);
    };

    const saveDraft = form.handleSubmit(
        (values) => {
            setFormError(null);
            save.mutate(
                { id: campaign?.id ?? null, body: toPayload(values) },
                {
                    onSuccess: (res) => {
                        toast.success(res.message ?? 'Draft saved.');
                        if (!campaign) void navigate(`/dashboard/campaigns/${res.data.id}`, { replace: true, state: { step: 3 } });
                        else setStep(3);
                    },
                    onError: (error) => {
                        setFormError(placeServerErrors(form, error));
                        const fields = Object.keys(toApiError(error).errors).map((k) => k.split('.')[0]);
                        if (fields.some((f) => (DETAIL_FIELDS as readonly string[]).includes(f!))) setStep(1);
                    },
                },
            );
        },
        () => {
            const bad = Object.keys(form.formState.errors);
            setStep(bad.some((f) => (DETAIL_FIELDS as readonly string[]).includes(f)) ? (bad.includes('type') ? 0 : 1) : 2);
        },
    );

    const onSubmitForReview = () => {
        setSubmitErrors([]);
        submit.mutate(undefined, {
            onSuccess: (res) => toast.success(res.message ?? 'Submitted for review.'),
            onError: (error) => {
                const api = toApiError(error);
                setSubmitErrors(api.isValidation ? Object.values(api.errors).flat() : [api.message]);
            },
        });
    };

    const v = form.watch();
    const checklist = campaign
        ? [
              { ok: user?.organization_status === 'verified', text: 'Organisation verified' },
              { ok: !!user?.wallet_address, text: 'Wallet linked (it receives every release)' },
              { ok: !!campaign.cover_image, text: 'Cover image uploaded' },
              { ok: (campaign.supporting_documents?.length ?? 0) > 0, text: 'At least one supporting document' },
          ]
        : [];

    return (
        <Card>
            <CardContent className="grid gap-6">
                <Stepper steps={STEPS} current={step} />
                {campaign?.status === 'rejected' && campaign.rejection_reason && (
                    <Alert variant="destructive">
                        <AlertDescription>
                            <p>
                                <span className="font-semibold">The admin did not approve this campaign:</span> {campaign.rejection_reason}
                            </p>
                            <p>Fix it, then submit it again.</p>
                        </AlertDescription>
                    </Alert>
                )}
                <FormError message={formError} />

                <form noValidate className="grid gap-5" onSubmit={(e) => e.preventDefault()}>
                    {step === 0 && (
                        <Controller
                            control={form.control}
                            name="type"
                            render={({ field }) => (
                                <fieldset className="grid gap-3">
                                    <legend className="mb-2 text-xl font-bold">What kind of campaign?</legend>
                                    <RadioGroup value={field.value ?? ''} onValueChange={field.onChange} className="sm:grid-cols-2">
                                        {TYPES.map((t) => (
                                            <Label key={t.value} htmlFor={`type-${t.value}`} className={cn('flex cursor-pointer items-start gap-3 rounded-xl border p-4 font-normal', field.value === t.value && 'border-primary bg-accent')}>
                                                <RadioGroupItem id={`type-${t.value}`} value={t.value} className="mt-0.5" />
                                                <span className="grid gap-1">
                                                    <span className="font-semibold">{t.title}</span>
                                                    <span className="text-sm text-muted-foreground">{t.text}</span>
                                                </span>
                                            </Label>
                                        ))}
                                    </RadioGroup>
                                    {errors.type && <p className="text-sm text-destructive">{errors.type.message}</p>}
                                </fieldset>
                            )}
                        />
                    )}

                    {step === 1 && (
                        <section className="grid gap-5" aria-labelledby="details-heading">
                            <h2 id="details-heading" className="text-xl font-bold">
                                Tell donors about the need
                            </h2>
                            <Field id="title" label="Title" required error={errors.title?.message} hint="10–150 characters, e.g. “New mattresses for 40 children”.">
                                <Input {...fieldA11y('title', errors.title?.message, true)} {...form.register('title')} />
                            </Field>
                            <Field id="category" label="Category" required error={errors.category?.message}>
                                <NativeSelect {...fieldA11y('category', errors.category?.message)} {...form.register('category')}>
                                    <option value="">Choose…</option>
                                    {Object.entries(CATEGORY_LABELS).map(([value, label]) => (
                                        <option key={value} value={value}>
                                            {label}
                                        </option>
                                    ))}
                                </NativeSelect>
                            </Field>
                            <Field id="description" label="Story" required error={errors.description?.message} hint="Who benefits, what the money buys and why it matters. Plain text.">
                                <Textarea rows={8} {...fieldA11y('description', errors.description?.message, true)} {...form.register('description')} />
                            </Field>
                        </section>
                    )}

                    {step === 2 && (
                        <section className="grid gap-5" aria-labelledby="plan-heading">
                            <h2 id="plan-heading" className="text-xl font-bold">
                                {type === 'weekly' ? 'Weekly plan' : 'Goal and milestones'}
                            </h2>
                            {type === 'weekly' ? <WeeklyPlan form={form} limits={limits} /> : <ProjectPlan form={form} limits={limits} />}
                        </section>
                    )}
                </form>

                {step === 3 && campaign && (
                    <section className="grid gap-5" aria-labelledby="files-heading">
                        <h2 id="files-heading" className="text-xl font-bold">
                            Images & documents
                        </h2>
                        <CampaignFiles campaign={campaign} editable />
                    </section>
                )}

                {step === 4 && campaign && (
                    <section className="grid gap-5" aria-labelledby="review-heading">
                        <h2 id="review-heading" className="text-xl font-bold">
                            Review & submit
                        </h2>
                        <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[180px_1fr]">
                            <dt className="text-muted-foreground">Title</dt>
                            <dd className="font-medium">{v.title}</dd>
                            <dt className="text-muted-foreground">Type</dt>
                            <dd className="font-medium">{v.type === 'weekly' ? 'Weekly needs' : 'Project'}</dd>
                            {v.type === 'project' ? (
                                <>
                                    <dt className="text-muted-foreground">Goal</dt>
                                    <dd className="font-medium">
                                        RM {senToRm(toSen(v.goal_myr) ?? 0n)} over {v.duration_days} days, {v.stages.length} milestone(s)
                                    </dd>
                                    {v.stages.map((s, i) => (
                                        <div key={i} className="contents">
                                            <dt className="text-muted-foreground">Milestone {i + 1}</dt>
                                            <dd>
                                                {s.title} · RM {senToRm(toSen(s.amount_myr) ?? 0n)} · {formatDate(s.expected_date)}
                                            </dd>
                                        </div>
                                    ))}
                                </>
                            ) : (
                                <>
                                    <dt className="text-muted-foreground">Plan</dt>
                                    <dd className="font-medium">
                                        RM {senToRm(toSen(v.weekly_amount_myr) ?? 0n)} a week for {v.weeks_count} weeks from {formatDate(v.start_date)}
                                    </dd>
                                    <dt className="text-muted-foreground">Items</dt>
                                    <dd>{v.items.map((i) => `${i.name} (${i.quantity} ${i.unit})`).join(', ')}</dd>
                                </>
                            )}
                        </dl>
                        <ul className="grid gap-2" aria-label="Before you submit">
                            {checklist.map((c) => (
                                <li key={c.text} className="flex items-center gap-2 text-sm">
                                    {c.ok ? <CheckCircle2 className="size-4 text-success" aria-hidden /> : <Circle className="size-4 text-muted-foreground" aria-hidden />}
                                    {c.text}
                                    <span className="sr-only">{c.ok ? '(done)' : '(missing)'}</span>
                                </li>
                            ))}
                        </ul>
                        {submitErrors.length > 0 && (
                            <div role="alert" className="grid gap-1 rounded-md border border-destructive/20 bg-destructive-soft px-3 py-2 text-sm text-destructive">
                                {submitErrors.map((e) => (
                                    <p key={e}>{e}</p>
                                ))}
                            </div>
                        )}
                        <p className="text-sm text-muted-foreground">
                            After you submit you cannot change the plan. The admin checks your documents, fixes the amounts at the exchange rate and creates the campaign on the blockchain.
                        </p>
                    </section>
                )}

                <div className="flex flex-wrap justify-between gap-3 border-t pt-5">
                    <div className="flex gap-2">
                        {step > 0 && (
                            <Button key="back" type="button" variant="outline" onClick={() => setStep((s) => s - 1)}>
                                <ArrowLeft aria-hidden />
                                Back
                            </Button>
                        )}
                        {!campaign && (
                            <Button asChild variant="ghost">
                                <Link to="/dashboard/campaigns">Cancel</Link>
                            </Button>
                        )}
                    </div>
                    {/* Distinct keys so React never turns one button into another mid-click (see F1 wizard fix). */}
                    {step < 2 && (
                        <Button key="next" type="button" onClick={() => void next()}>
                            Next
                            <ArrowRight aria-hidden />
                        </Button>
                    )}
                    {step === 2 && (
                        <Button key="save" type="button" onClick={() => void saveDraft()} disabled={save.isPending}>
                            <Save aria-hidden />
                            {save.isPending ? 'Saving…' : 'Save draft & continue'}
                        </Button>
                    )}
                    {step === 3 && (
                        <Button key="to-review" type="button" onClick={() => setStep(4)}>
                            Review
                            <ArrowRight aria-hidden />
                        </Button>
                    )}
                    {step === 4 && (
                        <Button key="submit" type="button" onClick={onSubmitForReview} disabled={submit.isPending}>
                            <Send aria-hidden />
                            {submit.isPending ? 'Submitting…' : 'Submit for review'}
                        </Button>
                    )}
                </div>
            </CardContent>
        </Card>
    );
}
