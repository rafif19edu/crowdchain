import { expect, test } from '@playwright/test';
import { logIn, PASSWORD, USERS } from './support';

test.describe.configure({ mode: 'serial' });

test.describe('User management (FR-UM-15, FR-UM-16)', () => {
    test('the admin suspends a user with a reason', async ({ page }) => {
        await logIn(page, USERS.admin);
        await page.goto('/admin/users');
        await page.getByLabel('Search by name or email').fill('suspend-me');
        await expect(page.getByText(USERS.suspendMe)).toBeVisible();
        await expect(page.getByRole('row')).toHaveCount(2);
        await page.getByRole('button', { name: 'Suspend Sam Suspend' }).click();
        await page.getByRole('dialog').getByLabel(/Reason/).fill('Reported for fake donation claims.');
        await page.getByRole('dialog').getByRole('button', { name: 'Suspend' }).click();
        await expect(page.getByText('Reported for fake donation claims.')).toBeVisible();
        await expect(page.getByRole('button', { name: 'Reactivate Sam Suspend' })).toBeVisible();
    });

    test('the suspended user cannot log in', async ({ page }) => {
        await page.goto('/login');
        await page.getByLabel('Email').fill(USERS.suspendMe);
        await page.getByLabel('Password').fill(PASSWORD);
        await page.getByRole('button', { name: 'Log in' }).click();
        await expect(page.getByText('Your account is suspended. Contact the CrowdChain admin.')).toBeVisible();
        await expect(page).toHaveURL(/\/login$/);
    });

    test('the admin reactivates the user', async ({ page }) => {
        await logIn(page, USERS.admin);
        await page.goto('/admin/users?status=suspended');
        await page.getByRole('button', { name: 'Reactivate Sam Suspend' }).click();
        await page.getByRole('dialog').getByRole('button', { name: 'Reactivate' }).click();
        await expect(page.getByText('No users match these filters')).toBeVisible();
        await page.goto('/admin/audit-logs?action=user.suspended');
        await expect(page.getByRole('cell', { name: 'Reported for fake donation claims.' })).toBeVisible();
    });
});
