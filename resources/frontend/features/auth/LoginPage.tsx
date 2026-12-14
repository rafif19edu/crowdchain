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

/**
 * Local development only: accounts from database/seeders/DevSeeder.php (and the
 * admin email from .env). Only read inside `import.meta.env.DEV` below, so a
 * production build drops them. The admin password is never put here.
 */
const DEV_PASSWORD = 'Dev-Password-123';
const DEV_ACCOUNTS: { label: string; email: string; password?: string }[] = [
    { label: 'Admin', email: import.meta.env.VITE_DEV_ADMIN_EMAIL ?? '' },
    { label: 'Donor', email: 'donor@crowdchain.test', password: DEV_PASSWORD },
    { label: 'NGO', email: 'ngo@crowdchain.test', password: DEV_PASSWORD },
];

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

    // Dev quick fill: fill the form and log in through the normal login call.
    const quickFill = (account: (typeof DEV_ACCOUNTS)[number]) => {
        form.setValue('email', account.email);
        form.setValue('password', account.password ?? '');
        if (account.password) {
            void onSubmit();
        } else {
            form.setFocus('password');
        }
    };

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
                {import.meta.env.DEV && (
                    <div className="grid gap-2 rounded-md border border-dashed p-3">
                        <p className="text-xs text-muted-foreground">Dev quick fill (local only)</p>
                        <div className="flex gap-2">
                            {DEV_ACCOUNTS.map((account) => (
                                <Button key={account.label} type="button" variant="outline" size="sm" disabled={login.isPending} onClick={() => quickFill(account)}>
                                    {account.label}
                                </Button>
                            ))}
                        </div>
                    </div>
                )}
            </form>
        </AuthCard>
    );
}
