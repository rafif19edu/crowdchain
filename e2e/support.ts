import { expect, type Page } from '@playwright/test';

/** Same value as Database\Seeders\E2eSeeder::PASSWORD (test database only). */
export const PASSWORD = 'E2e-Test-Password-1';

export const USERS = {
    admin: 'admin@e2e.test',
    donor: 'donor@e2e.test',
    fundraiser: 'fundraiser@e2e.test',
    suspendMe: 'suspend-me@e2e.test',
} as const;

/** Log in through the real form. */
export async function logIn(page: Page, email: string, password = PASSWORD) {
    await page.goto('/login');
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Password').fill(password);
    await page.getByRole('button', { name: 'Log in' }).click();
    await expect(page).not.toHaveURL(/\/login/);
}

export async function logOut(page: Page) {
    await page.getByRole('button', { name: 'Log out' }).first().click();
    await expect(page).toHaveURL(/\/$/);
}
