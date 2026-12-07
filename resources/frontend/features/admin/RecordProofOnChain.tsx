import { useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, FileCheck2, Loader2 } from 'lucide-react';
import { useState } from 'react';
import { FormError } from '@/components/common/Field';
import { TxLink } from '@/components/common/TxLink';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { stageNumber } from '@/features/campaigns/StageList';
import { toApiError } from '@/lib/api/errors';
import { sendRecordProof, waitForReceipt } from '@/lib/web3/escrow';
import { WalletError } from '@/lib/web3/errors';
import { useAdminWallet } from '@/lib/web3/useAdminWallet';
import type { Proof, RecordProofParams } from '@/types/campaign';
import { AdminWalletGate } from './AdminWalletGate';
import { confirmRecordProof, fetchRecordProofParams } from './hooks';

type State =
    | { step: 'idle' }
    | { step: 'loading' }
    | { step: 'summary' | 'sign'; params: RecordProofParams }
    | { step: 'pending'; params: RecordProofParams; hash: string }
    | { step: 'done' | 'recorded-later'; hash: string };

const message = (e: unknown) => (e instanceof WalletError ? e.message : toApiError(e).message);

/** Approve & record on blockchain: recordProof(id, stage, hash) (FR-PP-05, D-69). */
export function RecordProofOnChain({ proof }: { proof: Proof }) {
    const queryClient = useQueryClient();
    const { contract, ready } = useAdminWallet();
    const [state, setState] = useState<State>({ step: 'idle' });
    const [error, setError] = useState<string | null>(null);
    const busy = state.step === 'sign' || state.step === 'pending';

    const refresh = () => {
        void queryClient.invalidateQueries({ queryKey: ['admin', 'proof', proof.id] });
        void queryClient.invalidateQueries({ queryKey: ['admin', 'proofs'] });
    };

    const start = async () => {
        setError(null);
        setState({ step: 'loading' });
        try {
            setState({ step: 'summary', params: await fetchRecordProofParams(proof.id) });
        } catch (e) {
            setState({ step: 'idle' });
            setError(message(e));
        }
    };

    const sign = async (params: RecordProofParams) => {
        setError(null);
        setState({ step: 'sign', params });
        try {
            const tx = await sendRecordProof(contract!, params);
            setState({ step: 'pending', params, hash: tx.hash });
            const receipt = await waitForReceipt(tx);
            try {
                await confirmRecordProof(proof.id, receipt.hash);
                setState({ step: 'done', hash: receipt.hash });
            } catch {
                setState({ step: 'recorded-later', hash: receipt.hash });
            }
        } catch (e) {
            setState({ step: 'summary', params });
            setError(message(e));
        }
    };

    const close = () => {
        if (busy) return;
        if (state.step === 'done' || state.step === 'recorded-later') refresh();
        setState({ step: 'idle' });
        setError(null);
    };

    return (
        <>
            <div className="grid gap-3">
                <AdminWalletGate>
                    <Button onClick={() => void start()} disabled={!ready}>
                        <FileCheck2 aria-hidden />
                        Approve & record on blockchain
                    </Button>
                </AdminWalletGate>
                {state.step === 'idle' && <FormError message={error} />}
            </div>
            <Dialog open={state.step !== 'idle'} onOpenChange={(open) => !open && close()}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Record this proof on the blockchain</DialogTitle>
                        <DialogDescription>MetaMask will ask the admin wallet to sign recordProof. The hash becomes permanent and public; the files become public too.</DialogDescription>
                    </DialogHeader>
                    <FormError message={error} />
                    {state.step === 'loading' && (
                        <p role="status" className="flex items-center gap-2 text-sm">
                            <Loader2 className="size-4 animate-spin" aria-hidden /> Preparing…
                        </p>
                    )}
                    {'params' in state && (
                        <dl className="grid gap-x-4 gap-y-2 text-sm sm:grid-cols-[140px_1fr]">
                            <dt className="text-muted-foreground">Campaign</dt>
                            <dd>#{state.params.id}</dd>
                            <dt className="text-muted-foreground">Stage</dt>
                            <dd>
                                {stageNumber(state.params.stage)} (index {state.params.stage} on-chain)
                            </dd>
                            <dt className="text-muted-foreground">Proof hash</dt>
                            <dd className="font-mono text-xs break-all">{state.params.proof_hash}</dd>
                        </dl>
                    )}
                    {state.step === 'pending' && (
                        <div role="status" className="grid gap-2 rounded-xl bg-accent p-4 text-sm">
                            <p className="flex items-center gap-2 font-semibold">
                                <Loader2 className="size-4 animate-spin" aria-hidden /> Waiting for 1 confirmation…
                            </p>
                            <TxLink hash={state.hash} />
                        </div>
                    )}
                    {(state.step === 'done' || state.step === 'recorded-later') && (
                        <div role="status" className="grid gap-2">
                            <p className="flex items-center gap-2 font-semibold text-success">
                                <CheckCircle2 className="size-5" aria-hidden />
                                {state.step === 'done' ? 'Proof approved and recorded on-chain.' : 'Recorded on the blockchain.'}
                            </p>
                            {state.step === 'recorded-later' && <p className="text-sm text-muted-foreground">It will show as approved within 10 minutes, when the sync job reads the event.</p>}
                            <TxLink hash={state.hash} />
                        </div>
                    )}
                    <DialogFooter>
                        {(state.step === 'summary' || state.step === 'sign') && (
                            <>
                                <Button variant="outline" onClick={close} disabled={busy}>
                                    Cancel
                                </Button>
                                <Button onClick={() => void sign(state.params)} disabled={busy || !ready}>
                                    {state.step === 'sign' ? 'Confirm in MetaMask…' : 'Sign in MetaMask'}
                                </Button>
                            </>
                        )}
                        {(state.step === 'done' || state.step === 'recorded-later') && <Button onClick={close}>Done</Button>}
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    );
}
