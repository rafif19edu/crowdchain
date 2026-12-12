import type * as React from 'react';
import { AlertTriangle, CheckCircle2, Loader2, Lock, ShieldCheck, Wallet } from 'lucide-react';
import { useState } from 'react';
import { Link, useLocation } from 'react-router';
import { FormError } from '@/components/common/Field';
import { TxLink } from '@/components/common/TxLink';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useMe } from '@/features/auth/hooks';
import { useEthMyrRate, useMetaOptions } from '@/features/meta/hooks';
import { formatEth, myrToWei, weiToMyr } from '@/lib/money';
import { networkName } from '@/lib/web3/network';
import { useWallet } from '@/lib/web3/useWallet';
import { WalletError } from '@/lib/web3/errors';
import { cn, shortHash } from '@/lib/utils';
import type { Campaign } from '@/types/campaign';
import { useDonate } from './useDonate';

const PRESETS = ['20', '50', '100', '200'];

/** Every wei, without trailing zeros: "0.00000000000000005" (for the exact final donation). */
function exactEth(wei: string): string {
    return formatEth(wei, 18).replace(/\.?0+$/, '');
}

function minutesAgo(iso: string): number {
    return Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60_000));
}

function Notice({ children, tone = 'warning' }: { children: React.ReactNode; tone?: 'warning' | 'info' }) {
    return (
        <Alert variant={tone}>
            {tone === 'warning' ? <AlertTriangle aria-hidden /> : <Lock aria-hidden />}
            <AlertDescription>{children}</AlertDescription>
        </Alert>
    );
}

/** S04 Donate: amount → sign → pending → success, with every guard from the spec. */
export function DonatePanel({ campaign }: { campaign: Campaign }) {
    const { data: user } = useMe();
    const { data: meta } = useMetaOptions();
    const rate = useEthMyrRate();
    const wallet = useWallet();
    const { state, donate, reset } = useDonate();
    const location = useLocation();
    const [myr, setMyr] = useState('50');
    const [anonymous, setAnonymous] = useState(false);
    const [busy, setBusy] = useState(false);
    const [walletError, setWalletError] = useState<string | null>(null);

    const minMyr = Number((meta?.limits as { min_donation_myr?: number } | undefined)?.min_donation_myr ?? 5);
    const remainingWei = (() => {
        const goal = BigInt(campaign.goal.wei ?? '0');
        const raised = BigInt(campaign.raised.wei ?? '0');
        return goal > raised ? goal - raised : 0n;
    })();
    const deadlinePassed = campaign.deadline_at ? new Date(campaign.deadline_at).getTime() <= Date.now() : false;

    // --- Amount (D-119) --------------------------------------------------------
    // The goal and each donation are converted from RM and rounded down to whole
    // wei, so many donations can end a few wei short of the goal, which the
    // contract needs exactly (D-29). An amount at or above what is left
    // therefore sends exactly the remaining wei, and the minimum does not apply
    // to that final donation.
    const ratePerEth = rate.data?.myr_per_eth;
    const validNumber = /^\d+(\.\d{1,2})?$/.test(myr.trim());
    const typedWei = validNumber && ratePerEth ? BigInt(myrToWei(myr.trim(), ratePerEth)) : null;
    const completesGoal = typedWei !== null && typedWei >= remainingWei;
    const wei = typedWei === null ? null : (completesGoal ? remainingWei : typedWei).toString();
    const remainingMyr = ratePerEth ? weiToMyr(remainingWei, ratePerEth) : null;
    const remainingBelowMinimum = ratePerEth ? Number(remainingMyr!.replace(/,/g, '')) < minMyr : false;
    const amountError = !validNumber
        ? 'Enter an amount in ringgit, e.g. 50 or 50.50.'
        : completesGoal
          ? null
          : Number(myr) < minMyr
            ? remainingBelowMinimum
                ? `Only ≈ RM ${remainingMyr} is left. Enter RM ${minMyr} to complete the goal.`
                : `The minimum donation is RM ${minMyr}.`
            : wei === '0'
              ? 'The amount is too small.'
              : null;

    // --- After pressing Continue --------------------------------------------
    // Shown before the guards: the donation that reaches the goal makes the
    // refetched campaign "funded", and the donor must still see the result.
    if (state.step === 'sign') {
        return (
            <div className="grid gap-3" role="status">
                <p className="flex items-center gap-2 font-semibold">
                    <Wallet className="size-5 text-primary" aria-hidden />
                    Confirm in your MetaMask window
                </p>
                <ul className="grid list-disc gap-1 pl-5 text-sm text-muted-foreground">
                    <li>Function: donate</li>
                    <li>Contract: {shortHash(meta?.chain.contract_address ?? '')}</li>
                    <li>Amount: {wei ? (completesGoal ? exactEth(wei) : formatEth(wei, 6)) : '…'} ETH plus a small gas fee</li>
                    <li>Network: {networkName(meta?.chain.chain_id)}</li>
                </ul>
            </div>
        );
    }
    if (state.step === 'pending') {
        return (
            <div className="grid gap-3 rounded-xl bg-accent p-4" role="status">
                <p className="flex items-center gap-2 font-semibold">
                    <Loader2 className="size-5 animate-spin text-primary" aria-hidden />
                    Waiting for 1 confirmation…
                </p>
                <TxLink hash={state.hash} />
                <p className="text-sm text-muted-foreground">It is safe to close this page: your donation is recorded automatically once it is confirmed.</p>
            </div>
        );
    }
    if (state.step === 'success' || state.step === 'recorded-later') {
        return (
            <div className="grid gap-3" role="status">
                <p className="flex items-center gap-2 text-lg font-semibold text-success">
                    <CheckCircle2 className="size-6" aria-hidden />
                    Thank you for your donation!
                </p>
                <p className="text-sm text-muted-foreground">
                    {state.step === 'success'
                        ? `The donation is held in the escrow contract (block ${state.blockNumber}) and released stage by stage.`
                        : 'Your donation is on the blockchain. It will appear in your donations within 10 minutes.'}
                </p>
                <TxLink hash={state.hash} />
                <div className="flex flex-wrap gap-2">
                    <Button asChild variant="soft">
                        <Link to="/dashboard/donations">My donations</Link>
                    </Button>
                    <Button variant="ghost" onClick={reset}>
                        Donate again
                    </Button>
                </div>
            </div>
        );
    }

    // --- Guards (spec S04): show the next thing the donor must do. ------------
    if (campaign.status !== 'active' || deadlinePassed || campaign.onchain_id === null) {
        return <Notice>This campaign is not accepting donations{campaign.status === 'funded' ? ': the goal has been reached' : ''}.</Notice>;
    }
    if (remainingWei === 0n) return <Notice>The goal has been reached. Thank you to every donor!</Notice>;
    if (meta?.chain.paused) return <Notice>Donations are paused by the CrowdChain admin. Please try again later.</Notice>;
    if (!user) {
        return (
            <Button asChild size="lg" className="w-full">
                <Link to={`/login?redirect=${encodeURIComponent(location.pathname)}`}>Log in to donate</Link>
            </Button>
        );
    }
    if (user.role !== 'donor') return <Notice tone="info">Only donor accounts can donate. You are logged in as a {user.role}.</Notice>;
    if (!user.email_verified) {
        return (
            <Notice>
                <p>
                    Verify your email before donating.{' '}
                    <Link to="/verify-email" className="font-semibold text-primary hover:underline">
                        Verify email
                    </Link>
                </p>
            </Notice>
        );
    }
    if (!user.wallet_address) {
        return (
            <Notice>
                <p>
                    Link your MetaMask wallet first. Donations must come from your linked wallet.{' '}
                    <Link to="/dashboard/profile" className="font-semibold text-primary hover:underline">
                        Link wallet
                    </Link>
                </p>
            </Notice>
        );
    }

    // --- Amount step ----------------------------------------------------------

    const targetChain = meta?.chain.chain_id ?? null;
    const linked = user.wallet_address.toLowerCase();
    const wrongAccount = wallet.account !== null && wallet.account !== linked;
    const wrongNetwork = wallet.account !== null && targetChain !== null && wallet.chainId !== targetChain;

    const run = async (action: () => Promise<unknown>) => {
        setWalletError(null);
        setBusy(true);
        try {
            await action();
        } catch (e) {
            setWalletError(e instanceof WalletError ? e.message : 'MetaMask could not complete the request.');
        } finally {
            setBusy(false);
        }
    };

    let action: React.ReactNode;
    if (!wallet.installed) {
        action = (
            <Notice>
                <p>
                    Install MetaMask to donate.{' '}
                    <Link to="/guide/metamask" className="font-semibold text-primary hover:underline">
                        MetaMask guide
                    </Link>
                </p>
            </Notice>
        );
    } else if (!wallet.account) {
        action = (
            <Button size="lg" variant="soft" className="w-full" disabled={busy} onClick={() => void run(wallet.connect)}>
                <Wallet aria-hidden />
                Connect MetaMask
            </Button>
        );
    } else if (wrongAccount) {
        action = (
            <Notice>
                <p>
                    MetaMask is using {shortHash(wallet.account)}, but your linked wallet is {shortHash(linked)}. Switch accounts in MetaMask to continue.
                </p>
            </Notice>
        );
    } else if (wrongNetwork && targetChain !== null) {
        action = (
            <Button size="lg" variant="soft" className="w-full" disabled={busy} onClick={() => void run(() => wallet.switchNetwork(targetChain))}>
                Switch to {networkName(targetChain)}
            </Button>
        );
    } else {
        action = (
            <Button
                size="lg"
                className="w-full"
                disabled={!!amountError || !wei || !meta?.chain.contract_address || busy}
                onClick={() =>
                    void donate({ contractAddress: meta!.chain.contract_address!, campaignUlid: campaign.id, onchainId: campaign.onchain_id!, wei: wei!, anonymous })
                }
            >
                <Wallet aria-hidden />
                {completesGoal ? 'Complete the goal in MetaMask' : 'Continue in MetaMask'}
            </Button>
        );
    }

    return (
        <div className="grid gap-4">
            {state.step === 'error' && <FormError message={state.message} />}
            {walletError && <FormError message={walletError} />}
            <fieldset className="grid gap-2">
                <legend className="mb-2 text-sm font-medium">Amount (RM)</legend>
                <div className="grid grid-cols-4 gap-2">
                    {PRESETS.map((p) => (
                        <Button key={p} type="button" size="sm" variant={myr === p ? 'soft' : 'outline'} aria-pressed={myr === p} className={cn(myr === p && 'ring-1 ring-primary/40')} onClick={() => setMyr(p)}>
                            RM {p}
                        </Button>
                    ))}
                </div>
                <Label htmlFor="donate-myr" className="sr-only">
                    Other amount in RM
                </Label>
                <div className="relative">
                    <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-muted-foreground">RM</span>
                    <Input
                        id="donate-myr"
                        inputMode="decimal"
                        className="pl-11"
                        value={myr}
                        onChange={(e) => setMyr(e.target.value)}
                        aria-invalid={amountError ? true : undefined}
                        aria-describedby="donate-myr-help"
                    />
                </div>
                <p id="donate-myr-help" className={cn('text-sm', amountError ? 'text-destructive' : 'text-muted-foreground')}>
                    {amountError ??
                        (wei
                            ? completesGoal
                                ? `Only ≈ RM ${remainingMyr} (${exactEth(wei)} ETH) is left. We will send exactly that amount to complete the goal.`
                                : `= ${formatEth(wei, 6)} ETH`
                            : 'Loading the exchange rate…')}
                </p>
                {rate.data && (
                    <p className="text-xs text-muted-foreground">
                        Rate RM {Number(rate.data.myr_per_eth).toLocaleString('en-MY')} per ETH, updated {minutesAgo(rate.data.fetched_at)} min ago
                        {rate.data.is_stale && ' (the live rate is unavailable; this is the last known rate)'}.
                    </p>
                )}
            </fieldset>

            <div className="flex items-start gap-3">
                <Checkbox id="donate-anonymous" checked={anonymous} onCheckedChange={(v) => setAnonymous(v === true)} className="mt-0.5" />
                <Label htmlFor="donate-anonymous" className="grid gap-1 leading-snug font-normal">
                    Donate anonymously
                    <span className="text-xs text-muted-foreground">Your name is hidden on CrowdChain, but your wallet address is always visible on the public blockchain.</span>
                </Label>
            </div>

            {action}

            <p className="flex items-start gap-2 text-xs text-muted-foreground">
                <ShieldCheck className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
                Your ETH is held by the escrow smart contract and released to the organisation only stage by stage, after the admin checks the proof of spending.
            </p>
        </div>
    );
}
