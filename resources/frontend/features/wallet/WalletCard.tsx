import type * as React from 'react';
import { AlertTriangle, CheckCircle2, Circle, ExternalLink, Wallet } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/common/ActionDialogs';
import { TxLink } from '@/components/common/TxLink';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useMe } from '@/features/auth/hooks';
import { useMetaOptions } from '@/features/meta/hooks';
import { toApiError } from '@/lib/api/errors';
import { WalletError } from '@/lib/web3/errors';
import { networkName } from '@/lib/web3/network';
import { useWallet } from '@/lib/web3/useWallet';
import { cn, formatDate, shortHash } from '@/lib/utils';
import { useLinkWallet, useUnlinkWallet } from './hooks';

function messageOf(error: unknown): string {
    return error instanceof WalletError ? error.message : toApiError(error).message;
}

interface StepProps {
    done: boolean;
    title: string;
    children?: React.ReactNode;
    active: boolean;
}

function Step({ done, title, children, active }: StepProps) {
    return (
        <li className={cn('flex gap-3 rounded-xl border p-4', active && 'border-primary bg-accent/50')}>
            {done ? <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-success" aria-hidden /> : <Circle className="mt-0.5 size-5 shrink-0 text-muted-foreground" aria-hidden />}
            <div className="grid min-w-0 flex-1 gap-2">
                <p className="font-semibold">
                    {title}
                    <span className="sr-only">{done ? ' (done)' : ' (to do)'}</span>
                </p>
                {children}
            </div>
        </li>
    );
}

/** S06 Connect wallet (FR-UM-13, FR-UM-14). */
export function WalletCard() {
    const { data: user } = useMe();
    const { data: meta } = useMetaOptions();
    const wallet = useWallet();
    const link = useLinkWallet(wallet.signMessage);
    const unlink = useUnlinkWallet();
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const [replacing, setReplacing] = useState(false);
    const [confirmUnlink, setConfirmUnlink] = useState(false);

    if (!user) return null;

    const targetChain = meta?.chain.chain_id ?? null;
    const onRightNetwork = targetChain !== null && wallet.chainId === targetChain;
    const isFundraiser = user.role === 'fundraiser';

    const run = async (action: () => Promise<unknown>) => {
        setError(null);
        setBusy(true);
        try {
            await action();
        } catch (e) {
            setError(messageOf(e));
        } finally {
            setBusy(false);
        }
    };

    const onLink = () =>
        run(async () => {
            if (!wallet.account) throw new WalletError('Connect MetaMask first.');
            await link.mutateAsync(wallet.account);
            setReplacing(false);
            toast.success('Wallet linked.');
        });

    if (!user.email_verified) {
        return (
            <Card>
                <CardHeader>
                    <CardTitle>Wallet</CardTitle>
                </CardHeader>
                <CardContent>
                    <Alert variant="warning">
                        <AlertTriangle aria-hidden />
                        <AlertDescription>
                            <p>
                                Verify your email before linking a wallet.{' '}
                                <Link to="/verify-email" className="font-semibold text-primary hover:underline">
                                    Verify email
                                </Link>
                            </p>
                        </AlertDescription>
                    </Alert>
                </CardContent>
            </Card>
        );
    }

    const linked = user.wallet_address && !replacing;

    return (
        <Card>
            <CardHeader>
                <CardTitle className="flex items-center gap-2">
                    <Wallet className="size-5 text-primary" aria-hidden />
                    Wallet
                </CardTitle>
                <CardDescription>
                    {isFundraiser
                        ? 'Every released stage is paid to this wallet.'
                        : 'Donations and refunds use this wallet. Linking it is free: you only sign a message, no gas is paid.'}
                </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4">
                {error && (
                    <Alert variant="destructive">
                        <AlertTriangle aria-hidden />
                        <AlertDescription>
                            <p>{error}</p>
                        </AlertDescription>
                    </Alert>
                )}

                {linked ? (
                    <>
                        <div className="grid gap-1 rounded-xl border bg-muted/50 p-4">
                            <p className="text-sm text-muted-foreground">Linked wallet</p>
                            <TxLink hash={user.wallet_address!} kind="address" className="text-base" />
                            <p className="text-xs text-muted-foreground">Linked on {formatDate(user.wallet_linked_at)}</p>
                        </div>
                        <div className="flex flex-wrap gap-2">
                            <Button variant="outline" onClick={() => setReplacing(true)}>
                                Replace wallet
                            </Button>
                            <Button variant="ghost" className="text-destructive" onClick={() => setConfirmUnlink(true)}>
                                Unlink
                            </Button>
                        </div>
                        <ConfirmDialog
                            open={confirmUnlink}
                            onOpenChange={(open) => {
                                setConfirmUnlink(open);
                                if (!open) unlink.reset();
                            }}
                            title="Unlink this wallet?"
                            description={
                                isFundraiser
                                    ? 'You cannot unlink while a campaign is active, because releases are paid to this wallet.'
                                    : 'You cannot donate until you link a wallet again. You cannot unlink while a refund is waiting for this wallet.'
                            }
                            confirmLabel="Unlink"
                            destructive
                            pending={unlink.isPending}
                            error={unlink.error}
                            onConfirm={() =>
                                unlink.mutate(undefined, {
                                    onSuccess: () => {
                                        setConfirmUnlink(false);
                                        toast.success('Wallet unlinked.');
                                    },
                                })
                            }
                        />
                    </>
                ) : (
                    <>
                        {isFundraiser && (
                            <Alert variant="warning">
                                <AlertTriangle aria-hidden />
                                <AlertTitle>Use your organisation&apos;s wallet</AlertTitle>
                                <AlertDescription>
                                    <p>Every release goes to this wallet, and it cannot be changed while a campaign is active.</p>
                                </AlertDescription>
                            </Alert>
                        )}
                        <ol className="grid gap-3">
                            <Step done={wallet.installed} active={!wallet.installed} title="1. Install MetaMask">
                                {!wallet.installed && (
                                    <p className="text-sm text-muted-foreground">
                                        Install the MetaMask browser extension, then reload this page.{' '}
                                        <a href="https://metamask.io/download/" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-semibold text-primary hover:underline">
                                            Get MetaMask
                                            <ExternalLink className="size-3.5" aria-hidden />
                                        </a>{' '}
                                        ·{' '}
                                        <Link to="/guide/metamask" className="font-semibold text-primary hover:underline">
                                            Step-by-step guide
                                        </Link>
                                    </p>
                                )}
                            </Step>
                            <Step done={!!wallet.account} active={wallet.installed && !wallet.account} title="2. Connect MetaMask">
                                {wallet.account ? (
                                    <p className="font-mono text-sm">{shortHash(wallet.account)}</p>
                                ) : (
                                    wallet.installed && (
                                        <Button className="w-fit" variant="soft" disabled={busy} onClick={() => void run(wallet.connect)}>
                                            Connect MetaMask
                                        </Button>
                                    )
                                )}
                            </Step>
                            <Step done={!!wallet.account && onRightNetwork} active={!!wallet.account && !onRightNetwork} title={`3. Switch to ${networkName(targetChain)}`}>
                                {wallet.account && !onRightNetwork && targetChain !== null && (
                                    <>
                                        <p className="text-sm text-muted-foreground">MetaMask is on {networkName(wallet.chainId)}.</p>
                                        <Button className="w-fit" variant="soft" disabled={busy} onClick={() => void run(() => wallet.switchNetwork(targetChain))}>
                                            Switch network
                                        </Button>
                                    </>
                                )}
                            </Step>
                            <Step done={false} active={!!wallet.account && onRightNetwork} title="4. Sign to link">
                                <p className="text-sm text-muted-foreground">MetaMask shows a message from CrowdChain. Signing it proves you own the wallet and costs nothing.</p>
                                <div className="flex flex-wrap gap-2">
                                    <Button className="w-fit" disabled={!wallet.account || !onRightNetwork || busy} onClick={() => void onLink()}>
                                        <Wallet aria-hidden />
                                        {busy && link.isPending ? 'Waiting for MetaMask…' : 'Sign to link'}
                                    </Button>
                                    {replacing && (
                                        <Button variant="ghost" onClick={() => setReplacing(false)}>
                                            Cancel
                                        </Button>
                                    )}
                                </div>
                            </Step>
                        </ol>
                    </>
                )}
            </CardContent>
        </Card>
    );
}
