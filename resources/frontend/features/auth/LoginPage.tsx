import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Link } from 'react-router';
import { Field, FormError, fieldA11y } from '@/components/common/Field';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { applyServerErrors } from '@/lib/forms';
import { AuthCard } from './AuthCard';
import { useLogin } from './hooks';
import { type LoginValues, loginSchema } from './schemas';

/** S05 Log in (FR-UM-02). */
export function LoginPage() {
    const login = useLogin();
    const [formError, setFormError] = useState<string | null>(null);
    const form = useForm<LoginValues>({ resolver: zodResolver(loginSchema), defaultValues: { email: '', password: '', remember: false } });
    const { errors } = form.formState;

    const onSubmit = form.handleSubmit((values) => {
        setFormError(null);
        login.mutate(values, {
            // GuestOnly sends the user on once /auth/me holds them.
            onError: (error) => setFormError(applyServerErrors(form, error, ['email', 'password'])),
        });
    });

    return (
        <AuthCard
            title="Log in"
            description="Welcome back to CrowdChain."
            footer={
                <>
                    New to CrowdChain?{' '}
                    <Link to="/register" className="font-semibold text-primary hover:underline">
                        Create an account
                    </Link>
                </>
            }
        >
            <form onSubmit={onSubmit} noValidate className="grid gap-5">
                <FormError message={formError} />
                <Field id="email" label="Email" error={errors.email?.message}>
                    <Input type="email" autoComplete="email" {...fieldA11y('email', errors.email?.message)} {...form.register('email')} />
                </Field>
                <Field id="password" label="Password" error={errors.password?.message}>
                    <Input type="password" autoComplete="current-password" {...fieldA11y('password', errors.password?.message)} {...form.register('password')} />
                </Field>
                <div className="flex items-center justify-between gap-4">
                    <Controller
                        control={form.control}
                        name="remember"
                        render={({ field }) => (
                            <div className="flex items-center gap-2">
                                <Checkbox id="remember" checked={field.value} onCheckedChange={(v) => field.onChange(v === true)} />
                                <Label htmlFor="remember" className="font-normal">
                                    Remember me
                                </Label>
                            </div>
                        )}
                    />
                    <Link to="/forgot-password" className="text-sm font-medium text-primary hover:underline">
                        Forgot password?
                    </Link>
                </div>
                <Button type="submit" size="lg" disabled={login.isPending}>
                    {login.isPending ? 'Logging in…' : 'Log in'}
                </Button>
            </form>
        </AuthCard>
    );
}
