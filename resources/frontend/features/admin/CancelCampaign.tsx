import { AlertTriangle, Ban } from 'lucide-react';
import { useState } from 'react';
import { Field, fieldA11y } from '@/components/common/Field';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { Textarea } from '@/components/ui/textarea';
import { formatRm } from '@/lib/money';
import type { Campaign } from '@/types/campaign';
import { ChainActionDialog } from './ChainActionDialog';
import { CANCEL_CATEGORIES, confirmCancel, useRefreshAdmin } from './hooks';

/**
 * Cancel a live campaign (FR-FR-07, D-72, Q118): category + reason (≥ 10
 * characters, CancelCampaignRequest) + the campaign title typed to confirm,
 * then cancelCampaign() in MetaMask. Everything not yet released becomes
 * claimable by donors.
 */
export function CancelCampaign({ campaign }: { campaign: Campaign }) {
    const refresh = useRefreshAdmin();
    const [formOpen, setFormOpen] = useState(false);
    const [signing, setSigning] = useState(false);
    const [category, setCategory] = useState('');
    const [reason, setReason] = useState('');
    const [typed, setTyped] = useState('');
    const [touched, setTouched] = useState(false);

    const raised = BigInt(campaign.raised.wei ?? '0');
    const released = BigInt(campaign.released.wei ?? '0');
    const refundPool = raised > released ? raised - released : 0n;
    const refundRm = campaign.rate_myr_per_eth ? formatRm(refundPool, campaign.rate_myr_per_eth) : 'The unreleased balance';
    const errors = {
        category: touched && !category ? 'Choose why the campaign is cancelled.' : undefined,
        reason: touched && reason.trim().length < 10 ? 'Write at least 10 characters.' : undefined,
        typed: touched && typed.trim() !== campaign.title ? 'Type the campaign title exactly as shown.' : undefined,
    };
    const valid = !!category && reason.trim().length >= 10 && typed.trim() === campaign.title;
    const note = CANCEL_CATEGORIES.find((c) => c.value === category)?.note;

    const reset = () => {
        setCategory('');
        setReason('');
        setTyped('');
        setTouched(false);
    };

    return (
        <>
            <Button variant="destructive" className="w-fit" onClick={() => setFormOpen(true)}>
                <Ban aria-hidden />
                Cancel campaign
            </Button>

            <Dialog
                open={formOpen}
                onOpenChange={(o) => {
                    setFormOpen(o);
                    if (!o) reset();
                }}
            >
                <DialogContent>
                    <form
                        noValidate
                        className="grid gap-4"
                        onSubmit={(e) => {
                            e.preventDefault();
                            setTouched(true);
                            if (!valid) return;
                            setFormOpen(false);
                            setSigning(true);
                        }}
                    >
                        <DialogHeader>
                            <DialogTitle>Cancel “{campaign.title}”?</DialogTitle>
                            <DialogDescription>This cannot be undone. No more stages are released, and donors can claim back what was not released.</DialogDescription>
                        </DialogHeader>
                        <Alert variant="destructive">
                            <AlertTriangle aria-hidden />
                            <AlertDescription>
                                <p>{refundRm} becomes claimable by donors.</p>
                            </AlertDescription>
                        </Alert>
                        <Field id="cancel-category" label="Why" required error={errors.category}>
                            <NativeSelect {...fieldA11y('cancel-category', errors.category)} value={category} onChange={(e) => setCategory(e.target.value)}>
                                <option value="">Choose…</option>
                                {CANCEL_CATEGORIES.map((c) => (
                                    <option key={c.value} value={c.value}>
                                        {c.label}
                                    </option>
                                ))}
                            </NativeSelect>
                        </Field>
                        {note && <p className="text-sm text-warning">{note}</p>}
                        <Field id="cancel-reason" label="Reason (shown to the fundraiser and donors)" required error={errors.reason}>
                            <Textarea rows={3} maxLength={2000} {...fieldA11y('cancel-reason', errors.reason)} value={reason} onChange={(e) => setReason(e.target.value)} />
                        </Field>
                        <Field id="cancel-confirm" label={`Type the campaign title to confirm: ${campaign.title}`} required error={errors.typed}>
                            <Input autoComplete="off" {...fieldA11y('cancel-confirm', errors.typed)} value={typed} onChange={(e) => setTyped(e.target.value)} />
                        </Field>
                        <DialogFooter>
                            <Button type="button" variant="outline" onClick={() => setFormOpen(false)}>
                                Keep campaign
                            </Button>
                            <Button type="submit" variant="destructive">
                                Continue
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            <ChainActionDialog
                open={signing}
                onClose={(completed) => {
                    setSigning(false);
                    if (completed) {
                        reset();
                        refresh();
                    }
                }}
                title="Cancel on the blockchain"
                description="cancelCampaign() stops all further releases and moves the unreleased balance to the refund pool."
                prepare={async () => ({
                    call: { fn: 'cancelCampaign', args: [campaign.onchain_id!] },
                    summary: [
                        ['Campaign', `#${campaign.onchain_id}`],
                        ['Category', CANCEL_CATEGORIES.find((c) => c.value === category)?.label ?? category],
                        ['Reason', reason.trim()],
                        ['Refund pool', refundRm],
                    ],
                    signLabel: 'Cancel in MetaMask',
                    confirm: (hash) => confirmCancel(campaign.id, { tx_hash: hash, category, reason: reason.trim() }),
                    successText: 'Campaign cancelled. Donors can claim their refunds.',
                })}
            />
        </>
    );
}
