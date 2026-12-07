import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { logIn, logOut, USERS } from './support';

const fixtures = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures');
const pdf = path.join(fixtures, 'document.pdf');
const png = path.join(fixtures, 'premises.png');

// One story in order: the fundraiser applies, the admin rejects, the fundraiser fixes it, the admin approves.
test.describe.configure({ mode: 'serial' });

test.describe('Organisation verification (S08, FR-UM-06 to FR-UM-10)', () => {
    test('the fundraiser submits the 4-step application', async ({ page }) => {
        await logIn(page, USERS.fundraiser);
        await page.goto('/dashboard/organization');
        await expect(page.getByRole('heading', { name: 'Verify your organisation' })).toBeVisible();

        // Step 1: nothing filled in yet, so Next shows the errors.
        await page.getByRole('button', { name: 'Next' }).click();
        await expect(page.getByText('Choose who registered the organisation.')).toBeVisible();

        await page.getByRole('radio', { name: /MAIN/ }).click();
        await page.getByLabel(/^Islamic religious council of/).selectOption('Perak');
        await page.getByLabel(/^Institution type/).selectOption('tahfiz');
        await page.getByLabel(/^Organisation name/).fill('Maahad Tahfiz E2E');
        await page.getByLabel(/^Registration number/).fill('MAIPK-E2E-01');
        await page.getByLabel(/^Registration date/).fill('2020-01-15');
        await page.getByLabel(/^Certificate expiry date/).fill('2031-01-15');
        await page.getByLabel(/^Address/).fill('Lot 12, Jalan Tahfiz');
        await page.getByLabel(/^Postcode/).fill('31000');
        await page.getByLabel(/^District/).fill('Batu Gajah');
        await page.getByLabel(/^State/).selectOption('Perak');
        await page.getByLabel(/^Phone/).fill('05-1234567');
        await page.getByLabel(/^Email/).fill('office@tahfiz-e2e.test');
        await page.getByLabel(/^Number of beneficiaries/).fill('60');
        await page.getByLabel(/^Registration certificate/).setInputFiles(pdf);
        await page.getByLabel(/^Photos of the premises/).setInputFiles([png]);
        await page.getByRole('button', { name: 'Next' }).click();

        await page.getByLabel(/^Bank\W*$/).fill('Bank Islam');
        await page.getByLabel(/^Account number/).fill('12345678901');
        await page.getByLabel(/^Account holder name/).fill('Maahad Tahfiz E2E');
        await page.getByLabel(/^Bank statement/).setInputFiles(pdf);
        await page.getByRole('button', { name: 'Next' }).click();

        await page.getByLabel(/^Full name/).fill('Ustaz Farid');
        await page.getByLabel(/^IC number/).fill('800101-08-1234');
        await page.getByLabel(/^Position/).fill('Mudir');
        await page.getByLabel(/^Phone/).fill('012-3456789');
        await page.getByLabel(/^Email/).fill('farid@tahfiz-e2e.test');
        await page.getByLabel(/^Authorisation letter/).setInputFiles(pdf);
        await page.getByRole('button', { name: 'Next' }).click();

        await expect(page.getByRole('heading', { name: 'Review & submit' })).toBeVisible();
        await page.getByRole('button', { name: 'Submit for verification' }).click();
        await expect(page.getByText('Waiting for the admin')).toBeVisible();
        await expect(page.getByText('Pending verification')).toBeVisible();
    });

    test('the admin rejects it with a reason', async ({ page }) => {
        await logIn(page, USERS.admin);
        await page.goto('/admin/organizations');
        await page.getByRole('link', { name: 'Maahad Tahfiz E2E' }).click();
        await expect(page.getByText('800101-08-1234')).toBeVisible();

        // The private document opens in a new tab through a short-lived signed link
        // (headless Chromium downloads PDFs instead of showing them, so check the response).
        const signed = page.context().waitForEvent('response', (r) => r.url().includes('/storage/') && r.url().includes('signature='));
        await page.getByRole('button', { name: /Open Registration certificate/ }).click();
        expect((await signed).status()).toBe(200);

        await page.getByRole('button', { name: 'Reject' }).click();
        await page.getByRole('dialog').getByLabel(/Reason/).fill('The certificate scan is not readable.');
        await page.getByRole('dialog').getByRole('button', { name: 'Reject' }).click();
        await expect(page.getByText('Rejected: The certificate scan is not readable.')).toBeVisible();
    });

    test('the fundraiser sees the reason and resubmits', async ({ page }) => {
        await logIn(page, USERS.fundraiser);
        await page.goto('/dashboard/organization');
        await expect(page.getByText('The certificate scan is not readable.')).toBeVisible();
        await page.getByRole('button', { name: 'Fix and resubmit' }).click();
        await expect(page.getByLabel(/^Organisation name/)).toHaveValue('Maahad Tahfiz E2E');
        await page.getByLabel(/^Registration certificate/).setInputFiles(pdf);
        await page.getByRole('button', { name: 'Next' }).click();
        await page.getByRole('button', { name: 'Next' }).click();
        await page.getByRole('button', { name: 'Next' }).click();
        await page.getByRole('button', { name: 'Resubmit for verification' }).click();
        await expect(page.getByText('Waiting for the admin')).toBeVisible();
    });

    test('the admin approves it and the decision is in the audit log', async ({ page }) => {
        await logIn(page, USERS.admin);
        await page.goto('/admin/organizations');
        await page.getByRole('link', { name: 'Maahad Tahfiz E2E' }).click();
        await page.getByRole('button', { name: 'Approve' }).click();
        await page.getByRole('dialog').getByRole('button', { name: 'Approve' }).click();
        await expect(page.getByText('Verified', { exact: true })).toBeVisible();

        await page.goto('/admin/audit-logs');
        // Newest first: this test's approval is the top row (E2eSeeder approves other organisations earlier).
        await expect(page.getByRole('row').nth(1)).toContainText('Organization approved');
        await expect(page.getByRole('cell', { name: 'The certificate scan is not readable.' })).toBeVisible();
        await logOut(page);
    });

    test('the fundraiser is now verified', async ({ page }) => {
        await logIn(page, USERS.fundraiser);
        await page.goto('/dashboard/organization');
        await expect(page.getByRole('heading', { name: 'Maahad Tahfiz E2E' })).toBeVisible();
        await expect(page.getByText(/^Verified on/)).toBeVisible();
    });
});
