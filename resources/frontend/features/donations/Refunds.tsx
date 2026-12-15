import type * as React from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Loader2, RotateCcw, Wallet } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { FormError } from '@/components/common/Field';
import { TxLink } from '@/components/common/TxLink';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useMe } from '@/features/auth/hooks';
import { useMetaOptions } from '@/features/meta/hooks';
import { apiGet, apiSend } from '@/lib/api/client';
import { toApiError } from '@/lib/api/errors';
import { formatRm } from '@/lib/money';
import { sendEscrowCall, waitForReceipt } from '@/lib/web3/escrow';
import { WalletError } from '@/lib/web3/errors';
import { networkName } from '@/lib/web3/network';
import { useWallet } from '@/lib/web3/useWallet';
import { shortHash } from '@/lib/utils';
import type { CampaignStatus } from '@/types/api';

interface OpenRefund {
    campaign: { id: string; onchain_id: number; title: string; status: CampaignStatus; cancel_category: string | null; rate_myr_per_eth: string | null };
    refundable_wei: string;
    refundable_eth: string;
}

type ClaimState = { step: 'idle' } | { step: 'sign' } | { step: 'pending'; hash: string } | { step: 'done'; hash: string; later: boolean };

const WHY: Partial<Record<CampaignStatus, string>> = {
    cancelled: 'The campaign was cancelled.',
    refunding: 'The campaign ended below its first milestone.',
    funded: 'Money that cannot fund a full milestone is returned.',
    completed: 'Money left over after the last stage is returned.',
};

/** One refund: re-read the exact amount from the contract, then claimRefund() (Q119). */
function RefundRow({ refund }: { refund: OpenRefund }) {
    const queryClient = useQueryClient();
    const { data: user } = useMe();
    const { data: meta } = useMetaOptions();
    const wallet = useWallet();
    const [state, setState] = useState<ClaimState>({ step: 'idle' });
    const [error, setError] = useState<string | null>(null);
    const live = useQuery({
        queryKey: ['refundable', refund.campaign.id],
        queryFn: () => apiGet<{ refundable_wei: string }>(`campaigns/${refund.campaign.id}/refundable`),
    });
    const amount = live.data?.refundable_wei ?? refund.refundable_wei;
    const rate = refund.campaign.rate_myr_per_eth;
    const amountRm = rate ? formatRm(amount, rate) : null;
    const linked = user?.wallet_address?.toLowerCase() ?? null;
    const chainId = meta?.chain.chain_id ?? null;

    const claim = async () => {
        setError(null);
        if (!meta?.chain.contract_address) return;
        setState({ step: 'sign' });
        try {
            const tx = await sendEscrowCall(meta.chain.contract_address, { fn: 'claimRefund', args: [refund.campaign.onchain_id] });
            setState({ step: 'pending', hash: tx.hash });
            const receipt = await waitForReceipt(tx);
            let later = false;
            try {
                await apiSend('post', `campaigns/${refund.campaign.id}/refunds/confirm`, { tx_hash: receipt.hash });
            } catch {
                later = true;
            }
            setState({ step: 'done', hash: receipt.hash, later });
            // Keep this row (and its success message) until the page is reloaded; only
            // its on-chain amount is refreshed. Re-listing now would remove it at once.
            void queryClient.invalidateQueries({ queryKey: ['refundable', refund.campaign.id] });
            void queryClient.invalidateQueries({ queryKey: ['my', 'donations'] });
        } catch (e) {
            setState({ step: 'idle' });
            setError(e instanceof WalletError ? e.message : toApiError(e).message);
        }
    };

    let action: React.ReactNode;
    if (meta?.chain.paused) action = <p className="text-sm text-warning">Refunds are paused by the CrowdChain admin.</p>;
    else if (!linked) action = <Link to="/dashboard/profile" className="text-sm font-semibold text-primary hover:underline">Link your wallet to claim</Link>;
    else if (!wallet.installed) action = <Link to="/guide/metamask" className="text-sm font-semibold text-primary hover:underline">Install MetaMask to claim</Link>;
    else if (!wallet.account)
        action = (
            <Button size="sm" variant="soft" onClick={() => void wallet.connect().catch((e: unknown) => setError(e instanceof WalletError ? e.message : 'MetaMask could not connect.'))}>
                <Wallet aria-hidden /> Connect MetaMask
            </Button>
        );
    else if (wallet.account !== linked) action = <p className="text-sm text-warning">Switch MetaMask to your linked wallet {shortHash(linked)}; refunds go to the wallet that donated.</p>;
    else if (chainId !== null && wallet.chainId !== chainId)
        action = (
            <Button size="sm" variant="soft" onClick={() => void wallet.switchNetwork(chainId).catch((e: unknown) => setError(e instanceof WalletError ? e.message : 'MetaMask could not switch.'))}>
                Switch to {networkName(chainId)}
            </Button>
        );
    else
        action = (
            <Button size="sm" onClick={() => void claim()} disabled={state.step !== 'idle' || amount === '0'}>
                <RotateCcw aria-hidden />
                {state.step === 'sign' ? 'Confirm in MetaMask…' : amountRm ? `Claim ${amountRm}` : 'Claim refund'}
            </Button>
        );

    return (
        <li className="grid gap-2 rounded-xl border bg-background p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                    <Link to={`/campaigns/${refund.campaign.id}`} className="font-semibold text-primary hover:underline">
                        {refund.campaign.title}
                    </Link>
                    <p className="text-sm text-muted-foreground">{WHY[refund.campaign.status] ?? 'Part of your donation can be claimed back.'}</p>
                </div>
                <p className="font-semibold tabular-nums">{amountRm ?? '—'}</p>
            </div>
            <FormError message={error} />
            {state.step === 'pending' && (
                <p role="status" className="flex flex-wrap items-center gap-2 text-sm">
                    <Loader2 className="size-4 animate-spin" aria-hidden /> Waiting for 1 confirmation… <TxLink hash={state.hash} />
                </p>
            )}
            {state.step === 'done' ? (
                <p role="status" className="flex flex-wrap items-center gap-2 text-sm text-success">
                    <CheckCircle2 className="size-4" aria-hidden /> Refund sent to your wallet{state.later ? '; it will show in your history within 10 minutes' : ''}. <TxLink hash={state.hash} />
                </p>
            ) : (
                state.step !== 'pending' && <div>{action}</div>
            )}
        </li>
    );
}

/** My donations → Refunds: every campaign where money can be claimed back (FR-FR-08, Q119). */
export function Refunds() {
    const refunds = useQuery({ queryKey: ['my', 'refunds'], queryFn: () => apiGet<OpenRefund[]>('my/refunds') });
    if (!refunds.data || refunds.data.length === 0) return null;

    return (
        <Card className="border-info/30">
            <CardHeader>
                <CardTitle className="flex items-center gap-2">
                    <RotateCcw className="size-5 text-info" aria-hidden /> Refunds you can claim
                </CardTitle>
                <CardDescription>The amount is read from the escrow contract. Claiming sends it back to the wallet you donated from; you pay a small gas fee.</CardDescription>
            </CardHeader>
            <CardContent>
                <ul className="grid gap-3">
                    {refunds.data.map((r) => (
                        <RefundRow key={r.campaign.id} refund={r} />
                    ))}
                </ul>
            </CardContent>
        </Card>
    );
}
