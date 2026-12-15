import { Plus, Trash2 } from 'lucide-react';
import { useFieldArray, type UseFormReturn } from 'react-hook-form';
import { Field, fieldA11y } from '@/components/common/Field';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { addDays, type CampaignValues, type PlanLimits, senToRm, toSen } from './schema';
import { todayInMalaysia } from '@/features/organization/schema';

type Form = UseFormReturn<CampaignValues>;

function sum(values: string[]): bigint {
    return values.reduce((t, v) => t + (toSen(v) ?? 0n), 0n);
}

/** "Still to allocate: RM x" while typing (Q104). */
function Remaining({ target, allocated, label }: { target: bigint | null; allocated: bigint; label: string }) {
    if (target === null) return null;
    const left = target - allocated;
    return (
        <p className={cn('text-sm font-medium', left === 0n ? 'text-success' : 'text-warning')} aria-live="polite">
            {left === 0n ? `${label} match exactly.` : left > 0n ? `Still to allocate: RM ${senToRm(left)}` : `Over by RM ${senToRm(-left)}`}
        </p>
    );
}

function arrayError(form: Form, name: 'stages' | 'items'): string | undefined {
    const e = form.formState.errors[name] as { message?: string; root?: { message?: string } } | undefined;
    return e?.root?.message ?? e?.message;
}

export function ProjectPlan({ form, limits }: { form: Form; limits: PlanLimits }) {
    const { fields, append, remove } = useFieldArray({ control: form.control, name: 'stages' });
    const errors = form.formState.errors;
    const goal = toSen(form.watch('goal_myr') ?? '');
    const allocated = sum((form.watch('stages') ?? []).map((s) => s.amount_myr));
    const days = form.watch('duration_days');
    const deadline = /^\d+$/.test(days ?? '') ? addDays(todayInMalaysia(), Number(days)) : null;
    const listError = arrayError(form, 'stages');

    return (
        <div className="grid gap-5">
            <div className="grid gap-5 sm:grid-cols-2">
                <Field id="goal_myr" label="Goal (RM)" required error={errors.goal_myr?.message} hint={`RM ${limits.project_goal_myr.min.toLocaleString('en-MY')} – ${limits.project_goal_myr.max.toLocaleString('en-MY')}. Fixed at the exchange rate when the admin approves.`}>
                    <Input inputMode="decimal" {...fieldA11y('goal_myr', errors.goal_myr?.message, true)} {...form.register('goal_myr')} />
                </Field>
                <Field id="duration_days" label="Fundraising period (days)" required error={errors.duration_days?.message} hint={deadline ? `Donations close around ${deadline}.` : `${limits.project_duration_days.min}–${limits.project_duration_days.max} days.`}>
                    <Input inputMode="numeric" {...fieldA11y('duration_days', errors.duration_days?.message, true)} {...form.register('duration_days')} />
                </Field>
            </div>

            <fieldset className="grid gap-4">
                <legend className="mb-1 font-semibold">Milestones</legend>
                <p className="text-sm text-muted-foreground">
                    Each milestone is released only after the proof of spending for the previous one is approved. Dates must come after the fundraising period.
                </p>
                {fields.map((f, i) => {
                    const e = errors.stages?.[i];
                    return (
                        <div key={f.id} className="grid gap-4 rounded-xl border bg-muted/40 p-4">
                            <div className="flex items-center justify-between">
                                <p className="font-semibold">Milestone {i + 1}</p>
                                {fields.length > 1 && (
                                    <Button type="button" variant="ghost" size="sm" className="text-destructive" onClick={() => remove(i)} aria-label={`Remove milestone ${i + 1}`}>
                                        <Trash2 aria-hidden />
                                    </Button>
                                )}
                            </div>
                            <Field id={`stages.${i}.title`} label="What will this milestone pay for?" required error={e?.title?.message}>
                                <Input {...fieldA11y(`stages.${i}.title`, e?.title?.message)} {...form.register(`stages.${i}.title`)} />
                            </Field>
                            <Field id={`stages.${i}.description`} label="Details (optional)" error={e?.description?.message}>
                                <Textarea rows={2} {...fieldA11y(`stages.${i}.description`, e?.description?.message)} {...form.register(`stages.${i}.description`)} />
                            </Field>
                            <div className="grid gap-4 sm:grid-cols-2">
                                <Field id={`stages.${i}.amount_myr`} label="Amount (RM)" required error={e?.amount_myr?.message}>
                                    <Input inputMode="decimal" {...fieldA11y(`stages.${i}.amount_myr`, e?.amount_myr?.message)} {...form.register(`stages.${i}.amount_myr`)} />
                                </Field>
                                <Field id={`stages.${i}.expected_date`} label="Expected date" required error={e?.expected_date?.message}>
                                    <Input type="date" min={deadline ?? undefined} {...fieldA11y(`stages.${i}.expected_date`, e?.expected_date?.message)} {...form.register(`stages.${i}.expected_date`)} />
                                </Field>
                            </div>
                        </div>
                    );
                })}
                <Remaining target={goal} allocated={allocated} label="Milestones and goal" />
                {listError && (
                    <p role="alert" className="text-sm text-destructive">
                        {listError}
                    </p>
                )}
                {fields.length < limits.project_stages.max && (
                    <Button type="button" variant="outline" className="w-fit" onClick={() => append({ title: '', description: '', amount_myr: '', expected_date: '' })}>
                        <Plus aria-hidden />
                        Add milestone
                    </Button>
                )}
            </fieldset>
        </div>
    );
}

export function WeeklyPlan({ form, limits }: { form: Form; limits: PlanLimits }) {
    const { fields, append, remove } = useFieldArray({ control: form.control, name: 'items' });
    const errors = form.formState.errors;
    const weekly = toSen(form.watch('weekly_amount_myr') ?? '');
    const allocated = sum((form.watch('items') ?? []).map((i) => i.est_price_myr));
    const listError = arrayError(form, 'items');
    const weeks = Number(form.watch('weeks_count'));

    return (
        <div className="grid gap-5">
            <div className="grid gap-5 sm:grid-cols-3">
                <Field id="weekly_amount_myr" label="Amount per week (RM)" required error={errors.weekly_amount_myr?.message} hint={`RM ${limits.weekly_amount_myr.min} – ${limits.weekly_amount_myr.max.toLocaleString('en-MY')}`}>
                    <Input inputMode="decimal" {...fieldA11y('weekly_amount_myr', errors.weekly_amount_myr?.message, true)} {...form.register('weekly_amount_myr')} />
                </Field>
                <Field id="weeks_count" label="Number of weeks" required error={errors.weeks_count?.message} hint={`${limits.weekly_weeks.min}–${limits.weekly_weeks.max} weeks`}>
                    <Input inputMode="numeric" {...fieldA11y('weeks_count', errors.weeks_count?.message, true)} {...form.register('weeks_count')} />
                </Field>
                <Field id="start_date" label="First release date" required error={errors.start_date?.message} hint="Then every 7 days at 00:00 Malaysia time.">
                    <Input type="date" min={addDays(todayInMalaysia(), 1)} {...fieldA11y('start_date', errors.start_date?.message, true)} {...form.register('start_date')} />
                </Field>
            </div>
            {weekly !== null && weeks > 0 && <p className="text-sm text-muted-foreground">Total goal: RM {senToRm(weekly * BigInt(weeks))}</p>}

            <fieldset className="grid gap-3">
                <legend className="mb-1 font-semibold">Items bought each week</legend>
                {fields.map((f, i) => {
                    const e = errors.items?.[i];
                    return (
                        <div key={f.id} className="grid gap-3 rounded-xl border bg-muted/40 p-3 sm:grid-cols-[2fr_1fr_1fr_1fr_auto] sm:items-start">
                            <Field id={`items.${i}.name`} label="Item" error={e?.name?.message}>
                                <Input {...fieldA11y(`items.${i}.name`, e?.name?.message)} {...form.register(`items.${i}.name`)} />
                            </Field>
                            <Field id={`items.${i}.quantity`} label="Quantity" error={e?.quantity?.message}>
                                <Input inputMode="decimal" {...fieldA11y(`items.${i}.quantity`, e?.quantity?.message)} {...form.register(`items.${i}.quantity`)} />
                            </Field>
                            <Field id={`items.${i}.unit`} label="Unit" error={e?.unit?.message}>
                                <Input placeholder="kg" {...fieldA11y(`items.${i}.unit`, e?.unit?.message)} {...form.register(`items.${i}.unit`)} />
                            </Field>
                            <Field id={`items.${i}.est_price_myr`} label="Price (RM)" error={e?.est_price_myr?.message}>
                                <Input inputMode="decimal" {...fieldA11y(`items.${i}.est_price_myr`, e?.est_price_myr?.message)} {...form.register(`items.${i}.est_price_myr`)} />
                            </Field>
                            {fields.length > 1 && (
                                <Button type="button" variant="ghost" size="sm" className="text-destructive sm:mt-7" onClick={() => remove(i)} aria-label={`Remove item ${i + 1}`}>
                                    <Trash2 aria-hidden />
                                </Button>
                            )}
                        </div>
                    );
                })}
                <Remaining target={weekly} allocated={allocated} label="Items and weekly amount" />
                {listError && (
                    <p role="alert" className="text-sm text-destructive">
                        {listError}
                    </p>
                )}
                {fields.length < 30 && (
                    <Button type="button" variant="outline" className="w-fit" onClick={() => append({ name: '', quantity: '', unit: '', est_price_myr: '' })}>
                        <Plus aria-hidden />
                        Add item
                    </Button>
                )}
            </fieldset>
        </div>
    );
}
