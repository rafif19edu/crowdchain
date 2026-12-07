import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, type Page, test } from '@playwright/test';
import { logIn, useHardhatWallet, WALLETS } from './support';

/**
 * S09, S10, S12 end to end: the NGO creates a campaign in the wizard, the admin
 * rejects it, the NGO fixes and resubmits it, and the admin approves it with a
 * real createCampaign() on the e2e Hardhat node (FR-CC-01 to FR-CC-04).
 */
const fixtures = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures');
const pdf = path.join(fixtures, 'document.pdf');
const png = path.join(fixtures, 'premises.png');
const plusDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);

const TITLE = 'Rice cookers and a fridge for the kitchen';

test.describe.configure({ mode: 'serial' });

async function upload(page: Page, label: RegExp, file: string) {
    await page.getByLabel(label).and(page.locator('input[type=file]')).setInputFiles(file);
}

test.describe('Campaign creation and review', () => {
    test('the NGO creates and submits a project campaign', async ({ page }) => {
        await logIn(page, 'ngo@e2e.test');
        await page.goto('/dashboard/campaigns');
        await page.getByRole('link', { name: 'New campaign' }).click();

        await page.getByRole('radio', { name: /Project/ }).click();
        await page.getByRole('button', { name: 'Next' }).click();
        await page.getByLabel(/^Title/).fill(TITLE);
        await page.getByLabel(/^Category/).selectOption('facilities_maintenance');
        await page.getByLabel(/^Story/).fill('Our kitchen cooks for forty children every day with one old rice cooker and no working fridge.');
        await page.getByRole('button', { name: 'Next' }).click();

        await page.getByLabel(/^Goal \(RM\)/).fill('2000');
        await page.getByLabel(/^What will this milestone pay for/).fill('Two rice cookers');
        await page.getByLabel(/^Amount \(RM\)/).fill('800');
        await page.getByLabel(/^Expected date/).fill(plusDays(40));
        await page.getByRole('button', { name: 'Add milestone' }).click();
        await page.getByLabel(/^What will this milestone pay for/).nth(1).fill('A kitchen fridge');
        await page.getByLabel(/^Amount \(RM\)/).nth(1).fill('1000');
        await page.getByLabel(/^Expected date/).nth(1).fill(plusDays(60));
        await expect(page.getByText('Still to allocate: RM 200.00')).toBeVisible();
        await page.getByLabel(/^Amount \(RM\)/).nth(1).fill('1200');
        await expect(page.getByText('Milestones and goal match exactly.')).toBeVisible();
        await page.getByRole('button', { name: 'Save draft & continue' }).click();

        await expect(page.getByRole('heading', { name: 'Images & documents' })).toBeVisible();
        await upload(page, /^Cover image/, png);
        await expect(page.getByText('premises.png').first()).toBeVisible();
        await upload(page, /^Gallery/, png);
        await upload(page, /^Supporting documents/, pdf);
        await expect(page.getByText('document.pdf', { exact: true })).toBeVisible();

        // Q105: remove the gallery photo uploaded by mistake.
        await expect(page.getByRole('button', { name: 'Remove premises.png' })).toHaveCount(2);
        await page.getByRole('button', { name: 'Remove premises.png' }).nth(1).click();
        await expect(page.getByRole('button', { name: 'Remove premises.png' })).toHaveCount(1);

        await page.getByRole('button', { name: 'Review' }).click();
        await page.getByRole('button', { name: 'Submit for review' }).click();
        await expect(page.getByText('Waiting for the admin')).toBeVisible();
    });

    test('the admin rejects it with a reason', async ({ page }) => {
        await logIn(page, 'admin@e2e.test');
        await page.goto('/admin/campaigns');
        await page.getByRole('link', { name: TITLE }).click();
        // The private quotation opens through a signed link; here it is listed with its fingerprint.
        await expect(page.getByRole('button', { name: /Open .*document\.pdf/ })).toBeVisible();
        await page.getByRole('button', { name: 'Reject' }).click();
        await page.getByRole('dialog').getByLabel(/Reason/).fill('Please add the supplier name to the quotation title.');
        await page.getByRole('dialog').getByRole('button', { name: 'Reject' }).click();
        await expect(page.getByText('Rejected: Please add the supplier name to the quotation title.')).toBeVisible();
    });

    test('the NGO fixes the campaign and submits it again', async ({ page }) => {
        await logIn(page, 'ngo@e2e.test');
        await page.goto('/dashboard/campaigns');
        await expect(page.getByText('Fix and resubmit')).toBeVisible();
        await page.getByRole('link', { name: TITLE }).click();
        await expect(page.getByText('Please add the supplier name to the quotation title.')).toBeVisible();

        await page.getByRole('button', { name: 'Next' }).click();
        await page.getByLabel(/^Title/).fill(`${TITLE} (Syarikat Dapur Jaya)`);
        await page.getByRole('button', { name: 'Next' }).click();
        await page.getByRole('button', { name: 'Save draft & continue' }).click();
        await page.getByRole('button', { name: 'Review' }).click();
        await page.getByRole('button', { name: 'Submit for review' }).click();
        await expect(page.getByText('Waiting for the admin')).toBeVisible();
    });

    test('the admin approves it and creates it on the blockchain', async ({ page }) => {
        await useHardhatWallet(page, WALLETS.admin);
        await logIn(page, 'admin@e2e.test');
        await page.goto('/admin/campaigns');
        await page.getByRole('link', { name: `${TITLE} (Syarikat Dapur Jaya)` }).click();

        await page.getByRole('button', { name: 'Connect the admin wallet' }).click();
        await page.getByRole('button', { name: 'Approve & create on blockchain' }).click();
        const dialog = page.getByRole('dialog');
        await expect(dialog.getByText(WALLETS.ngo)).toBeVisible();
        await expect(dialog.getByText('Milestone 2')).toBeVisible();
        await dialog.getByRole('button', { name: 'Sign in MetaMask' }).click();
        await expect(dialog.getByText('Campaign is live.')).toBeVisible({ timeout: 20_000 });
        await dialog.getByRole('button', { name: 'Done' }).click();
        await expect(page.getByText(/Created on-chain as #\d+/)).toBeVisible();
    });

    test('donors can now find it, also on the organisation profile', async ({ page }) => {
        await page.goto('/campaigns');
        await page.getByRole('link', { name: `${TITLE} (Syarikat Dapur Jaya)` }).click();
        await expect(page.getByRole('heading', { level: 1 })).toHaveText(`${TITLE} (Syarikat Dapur Jaya)`);
        await page.getByRole('link', { name: 'Rumah Kasih E2E' }).click();
        await expect(page.getByRole('heading', { name: 'Campaigns' })).toBeVisible();
        await expect(page.getByRole('link', { name: 'New mattresses for Rumah Kasih E2E' })).toBeVisible();
        await expect(page.getByRole('link', { name: `${TITLE} (Syarikat Dapur Jaya)` })).toBeVisible();
    });
});
