import { useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Loader2, Rocket } from 'lucide-react';
import { useState } from 'react';
import { FormError } from '@/components/common/Field';
import { TxLink } from '@/components/common/TxLink';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { toApiError } from '@/lib/api/errors';
import { formatEth } from '@/lib/money';
import { sendCreateCampaign, waitForReceipt } from '@/lib/web3/escrow';
import { WalletError } from '@/lib/web3/errors';
import { useAdminWallet } from '@/lib/web3/useAdminWallet';
import { formatDateTime, shortHash } from '@/lib/utils';
import type { Campaign, CreationParams } from '@/types/campaign';
import { AdminWalletGate } from './AdminWalletGate';
import { confirmCreation, fetchCreationParams } from './hooks';

type State =
    | { step: 'idle' }
    | { step: 'loading' }
    | { step: 'summary'; params: CreationParams }
    | { step: 'sign'; params: CreationParams }
    | { step: 'pending'; params: CreationParams; hash: string }
    | { step: 'done'; hash: string }
    | { step: 'recorded-later'; hash: string; reason: string };

const message = (e: unknown) => (e instanceof WalletError ? e.message : toApiError(e).message);

/**
 * Approve & create on blockchain (Q100, D-90): fetch the parameters the server
 * fixes in wei, show them, sign createCampaign() as the admin wallet, wait one
 * block and confirm. chain:sync is the safety net if confirming fails.
 */
export function CreateOnChain({ campaign }: { campaign: Campaign }) {
    const queryClient = useQueryClient();
    const { contract, ready } = useAdminWallet();
    const [state, setState] = useState<State>({ step: 'idle' });
    const [error, setError] = useState<string | null>(null);
    const open = state.step !== 'idle';

    const refresh = () => {
        void queryClient.invalidateQueries({ queryKey: ['admin', 'campaign', campaign.id] });
        void queryClient.invalidateQueries({ queryKey: ['admin', 'campaigns'] });
    };

    const start = async () => {
        setError(null);
        setState({ step: 'loading' });
        try {
            setState({ step: 'summary', params: await fetchCreationParams(campaign.id) });
        } catch (e) {
            setState({ step: 'idle' });
            setError(message(e));
        }
    };

    const sign = async (params: CreationParams) => {
        setError(null);
        setState({ step: 'sign', params });
        try {
            const tx = await sendCreateCampaign(contract!, params);
            setState({ step: 'pending', params, hash: tx.hash });
            const receipt = await waitForReceipt(tx);
            try {
                await confirmCreation(campaign.id, receipt.hash);
                setState({ step: 'done', hash: receipt.hash });
            } catch (e) {
                setState({ step: 'recorded-later', hash: receipt.hash, reason: message(e) });
            }
            // The page is refreshed when the dialog closes: refreshing now would turn the
            // campaign active and unmount this dialog before the admin sees the result.
        } catch (e) {
            setState({ step: 'summary', params });
            setError(message(e));
        }
    };

    const busy = state.step === 'sign' || state.step === 'pending';

    return (
        <>
            <div className="grid gap-3">
                <AdminWalletGate>
                    <Button onClick={() => void start()} disabled={!ready}>
                        <Rocket aria-hidden />
                        Approve & create on blockchain
                    </Button>
                </AdminWalletGate>
                {!open && <FormError message={error} />}
            </div>

            <Dialog
                open={open}
                onOpenChange={(next) => {
                    if (!next && !busy) {
                        if (state.step === 'done' || state.step === 'recorded-later') refresh();
                        setState({ step: 'idle' });
                        setError(null);
                    }
                }}
            >
                <DialogContent className="max-w-xl">
                    <DialogHeader>
                        <DialogTitle>Create “{campaign.title}” on the blockchain</DialogTitle>
                        <DialogDescription>MetaMask will ask the admin wallet to sign createCampaign. Check these values first: they cannot be changed afterwards.</DialogDescription>
                    </DialogHeader>
                    <FormError message={error} />

                    {state.step === 'loading' && (
                        <p role="status" className="flex items-center gap-2 text-sm">
                            <Loader2 className="size-4 animate-spin" aria-hidden /> Fixing the amounts at today&apos;s rate…
                        </p>
                    )}

                    {'params' in state && (
                        <dl className="grid gap-x-4 gap-y-2 text-sm sm:grid-cols-[160px_1fr]">
                            <dt className="text-muted-foreground">On-chain id</dt>
                            <dd className="font-medium">#{state.params.id}</dd>
                            <dt className="text-muted-foreground">Fundraiser wallet</dt>
                            <dd className="font-mono break-all">{state.params.fundraiser}</dd>
                            <dt className="text-muted-foreground">Type</dt>
                            <dd>{state.params.ctype === 0 ? 'Project' : 'Weekly'}</dd>
                            <dt className="text-muted-foreground">Goal</dt>
                            <dd className="font-medium">
                                {formatEth(state.params.goal_wei, 6)} ETH (rate RM {Number(state.params.rate_myr_per_eth).toLocaleString('en-MY')} / ETH)
                            </dd>
                            {state.params.amounts.map((a, i) => (
                                <div key={i} className="contents">
                                    <dt className="text-muted-foreground">{state.params.ctype === 0 ? `Milestone ${i + 1}` : `Week ${i + 1}`}</dt>
                                    <dd>
                                        {formatEth(a, 6)} ETH
                                        {state.params.times[i] ? ` · releases ${formatDateTime(new Date(state.params.times[i]! * 1000).toISOString())}` : ''}
                                    </dd>
                                </div>
                            ))}
                            <dt className="text-muted-foreground">{state.params.ctype === 0 ? 'Deadline' : 'Last release'}</dt>
                            <dd>{formatDateTime(new Date(state.params.deadline * 1000).toISOString())}</dd>
                            <dt className="text-muted-foreground">Documents hash</dt>
                            <dd className="font-mono text-xs break-all">{state.params.docs_hash}</dd>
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
                                {state.step === 'done' ? 'Campaign is live.' : 'Created on the blockchain.'}
                            </p>
                            {state.step === 'recorded-later' && <p className="text-sm text-muted-foreground">It will show as active within 10 minutes, when the sync job reads the event.</p>}
                            <TxLink hash={state.hash} />
                        </div>
                    )}

                    <DialogFooter>
                        {(state.step === 'summary' || state.step === 'sign') && (
                            <>
                                <Button variant="outline" onClick={() => setState({ step: 'idle' })} disabled={busy}>
                                    Cancel
                                </Button>
                                <Button onClick={() => void sign(state.params)} disabled={busy || !ready}>
                                    {state.step === 'sign' ? `Confirm in MetaMask (${shortHash(contract ?? '')})…` : 'Sign in MetaMask'}
                                </Button>
                            </>
                        )}
                        {(state.step === 'done' || state.step === 'recorded-later') && (
                            <Button
                                onClick={() => {
                                    refresh();
                                    setState({ step: 'idle' });
                                }}
                            >
                                Done
                            </Button>
                        )}
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    );
}
