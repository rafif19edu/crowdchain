import { expect, test } from '@playwright/test';
import { balanceOf, logIn, useHardhatWallet, WALLETS } from './support';

/**
 * F4b end to end on the e2e Hardhat node: the admin cancels a campaign with a
 * real cancelCampaign(), the donor is notified and claims a real refund, and
 * the admin pauses and unpauses the contract (FR-FR-07 to FR-FR-09, FR-NT-01).
 * Runs after donate.spec, where the payer gave RM 50 to this campaign.
 */
const CAMPAIGN = 'New mattresses for Rumah Kasih E2E';

test.describe.configure({ mode: 'serial' });

test.describe('Cancel, refund and emergency stop', () => {
    test('the admin cancels the campaign on-chain after typing its title', async ({ page }) => {
        await useHardhatWallet(page, WALLETS.admin);
        await logIn(page, 'admin@e2e.test');
        await page.goto('/admin/campaigns?status=active');
        await page.getByRole('link', { name: CAMPAIGN }).click();
        await page.getByRole('button', { name: 'Cancel campaign' }).click();

        const form = page.getByRole('dialog');
        await form.getByLabel(/^Why/).selectOption('organisation_request');
        await form.getByLabel(/^Reason/).fill('The home is moving and asked to stop the campaign.');
        await form.getByLabel(/^Type the campaign title/).fill(CAMPAIGN);
        await form.getByRole('button', { name: 'Continue' }).click();

        const chain = page.getByRole('dialog', { name: 'Cancel on the blockchain' });
        await chain.getByRole('button', { name: 'Connect the admin wallet' }).click();
        await chain.getByRole('button', { name: 'Cancel in MetaMask' }).click();
        await expect(chain.getByText('Campaign cancelled. Donors can claim their refunds.')).toBeVisible({ timeout: 20_000 });
        await chain.getByRole('button', { name: 'Done' }).click();
        await expect(page.getByText('Cancelled').first()).toBeVisible();
    });

    test('the donor is notified and claims the refund on-chain', async ({ page }) => {
        await useHardhatWallet(page, WALLETS.payer);
        await logIn(page, 'payer@e2e.test');

        await page.goto('/notifications');
        await expect(page.getByText('Refund available')).toBeVisible();
        await page.getByRole('link', { name: 'Open' }).first().click();
        await expect(page).toHaveURL(/\/dashboard\/donations$/);

        const refund = page.getByRole('listitem').filter({ hasText: CAMPAIGN }).filter({ hasText: 'The campaign was cancelled.' });
        await refund.getByRole('button', { name: 'Connect MetaMask' }).click();
        await expect(refund.getByRole('button', { name: 'Claim 0.004630 ETH' })).toBeVisible();
        const before = await balanceOf(WALLETS.payer);
        await refund.getByRole('button', { name: 'Claim 0.004630 ETH' }).click();
        await expect(refund.getByText(/Refund sent to your wallet/)).toBeVisible({ timeout: 20_000 });

        // The whole donation comes back: RM 50 at RM 10,800 / ETH = 4,629,629,629,629,629 wei,
        // minus the donor's own gas fee for claimRefund() (well under 0.001 ETH on Hardhat).
        const donated = 4_629_629_629_629_629n;
        const gained = (await balanceOf(WALLETS.payer)) - before;
        expect(gained).toBeLessThan(donated);
        expect(donated - gained).toBeLessThan(1_000_000_000_000_000n);

        await page.reload();
        await expect(page.getByRole('listitem').filter({ hasText: 'The campaign was cancelled.' })).toHaveCount(0);
    });

    test('the admin pauses the contract and everyone sees it, then unpauses it', async ({ page, browser }) => {
        await useHardhatWallet(page, WALLETS.admin);
        await logIn(page, 'admin@e2e.test');
        await page.goto('/admin');
        await page.getByRole('button', { name: 'Pause contract' }).click();
        let dialog = page.getByRole('dialog');
        await dialog.getByRole('button', { name: 'Connect the admin wallet' }).click();
        await dialog.getByRole('button', { name: 'Pause in MetaMask' }).click();
        await expect(dialog.getByText('The contract is paused.')).toBeVisible({ timeout: 20_000 });
        await dialog.getByRole('button', { name: 'Done' }).click();

        const visitor = await browser.newPage();
        await visitor.goto('/campaigns');
        await expect(visitor.getByText(/Blockchain actions are paused by the CrowdChain admin/)).toBeVisible();
        await visitor.close();

        await page.getByRole('button', { name: 'Unpause contract' }).click();
        dialog = page.getByRole('dialog');
        await dialog.getByRole('button', { name: 'Unpause in MetaMask' }).click();
        await expect(dialog.getByText('The contract is running again.')).toBeVisible({ timeout: 20_000 });
        await dialog.getByRole('button', { name: 'Done' }).click();
        await expect(page.getByRole('button', { name: 'Pause contract' })).toBeVisible();
    });
});
