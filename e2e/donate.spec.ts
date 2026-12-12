import { expect, test } from '@playwright/test';
import { logIn, useHardhatWallet, WALLETS } from './support';

/**
 * A real donation on the e2e Hardhat node (S04, FR-CC-12, FR-CC-13).
 * Instead of the MetaMask extension (D-52), a stand-in window.ethereum forwards
 * every JSON-RPC call to the node, whose test accounts are unlocked, so
 * eth_sendTransaction is signed by Hardhat account #2, the payer's linked wallet.
 * The server then verifies the real receipt (TransactionVerifier).
 */
test('a donor donates RM 50 through the escrow contract', async ({ page }) => {
    await useHardhatWallet(page, WALLETS.payer);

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

test('the final donation sends exactly the wei left, so the goal is reached (D-119)', async ({ page }) => {
    // The setup script donated the goal minus 50 wei, as many rounded RM donations end up.
    await useHardhatWallet(page, WALLETS.payer);

    await logIn(page, 'payer@e2e.test');
    await page.goto('/campaigns');
    await page.getByRole('link', { name: 'Water tank for Rumah Sejahtera E2E' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Water tank for Rumah Sejahtera E2E' })).toBeVisible();
    await expect(page.getByText(/^99% of ≈ RM 1,080.00 goal$/).filter({ visible: true })).toBeVisible();

    await page.getByRole('button', { name: 'Connect MetaMask' }).click();
    await page.getByRole('button', { name: 'RM 50' }).click();
    await expect(page.getByText('Only ≈ RM 0.00 (0.00000000000000005 ETH) is left. We will send exactly that amount to complete the goal.')).toBeVisible();
    await page.getByRole('button', { name: 'Complete the goal in MetaMask' }).click();

    await expect(page.getByText('Thank you for your donation!')).toBeVisible({ timeout: 20_000 });
    await page.reload();
    await expect(page.getByText(/^100% of ≈ RM 1,080.00 goal$/).filter({ visible: true })).toBeVisible();
    await expect(page.getByText(/This campaign is not accepting donations: the goal has been reached/)).toBeVisible();
});

test('without MetaMask the donor is pointed to the guide', async ({ page }) => {
    await logIn(page, 'payer@e2e.test');
    await page.goto('/campaigns');
    await page.getByRole('link', { name: 'New mattresses for Rumah Kasih E2E' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByText(/Install MetaMask to donate/)).toBeVisible();
    await expect(page.getByRole('link', { name: 'MetaMask guide' }).last()).toHaveAttribute('href', '/guide/metamask');
});
