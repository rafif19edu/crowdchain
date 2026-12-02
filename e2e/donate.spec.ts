import { expect, test } from '@playwright/test';
import { logIn } from './support';

/**
 * A real donation on the e2e Hardhat node (S04, FR-CC-12, FR-CC-13).
 * Instead of the MetaMask extension (D-52), a stand-in window.ethereum forwards
 * every JSON-RPC call to the node, whose test accounts are unlocked, so
 * eth_sendTransaction is signed by Hardhat account #2, the payer's linked wallet.
 * The server then verifies the real receipt (TransactionVerifier).
 */
const RPC = 'http://127.0.0.1:8546';
const PAYER = '0x3c44cdddb6a900fa2b585dd299e03d12fa4293bc';

test('a donor donates RM 50 through the escrow contract', async ({ page }) => {
    await page.exposeFunction('__e2eRpc', async (method: string, params: unknown) => {
        const res = await fetch(RPC, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params: params ?? [] }) });
        return (await res.json()) as { result?: unknown; error?: { code: number; message: string; data?: unknown } };
    });
    await page.addInitScript((account: string) => {
        const w = window as unknown as { ethereum: unknown; __e2eRpc: (m: string, p: unknown) => Promise<{ result?: unknown; error?: { code: number; message: string; data?: unknown } }> };
        let connected = false;
        w.ethereum = {
            isMetaMask: true,
            on: () => {},
            removeListener: () => {},
            request: async ({ method, params }: { method: string; params?: unknown }) => {
                if (method === 'eth_requestAccounts') {
                    connected = true;
                    return [account];
                }
                if (method === 'eth_accounts') return connected ? [account] : [];
                const reply = await w.__e2eRpc(method, params);
                if (reply.error) throw Object.assign(new Error(reply.error.message), reply.error);
                return reply.result;
            },
        };
    }, PAYER);

    await logIn(page, 'payer@e2e.test');
    await page.goto('/campaigns');
    await page.getByRole('link', { name: 'New mattresses for Rumah Kasih E2E' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'New mattresses for Rumah Kasih E2E' })).toBeVisible();

    await page.getByRole('button', { name: 'Connect MetaMask' }).click();
    await page.getByRole('button', { name: 'RM 50' }).click();
    await expect(page.getByText('= 0.004630 ETH')).toBeVisible();
    await page.getByLabel(/Donate anonymously/).click();
    await page.getByRole('button', { name: 'Continue in MetaMask' }).click();

    await expect(page.getByText('Thank you for your donation!')).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText(/block \d+/)).toBeVisible();

    // The feed hides the name (anonymous) and the campaign total moved.
    await page.getByRole('tab', { name: 'Donations' }).click();
    await expect(page.getByRole('tabpanel').getByText('Anonymous')).toBeVisible();
    // 50 / 1,080 = 4.6%; the bar rounds down.
    await expect(page.getByText(/^4% of ≈ RM 1,080.00 goal$/).filter({ visible: true })).toBeVisible();

    await page.goto('/dashboard/donations');
    await expect(page.getByRole('link', { name: 'New mattresses for Rumah Kasih E2E' })).toBeVisible();
    await expect(page.getByText('≈ RM 50.00')).toBeVisible();
});

test('without MetaMask the donor is pointed to the guide', async ({ page }) => {
    await logIn(page, 'payer@e2e.test');
    await page.goto('/campaigns');
    await page.getByRole('link', { name: 'New mattresses for Rumah Kasih E2E' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByText(/Install MetaMask to donate/)).toBeVisible();
    await expect(page.getByRole('link', { name: 'MetaMask guide' }).last()).toHaveAttribute('href', '/guide/metamask');
});
