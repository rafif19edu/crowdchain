# CrowdChain

**Blockchain-based trusted crowdfunding for JKM- and MAIN-registered welfare organisations.**
Final Year Project, Faculty of Computing & Meta-Technology, Universiti Pendidikan Sultan Idris.

Donations are held by the `CrowdChainEscrow` smart contract on the **Ethereum Sepolia testnet** and
released stage by stage after the admin approves the proof of spending for the previous stage.

| Part | Technology | Folder |
|---|---|---|
| Backend REST API | Laravel 13, PHP 8.3, Sanctum (SPA cookie) | repository root (`app/`, `routes/`, …) |
| Database | PostgreSQL 16 | `database/migrations` |
| Smart contract | Solidity 0.8.24, Hardhat 2, OpenZeppelin 5 | `contracts/` |
| Frontend (Phase 5) | React + TypeScript + shadcn/ui | `resources/frontend/` |
| Documentation | Requirements, design, diagrams | `docs/` |

Start with [`docs/00-decision-log.md`](docs/00-decision-log.md) and [`docs/01-srs.md`](docs/01-srs.md).

---

## Local setup (Windows + Laragon + Docker Desktop)

You need: **Laragon** (PHP 8.3+, Composer), **Docker Desktop**, **Node.js 20+**, **Git**.

**Enable the PHP `gmp` extension** (needed to verify MetaMask wallet signatures):
Laragon menu → **PHP** → **Extensions** → click **gmp** (a tick appears) → restart Laragon.
Check it with `php -m` — `gmp` must be in the list.

Open a terminal in the project folder (Laragon → Terminal) and run these one at a time.

1. Install PHP dependencies:

```bash
composer install
```

2. Create your local environment file:

```bash
copy .env.example .env
```

3. Open `.env` and set a password for the local database, for example `DB_PASSWORD=crowdchain_local`.
   **If Laragon's own PostgreSQL is running, it already uses port 5432**, so also set `DB_PORT=5433`
   (Docker and Laravel both read this value). Then generate the app key:

```bash
php artisan key:generate
```

4. Start PostgreSQL in Docker (this also creates the `crowdchain_test` database):

```bash
docker compose up -d
```

5. Create the tables:

```bash
php artisan migrate
```

6. Create the admin account. First set `ADMIN_EMAIL` and `ADMIN_PASSWORD` (at least 12 characters) in `.env`, then:

```bash
php artisan db:seed
```

With `APP_ENV=local` this also creates three donors, `donor01@`, `donor02@` and
`donor03@crowdchain.test`, with the password in `database/seeders/DevSeeder.php`.

7. Start the API:

```bash
php artisan serve
```

8. Check it works: open http://127.0.0.1:8000/api/v1/health — you should see `"status": "ok"`.

### Frontend (React)

Install the Node packages once (in the project folder, not `contracts/`):

```bash
npm install
```

While developing, keep **two terminals** open: `php artisan serve` (step 7) and the Vite dev server:

```bash
npm run dev
```

Then open **http://localhost:8000** (not the Vite port). Laravel serves the page and Vite hot-reloads your
changes. Add `localhost:8000` to `SANCTUM_STATEFUL_DOMAINS` if you changed it.

To build the production files into `public/build` instead (no `npm run dev` needed afterwards):

```bash
npm run build
```

### Emails during development

`MAIL_MAILER=log` writes every email (verification links, password resets) to
`storage/logs/laravel.log`. Open that file and copy the link.

### Daily jobs

`php artisan registrations:check-expiry` expires organisations whose certificate has expired and
sends 30-day reminders. Run `php artisan schedule:work` to run it on schedule locally.

### Local blockchain (Hardhat node)

Development uses a local Hardhat node instead of Sepolia (Q71). In a separate terminal:

```bash
cd contracts
```

```bash
npx hardhat node
```

It prints 20 test accounts with 10,000 test ETH each. In another terminal, deploy the contract:

```bash
cd contracts
```

```bash
npm run deploy:local
```

Copy the printed `CONTRACT_ADDRESS` and `CONTRACT_DEPLOY_BLOCK` into `.env`, together with
`CHAIN_ID=31337` and `CHAIN_RPC_URL=http://127.0.0.1:8545`. Add Hardhat account #0 as
`ADMIN_WALLET_ADDRESS` (it owns the contract). Restarting the node wipes the chain, so redeploy
and run `php artisan migrate:fresh --seed` afterwards.

`RATE_FIXED_MYR_PER_ETH=10800` keeps the ETH/RM rate fixed during development (Q72).

`php artisan chain:sync` reads contract events the app has not seen yet.

### Demo campaigns

With the local node running, the contract deployed and the database seeded, fill the app with
three verified NGOs, three donors and twenty campaigns:

```bash
php artisan demo:campaigns
```

It goes through the real services and creates the live campaigns on the local chain, so donating
and releasing work as normal. The campaign content is in Malay. You get four completed campaigns
dated a few months back (donations, released milestones, recorded proofs and progress updates),
twelve active campaigns at different stages of funding (one with its first milestone released
early), one funded with stage 1 released and its proof waiting for the admin, one waiting for
admin review, one rejected and one draft. The fundraisers log in as `kasih@`, `harapan@` and `sejahtera@crowdchain.test`, the donors
as `izzah@`, `daniel@` and `kavitha@crowdchain.test`, all with the `DevSeeder` password. The donors' wallets are test
accounts #2 to #4, so you can import those keys into MetaMask to donate as them. If anything
fails, nothing is saved. To start again, restart the node with an empty chain, redeploy and run
`php artisan migrate:fresh --seed`.
The content lives in `database/seeders/Demo/DemoCampaignData.php`, and the photo credits in
`database/seeders/assets/demo-campaigns/CREDITS.md`.

### Demo donor Overview

After `demo:campaigns` or `seed:campaigns`, log in as `donor01@crowdchain.test` and link MetaMask
(Hardhat account #1), then fill that donor's Overview page:

```bash
php artisan demo:donor
```

It attaches the earlier gifts the seeders sent from that wallet, sends three new donations from it on
the local chain and adds the notices the donor would have had for released stages and completed
campaigns. Pass another donor's email or `--campaigns=5` to change who and how many.

### Seed campaigns (12 organisations, 35 campaigns)

A larger data set with its own photos, quotations, invoices, transfer slips and exchange
statements. The files include photos of real people, so they are **not in this repository**. Unzip
`kempen-seed-35.zip` into `storage/app/` (Git ignores it), so that
`storage/app/kempen-seed-35/data/kempen.json` exists.

Start with an empty chain and a fresh database, as above (`migrate:fresh` deletes all local data).
Then check the files and the setup, and seed:

```bash
php artisan seed:campaigns --check
```

```bash
php artisan seed:campaigns
```

You get 19 active, 5 funded, 7 completed, 3 pending review and 1 draft campaign. Four proofs wait
for the admin. The fundraisers log in as `org01@` to `org12@crowdchain.test` with the `DevSeeder`
password. The dates in the database follow the ones printed on the documents (September to December
2026), so the admin reports show several months; the chain and the audit log keep the real times. For
a database seeded before this was added, run `php artisan seed:campaigns --dates`. If anything fails, nothing is saved. Use `--path=` when the folder is somewhere else.
With `npm run dev` the login page has quick log in buttons for the admin
(email only), `donor01@` and `org01@`.
Run either this or `demo:campaigns`, not both: they use the same test wallets.

After changing the contract, copy its ABI to the frontend:

```bash
npm run abi:sync
```

## Running the tests

Backend (Pest):

```bash
vendor/bin/pest
```

Frontend (Vitest + React Testing Library):

```bash
npm test
```

Browser tests (Playwright, real Laravel + its own test database `crowdchain_e2e`). One-time setup:

1. Create the test database. New Docker volumes create it automatically; on an existing volume run:

```bash
docker compose exec postgres createdb -U crowdchain crowdchain_e2e
```

2. Create `.env.e2e` from the example and set `DB_PORT` and `DB_PASSWORD` to the same values as `.env`:

```bash
copy .env.e2e.example .env.e2e
```

```bash
php artisan key:generate --env=e2e
```

3. Install the contract tools (Playwright starts its own Hardhat node on port 8546 and deploys the contract there):

```bash
npm ci --prefix contracts
```

4. Download the test browser:

```bash
npx playwright install chromium
```

Then run the tests. Playwright starts a fresh Hardhat node (port 8546) and Laravel (port 8001), wipes and
reseeds `crowdchain_e2e`, deploys the contract, creates the test campaign on-chain and builds the frontend:

```bash
npx playwright test
```

`npx playwright show-report` opens the results. Flows that open a real MetaMask window are checked by hand
with [`docs/22-uat-checklist.md`](docs/22-uat-checklist.md).

Frontend type check (TypeScript strict):

```bash
npm run typecheck
```

Code style (Laravel Pint):

```bash
vendor/bin/pint --test
```

Smart contract (Hardhat):

```bash
cd contracts
```

```bash
npm install
```

```bash
npm test
```

## Smart contract

See [`docs/12-smart-contract-design.md`](docs/12-smart-contract-design.md) for the rules.

- `contracts/contracts/CrowdChainEscrow.sol` — the escrow contract.
- `contracts/test/CrowdChainEscrow.test.ts` — the test suite.
- The compiler is the `solc` npm package, so compiling works offline.

Deploying to Sepolia (later, in Phase 7) needs `contracts/.env` with your own RPC URL and a **test-only**
wallet private key. Copy `contracts/.env.example`; never commit `.env`.

## Security notes

- Secrets live only in `.env` files (git-ignored) or Heroku Config Vars. `.env.example` files contain placeholders only.
- The server never holds a wallet private key: on-chain admin actions are signed in MetaMask.
- Testnet only: no real money is involved.
