/**
 * Turn MetaMask / JSON-RPC errors into plain English (NFR-USE-05, docs/20 §5).
 * Codes: EIP-1193 4001 (user rejected), 4100 (unauthorised), 4902 (unknown
 * chain), JSON-RPC -32002 (a request is already waiting in MetaMask).
 */
export class WalletError extends Error {
    readonly code: number | string | undefined;

    constructor(message: string, code?: number | string) {
        super(message);
        this.name = 'WalletError';
        this.code = code;
    }
}

function codeOf(error: unknown): number | string | undefined {
    if (typeof error !== 'object' || error === null) return undefined;
    const e = error as { code?: unknown; info?: { error?: { code?: unknown } }; error?: { code?: unknown } };
    const code = e.info?.error?.code ?? e.error?.code ?? e.code;
    return typeof code === 'number' || typeof code === 'string' ? code : undefined;
}

export function toWalletError(error: unknown): WalletError {
    if (error instanceof WalletError) return error;
    const code = codeOf(error);
    const raw = error instanceof Error ? error.message : typeof error === 'object' && error && 'message' in error ? String((error as { message: unknown }).message) : '';

    if (code === 4001 || code === 'ACTION_REJECTED') return new WalletError('You cancelled the request in MetaMask. Nothing was changed.', code);
    if (code === -32002) return new WalletError('MetaMask is already waiting for you. Open the MetaMask window to continue.', code);
    if (code === 4100) return new WalletError('MetaMask is locked or this site is not connected. Unlock MetaMask and connect again.', code);
    if (code === 4902) return new WalletError('This network is not in MetaMask yet.', code);
    if (code === 'INSUFFICIENT_FUNDS' || /insufficient funds/i.test(raw)) return new WalletError('Your wallet does not have enough test funds for this transaction and its gas fee.', code);

    return new WalletError(raw ? `MetaMask error: ${raw}` : 'MetaMask could not complete the request. Please try again.', code);
}
