import type * as React from 'react';
import { CheckCircle2, Loader2, XCircle } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { FormError } from '@/components/common/Field';
import { TxLink } from '@/components/common/TxLink';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { toApiError } from '@/lib/api/errors';
import { type EscrowCall, sendEscrowCall, waitForReceipt } from '@/lib/web3/escrow';
import { WalletError } from '@/lib/web3/errors';
import { useAdminWallet } from '@/lib/web3/useAdminWallet';
import { cn } from '@/lib/utils';
import { AdminWalletGate } from './AdminWalletGate';

export interface PreparedAction {
    /** What will be signed; null means "nothing can be done now" (e.g. a check failed). */
    call: EscrowCall | null;
    /** Rows shown before MetaMask opens. */
    summary: [string, React.ReactNode][];
    /** The contract's rules as checked by the server (Q117). */
    checks?: { label: string; ok: boolean }[];
    signLabel: string;
    /** Tell the API about the mined transaction. */
    confirm: (txHash: string) => Promise<unknown>;
    successText: string;
}

type State =
    | { step: 'loading' }
    | { step: 'ready' | 'sign'; prepared: PreparedAction }
    | { step: 'pending'; prepared: PreparedAction; hash: string }
    | { step: 'done' | 'recorded-later'; prepared: PreparedAction; hash: string };

const message = (e: unknown) => (e instanceof WalletError ? e.message : toApiError(e).message);

interface ChainActionDialogProps {
    open: boolean;
    onClose: (completed: boolean) => void;
    title: string;
    description: string;
    /** Loads the server's parameters and checks when the dialog opens. */
    prepare: () => Promise<PreparedAction>;
    /** Only for unpause: the one action that must work while the contract is paused. */
    allowWhilePaused?: boolean;
}

/**
 * One flow for every admin transaction in F4 (release, mark unfunded, settle,
 * extend): load server checks → show them → sign in MetaMask (admin wallet
 * only, D-79) → 1 block → confirm with the API (chain:sync is the fallback).
 * The page refreshes only after the dialog closes, so the result stays visible.
 */
export function ChainActionDialog({ open, onClose, title, description, prepare, allowWhilePaused = false }: ChainActionDialogProps) {
    const { contract, ready } = useAdminWallet({ allowWhilePaused });
    const [state, setState] = useState<State>({ step: 'loading' });
    const [error, setError] = useState<string | null>(null);
    const prepareRef = useRef(prepare);
    prepareRef.current = prepare;

    // Load the server's parameters each time the dialog opens.
    useEffect(() => {
        if (!open) return;
        let alive = true;
        setState({ step: 'loading' });
        setError(null);
        prepareRef
            .current()
            .then((prepared) => alive && setState({ step: 'ready', prepared }))
            .catch((e: unknown) => alive && setError(message(e)));
        return () => {
            alive = false;
        };
    }, [open]);

    const busy = state.step === 'sign' || state.step === 'pending';
    const finished = state.step === 'done' || state.step === 'recorded-later';

    const sign = async (prepared: PreparedAction) => {
        if (!prepared.call || !contract) return;
        setError(null);
        setState({ step: 'sign', prepared });
        try {
            const tx = await sendEscrowCall(contract, prepared.call);
            setState({ step: 'pending', prepared, hash: tx.hash });
            const receipt = await waitForReceipt(tx);
            try {
                await prepared.confirm(receipt.hash);
                setState({ step: 'done', prepared, hash: receipt.hash });
            } catch {
                setState({ step: 'recorded-later', prepared, hash: receipt.hash });
            }
        } catch (e) {
            setState({ step: 'ready', prepared });
            setError(message(e));
        }
    };

    const prepared = 'prepared' in state ? state.prepared : null;
    const checksOk = prepared?.checks?.every((c) => c.ok) ?? true;

    return (
        <Dialog open={open} onOpenChange={(next) => !next && !busy && onClose(finished)}>
            <DialogContent className="max-w-xl">
                <DialogHeader>
                    <DialogTitle>{title}</DialogTitle>
                    <DialogDescription>{description}</DialogDescription>
                </DialogHeader>
                <FormError message={error} />

                {state.step === 'loading' && !error && (
                    <p role="status" className="flex items-center gap-2 text-sm">
                        <Loader2 className="size-4 animate-spin" aria-hidden /> Checking the contract rules…
                    </p>
                )}

                {prepared && (
                    <>
                        <dl className="grid gap-x-4 gap-y-2 text-sm sm:grid-cols-[150px_1fr]">
                            {prepared.summary.map(([k, v]) => (
                                <div key={k} className="contents">
                                    <dt className="text-muted-foreground">{k}</dt>
                                    <dd className="break-all">{v}</dd>
                                </div>
                            ))}
                        </dl>
                        {prepared.checks && (
                            <ul className="grid gap-1.5" aria-label="Contract rules">
                                {prepared.checks.map((c) => (
                                    <li key={c.label} className={cn('flex items-start gap-2 text-sm', !c.ok && 'text-destructive')}>
                                        {c.ok ? <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" aria-hidden /> : <XCircle className="mt-0.5 size-4 shrink-0" aria-hidden />}
                                        {c.label}
                                        <span className="sr-only">{c.ok ? '(passed)' : '(not met)'}</span>
                                    </li>
                                ))}
                            </ul>
                        )}
                        {!prepared.call && !finished && <p className="text-sm text-muted-foreground">Nothing can be signed until every rule above is met.</p>}
                    </>
                )}

                {state.step === 'pending' && (
                    <div role="status" className="grid gap-2 rounded-xl bg-accent p-4 text-sm">
                        <p className="flex items-center gap-2 font-semibold">
                            <Loader2 className="size-4 animate-spin" aria-hidden /> Waiting for 1 confirmation…
                        </p>
                        <TxLink hash={state.hash} />
                    </div>
                )}

                {finished && (
                    <div role="status" className="grid gap-2">
                        <p className="flex items-center gap-2 font-semibold text-success">
                            <CheckCircle2 className="size-5" aria-hidden />
                            {state.step === 'done' ? state.prepared.successText : 'Done on the blockchain.'}
                        </p>
                        {state.step === 'recorded-later' && <p className="text-sm text-muted-foreground">CrowdChain will show it within 10 minutes, when the sync job reads the event.</p>}
                        <TxLink hash={state.hash} />
                    </div>
                )}

                <DialogFooter className="items-center">
                    {finished ? (
                        <Button onClick={() => onClose(true)}>Done</Button>
                    ) : (
                        <>
                            <Button variant="outline" onClick={() => onClose(false)} disabled={busy}>
                                Cancel
                            </Button>
                            {prepared?.call && checksOk && (
                                <AdminWalletGate allowWhilePaused={allowWhilePaused}>
                                    <Button onClick={() => void sign(prepared)} disabled={busy || !ready}>
                                        {state.step === 'sign' ? 'Confirm in MetaMask…' : prepared.signLabel}
                                    </Button>
                                </AdminWalletGate>
                            )}
                        </>
                    )}
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
