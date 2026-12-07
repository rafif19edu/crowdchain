import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { toApiError } from '@/lib/api/errors';
import { Field, FormError, fieldA11y } from './Field';

interface BaseProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    title: string;
    description: string;
    confirmLabel: string;
    destructive?: boolean;
    pending: boolean;
}

/** "Are you sure?" with a plain-English description of what happens. */
export function ConfirmDialog({ open, onOpenChange, title, description, confirmLabel, destructive, pending, onConfirm, error }: BaseProps & { onConfirm: () => void; error?: unknown }) {
    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>{title}</DialogTitle>
                    <DialogDescription>{description}</DialogDescription>
                </DialogHeader>
                <FormError message={error ? toApiError(error).message : null} />
                <DialogFooter>
                    <Button variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
                        Cancel
                    </Button>
                    <Button variant={destructive ? 'destructive' : 'default'} onClick={onConfirm} disabled={pending}>
                        {pending ? 'Working…' : confirmLabel}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

/**
 * Asks for a reason. The minimum follows the endpoint's rule: 5 characters for
 * ReasonRequest (admin decisions), 10 for ReasonOnlyRequest (campaign actions).
 * The reason is stored in the audit log and, for rejections, shown to the user.
 */
export function ReasonDialog({
    open,
    onOpenChange,
    title,
    description,
    confirmLabel,
    destructive = true,
    pending,
    onSubmit,
    error,
    minLength = 5,
}: BaseProps & { onSubmit: (reason: string) => void; error?: unknown; minLength?: number }) {
    const [reason, setReason] = useState('');
    const [touched, setTouched] = useState(false);
    const apiError = error ? toApiError(error) : null;
    const tooShort = reason.trim().length < minLength;
    const fieldError = (touched && tooShort ? `Write at least ${minLength} characters.` : undefined) ?? apiError?.fieldError('reason');

    return (
        <Dialog
            open={open}
            onOpenChange={(next) => {
                if (!next) {
                    setReason('');
                    setTouched(false);
                }
                onOpenChange(next);
            }}
        >
            <DialogContent>
                <form
                    className="grid gap-4"
                    onSubmit={(e) => {
                        e.preventDefault();
                        setTouched(true);
                        if (!tooShort) onSubmit(reason.trim());
                    }}
                >
                    <DialogHeader>
                        <DialogTitle>{title}</DialogTitle>
                        <DialogDescription>{description}</DialogDescription>
                    </DialogHeader>
                    <Field id="action-reason" label="Reason" required error={fieldError}>
                        <Textarea {...fieldA11y('action-reason', fieldError)} value={reason} maxLength={2000} onChange={(e) => setReason(e.target.value)} />
                    </Field>
                    <FormError message={apiError && !apiError.fieldError('reason') ? apiError.message : null} />
                    <DialogFooter>
                        <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
                            Cancel
                        </Button>
                        <Button type="submit" variant={destructive ? 'destructive' : 'default'} disabled={pending}>
                            {pending ? 'Working…' : confirmLabel}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
