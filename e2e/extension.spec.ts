import { expect, test } from '@playwright/test';
import { logIn, useHardhatWallet, WALLETS } from './support';

/** FR-CC-15, D-121: the NGO picks the days, the admin approves on-chain with extendDeadline(id, newDeadline), and it can be asked again. */
const CAMPAIGN = 'New mattresses for Rumah Kasih E2E';

test.describe.configure({ mode: 'serial' });

test.describe('Deadline extension', () => {
    test('the NGO asks for 45 more days', async ({ page }) => {
        await logIn(page, 'ngo@e2e.test');
        await page.goto('/dashboard/campaigns');
        await page.getByRole('link', { name: CAMPAIGN }).click();
        await page.getByRole('button', { name: 'Request an extension' }).click();
        await page.getByRole('dialog').getByLabel(/Days to add/).fill('45');
        await page.getByRole('dialog').getByLabel(/Reason/).fill('Floods in the district slowed donations this month.');
        await page.getByRole('dialog').getByRole('button', { name: 'Send request' }).click();
        await expect(page.getByText(/Extension of 45 days requested — waiting for the admin/)).toBeVisible();
    });

    test('the admin approves it with a real extendDeadline()', async ({ page }) => {
        await useHardhatWallet(page, WALLETS.admin);
        await logIn(page, 'admin@e2e.test');
        await page.goto('/admin/pending');
        await page.getByRole('listitem').filter({ hasText: `Extension · ${CAMPAIGN}` }).getByRole('link').click();
        await expect(page.getByText('Floods in the district slowed donations this month.')).toBeVisible();
        await page.getByRole('button', { name: 'Approve extension' }).click();

        const dialog = page.getByRole('dialog', { name: 'Approve the extension' });
        await dialog.getByRole('button', { name: 'Connect the admin wallet' }).click();
        await dialog.getByRole('button', { name: 'Extend in MetaMask' }).click();
        await expect(dialog.getByText('Deadline extended by 45 days.')).toBeVisible({ timeout: 20_000 });
        await dialog.getByRole('button', { name: 'Done' }).click();
        await expect(page.getByText('Extension requested')).toHaveCount(0);
    });

    test('the NGO sees the new deadline and can ask again', async ({ page }) => {
        await logIn(page, 'ngo@e2e.test');
        await page.goto('/dashboard/campaigns');
        await page.getByRole('link', { name: CAMPAIGN }).click();
        await expect(page.getByText(/Last extension approved \(45 days\)\. Deadline now/)).toBeVisible();
        await expect(page.getByRole('button', { name: 'Request an extension' })).toBeVisible();
    });
});
