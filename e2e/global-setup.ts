import { execSync } from 'node:child_process';
import { existsSync } from 'node:fs';

/**
 * Before every run (the web servers, including the e2e Hardhat node, are already up):
 * 1. a clean crowdchain_e2e database with the E2eSeeder accounts and campaign,
 * 2. the escrow contract deployed and that campaign created on the e2e node,
 * 3. chain:sync, so the database sees CampaignCreated and the campaign is active,
 * 4. built front-end files (unless `npm run dev` is running, i.e. public/hot exists).
 */
export default function globalSetup() {
    if (!existsSync('.env.e2e')) {
        throw new Error('Missing .env.e2e. Copy .env.e2e.example to .env.e2e and follow the steps in README (Browser tests).');
    }

    const env = { ...process.env, APP_ENV: 'e2e' };
    execSync('php artisan migrate:fresh --force --seed --seeder="Database\\Seeders\\E2eSeeder"', { stdio: 'inherit', env });
    execSync('npx hardhat run scripts/e2e-setup.ts --network e2e', { stdio: 'inherit', cwd: 'contracts' });
    execSync('php artisan chain:sync', { stdio: 'inherit', env });

    if (!existsSync('public/hot')) {
        execSync('npm run build', { stdio: 'inherit' });
    }
}
