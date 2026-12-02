import { execSync } from 'node:child_process';
import { existsSync } from 'node:fs';

/**
 * Before every run: a clean crowdchain_e2e database with the E2eSeeder accounts,
 * and built front-end files (unless `npm run dev` is running, i.e. public/hot exists).
 */
export default function globalSetup() {
    if (!existsSync('.env.e2e')) {
        throw new Error('Missing .env.e2e. Copy .env.e2e.example to .env.e2e and follow the steps in README (Browser tests).');
    }

    const env = { ...process.env, APP_ENV: 'e2e' };
    execSync('php artisan migrate:fresh --force --seed --seeder="Database\\Seeders\\E2eSeeder"', { stdio: 'inherit', env });

    if (!existsSync('public/hot')) {
        execSync('npm run build', { stdio: 'inherit' });
    }
}
