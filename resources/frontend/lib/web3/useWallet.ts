import { hexlify, toUtf8Bytes } from 'ethers';
import { useCallback, useEffect, useState } from 'react';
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
 * MetaMask connection state and the three actions the app needs before any
 * transaction: connect, switch network and sign a message (Q86, Q91).
 * It never asks for anything on page load; MetaMask only opens on a click.
 */
export function useWallet() {
    const [state, setState] = useState<WalletState>(() => ({ installed: getEthereum() !== null, account: null, chainId: null }));

    const ethereum = useCallback((): Eip1193Provider => {
        const provider = getEthereum();
        if (!provider) throw new WalletError('MetaMask is not installed in this browser.');
        return provider;
    }, []);

    // Read the already-authorised account (no prompt) and follow changes made in MetaMask.
    useEffect(() => {
        const provider = getEthereum();
        if (!provider) return;
        let alive = true;

        void Promise.all([provider.request({ method: 'eth_accounts' }), provider.request({ method: 'eth_chainId' })])
            .then(([accounts, chainId]) => {
                if (alive) setState({ installed: true, account: firstAccount(accounts), chainId: parseChainId(chainId) });
            })
            .catch(() => undefined);

        const onAccounts = (accounts: unknown) => setState((s) => ({ ...s, account: firstAccount(accounts) }));
        const onChain = (chainId: unknown) => setState((s) => ({ ...s, chainId: parseChainId(chainId) }));
        provider.on?.('accountsChanged', onAccounts);
        provider.on?.('chainChanged', onChain);

        return () => {
            alive = false;
            provider.removeListener?.('accountsChanged', onAccounts);
            provider.removeListener?.('chainChanged', onChain);
        };
    }, []);

    const connect = useCallback(async (): Promise<string> => {
        try {
            const provider = ethereum();
            const accounts = await provider.request({ method: 'eth_requestAccounts' });
            const account = firstAccount(accounts);
            if (!account) throw new WalletError('MetaMask did not share an account. Unlock MetaMask and try again.');
            const chainId = parseChainId(await provider.request({ method: 'eth_chainId' }));
            setState({ installed: true, account, chainId });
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
            setState((s) => ({ ...s, chainId }));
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
