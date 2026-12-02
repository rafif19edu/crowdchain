import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Field, FormError, fieldA11y } from '@/components/common/Field';
import { PageHeader } from '@/components/common/PageHeader';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useMe } from '@/features/auth/hooks';
import { passwordRule, passwordsMatch } from '@/features/auth/schemas';
import { WalletCard } from '@/features/wallet/WalletCard';
import { apiSend } from '@/lib/api/client';
import { applyServerErrors } from '@/lib/forms';
import { queryKeys } from '@/lib/query-keys';
import type { User } from '@/types/user';

const profileSchema = z.object({
    name: z.string().trim().min(1, 'Enter your name.').max(120, 'Use at most 120 characters.'),
    email: z.string().trim().min(1, 'Enter your email address.').email('Enter a valid email address.'),
    phone: z
        .string()
        .trim()
        .refine((v) => v === '' || /^[0-9+\-\s]{7,20}$/.test(v), 'Use 7–20 digits; spaces, + and - are allowed.'),
});

const passwordSchema = z
    .object({ current_password: z.string().min(1, 'Enter your current password.'), password: passwordRule, password_confirmation: z.string() })
    .refine((v) => v.password === v.password_confirmation, passwordsMatch);

type ProfileValues = z.infer<typeof profileSchema>;
type PasswordValues = z.infer<typeof passwordSchema>;

function ProfileForm({ user }: { user: User }) {
    const queryClient = useQueryClient();
    const [formError, setFormError] = useState<string | null>(null);
    const form = useForm<ProfileValues>({ resolver: zodResolver(profileSchema), defaultValues: { name: user.name, email: user.email, phone: user.phone ?? '' } });
    const { errors, isDirty } = form.formState;
    const save = useMutation({
        mutationFn: (values: ProfileValues) => apiSend<User>('patch', 'profile', { ...values, phone: values.phone === '' ? null : values.phone }),
        onSuccess: (res) => {
            queryClient.setQueryData(queryKeys.me, res.data);
            form.reset({ name: res.data.name, email: res.data.email, phone: res.data.phone ?? '' });
            toast.success(res.message ?? 'Profile updated.');
        },
        onError: (e) => setFormError(applyServerErrors(form, e, ['name', 'email', 'phone'])),
    });

    return (
        <Card>
            <CardHeader>
                <CardTitle>Your details</CardTitle>
                <CardDescription>Changing your email asks you to verify the new address.</CardDescription>
            </CardHeader>
            <CardContent>
                <form
                    noValidate
                    className="grid gap-5"
                    onSubmit={form.handleSubmit((v) => {
                        setFormError(null);
                        save.mutate(v);
                    })}
                >
                    <FormError message={formError} />
                    <Field id="profile-name" label="Full name" error={errors.name?.message}>
                        <Input autoComplete="name" {...fieldA11y('profile-name', errors.name?.message)} {...form.register('name')} />
                    </Field>
                    <Field id="profile-email" label="Email" error={errors.email?.message}>
                        <Input type="email" autoComplete="email" {...fieldA11y('profile-email', errors.email?.message)} {...form.register('email')} />
                    </Field>
                    <Field id="profile-phone" label="Phone (optional)" error={errors.phone?.message}>
                        <Input type="tel" autoComplete="tel" {...fieldA11y('profile-phone', errors.phone?.message)} {...form.register('phone')} />
                    </Field>
                    <Button type="submit" className="w-fit" disabled={!isDirty || save.isPending}>
                        {save.isPending ? 'Saving…' : 'Save changes'}
                    </Button>
                </form>
            </CardContent>
        </Card>
    );
}

function PasswordForm() {
    const [formError, setFormError] = useState<string | null>(null);
    const form = useForm<PasswordValues>({ resolver: zodResolver(passwordSchema), defaultValues: { current_password: '', password: '', password_confirmation: '' } });
    const { errors } = form.formState;
    const save = useMutation({
        mutationFn: (values: PasswordValues) => apiSend<null>('put', 'profile/password', values),
        onSuccess: (res) => {
            form.reset();
            toast.success(res.message ?? 'Password changed.');
        },
        onError: (e) => setFormError(applyServerErrors(form, e, ['current_password', 'password', 'password_confirmation'])),
    });

    return (
        <Card>
            <CardHeader>
                <CardTitle>Change password</CardTitle>
            </CardHeader>
            <CardContent>
                <form
                    noValidate
                    className="grid gap-5"
                    onSubmit={form.handleSubmit((v) => {
                        setFormError(null);
                        save.mutate(v);
                    })}
                >
                    <FormError message={formError} />
                    <Field id="current_password" label="Current password" error={errors.current_password?.message}>
                        <Input type="password" autoComplete="current-password" {...fieldA11y('current_password', errors.current_password?.message)} {...form.register('current_password')} />
                    </Field>
                    <Field id="new_password" label="New password" error={errors.password?.message} hint="At least 8 characters, with letters and numbers.">
                        <Input type="password" autoComplete="new-password" {...fieldA11y('new_password', errors.password?.message, true)} {...form.register('password')} />
                    </Field>
                    <Field id="new_password_confirmation" label="Confirm new password" error={errors.password_confirmation?.message}>
                        <Input type="password" autoComplete="new-password" {...fieldA11y('new_password_confirmation', errors.password_confirmation?.message)} {...form.register('password_confirmation')} />
                    </Field>
                    <Button type="submit" variant="secondary" className="w-fit" disabled={save.isPending}>
                        {save.isPending ? 'Saving…' : 'Change password'}
                    </Button>
                </form>
            </CardContent>
        </Card>
    );
}

/** /dashboard/profile — details, password and wallet (FR-UM-05, FR-UM-13). */
export function ProfilePage() {
    const { data: user } = useMe();
    if (!user) return null;

    return (
        <div className="space-y-6">
            <PageHeader title="Profile & wallet" />
            <div className="grid gap-6 xl:grid-cols-2">
                <div className="grid content-start gap-6">
                    <ProfileForm user={user} />
                    <PasswordForm />
                </div>
                <div className="content-start">
                    <WalletCard />
                </div>
            </div>
        </div>
    );
}
