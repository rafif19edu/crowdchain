import { hexlify, toUtf8Bytes } from 'ethers';
import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { type Eip1193Provider, getEthereum } from './provider';
import { WalletError, toWalletError } from './errors';
import { addChainParams, toHexChainId } from './network';

export interface WalletState {
    /** MetaMask (or another EIP-1193 wallet) is present in this browser. */
    installed: boolean;
    /** The connected account, lower-case, or null. */
    account: string | null;
    chainId: number | null;
}

function parseChainId(value: unknown): number | null {
    if (typeof value === 'string') return Number.parseInt(value, value.startsWith('0x') ? 16 : 10);
    if (typeof value === 'number') return value;
    return null;
}

function firstAccount(value: unknown): string | null {
    return Array.isArray(value) && typeof value[0] === 'string' ? value[0].toLowerCase() : null;
}

/**
 * One wallet state for the whole page. Every component that calls useWallet
 * sees the same account and network, so connecting in one card (e.g. the
 * admin wallet gate) is seen by the button next to it.
 */
const store = (() => {
    let state: WalletState = { installed: false, account: null, chainId: null };
    let provider: Eip1193Provider | null = null;
    const listeners = new Set<() => void>();

    const set = (patch: Partial<WalletState>) => {
        state = { ...state, ...patch };
        listeners.forEach((l) => l());
    };
    const onAccounts = (accounts: unknown) => set({ account: firstAccount(accounts) });
    const onChain = (chainId: unknown) => set({ chainId: parseChainId(chainId) });

    /** Follow window.ethereum (it can appear after load, and tests swap it). */
    const attach = () => {
        const current = getEthereum();
        if (current === provider) return;
        provider?.removeListener?.('accountsChanged', onAccounts);
        provider?.removeListener?.('chainChanged', onChain);
        provider = current;
        state = { installed: current !== null, account: null, chainId: null };
        if (!current) {
            listeners.forEach((l) => l());
            return;
        }
        current.on?.('accountsChanged', onAccounts);
        current.on?.('chainChanged', onChain);
        // Already-authorised account only: this never opens MetaMask.
        void Promise.all([current.request({ method: 'eth_accounts' }), current.request({ method: 'eth_chainId' })])
            .then(([accounts, chainId]) => {
                if (provider === current) set({ installed: true, account: firstAccount(accounts), chainId: parseChainId(chainId) });
            })
            .catch(() => undefined);
        listeners.forEach((l) => l());
    };

    return {
        subscribe(listener: () => void) {
            listeners.add(listener);
            attach();
            return () => listeners.delete(listener);
        },
        get: () => state,
        set,
        attach,
    };
})();

/**
 * MetaMask connection state and the three actions the app needs before any
 * transaction: connect, switch network and sign a message (Q86, Q91).
 * It never asks for anything on page load; MetaMask only opens on a click.
 */
export function useWallet() {
    const state = useSyncExternalStore(store.subscribe, store.get, store.get);

    // window.ethereum may be injected after the first render.
    useEffect(() => store.attach(), []);

    const ethereum = useCallback((): Eip1193Provider => {
        const provider = getEthereum();
        if (!provider) throw new WalletError('MetaMask is not installed in this browser.');
        return provider;
    }, []);

    const connect = useCallback(async (): Promise<string> => {
        try {
            const provider = ethereum();
            const accounts = await provider.request({ method: 'eth_requestAccounts' });
            const account = firstAccount(accounts);
            if (!account) throw new WalletError('MetaMask did not share an account. Unlock MetaMask and try again.');
            const chainId = parseChainId(await provider.request({ method: 'eth_chainId' }));
            store.set({ installed: true, account, chainId });
            return account;
        } catch (error) {
            throw toWalletError(error);
        }
    }, [ethereum]);

    /** Switch MetaMask to the app's network, adding it first if MetaMask does not know it. */
    const switchNetwork = useCallback(
        async (chainId: number): Promise<void> => {
            const provider = ethereum();
            try {
                await provider.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: toHexChainId(chainId) }] });
            } catch (error) {
                if (toWalletError(error).code !== 4902) throw toWalletError(error);
                try {
                    await provider.request({ method: 'wallet_addEthereumChain', params: [addChainParams(chainId)] });
                } catch (addError) {
                    throw toWalletError(addError);
                }
            }
            store.set({ chainId });
        },
        [ethereum],
    );

    /** EIP-191 personal_sign of a UTF-8 message; the server recovers the address (D-07, D-62). */
    const signMessage = useCallback(
        async (message: string, account: string): Promise<string> => {
            try {
                const signature = await ethereum().request({ method: 'personal_sign', params: [hexlify(toUtf8Bytes(message)), account] });
                if (typeof signature !== 'string') throw new WalletError('MetaMask returned no signature.');
                return signature;
            } catch (error) {
                throw toWalletError(error);
            }
        },
        [ethereum],
    );

    return { ...state, connect, switchNetwork, signMessage };
}
