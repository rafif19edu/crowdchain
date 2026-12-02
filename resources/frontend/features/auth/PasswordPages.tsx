import { zodResolver } from '@hookform/resolvers/zod';
import { CheckCircle2 } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { Field, FormError, fieldA11y } from '@/components/common/Field';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { applyServerErrors } from '@/lib/forms';
import { AuthCard } from './AuthCard';
import { useForgotPassword, useResetPassword } from './hooks';
import { type ForgotValues, forgotSchema, type ResetValues, resetSchema } from './schemas';

/** FR-UM-04: ask for a reset link. The answer is the same whether or not the email exists. */
export function ForgotPasswordPage() {
    const forgot = useForgotPassword();
    const [sent, setSent] = useState<string | null>(null);
    const [formError, setFormError] = useState<string | null>(null);
    const form = useForm<ForgotValues>({ resolver: zodResolver(forgotSchema), defaultValues: { email: '' } });
    const error = form.formState.errors.email?.message;

    const onSubmit = form.handleSubmit((values) => {
        setFormError(null);
        forgot.mutate(values, {
            onSuccess: (message) => setSent(message ?? 'If that email is registered, a reset link is on its way.'),
            onError: (e) => setFormError(applyServerErrors(form, e, ['email'])),
        });
    });

    return (
        <AuthCard
            title="Forgot password"
            description="Enter your email and we will send you a link to choose a new password."
            footer={
                <Link to="/login" className="font-semibold text-primary hover:underline">
                    Back to log in
                </Link>
            }
        >
            {sent ? (
                <Alert variant="success">
                    <CheckCircle2 aria-hidden />
                    <AlertDescription>
                        <p>{sent}</p>
                        <p>The link works for 60 minutes. Check your spam folder too.</p>
                    </AlertDescription>
                </Alert>
            ) : (
                <form onSubmit={onSubmit} noValidate className="grid gap-5">
                    <FormError message={formError} />
                    <Field id="email" label="Email" error={error}>
                        <Input type="email" autoComplete="email" {...fieldA11y('email', error)} {...form.register('email')} />
                    </Field>
                    <Button type="submit" size="lg" disabled={forgot.isPending}>
                        {forgot.isPending ? 'Sending…' : 'Send reset link'}
                    </Button>
                </form>
            )}
        </AuthCard>
    );
}

/** FR-UM-04: the page the emailed link opens (/reset-password?token=…&email=…). */
export function ResetPasswordPage() {
    const [params] = useSearchParams();
    const navigate = useNavigate();
    const reset = useResetPassword();
    const token = params.get('token') ?? '';
    const [formError, setFormError] = useState<string | null>(null);
    const form = useForm<ResetValues>({ resolver: zodResolver(resetSchema), defaultValues: { email: params.get('email') ?? '', password: '', password_confirmation: '' } });
    const { errors } = form.formState;

    if (!token) {
        return (
            <AuthCard title="Reset password">
                <FormError message="This reset link is incomplete. Open the link from your email again, or ask for a new one." />
                <Button asChild variant="soft" className="mt-4 w-full">
                    <Link to="/forgot-password">Ask for a new link</Link>
                </Button>
            </AuthCard>
        );
    }

    const onSubmit = form.handleSubmit((values) => {
        setFormError(null);
        reset.mutate(
            { ...values, token },
            {
                onSuccess: (message) => {
                    toast.success(message ?? 'Password reset. You can log in now.');
                    void navigate('/login', { replace: true });
                },
                onError: (e) => setFormError(applyServerErrors(form, e, ['email', 'password', 'password_confirmation'])),
            },
        );
    });

    return (
        <AuthCard title="Choose a new password">
            <form onSubmit={onSubmit} noValidate className="grid gap-5">
                <FormError message={formError} />
                <Field id="email" label="Email" error={errors.email?.message}>
                    <Input type="email" autoComplete="email" {...fieldA11y('email', errors.email?.message)} {...form.register('email')} />
                </Field>
                <Field id="password" label="New password" error={errors.password?.message} hint="At least 8 characters, with letters and numbers.">
                    <Input type="password" autoComplete="new-password" {...fieldA11y('password', errors.password?.message, true)} {...form.register('password')} />
                </Field>
                <Field id="password_confirmation" label="Confirm new password" error={errors.password_confirmation?.message}>
                    <Input type="password" autoComplete="new-password" {...fieldA11y('password_confirmation', errors.password_confirmation?.message)} {...form.register('password_confirmation')} />
                </Field>
                <Button type="submit" size="lg" disabled={reset.isPending}>
                    {reset.isPending ? 'Saving…' : 'Reset password'}
                </Button>
            </form>
        </AuthCard>
    );
}
