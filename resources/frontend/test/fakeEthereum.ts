import { vi } from 'vitest';
import type { Eip1193Provider } from '@/lib/web3/provider';

/**
 * Test-only stand-in for MetaMask's window.ethereum (D-78). Each method can be
 * overridden per test; listeners can be fired with emit().
 */
export function installFakeEthereum(options: { account?: string; chainId?: number; overrides?: Record<string, (params: unknown) => unknown> } = {}) {
    const listeners = new Map<string, ((...args: unknown[]) => void)[]>();
    const state = { account: options.account ?? '0x70997970c51812dc3a010c7d01b50e0d17dc79c8', chainId: options.chainId ?? 11155111, authorised: false };

    const handlers: Record<string, (params: unknown) => unknown> = {
        eth_accounts: () => (state.authorised ? [state.account] : []),
        eth_requestAccounts: () => {
            state.authorised = true;
            return [state.account];
        },
        eth_chainId: () => `0x${state.chainId.toString(16)}`,
        wallet_switchEthereumChain: (params) => {
            state.chainId = Number.parseInt((params as [{ chainId: string }])[0].chainId, 16);
            return null;
        },
        wallet_addEthereumChain: (params) => {
            state.chainId = Number.parseInt((params as [{ chainId: string }])[0].chainId, 16);
            return null;
        },
        personal_sign: () => `0x${'ab'.repeat(65)}`,
        ...options.overrides,
    };

    const request = vi.fn(async ({ method, params }: { method: string; params?: unknown }) => {
        const handler = handlers[method];
        if (!handler) throw Object.assign(new Error(`Unsupported method ${method}`), { code: 4200 });
        return handler(params);
    });

    const provider: Eip1193Provider = {
        isMetaMask: true,
        request: request as Eip1193Provider['request'],
        on: (event, listener) => listeners.set(event, [...(listeners.get(event) ?? []), listener]),
        removeListener: (event, listener) => listeners.set(event, (listeners.get(event) ?? []).filter((l) => l !== listener)),
    };

    window.ethereum = provider;

    return {
        request,
        state,
        emit: (event: string, ...args: unknown[]) => (listeners.get(event) ?? []).forEach((l) => l(...args)),
        uninstall: () => {
            delete window.ethereum;
        },
    };
}

/** An EIP-1193 error object as MetaMask throws it. */
export function rpcError(code: number, message = 'error') {
    return Object.assign(new Error(message), { code });
}
