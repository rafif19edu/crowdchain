import type * as React from 'react';
import { AlertTriangle, Wallet } from 'lucide-react';
import { useState } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { WalletError } from '@/lib/web3/errors';
import { networkName } from '@/lib/web3/network';
import { useAdminWallet } from '@/lib/web3/useAdminWallet';
import { shortHash } from '@/lib/utils';

/**
 * Q89 / D-79: shows what is missing before an admin can sign (MetaMask,
 * the admin account, the network, an unpaused contract). Renders children
 * only when everything is ready.
 */
export function AdminWalletGate({ children, allowWhilePaused = false }: { children: React.ReactNode; allowWhilePaused?: boolean }) {
    const { wallet, adminWallet, chainId, contract, isAdminAccount, onNetwork, paused } = useAdminWallet({ allowWhilePaused });
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);

    const run = async (action: () => Promise<unknown>) => {
        setError(null);
        setBusy(true);
        try {
            await action();
        } catch (e) {
            setError(e instanceof WalletError ? e.message : 'MetaMask could not complete the request.');
        } finally {
            setBusy(false);
        }
    };

    let body: React.ReactNode = null;
    if (!contract || !adminWallet) body = <p>The contract address or the admin wallet is not configured on the server (CONTRACT_ADDRESS, ADMIN_WALLET_ADDRESS).</p>;
    else if (paused && !allowWhilePaused) body = <p>The contract is paused. Unpause it before creating or releasing.</p>;
    else if (!wallet.installed) body = <p>Install MetaMask in this browser to sign as the admin.</p>;
    else if (!wallet.account)
        body = (
            <Button variant="soft" disabled={busy} onClick={() => void run(wallet.connect)}>
                <Wallet aria-hidden />
                Connect the admin wallet
            </Button>
        );
    else if (!isAdminAccount)
        body = (
            <p>
                MetaMask is using {shortHash(wallet.account)}. Switch MetaMask to the admin wallet {shortHash(adminWallet)}; only it owns the escrow contract.
            </p>
        );
    else if (!onNetwork && chainId !== null)
        body = (
            <Button variant="soft" disabled={busy} onClick={() => void run(() => wallet.switchNetwork(chainId))}>
                Switch to {networkName(chainId)}
            </Button>
        );

    if (!body) return children;

    return (
        <Alert variant="warning">
            <AlertTriangle aria-hidden />
            <AlertDescription className="gap-2">
                {body}
                {error && <p className="text-destructive">{error}</p>}
            </AlertDescription>
        </Alert>
    );
}
