import { expect, type Page } from '@playwright/test';

/** Same value as Database\Seeders\E2eSeeder::PASSWORD (test database only). */
export const PASSWORD = 'E2e-Test-Password-1';

export const USERS = {
    admin: 'admin@e2e.test',
    donor: 'donor@e2e.test',
    fundraiser: 'fundraiser@e2e.test',
    suspendMe: 'suspend-me@e2e.test',
} as const;

/** Log in through the real form. */
export async function logIn(page: Page, email: string, password = PASSWORD) {
    await page.goto('/login');
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Password').fill(password);
    await page.getByRole('button', { name: 'Log in' }).click();
    await expect(page).not.toHaveURL(/\/login/);
}

export async function logOut(page: Page) {
    await page.getByRole('button', { name: 'Log out' }).first().click();
    await expect(page).toHaveURL(/\/$/);
}

/**
 * Stand-in for MetaMask (D-52): window.ethereum forwards every JSON-RPC call to
 * the e2e Hardhat node, whose test accounts are unlocked, so transactions are
 * really signed and mined. Like MetaMask, no account is shared until Connect.
 */
export async function useHardhatWallet(page: Page, account: string, rpc = 'http://127.0.0.1:8546') {
    await page.exposeFunction('__e2eRpc', async (method: string, params: unknown) => {
        const res = await fetch(rpc, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params: params ?? [] }) });
        return (await res.json()) as { result?: unknown; error?: { code: number; message: string; data?: unknown } };
    });
    await page.addInitScript((address: string) => {
        const w = window as unknown as { ethereum: unknown; __e2eRpc: (m: string, p: unknown) => Promise<{ result?: unknown; error?: { code: number; message: string; data?: unknown } }> };
        let connected = false;
        w.ethereum = {
            isMetaMask: true,
            on: () => {},
            removeListener: () => {},
            request: async ({ method, params }: { method: string; params?: unknown }) => {
                if (method === 'eth_requestAccounts') {
                    connected = true;
                    return [address];
                }
                if (method === 'eth_accounts') return connected ? [address] : [];
                const reply = await w.__e2eRpc(method, params);
                if (reply.error) throw Object.assign(new Error(reply.error.message), reply.error);
                return reply.result;
            },
        };
    }, account.toLowerCase());
}

/** Hardhat public test accounts used by E2eSeeder (no value). */
export const WALLETS = {
    admin: '0xf39fd6e51aad88f6f4ce6ab8827279cfffb92266',
    ngo: '0x70997970c51812dc3a010c7d01b50e0d17dc79c8',
    payer: '0x3c44cdddb6a900fa2b585dd299e03d12fa4293bc',
    ngo2: '0x15d34aaf54267db7d7c367839aaf71a00a2c6a65',
    ngo3: '0x976ea74026e726554db657fa54763abd0c3a0aa9',
} as const;

/** ETH balance in wei, read straight from the e2e node. */
export async function balanceOf(address: string, rpc = 'http://127.0.0.1:8546'): Promise<bigint> {
    const res = await fetch(rpc, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_getBalance', params: [address, 'latest'] }) });
    return BigInt(((await res.json()) as { result: string }).result);
}
