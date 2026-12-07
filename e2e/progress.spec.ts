import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, type Page, test } from '@playwright/test';
import { balanceOf, logIn, useHardhatWallet, WALLETS } from './support';

/**
 * F3 end to end (FR-PP-01 to FR-PP-08): the second NGO's campaign was funded and
 * its stage 1 released on the e2e node by scripts/e2e-setup.ts (Q114). The NGO
 * submits a proof, the admin rejects it, the NGO submits a new one, the admin
 * records it with a real recordProof(), and a visitor verifies it in the browser.
 */
const fixtures = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures');
const pdf = path.join(fixtures, 'document.pdf');
const png = path.join(fixtures, 'premises.png');
const CAMPAIGN = 'School shoes for Pusat Jagaan Harapan E2E';

test.describe.configure({ mode: 'serial' });

async function openOwnCampaign(page: Page) {
    await logIn(page, 'ngo2@e2e.test');
    await page.goto('/dashboard/campaigns');
    await page.getByRole('link', { name: CAMPAIGN }).click();
    await expect(page.getByText('Milestones and proofs')).toBeVisible();
}

async function fillProof(page: Page, amount: string, description: string) {
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel(/^Amount spent/).fill(amount);
    await dialog.getByLabel(/^What was bought/).fill(description);
    await dialog.getByLabel(/^Invoice or receipt/).and(page.locator('input[type=file]')).setInputFiles(pdf);
    await dialog.getByLabel(/^Bank transfer slip/).and(page.locator('input[type=file]')).setInputFiles(png);
    await dialog.getByLabel(/I have covered full account numbers/).click();
    await dialog.getByRole('button', { name: 'Submit proof' }).click();
    await expect(dialog).toBeHidden();
}

test.describe('Proof of spending', () => {
    test('the NGO submits a proof for the released stage', async ({ page }) => {
        await openOwnCampaign(page);
        await expect(page.getByText(/Proof due .* days left\)/)).toBeVisible();
        await page.getByRole('button', { name: 'Submit proof' }).click();
        await fillProof(page, '540', '20 pairs of school shoes from Kedai Kasut Ipoh.');
        await expect(page.getByText(/waiting for the admin/)).toBeVisible();
    });

    test('the admin rejects it with a reason', async ({ page }) => {
        await logIn(page, 'admin@e2e.test');
        await page.goto('/admin/proofs');
        await page.getByRole('link', { name: /^Stage 1:/ }).click();
        await expect(page.getByText('Exactly the released amount')).toBeVisible();
        await page.getByRole('button', { name: 'Reject' }).click();
        await page.getByRole('dialog').getByLabel(/Reason/).fill('The transfer slip does not show the supplier name.');
        await page.getByRole('dialog').getByRole('button', { name: 'Reject' }).click();
        await expect(page.getByText('Rejected: The transfer slip does not show the supplier name.')).toBeVisible();
    });

    test('the NGO sees the reason and submits a new proof', async ({ page }) => {
        await openOwnCampaign(page);
        await expect(page.getByText(/The transfer slip does not show the supplier name./)).toBeVisible();
        await page.getByRole('button', { name: 'Submit a new proof' }).click();
        await fillProof(page, '560', '20 pairs of school shoes from Kedai Kasut Ipoh; RM 20 delivery paid from our own funds.');
        await expect(page.getByText(/waiting for the admin/)).toBeVisible();
    });

    test('the admin records it on the blockchain', async ({ page }) => {
        await useHardhatWallet(page, WALLETS.admin);
        await logIn(page, 'admin@e2e.test');
        await page.goto('/admin/proofs');
        await page.getByRole('link', { name: /^Stage 1:/ }).click();
        await expect(page.getByText('RM 20.00 more than released (the organisation\'s own funds)')).toBeVisible();
        await page.getByRole('button', { name: 'Connect the admin wallet' }).click();
        await page.getByRole('button', { name: 'Approve & record on blockchain' }).click();
        const dialog = page.getByRole('dialog');
        await expect(dialog.getByText('1 (index 0 on-chain)')).toBeVisible();
        await dialog.getByRole('button', { name: 'Sign in MetaMask' }).click();
        await expect(dialog.getByText('Proof approved and recorded on-chain.')).toBeVisible({ timeout: 20_000 });
        await dialog.getByRole('button', { name: 'Done' }).click();
        await expect(page.getByText('Approved', { exact: true })).toBeVisible();
    });

    test('a visitor verifies the proof in the browser', async ({ page }) => {
        await page.goto('/campaigns');
        await page.getByRole('link', { name: CAMPAIGN }).click();
        await page.getByRole('tab', { name: 'Proofs' }).click();
        await expect(page.getByText(/RM 560.00 · RM 20.00 more than released/)).toBeVisible();
        await page.getByRole('button', { name: 'Verify this proof' }).click();
        await expect(page.getByText('Matches the blockchain record')).toBeVisible();
    });

    test('the NGO posts an update that donors can read', async ({ page }) => {
        await openOwnCampaign(page);
        await page.getByLabel(/^What happened/).fill('The children wore their new school shoes on the first day of term.');
        await page.getByLabel(/^About which stage/).selectOption({ index: 1 });
        await page.getByLabel(/^Photos/).and(page.locator('input[type=file]')).setInputFiles(png);
        await page.getByRole('button', { name: 'Post update' }).click();
        await expect(page.getByText('Update posted.')).toBeVisible();

        await page.goto('/campaigns');
        await page.getByRole('link', { name: CAMPAIGN }).click();
        await page.getByRole('tab', { name: 'Updates' }).click();
        await expect(page.getByText('The children wore their new school shoes on the first day of term.')).toBeVisible();
    });

    test('the NGO requests the release of milestone 2', async ({ page }) => {
        await openOwnCampaign(page);
        await page.getByRole('button', { name: 'Request release' }).click();
        await expect(page.getByText(/Release requested — waiting for the admin/)).toBeVisible();
    });

    test('the admin releases it from Pending Actions with a real releaseStage()', async ({ page }) => {
        const before = await balanceOf(WALLETS.ngo2);
        await useHardhatWallet(page, WALLETS.admin);
        await logIn(page, 'admin@e2e.test');
        await page.goto('/admin/pending');
        await page.getByRole('listitem').filter({ hasText: 'Release requests' }).filter({ hasText: CAMPAIGN }).getByRole('link').click();

        const dialog = page.getByRole('dialog', { name: 'Release a stage' });
        await expect(dialog.getByText('Previous proof is recorded on-chain')).toBeVisible();
        await expect(dialog.getByText('(not met)')).toHaveCount(0);
        await dialog.getByRole('button', { name: 'Connect the admin wallet' }).click();
        await dialog.getByRole('button', { name: 'Release in MetaMask' }).click();
        await expect(dialog.getByText('Released to the organisation wallet.')).toBeVisible({ timeout: 20_000 });
        await dialog.getByRole('button', { name: 'Done' }).click();

        // The milestone's ETH (0.05 at RM 10,800 / ETH) arrived in the NGO's wallet.
        expect((await balanceOf(WALLETS.ngo2)) - before).toBe(50_000_000_000_000_000n);
        await page.goto('/admin/pending');
        await expect(page.getByRole('listitem').filter({ hasText: CAMPAIGN }).filter({ hasText: 'Release requests' })).toHaveCount(0);
    });
});

