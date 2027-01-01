import { expect, test, type Page } from '@playwright/test';
import { logIn, useHardhatWallet, WALLETS } from './support';

/**
 * A real donation on the e2e Hardhat node (S04, FR-CC-12, FR-CC-13).
 * Instead of the MetaMask extension (D-52), a stand-in window.ethereum forwards
 * every JSON-RPC call to the node, whose test accounts are unlocked, so
 * eth_sendTransaction is signed by Hardhat account #2, the payer's linked wallet.
 * The server then verifies the real receipt (TransactionVerifier).
 */
/** The big funding card (one for mobile, one for desktop; only one is visible). */
const fundingBar = (page: Page) => page.getByRole('progressbar', { name: 'Funding progress' }).filter({ visible: true });

test('a donor donates RM 50 through the escrow contract', async ({ page }) => {
    await useHardhatWallet(page, WALLETS.payer);

    await logIn(page, 'payer@e2e.test');
    await page.goto('/campaigns');
    await page.getByRole('link', { name: 'New mattresses for Rumah Kasih E2E' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'New mattresses for Rumah Kasih E2E' })).toBeVisible();

    // The funding card's "Donate now" scrolls to the donate section at the bottom.
    await page.getByRole('button', { name: 'Donate now' }).filter({ visible: true }).first().click();
    const donate = page.getByRole('region', { name: /Ready to help/ });
    await expect(donate).toBeInViewport();

    await donate.getByRole('button', { name: 'Connect MetaMask' }).click();
    await donate.getByRole('button', { name: 'RM 50' }).click();
    await expect(donate.getByText('You donate RM 50.00.')).toBeVisible();
    await donate.getByLabel(/Donate anonymously/).click();
    await donate.getByRole('button', { name: 'Donate now' }).click();

    await expect(donate.getByText(/Thank you, |You're amazing, |you just brought this campaign closer/)).toBeVisible({ timeout: 20_000 });
    await expect(donate.getByText(/block \d+/)).toBeVisible();

    // D-122: the receipt opens from the thank-you panel.
    await donate.getByRole('link', { name: /Download receipt/ }).click();
    await expect(page.getByText('New mattresses for Rumah Kasih E2E').first()).toBeVisible();
    await expect(page.getByText(/RM 50\.00/).first()).toBeVisible();
    await page.goBack();

    // The feed hides the name (anonymous) and the campaign total moved.
    await page.getByRole('tab', { name: 'Donations' }).click();
    await expect(page.getByRole('tabpanel').getByText('Anonymous')).toBeVisible();
    // 50 / 1,080 = 4.6%; the bar rounds down.
    await expect(fundingBar(page)).toHaveAttribute('aria-valuenow', '4');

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
    await expect(fundingBar(page)).toHaveAttribute('aria-valuenow', '99');

    const donate = page.getByRole('region', { name: /Ready to help/ });
    await donate.getByRole('button', { name: 'Connect MetaMask' }).click();
    await donate.getByRole('button', { name: 'RM 50' }).click();
    await expect(donate.getByText('Only ≈ RM 0.00 is left. We will send exactly that amount to complete the goal.')).toBeVisible();
    await donate.getByRole('button', { name: 'Donate now and complete the goal' }).click();

    await expect(donate.getByText(/Thank you, |You're amazing, |you just brought this campaign closer/)).toBeVisible({ timeout: 20_000 });
    await page.reload();
    await expect(fundingBar(page)).toHaveAttribute('aria-valuenow', '100');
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
