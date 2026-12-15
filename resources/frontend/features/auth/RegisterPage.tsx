import { zodResolver } from '@hookform/resolvers/zod';
import { Building2, HeartHandshake } from 'lucide-react';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Link } from 'react-router';
import { Field, FormError, fieldA11y } from '@/components/common/Field';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { applyServerErrors } from '@/lib/forms';
import { cn } from '@/lib/utils';
import { AuthCard } from './AuthCard';
import { useRegister } from './hooks';
import { type RegisterValues, registerSchema } from './schemas';

const FIELDS = ['role', 'name', 'email', 'password', 'password_confirmation', 'consent'] as const;

const ROLES = [
    { value: 'donor', title: 'Donate', text: 'Support verified welfare organisations with test funds.', icon: HeartHandshake },
    { value: 'fundraiser', title: 'Raise funds for an organisation', text: 'For JKM- or MAIN-registered organisations.', icon: Building2 },
] as const;

/** S05 Register (FR-UM-01). The role cannot be changed later. */
export function RegisterPage() {
    const register = useRegister();
    const [formError, setFormError] = useState<string | null>(null);
    const form = useForm<RegisterValues>({
        resolver: zodResolver(registerSchema),
        defaultValues: { role: undefined, name: '', email: '', password: '', password_confirmation: '', consent: false },
    });
    const { errors } = form.formState;

    const onSubmit = form.handleSubmit((values) => {
        setFormError(null);
        register.mutate(values, {
            // GuestOnly sends the new user to /verify-email once /auth/me holds them.
            onError: (error) => setFormError(applyServerErrors(form, error, FIELDS)),
        });
    });

    return (
        <AuthCard
            title="Create an account"
            description="It takes a minute. You will verify your email next."
            footer={
                <>
                    Already have an account?{' '}
                    <Link to="/login" className="font-semibold text-primary hover:underline">
                        Log in
                    </Link>
                </>
            }
        >
            <form onSubmit={onSubmit} noValidate className="grid gap-5">
                <FormError message={formError} />
                <fieldset className="grid gap-2">
                    <legend className="mb-2 text-sm font-medium">I want to</legend>
                    <Controller
                        control={form.control}
                        name="role"
                        render={({ field }) => (
                            <RadioGroup value={field.value ?? ''} onValueChange={field.onChange} aria-invalid={errors.role ? true : undefined} aria-describedby={errors.role ? 'role-error' : undefined}>
                                {ROLES.map(({ value, title, text, icon: Icon }) => (
                                    <Label
                                        key={value}
                                        htmlFor={`role-${value}`}
                                        className={cn('flex cursor-pointer items-start gap-3 rounded-xl border p-4 font-normal', field.value === value && 'border-primary bg-accent')}
                                    >
                                        <RadioGroupItem id={`role-${value}`} value={value} className="mt-0.5" />
                                        <Icon className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
                                        <span className="grid gap-1">
                                            <span className="font-semibold">{title}</span>
                                            <span className="text-sm text-muted-foreground">{text}</span>
                                        </span>
                                    </Label>
                                ))}
                            </RadioGroup>
                        )}
                    />
                    <p className="text-xs text-muted-foreground">You cannot change this later.</p>
                    {errors.role && (
                        <p id="role-error" className="text-sm text-destructive">
                            {errors.role.message}
                        </p>
                    )}
                </fieldset>
                <Field id="name" label="Full name" error={errors.name?.message}>
                    <Input autoComplete="name" {...fieldA11y('name', errors.name?.message)} {...form.register('name')} />
                </Field>
                <Field id="email" label="Email" error={errors.email?.message}>
                    <Input type="email" autoComplete="email" {...fieldA11y('email', errors.email?.message)} {...form.register('email')} />
                </Field>
                <Field id="password" label="Password" error={errors.password?.message} hint="At least 8 characters, with letters and numbers.">
                    <Input type="password" autoComplete="new-password" {...fieldA11y('password', errors.password?.message, true)} {...form.register('password')} />
                </Field>
                <Field id="password_confirmation" label="Confirm password" error={errors.password_confirmation?.message}>
                    <Input type="password" autoComplete="new-password" {...fieldA11y('password_confirmation', errors.password_confirmation?.message)} {...form.register('password_confirmation')} />
                </Field>
                <Controller
                    control={form.control}
                    name="consent"
                    render={({ field }) => (
                        <div className="grid gap-2">
                            <div className="flex items-start gap-3">
                                <Checkbox
                                    id="consent"
                                    checked={field.value}
                                    onCheckedChange={(v) => field.onChange(v === true)}
                                    className="mt-0.5"
                                    aria-invalid={errors.consent ? true : undefined}
                                    aria-describedby={errors.consent ? 'consent-error' : undefined}
                                />
                                <Label htmlFor="consent" className="leading-snug font-normal">
                                    I agree that CrowdChain stores and uses my personal data to run my account, as required by the Personal Data Protection Act 2010 (PDPA).
                                </Label>
                            </div>
                            {errors.consent && (
                                <p id="consent-error" className="text-sm text-destructive">
                                    {errors.consent.message}
                                </p>
                            )}
                        </div>
                    )}
                />
                <Button type="submit" size="lg" disabled={register.isPending}>
                    {register.isPending ? 'Creating account…' : 'Create account'}
                </Button>
            </form>
        </AuthCard>
    );
}
