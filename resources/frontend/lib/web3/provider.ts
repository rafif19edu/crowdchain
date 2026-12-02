/**
 * MetaMask injects an EIP-1193 provider as window.ethereum. Only MetaMask is
 * supported (D-07, Q86); the server never holds a private key.
 */
export interface Eip1193Provider {
    isMetaMask?: boolean;
    request(args: { method: string; params?: unknown[] | Record<string, unknown> }): Promise<unknown>;
    on?(event: string, listener: (...args: unknown[]) => void): void;
    removeListener?(event: string, listener: (...args: unknown[]) => void): void;
}

declare global {
    interface Window {
        ethereum?: Eip1193Provider;
    }
}

export function getEthereum(): Eip1193Provider | null {
    return typeof window !== 'undefined' && window.ethereum ? window.ethereum : null;
}
