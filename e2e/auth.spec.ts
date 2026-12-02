import { expect, test } from '@playwright/test';
import { logIn, logOut, PASSWORD, USERS } from './support';

test.describe('Authentication (S05, FR-UM-01 to FR-UM-04)', () => {
    test('a new donor registers, is logged in and asked to verify the email', async ({ page }) => {
        await page.goto('/register');
        await page.getByRole('radio', { name: /Donate/ }).click();
        await page.getByLabel('Full name').fill('Nadia New');
        await page.getByLabel('Email').fill('nadia@e2e.test');
        await page.getByLabel('Password', { exact: true }).fill('password123');
        await page.getByLabel('Confirm password').fill('password123');
        await page.getByLabel(/I agree that CrowdChain stores/).click();
        await page.getByRole('button', { name: 'Create account' }).click();

        await expect(page).toHaveURL(/\/verify-email$/);
        await expect(page.getByText('nadia@e2e.test')).toBeVisible();

        await page.getByRole('button', { name: 'Send the link again' }).click();
        await expect(page.getByText('Verification link sent.')).toBeVisible();
    });

    test('the same email cannot register twice', async ({ page }) => {
        await page.goto('/register');
        await page.getByRole('radio', { name: /Donate/ }).click();
        await page.getByLabel('Full name').fill('Copy');
        await page.getByLabel('Email').fill(USERS.donor);
        await page.getByLabel('Password', { exact: true }).fill('password123');
        await page.getByLabel('Confirm password').fill('password123');
        await page.getByLabel(/I agree that CrowdChain stores/).click();
        await page.getByRole('button', { name: 'Create account' }).click();
        await expect(page.getByText('The email has already been taken.')).toBeVisible();
    });

    test('a wrong password is refused with a clear message', async ({ page }) => {
        await page.goto('/login');
        await page.getByLabel('Email').fill(USERS.donor);
        await page.getByLabel('Password').fill('not-the-password');
        await page.getByRole('button', { name: 'Log in' }).click();
        await expect(page.getByText('These credentials do not match our records.')).toBeVisible();
    });

    test('a guest is sent to log in and then back to the page they wanted', async ({ page }) => {
        await page.goto('/dashboard/profile');
        await expect(page).toHaveURL(/\/login\?redirect=%2Fdashboard%2Fprofile/);
        await page.getByLabel('Email').fill(USERS.donor);
        await page.getByLabel('Password').fill(PASSWORD);
        await page.getByRole('button', { name: 'Log in' }).click();
        await expect(page).toHaveURL(/\/dashboard\/profile$/);
        await expect(page.getByRole('heading', { name: 'Profile & wallet' })).toBeVisible();
    });

    test('log out ends the session', async ({ page }) => {
        await logIn(page, USERS.donor);
        await expect(page.getByRole('heading', { name: 'Hello, Dina' })).toBeVisible();
        await logOut(page);
        const status = await page.evaluate(async () => (await fetch('/api/v1/auth/me', { headers: { Accept: 'application/json' } })).status);
        expect(status).toBe(401);
    });

    test('forgot password answers the same for any email', async ({ page }) => {
        await page.goto('/forgot-password');
        await page.getByLabel('Email').fill('nobody@e2e.test');
        await page.getByRole('button', { name: 'Send reset link' }).click();
        await expect(page.getByText('If that email is registered, a reset link is on its way.')).toBeVisible();
    });

    test('a donor cannot open admin pages', async ({ page }) => {
        await logIn(page, USERS.donor);
        await page.goto('/admin/users');
        await expect(page).toHaveURL(/\/dashboard$/);
    });
});

test.describe('Profile (FR-UM-05)', () => {
    test('updates the name and refuses a wrong current password', async ({ page }) => {
        await logIn(page, USERS.donor);
        await page.goto('/dashboard/profile');
        await page.getByLabel('Full name').fill('Dina Donor Updated');
        await page.getByRole('button', { name: 'Save changes' }).click();
        await expect(page.getByText('Profile updated.')).toBeVisible();
        await expect(page.getByText('Dina Donor Updated').first()).toBeVisible();

        await page.getByLabel('Current password').fill('wrong-password-1');
        await page.getByLabel('New password', { exact: true }).fill('newpass123');
        await page.getByLabel('Confirm new password').fill('newpass123');
        await page.getByRole('button', { name: 'Change password' }).click();
        await expect(page.getByText(/password is incorrect/i)).toBeVisible();
    });

    test('the wallet card explains MetaMask is needed (no extension in the test browser)', async ({ page }) => {
        await logIn(page, USERS.donor);
        await page.goto('/dashboard/profile');
        await expect(page.getByRole('link', { name: 'Get MetaMask' })).toBeVisible();
        await expect(page.getByRole('button', { name: 'Sign to link' })).toBeDisabled();
    });
});
