import type * as React from 'react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Field, FormError, fieldA11y } from '@/components/common/Field';
import { FileUpload } from '@/components/common/FileUpload';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useMetaOptions } from '@/features/meta/hooks';
import { toApiError } from '@/lib/api/errors';
import { useRenewOrganization } from './hooks';
import { todayInMalaysia } from './schema';

/** FR-UM-12: upload a renewed certificate with its new expiry date. */
export function RenewalForm({ onDone }: { onDone?: () => void }) {
    const { data: meta } = useMetaOptions();
    const renew = useRenewOrganization();
    const [expiry, setExpiry] = useState('');
    const [files, setFiles] = useState<File[]>([]);
    const [errors, setErrors] = useState<{ expiry_date?: string; registration_certificate?: string; form?: string }>({});

    const onSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        const next: typeof errors = {};
        if (!expiry) next.expiry_date = 'Enter the new expiry date.';
        else if (expiry <= todayInMalaysia()) next.expiry_date = 'The new expiry date must be in the future.';
        if (files.length === 0) next.registration_certificate = 'Upload the renewed certificate.';
        setErrors(next);
        if (Object.keys(next).length > 0) return;

        const body = new FormData();
        body.append('expiry_date', expiry);
        body.append('registration_certificate', files[0]!);
        renew.mutate(body, {
            onSuccess: (res) => {
                toast.success(res.message ?? 'Renewal submitted for verification.');
                onDone?.();
            },
            onError: (error) => {
                const api = toApiError(error);
                setErrors({
                    expiry_date: api.fieldError('expiry_date'),
                    registration_certificate: api.fieldError('registration_certificate'),
                    form: api.fieldError('expiry_date') || api.fieldError('registration_certificate') ? undefined : api.message,
                });
            },
        });
    };

    return (
        <form noValidate onSubmit={onSubmit} className="grid gap-5">
            <FormError message={errors.form} />
            <Field id="renew-expiry" label="New expiry date" error={errors.expiry_date} required>
                <Input type="date" {...fieldA11y('renew-expiry', errors.expiry_date)} value={expiry} onChange={(e) => setExpiry(e.target.value)} />
            </Field>
            <FileUpload
                label="Renewed registration certificate"
                files={files}
                onChange={setFiles}
                rules={{ extensions: meta?.uploads.mimes ?? ['pdf', 'jpg', 'jpeg', 'png'], maxKb: meta?.uploads.max_kb ?? 5120 }}
                error={errors.registration_certificate}
                required
            />
            <Button type="submit" className="w-fit" disabled={renew.isPending}>
                {renew.isPending ? 'Submitting…' : 'Submit renewal'}
            </Button>
        </form>
    );
}
