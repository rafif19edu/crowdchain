# Code Structure — CrowdChain

This is the planned folder layout for Phases 4–5. Folders are created as each
stage needs them, not all at once.

## 1. Repository root (= Laravel project, D-50)

```
crowdchain/
├── app/                      Laravel application code (see §2)
├── bootstrap/
├── config/
│   └── crowdchain.php        limits, chain config, rate cache TTL (reads env)
├── database/
│   ├── migrations/
│   ├── factories/
│   └── seeders/              AdminSeeder, DemoDataSeeder (local only)
├── public/                   web root; React build output in public/build
├── resources/
│   ├── frontend/             React SPA (see §3)
│   └── views/app.blade.php   single HTML shell that loads the Vite bundle
├── routes/
│   ├── api.php               /api/v1/*
│   ├── web.php               catch-all → app.blade.php (SPA routing)
│   └── console.php           scheduled command definitions
├── tests/
│   ├── Feature/              Pest: one file per API area
│   └── Unit/                 Pest: services, TrustScoreCalculator, ABI decoding
├── contracts/                Hardhat project (see §4); excluded from Heroku via .slugignore
├── docs/                     requirements, design, diagrams
├── .env.example              placeholders only
├── .slugignore               contracts/ docs/ tests/
├── Procfile                  web: heroku-php-apache2 public/
├── composer.json
├── package.json              Vite + React + test scripts
├── vite.config.ts            Laravel + React + Tailwind plugins, @ → resources/frontend
├── vitest.config.ts          jsdom, MSW setup
└── tsconfig.json
```

## 2. Backend (`app/`)

```
app/
├── Enums/                    Role, UserStatus, OrganizationStatus, CampaignType,
│                             CampaignStatus, StageStatus, ProofStatus, DocumentType, ...
├── Http/
│   ├── Controllers/Api/V1/
│   │   ├── Auth/             RegisterController, LoginController, ...
│   │   ├── WalletController.php
│   │   ├── OrganizationController.php
│   │   ├── CampaignController.php          (public)
│   │   ├── My/CampaignController.php       (fundraiser)
│   │   ├── My/ProofController.php, My/UpdateController.php
│   │   ├── DonationController.php, RefundController.php
│   │   ├── Admin/…Controller.php
│   │   └── NotificationController.php
│   ├── Middleware/           EnsureRole, EnsureNotSuspended
│   ├── Requests/             one FormRequest per write endpoint
│   └── Resources/            UserResource, CampaignResource, ... (JSON shape)
├── Models/                   User, Organization, Document, Campaign, CampaignStage,
│                             WeeklyItem, Donation, RefundClaim, Proof, ProgressUpdate,
│                             ExtensionRequest, CampaignEdit, AuditLog, ChainEvent, ...
├── Policies/                 OrganizationPolicy, CampaignPolicy, ProofPolicy, DocumentPolicy, ...
├── Services/
│   ├── Auth/WalletLinkService.php
│   ├── Organization/OrganizationService.php
│   ├── Campaign/CampaignService.php        create, submit, approve-params, confirm-create, cancel
│   ├── Campaign/StageService.php           release request, confirm release/unfunded
│   ├── Campaign/ProofService.php
│   ├── Donation/DonationService.php
│   ├── Trust/TrustScoreCalculator.php      pure function: inputs → score + breakdown
│   ├── Chain/ChainReader.php               JSON-RPC calls (receipt, logs, call)
│   ├── Chain/EventDecoder.php              ABI-decode CrowdChainEscrow events
│   ├── Chain/TransactionVerifier.php       the checks in auth-flows §4
│   ├── Chain/EventApplier.php              applies a decoded event to the DB (shared by fast path and sync)
│   ├── Rates/EthMyrRateService.php         CoinGecko + cache + fallback
│   ├── Files/DocumentStorage.php           R2 upload, SHA-256, signed URLs
│   └── Audit/AuditLogger.php
├── Console/Commands/         ChainSync, TrustRecalculate, RegistrationsCheckExpiry,
│                             ProofsCheckOverdue, WeeklyQueueDue
├── Notifications/            OrganizationReviewed, CampaignReviewed, StageReleased,
│                             RefundAvailable, ProofOverdue, RegistrationExpiring
└── Support/Wei.php           bcmath helpers for wei ↔ ETH ↔ RM (no floats)
```

**Why `EventApplier` is shared:** the fast path (confirm endpoints) and the
safety net (`chain:sync`) must apply an event in exactly the same way. With
one class, a bug can only exist in one place, and the idempotency rule
(`chain_events` unique key) is enforced in one place too.

## 3. Frontend (`resources/frontend/`)

Feature-based folders. Each feature owns its pages, components, API hooks and
zod schemas, so the code for one module stays together.

```
resources/frontend/
├── main.tsx                  providers: QueryClient, Router, Toaster
├── app/
│   ├── router.tsx            route table + guards
│   ├── layouts/              PublicLayout, DashboardLayout (sidebar by role)
│   └── guards/               RequireAuth, RequireRole, RequireVerifiedEmail
├── components/
│   ├── ui/                   shadcn/ui generated components (button, card, dialog, form, table, ...)
│   └── common/               PageHeader, EmptyState, ErrorState, LoadingSkeleton,
│                             MoneyDisplay (RM ≈ + ETH), TxLink (Etherscan), StatusBadge,
│                             TrustScoreBadge, FileUpload, DataTable
├── features/
│   ├── auth/                 LoginPage, RegisterPage, ForgotPassword, ResetPassword, useAuth
│   ├── wallet/               ConnectWalletButton, useLinkWallet, MetaMaskGuide
│   ├── organization/         OrganizationForm (3 steps), OrganizationStatusCard
│   ├── campaigns/            CampaignListPage, CampaignDetailPage, filters, Timeline, StageList
│   ├── my-campaigns/         CampaignWizard (project/weekly), StageEditor, ItemListEditor,
│   │                         ProofForm, UpdateForm, MyCampaignDetail
│   ├── donations/            DonateDialog, MyDonationsPage, ClaimRefundButton
│   ├── admin/                PendingActionsPage, ReviewOrganization, ReviewCampaign,
│   │                         ReleaseStageDialog, ReviewProof, UsersPage, AuditLogPage, Dashboard
│   └── notifications/        NotificationBell, NotificationsPage
├── lib/
│   ├── api/                  axios instance (withCredentials, XSRF), error mapper (422 → form)
│   ├── web3/                 provider.ts (Ethers BrowserProvider), escrow.ts (typed contract
│   │                         calls), errors.ts (revert → plain English), network.ts (Sepolia)
│   ├── money.ts              wei ↔ ETH ↔ RM with bigint, no floats
│   └── utils.ts              cn() for Tailwind classes, date formatting
├── types/                    API resource types (one file per resource)
└── styles/globals.css        Tailwind v4 + shadcn theme tokens (purple brand)
```

**Implemented in F0** (Phase 5): `main.tsx`, `app/{router.tsx, navigation.ts, guards/, layouts/, pages/}`,
`components/ui/{button, card, badge, skeleton, separator, sheet, sonner}`,
`components/common/{PageHeader, EmptyState, ErrorState, LoadingSkeleton, MoneyDisplay, StatusBadge, TxLink, TrustScoreBadge}`,
`features/{auth, meta}/hooks.ts`, `lib/{api/client.ts, api/errors.ts, money.ts, utils.ts, query-client.ts, query-keys.ts}`,
`types/{api, user, meta}.ts`, `styles/globals.css`, and `test/` (Vitest setup, MSW server, render helpers).
Tests sit next to the code they test (`*.test.ts(x)`).

The shadcn/ui files were written from the official new-york v4 sources because the registry was not
reachable from the build container; `components.json` is configured, so `npx shadcn add <name>`
works on a normal network. Routes whose screens belong to a later stage show `PlannedPage`, a
placeholder with no data, until that stage replaces it (all replaced by F4b, D-117).

**Implemented in F1:** `features/{auth, wallet, profile, dashboard, organization, admin}`,
`lib/web3/{provider, network, errors, useWallet}.ts`, `lib/forms.ts` (422 → form fields),
`components/ui/{input, textarea, native-select, label, checkbox, radio-group, dialog, table, alert}`,
`components/common/{Field, Stepper, FileUpload, Pagination, DataTable, ActionDialogs}`.
Real pages load lazily through the route table (`lazy`), so each page's code downloads on first use.
Browser tests live in `e2e/` (Playwright, see README); the MetaMask UAT checklist is `docs/22-uat-checklist.md`.

**Implemented in F2a:** `features/campaigns` (HomePage, CampaignListPage, CampaignDetailPage,
OrganizationProfilePage, CampaignCard, CampaignImage, FundingProgress, StageList, Timeline, DonationFeed),
`features/donations` (DonatePanel, useDonate, MyDonationsPage), `lib/web3/escrow.ts` (donate,
contract errors in plain English) and the ABI in `lib/web3/abi/` (`npm run abi:sync`).
`e2e/donate.spec.ts` makes a real donation on a Hardhat node that Playwright starts on port 8546.

**Implemented in F2b:** `features/my-campaigns` (MyCampaignsPage, NewCampaignPage, ManageCampaignPage,
CampaignWizard, PlanFields, CampaignFiles, schema with sen arithmetic), `features/admin`
(CampaignsPage, CampaignReviewPage, CreateOnChain, AdminWalletGate), `lib/web3/useAdminWallet.ts`,
and a shared wallet store in `useWallet`. `e2e/campaign.spec.ts` creates, rejects, resubmits and
approves a campaign with a real `createCampaign()` on the e2e Hardhat node.

**Implemented in F3:** `features/progress` (ProofForm, FundraiserProgress with per-stage proof status and
the update form, ProofCard, VerifyProof, PublicProgress tabs), `features/admin` (ProofsPage,
ProofReviewPage, RecordProofOnChain), `lib/proofHash.ts` (WebCrypto, same formula as
`Proof::combinedHash`). `e2e/progress.spec.ts` records a proof with a real `recordProof()` and verifies it
in the browser.

**Implemented in F4a:** `features/admin` (ChainActionDialog — one flow for releaseStage, markUnfunded,
finalize and extendDeadline; CampaignOperations; PendingActionsPage; DashboardPage; sidebar count),
`features/progress` (Request release, Request a 30-day extension), `lib/web3/escrow.ts` `sendEscrowCall`.
`e2e/progress.spec.ts` continues to a real `releaseStage()` (the NGO's wallet balance is checked) and
`e2e/extension.spec.ts` approves an extension with a real `extendDeadline()`.

**Implemented in F4b:** `features/admin` (CancelCampaign with typed confirmation, restore, EmergencyStop on
the dashboard), `features/donations/Refunds.tsx` (exact `refundableOf`, `claimRefund()`),
`features/notifications` (bell, page, plain-English texts per type, 60-second polling),
`components/ui/popover.tsx`. `e2e/refund.spec.ts` cancels on-chain, claims a real refund (balance checked)
and pauses/unpauses the contract. **Every route below is now a real screen** (D-117).

### 3.1 Frontend route map

| Path | Page | Access |
|---|---|---|
| `/` | Home: featured campaigns + how it works | Public |
| `/campaigns` | Browse & search | Public |
| `/campaigns/:id/:slug?` | Campaign detail (donate, timeline, proofs) | Public (donate: Donor) |
| `/organizations/:id` | Organisation public profile | Public |
| `/login`, `/register`, `/forgot-password`, `/reset-password` | Auth | Guest only |
| `/verify-email` | Verification notice | Logged in |
| `/guide/metamask` | MetaMask setup guide | Public |
| `/dashboard` | Role-based home | Logged in |
| `/dashboard/profile` | Profile, password, wallet | Logged in |
| `/dashboard/donations` | My donations + refunds | Donor |
| `/dashboard/organization` | Verification form / status / renewal | Fundraiser |
| `/dashboard/campaigns` | My campaigns | Fundraiser |
| `/dashboard/campaigns/new` | Create wizard | Fundraiser (verified) |
| `/dashboard/campaigns/:id` | Manage: edit, extension, releases, proofs, updates | Fundraiser (own) |
| `/admin` | Dashboard stat cards | Admin |
| `/admin/pending` | Pending Actions queue | Admin |
| `/admin/organizations`, `/admin/organizations/:id` | Review | Admin |
| `/admin/campaigns`, `/admin/campaigns/:id` | Review, release, cancel | Admin |
| `/admin/proofs/:id` | Review proof | Admin |
| `/admin/users`, `/admin/audit-logs` | Management | Admin |
| `/notifications` | All notifications | Logged in |

### 3.2 Where business logic lives in the frontend
- **Components** only render data and call hooks. They contain no rules.
- **Hooks** (`useCampaign`, `useDonate`, …) combine TanStack Query with `lib/api` or `lib/web3`.
- **Rules** that the UI must know (for example, whether to show "Request release") come from the API as flags (e.g. `can.request_release`), computed by the backend Policies. This keeps the rules in one place.

## 4. Contracts (`contracts/`)

```
contracts/
├── contracts/CrowdChainEscrow.sol
├── contracts/test/ReentrancyAttacker.sol      used only by tests
├── test/CrowdChainEscrow.test.ts              Mocha/Chai + hardhat-network-helpers (time travel)
├── scripts/deploy.ts                          prints the address + deploy block
├── hardhat.config.ts                          networks: hardhat (local), sepolia (from .env)
├── .env.example                               SEPOLIA_RPC_URL=, DEPLOYER_PRIVATE_KEY=, ETHERSCAN_API_KEY=
└── package.json
```

After deployment, the ABI (`artifacts/.../CrowdChainEscrow.json`) is copied to:
- `resources/frontend/lib/web3/abi/CrowdChainEscrow.json` (SPA)
- `app/Services/Chain/abi/CrowdChainEscrow.json` (event decoding)

An npm script (`npm run abi:sync`) does the copy, so the two copies cannot drift apart.
