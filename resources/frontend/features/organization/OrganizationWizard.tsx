import type * as React from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, ArrowRight, Lock } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Controller, type FieldPath, useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { Field, FormError, fieldA11y } from '@/components/common/Field';
import { FileUpload, type FileRules } from '@/components/common/FileUpload';
import { Stepper } from '@/components/common/Stepper';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Textarea } from '@/components/ui/textarea';
import { useMetaOptions } from '@/features/meta/hooks';
import { applyServerErrors } from '@/lib/forms';
import { cn } from '@/lib/utils';
import { AUTHORITY_LABELS, INSTITUTION_LABELS, type Organization } from '@/types/organization';
import { useSubmitOrganization } from './hooks';
import { ALL_FIELDS, type OrganizationValues, STEP_FIELDS, organizationSchema, toFormData } from './schema';

const STEPS = ['Organisation', 'Bank account', 'Person in charge', 'Review & submit'];

const BANKS = ['Maybank', 'CIMB Bank', 'Public Bank', 'RHB Bank', 'Hong Leong Bank', 'AmBank', 'Bank Islam', 'Bank Muamalat', 'Bank Rakyat', 'BSN', 'Affin Bank', 'Alliance Bank', 'OCBC Bank', 'UOB Malaysia', 'HSBC Malaysia', 'Agrobank'];

function defaults(org: Organization | null): OrganizationValues {
    return {
        registration_authority: org?.registration_authority ?? (undefined as unknown as 'jkm'),
        main_state: org?.main_state ?? '',
        institution_category: org?.institution_category ?? (undefined as unknown as 'tahfiz'),
        name: org?.name ?? '',
        registration_no: org?.registration_no ?? '',
        ros_ssm_no: org?.ros_ssm_no ?? '',
        registration_date: org?.registration_date ?? '',
        expiry_date: org?.expiry_date ?? '',
        address: org?.address ?? '',
        postcode: org?.postcode ?? '',
        district: org?.district ?? '',
        state: org?.state ?? '',
        phone: org?.phone ?? '',
        email: org?.email ?? '',
        beneficiaries_count: org ? String(org.beneficiaries_count) : '',
        registration_certificate: [],
        premises_photos: [],
        bank_name: org?.bank.name ?? '',
        bank_account_no: org?.bank.account_no ?? '',
        bank_account_holder: org?.bank.account_holder ?? '',
        bank_proof: [],
        pic_name: org?.pic.name ?? '',
        pic_ic_no: org?.pic.ic_no ?? '',
        pic_position: org?.pic.position ?? '',
        pic_phone: org?.pic.phone ?? '',
        pic_email: org?.pic.email ?? '',
        pic_letter: [],
    };
}

function Summary({ rows }: { rows: [string, React.ReactNode][] }) {
    return (
        <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-[200px_1fr]">
            {rows.map(([k, v]) => (
                <div key={k} className="contents">
                    <dt className="text-sm text-muted-foreground">{k}</dt>
                    <dd className="text-sm font-medium break-words">{v || '—'}</dd>
                </div>
            ))}
        </dl>
    );
}

interface WizardProps {
    /** The existing application when editing (pending or rejected), else null. */
    existing: Organization | null;
    onDone: () => void;
    onCancel?: () => void;
}

/** S08 Organisation verification: 4 steps, one multipart submit at the end (Q92). */
export function OrganizationWizard({ existing, onDone, onCancel }: WizardProps) {
    const { data: meta } = useMetaOptions();
    const submit = useSubmitOrganization();
    const isNew = existing === null;
    const schema = useMemo(() => organizationSchema(isNew), [isNew]);
    const form = useForm<OrganizationValues>({ resolver: zodResolver(schema), defaultValues: defaults(existing), mode: 'onTouched' });
    const { errors } = form.formState;
    const [step, setStep] = useState(0);
    const [formError, setFormError] = useState<string | null>(null);

    const states = meta?.states ?? [];
    const uploads = meta?.uploads ?? { max_kb: 5120, mimes: ['pdf', 'jpg', 'jpeg', 'png'] };
    const docRules: FileRules = { extensions: uploads.mimes, maxKb: uploads.max_kb };
    const photoRules: FileRules = { extensions: ['jpg', 'jpeg', 'png'], maxKb: uploads.max_kb, maxFiles: 3 };
    const existingDocs = (type: string) => (existing?.documents ?? []).filter((d) => d.type === type).map((d) => d.original_name);

    const invalidSteps = STEP_FIELDS.map((fields, i) => (fields.some((f) => errors[f]) ? i : -1)).filter((i) => i >= 0);
    const authority = form.watch('registration_authority');
    const err = (name: keyof OrganizationValues) => errors[name]?.message as string | undefined;

    const text = (name: FieldPath<OrganizationValues>, label: string, props: React.ComponentProps<typeof Input> = {}, hint?: string) => (
        <Field id={`org-${name}`} label={label} error={err(name as keyof OrganizationValues)} hint={hint} required={props.required ?? true}>
            <Input {...fieldA11y(`org-${name}`, err(name as keyof OrganizationValues), !!hint)} {...props} required={undefined} {...form.register(name)} />
        </Field>
    );

    const select = (name: FieldPath<OrganizationValues>, label: string, options: [string, string][]) => (
        <Field id={`org-${name}`} label={label} error={err(name as keyof OrganizationValues)} required>
            <NativeSelect {...fieldA11y(`org-${name}`, err(name as keyof OrganizationValues))} {...form.register(name)}>
                <option value="">Choose…</option>
                {options.map(([value, text]) => (
                    <option key={value} value={value}>
                        {text}
                    </option>
                ))}
            </NativeSelect>
        </Field>
    );

    const fileField = (name: 'registration_certificate' | 'bank_proof' | 'pic_letter' | 'premises_photos', label: string, rules: FileRules, docType: string, hint?: string) => (
        <Controller
            control={form.control}
            name={name}
            render={({ field }) => (
                <FileUpload
                    label={label}
                    files={field.value}
                    onChange={field.onChange}
                    rules={rules}
                    error={err(name)}
                    hint={hint}
                    required={isNew}
                    existing={existingDocs(docType)}
                    visibility={name === 'premises_photos' ? 'public' : 'private'}
                />
            )}
        />
    );

    const next = async () => {
        const fields = STEP_FIELDS[step] ?? [];
        if (await form.trigger(fields as FieldPath<OrganizationValues>[], { shouldFocus: true })) setStep((s) => s + 1);
    };

    const onSubmit = form.handleSubmit(
        (values) => {
            setFormError(null);
            submit.mutate(toFormData(values), {
                onSuccess: (res) => {
                    toast.success(res.message ?? 'Submitted for verification.');
                    onDone();
                },
                onError: (error) => {
                    setFormError(applyServerErrors(form, error, ALL_FIELDS));
                    const first = STEP_FIELDS.findIndex((fields) => fields.some((f) => form.getFieldState(f).error));
                    if (first >= 0) setStep(first);
                },
            });
        },
        () => {
            const first = STEP_FIELDS.findIndex((fields) => fields.some((f) => form.getFieldState(f).error));
            if (first >= 0) setStep(first);
        },
    );

    const v = form.watch();

    return (
        <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
            <Card>
                <CardContent className="grid gap-6">
                    <Stepper steps={STEPS} current={step} invalid={invalidSteps} />
                    <Alert variant="info">
                        <Lock aria-hidden />
                        <AlertDescription>
                            <p>For your privacy, nothing is saved until you submit on the last step. Reloading the page clears the form.</p>
                        </AlertDescription>
                    </Alert>
                    <FormError message={formError} />

                    <form noValidate onSubmit={onSubmit} className="grid gap-5">
                        {step === 0 && (
                            <section aria-labelledby="step-org" className="grid gap-5">
                                <h2 id="step-org" className="text-xl font-bold">
                                    Organisation
                                </h2>
                                <Controller
                                    control={form.control}
                                    name="registration_authority"
                                    render={({ field }) => (
                                        <fieldset className="grid gap-2">
                                            <legend className="mb-2 text-sm font-medium">
                                                Registered with <span className="text-destructive" aria-hidden>*</span>
                                            </legend>
                                            <RadioGroup value={field.value ?? ''} onValueChange={field.onChange} className="sm:grid-cols-2" aria-describedby={err('registration_authority') ? 'org-authority-error' : undefined}>
                                                {(['jkm', 'main'] as const).map((value) => (
                                                    <Label key={value} htmlFor={`authority-${value}`} className={cn('flex cursor-pointer items-center gap-3 rounded-xl border p-4 leading-snug font-normal', field.value === value && 'border-primary bg-accent')}>
                                                        <RadioGroupItem id={`authority-${value}`} value={value} />
                                                        {AUTHORITY_LABELS[value]}
                                                    </Label>
                                                ))}
                                            </RadioGroup>
                                            {err('registration_authority') && (
                                                <p id="org-authority-error" className="text-sm text-destructive">
                                                    {err('registration_authority')}
                                                </p>
                                            )}
                                        </fieldset>
                                    )}
                                />
                                <div className="grid gap-5 sm:grid-cols-2">
                                    {authority === 'main' && select('main_state', 'Islamic religious council of', states.map((s) => [s, s]))}
                                    {select('institution_category', 'Institution type', Object.entries(INSTITUTION_LABELS))}
                                </div>
                                {text('name', 'Organisation name (as on the certificate)')}
                                <div className="grid gap-5 sm:grid-cols-2">
                                    {text('registration_no', 'Registration number')}
                                    {text('ros_ssm_no', 'ROS / SSM number (optional)', { required: false })}
                                    {text('registration_date', 'Registration date', { type: 'date' })}
                                    {text('expiry_date', 'Certificate expiry date', { type: 'date' }, 'You will be reminded 30 days before it expires.')}
                                </div>
                                <Field id="org-address" label="Address" error={err('address')} required>
                                    <Textarea rows={3} {...fieldA11y('org-address', err('address'))} {...form.register('address')} />
                                </Field>
                                <div className="grid gap-5 sm:grid-cols-3">
                                    {text('postcode', 'Postcode', { inputMode: 'numeric', maxLength: 5 })}
                                    {text('district', 'District')}
                                    {select('state', 'State', states.map((s) => [s, s]))}
                                </div>
                                <div className="grid gap-5 sm:grid-cols-3">
                                    {text('phone', 'Phone', { type: 'tel' })}
                                    {text('email', 'Email', { type: 'email' })}
                                    {text('beneficiaries_count', 'Number of beneficiaries', { inputMode: 'numeric' })}
                                </div>
                                {fileField('registration_certificate', 'Registration certificate', docRules, 'registration_certificate')}
                                {fileField('premises_photos', 'Photos of the premises (1–3)', photoRules, 'premises_photo', 'Shown on your public organisation profile; the admin also uses them to confirm the premises exist.')}
                            </section>
                        )}

                        {step === 1 && (
                            <section aria-labelledby="step-bank" className="grid gap-5">
                                <h2 id="step-bank" className="text-xl font-bold">
                                    Bank account
                                </h2>
                                <p className="text-sm text-muted-foreground">The account must be in the organisation&apos;s name. It is used when you convert released funds to ringgit.</p>
                                {text('bank_name', 'Bank', { list: 'bank-names', autoComplete: 'off' })}
                                <datalist id="bank-names">
                                    {BANKS.map((b) => (
                                        <option key={b} value={b} />
                                    ))}
                                </datalist>
                                <div className="grid gap-5 sm:grid-cols-2">
                                    {text('bank_account_no', 'Account number', { inputMode: 'numeric' }, 'Digits only.')}
                                    {text('bank_account_holder', 'Account holder name')}
                                </div>
                                {fileField('bank_proof', 'Bank statement or account confirmation', docRules, 'bank_proof')}
                            </section>
                        )}

                        {step === 2 && (
                            <section aria-labelledby="step-pic" className="grid gap-5">
                                <h2 id="step-pic" className="text-xl font-bold">
                                    Person in charge
                                </h2>
                                <div className="grid gap-5 sm:grid-cols-2">
                                    {text('pic_name', 'Full name (as on IC)')}
                                    {text('pic_ic_no', 'IC number', {}, 'Stored encrypted and shown only to the admin.')}
                                    {text('pic_position', 'Position')}
                                    {text('pic_phone', 'Phone', { type: 'tel' })}
                                    {text('pic_email', 'Email', { type: 'email' })}
                                </div>
                                {fileField('pic_letter', 'Authorisation letter from the organisation', docRules, 'pic_letter')}
                            </section>
                        )}

                        {step === 3 && (
                            <section aria-labelledby="step-review" className="grid gap-6">
                                <h2 id="step-review" className="text-xl font-bold">
                                    Review &amp; submit
                                </h2>
                                <Summary
                                    rows={[
                                        ['Registered with', v.registration_authority ? AUTHORITY_LABELS[v.registration_authority] : ''],
                                        ...(v.registration_authority === 'main' ? ([['Council state', v.main_state]] as [string, string][]) : []),
                                        ['Institution type', v.institution_category ? INSTITUTION_LABELS[v.institution_category] : ''],
                                        ['Name', v.name],
                                        ['Registration no.', v.registration_no],
                                        ['Registered / expires', `${v.registration_date} → ${v.expiry_date}`],
                                        ['Address', `${v.address}, ${v.postcode} ${v.district}, ${v.state}`],
                                        ['Contact', `${v.phone} · ${v.email}`],
                                        ['Beneficiaries', v.beneficiaries_count],
                                        ['Bank', `${v.bank_name} · ${v.bank_account_no} · ${v.bank_account_holder}`],
                                        ['Person in charge', `${v.pic_name} (${v.pic_position}) · ${v.pic_phone} · ${v.pic_email}`],
                                        [
                                            'New files',
                                            [...v.registration_certificate, ...v.premises_photos, ...v.bank_proof, ...v.pic_letter].map((f) => f.name).join(', ') ||
                                                (isNew ? '' : 'None — the files already uploaded are kept'),
                                        ],
                                    ]}
                                />
                                <p className="text-sm text-muted-foreground">The admin checks your details against the certificate. You will get an email when it is reviewed.</p>
                            </section>
                        )}

                        <div className="flex flex-wrap justify-between gap-3 border-t pt-5">
                            <div className="flex gap-2">
                                {step > 0 && (
                                    <Button type="button" variant="outline" onClick={() => setStep((s) => s - 1)}>
                                        <ArrowLeft aria-hidden />
                                        Back
                                    </Button>
                                )}
                                {onCancel && (
                                    <Button type="button" variant="ghost" onClick={onCancel}>
                                        Cancel
                                    </Button>
                                )}
                            </div>
                            {/* Different keys: React must not reuse the Next <button> as the submit
                                button, or the click that opens the review step would also submit. */}
                            {step < 3 ? (
                                <Button key="next" type="button" onClick={() => void next()}>
                                    Next
                                    <ArrowRight aria-hidden />
                                </Button>
                            ) : (
                                <Button key="submit" type="submit" disabled={submit.isPending}>
                                    {submit.isPending ? 'Submitting…' : isNew ? 'Submit for verification' : 'Resubmit for verification'}
                                </Button>
                            )}
                        </div>
                    </form>
                </CardContent>
            </Card>

            <aside className="grid content-start gap-4 text-sm">
                <Card className="gap-3 py-5">
                    <CardContent className="grid gap-2">
                        <h2 className="font-semibold">What the admin checks</h2>
                        <ul className="grid list-disc gap-1 pl-5 text-muted-foreground">
                            <li>The certificate matches the name and number you typed, and is still valid.</li>
                            <li>The bank account is in the organisation&apos;s name.</li>
                            <li>The person in charge is authorised by the organisation.</li>
                            <li>The premises photos look like a real care centre or school.</li>
                        </ul>
                    </CardContent>
                </Card>
                <Card className="gap-3 py-5">
                    <CardContent className="grid gap-2">
                        <h2 className="font-semibold">Your privacy</h2>
                        <p className="text-muted-foreground">Documents, the IC number and the bank account are visible only to you and the CrowdChain admin. Only the premises photos appear on your public profile. Nothing personal is written to the blockchain.</p>
                    </CardContent>
                </Card>
            </aside>
        </div>
    );
}
