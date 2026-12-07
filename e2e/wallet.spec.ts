import { expect, test } from '@playwright/test';
import { getBytes, Wallet } from 'ethers';
import { logIn, USERS } from './support';

/**
 * Wallet linking end to end without the MetaMask extension (D-52): a stand-in
 * window.ethereum signs with Hardhat test account #3. Its private key is the
 * well-known public Hardhat test key, so it holds nothing of value. This proves
 * the browser's personal_sign message matches what the PHP server verifies (D-07, D-62).
 * Real MetaMask is covered by the manual UAT checklist (docs/22-uat-checklist.md).
 */
const HARDHAT_ACCOUNT_3 = new Wallet('0x7c852118294e51e653712a81e05800f419141751be58f605c371e15141b007a6');

test('a donor links a wallet by signing the server message', async ({ page }) => {
    await page.exposeFunction('__e2eSign', (hexMessage: string) => HARDHAT_ACCOUNT_3.signMessage(getBytes(hexMessage)));
    await page.addInitScript((address: string) => {
        const w = window as unknown as { ethereum: unknown; __e2eSign: (m: string) => Promise<string> };
        let connected = false; // like MetaMask: no account until the user approves Connect
        w.ethereum = {
            isMetaMask: true,
            on: () => {},
            removeListener: () => {},
            request: async ({ method, params }: { method: string; params?: unknown[] }) => {
                switch (method) {
                    case 'eth_accounts':
                        return connected ? [address] : [];
                    case 'eth_requestAccounts':
                        connected = true;
                        return [address];
                    case 'eth_chainId':
                        return '0x7a69'; // 31337, the chain in .env.e2e
                    case 'personal_sign':
                        return w.__e2eSign(params![0] as string);
                    default:
                        throw Object.assign(new Error(`Unsupported ${method}`), { code: 4200 });
                }
            },
        };
    }, HARDHAT_ACCOUNT_3.address.toLowerCase());

    await logIn(page, USERS.donor);
    await page.goto('/dashboard/profile');
    await page.getByRole('button', { name: 'Connect MetaMask' }).click();
    await page.getByRole('button', { name: 'Sign to link' }).click();

    await expect(page.getByText('Linked wallet')).toBeVisible();
    await expect(page.getByTitle(HARDHAT_ACCOUNT_3.address.toLowerCase())).toBeVisible();

    const me = await page.evaluate(async () => (await (await fetch('/api/v1/auth/me', { headers: { Accept: 'application/json' } })).json()).data);
    expect(me.wallet_address).toBe(HARDHAT_ACCOUNT_3.address.toLowerCase());
});
