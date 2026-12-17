import { defineConfig, devices } from '@playwright/test';

/**
 * Browser tests against the real Laravel app and a seeded test database (Q94).
 * Laravel runs on port 8001 with APP_ENV=e2e, so it reads .env.e2e and the
 * crowdchain_e2e database. MetaMask flows are not automated (D-52, D-78);
 * they are covered by the manual UAT checklist in docs/22-uat-checklist.md.
 */
const PORT = 8001;

export default defineConfig({
    testDir: './e2e',
    globalSetup: './e2e/global-setup.ts',
    fullyParallel: false,
    workers: 1,
    retries: 0,
    // php artisan serve answers one request at a time (no workers on Windows), so a
    // logged-in page that fires several API calls can need more than the default 5 s.
    expect: { timeout: 15_000 },
    forbidOnly: !!process.env.CI,
    reporter: [['list'], ['html', { open: 'never' }]],
    use: {
        baseURL: `http://localhost:${PORT}`,
        trace: 'retain-on-failure',
        screenshot: 'only-on-failure',
    },
    projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
    webServer: [
        {
            // A fresh blockchain on every run, on its own port so a dev node on 8545 is untouched.
            command: 'npx hardhat node --port 8546',
            cwd: 'contracts',
            port: 8546,
            reuseExistingServer: false,
            timeout: 120_000,
        },
        {
            command: `php artisan serve --port=${PORT}`,
            url: `http://localhost:${PORT}/api/v1/health`,
            env: { APP_ENV: 'e2e' },
            reuseExistingServer: !process.env.CI,
            timeout: 60_000,
        },
    ],
});
