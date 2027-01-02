# CrowdChain — Decision Log

This log records every design decision agreed during requirements elicitation
(Phase 1), with the reason for each. Use it to answer "why did you choose X?"
during evaluation and viva.

- **Project:** CrowdChain — Blockchain-Based Trusted Crowdfunding Platform
- **Presenter:** Muhammad Rafif bin Mohd Fadzli
- **Supervisor:** Puan Rohaizah binti Abdul Wahid
- **Status:** Agreed by student (shared understanding confirmed)

> ⚠️ **Deviations from the proposal slides** (inform supervisor before Phase 2):
> 1. Database: MySQL → **PostgreSQL**
> 2. Hosting: Render/Vercel → **Heroku**
> 3. Scope narrowed to **organisations registered with JKM or a state Islamic Religious Council (MAIN)**
> 4. New campaign type: **Weekly Operational**

---

## 1. Money model and blockchain

| ID | Decision | Reason |
|---|---|---|
| D-01 | Donations are **Sepolia testnet ETH** sent through MetaMask into a smart-contract **escrow**. Laravel keeps a mirror of on-chain records for search and display. | Makes the "smart contract escrow + milestone release" claim in the comparative table real, because the contract enforces it. |
| D-02 | The system runs on **Sepolia testnet only**, never mainnet. | Testnet ETH has no value, so there is no financial or legal risk and no audit cost. The code is identical; only the chain ID and RPC URL differ. |
| D-03 | **On-chain:** campaign ID, fundraiser wallet, goal, deadline, milestones/weeks, donations, releases, refunds, status, SHA-256 hashes of approved documents and proofs. **Off-chain:** profiles, files, text, images, Trust Score, admin remarks. | Blockchain storage is costly and public. Personal data (IC, bank statements) must never go on-chain (PDPA). Hashes make off-chain files tamper-evident. |
| D-04 | One contract, **`CrowdChainEscrow`**, holds all campaigns in a mapping (no factory). | Cheaper, simpler to test, and only one address to configure. |
| D-05 | The contract uses OpenZeppelin **`Ownable`, `ReentrancyGuard` and `Pausable`**, and is **not upgradeable**. | Audited building blocks. Upgradeable proxies add complexity that an FYP does not need. |
| D-06 | **Admin signs** on-chain admin actions (create, release, extend, cancel) with **MetaMask in the browser**. Laravel independently verifies every `txHash` via RPC before updating the database. | No private key is stored on the server. The backend never trusts the frontend blindly. |
| D-07 | Users log in with email and password. A wallet is **linked by signing a nonce message** (no gas). One account = one wallet, and one wallet = one account. A wallet is required before donating or submitting a campaign. | Proves wallet ownership and ties donations and refunds to accounts. |
| D-08 | **Gas:** the donor pays for donate and claim refund. The admin pays for create, release, extend and cancel (faucet ETH). The fundraiser makes no on-chain transactions. **Platform fee 0%.** | Simple and fair for an academic project. |
| D-09 | Refunds use the **pull pattern**: the donor clicks "Claim Refund". | Avoids gas-limit failures and reentrancy risk from looping payouts. |
| D-10 | **Off-ramp** (ETH → verified NGO bank account → supplier) happens **outside the system**. It is described in the report, not built. | Suppliers are paid in RM. Sepolia ETH cannot be sold, so this step cannot be demonstrated. |
| D-11 | ETH price **volatility** is accepted as a **limitation**. A stablecoin is listed as future work. | Has no impact on a testnet demo. Naming it shows awareness of a real-world issue. |

## 2. Roles and registration

| ID | Decision | Reason |
|---|---|---|
| D-12 | Roles: **Admin, Fundraiser, Donor**. The role is chosen at registration and is fixed. The admin is created by a seeder only, and there is **exactly one admin**. | Matches the slides and keeps RBAC and the use-case diagram clear. One admin wallet = contract owner. |
| D-13 | A **Fundraiser must be an organisation** registered with **JKM** (care centre, Care Centres Act 1993) or a **state MAIN** (tahfiz). It is managed by one **Person In Charge (PIC)**. Individuals cannot fundraise. | Supervisor's direction. Official registration makes admin verification reliable. |
| D-14 | Registration captures organisation, bank and PIC details, plus supporting documents (full list in FR-UM-06). | Gives the admin enough evidence to verify. The bank account holder name must match the organisation name. |
| D-15 | Institution categories: Children's Home, Elderly Care, OKU, Tahfiz, Other Care Centre. | Donor filtering and profile display. |
| D-16 | **Registration expiry:** a reminder 30 days before expiry. After expiry the status becomes "Registration Expired": no new campaigns, and active campaigns become "Under Review". Every JKM and MAIN certificate has an expiry date, so the expiry date is mandatory at registration. | Keeps only currently valid organisations active. Supervisor confirmed that all certificates have an expiry date. |
| D-17 | Admin user management: suspend/unsuspend and reject verification with a reason. There is **no hard delete**. A suspended fundraiser's active campaigns become "Under Review". | Records are needed for audit. |

## 3. Campaigns

| ID | Decision | Reason |
|---|---|---|
| D-18 | **Two campaign types:** **Project Campaign** (1–5 milestones) and **Weekly Operational** (4–12 weeks × a fixed weekly amount). | Weekly Operational solves recurring daily needs (for example, tahfiz food supplies) by reusing the milestone engine. |
| D-19 | Every campaign is reviewed: `draft → pending_review → approved / rejected`. A rejected campaign can be edited and resubmitted with no limit. | Second verification layer. |
| D-20 | Project milestones: 1–5 milestones, sum = goal, each with an expected date, released strictly in order. | Predictable and testable. |
| D-21 | Weekly Operational includes an **item list with estimated prices** whose total = the weekly amount. | Donors see exactly what they fund, and the admin compares receipts against it. |
| D-22 | **Limits:** Project goal ≈ RM 100–100,000, duration 7–90 days. Weekly amount ≈ RM 100–5,000 per week. Minimum donation ≈ RM 5. **Max active per fundraiser: 5 Weekly + 5 Project** (was 1 + 2; see D-125). | Reduces spam and fraud risk. |
| D-23 | After approval, financial fields (goal, milestones, deadline, wallet) are **locked**. Title, description and images can be edited, with every change recorded in an edit history. | Financial values are already on-chain. |
| D-24 | ~~One 30-day extension~~ **Replaced by D-121.** | Supervisor review, 2026-12-24. |
| D-25 | Fixed campaign categories: Food & Daily Needs, Education, Healthcare, Facilities & Maintenance, Emergency, Others. Filters: keyword, campaign category, institution category, risk level, status. Sort: newest, most funded, ending soon. | Browse and search requirement. |

## 4. Fund policy

| ID | Decision | Reason |
|---|---|---|
| D-26 | **Project, at deadline** (milestones already released early under D-120 stay released): raised ≥ goal → all milestones proceed. M1 ≤ raised < goal → milestones are released in order while funds suffice, the rest are marked "unfunded" and the leftover is refunded pro-rata. Raised < M1 → full refund. | Student's policy: partial success still delivers value, and too little to achieve anything is returned. |
| D-27 | When the goal is reached early, the campaign closes to new donations (status `Funded`) and M1 can be requested immediately. | No need to wait for the deadline. |
| D-28 | ~~M1 cannot be released before the deadline unless the goal has been reached.~~ **Replaced by D-120.** | Supervisor review, 2026-12-24. |
| D-29 | The contract **rejects donations above the remaining goal**. | No overflow funds without a milestone. |
| D-30 | **Weekly Operational:** donations stay open for the whole duration. Each week is released on a fixed day if the escrow balance ≥ the weekly amount and last week's proof is approved. An underfunded week is marked "unfunded" and skipped, and its funds carry forward. At the end, the leftover is refunded pro-rata. | Fits ongoing operational needs. |
| D-31 | **Admin cancel** (fraud, or a milestone more than 30 days late): the unreleased balance is refundable pro-rata. | Protects donors. |
| D-32 | **Admin approves each milestone/week release** (no donor voting). | Matches the slides. A DAO would add a voting contract, quorum and timeouts. |

## 5. Proof and transparency

| ID | Decision | Reason |
|---|---|---|
| D-33 | Proof per milestone/week (required): **supplier invoice/receipt + a bank transfer slip from the NGO account to the supplier**, with the amount in RM. The exchange withdrawal statement is optional. SHA-256 hashes are stored on-chain. | Directly addresses "misuse of donated funds". |
| D-34 | Milestone/week N+1 cannot be requested until the proof for N is approved. Proof for the last milestone is due within 30 days, or the campaign is flagged **"Proof Overdue"** and the Trust Score drops. | Enforces accountability for every release. |
| D-35 | Progress updates: text + up to 5 images, optionally linked to a milestone. They are public. | Project progress management. |
| D-36 | Every on-chain transaction shows a **Sepolia Etherscan link**. | Donors can verify independently. |
| D-37 | A donor can choose **"Donate anonymously"**. The name is hidden on the platform, but the wallet address is still visible on-chain. | Privacy option. |
| D-38 | An **admin audit log** records every approve, reject, release, cancel, suspend and extend action (who, when, reason). | Accountability. |

## 6. Trust Score

| ID | Decision | Reason |
|---|---|---|
| D-39 | Rule-based score from 0 to 100: registration verified and valid **25**, campaign documents **20**, milestone/week performance **30** (15 when none are due yet), progress updates **10**, fundraiser history **15** (7 for a first campaign, 0 if ever cancelled for fraud). Risk: ≥70 Low, 40–69 Medium, <40 High. The breakdown is visible to donors. Recalculated on events and daily. | Explainable, unit-testable, and needs no training data (ML would). |

## 7. Currency

| ID | Decision | Reason |
|---|---|---|
| D-40 | Users enter and see **RM**. The goal is converted to ETH **when the admin approves** and locked on-chain. Donations are converted at donation time, and MetaMask shows the exact ETH amount. | User-friendly for Malaysians. |
| D-41 | The rate comes from the **CoinGecko** API, cached for 10 minutes, falling back to the last cached rate. RM values are shown with "≈". Progress bars use ETH. The last milestone absorbs rounding. | Progress does not drift with the price. |

## 8. Stack and infrastructure

| ID | Decision | Reason |
|---|---|---|
| D-42 | **Backend:** Laravel REST API. **Database:** PostgreSQL. **Contracts:** Solidity + Hardhat + Ethers.js. | As proposed, except the database (see D-45). |
| D-43 | **Frontend:** React + TypeScript (Vite) inside `resources/frontend/`, Tailwind v4, **shadcn/ui** (Radix, lucide-react), React Router, **TanStack Query** + Axios, **react-hook-form + zod**, TanStack Table, Sonner. Light mode with a purple brand colour. **Not** the Inertia starter kit. | A true SPA communicating over a documented REST API. shadcn components live in the repo, so they are customisable. |
| D-44 | Auth: Laravel Sanctum **SPA cookie mode** + CSRF. | Same origin on Heroku, so HttpOnly cookies are safer than tokens in localStorage. |
| D-45 | **Hosting:** a single **Heroku** app (Basic dyno ~USD 7 + Postgres Essential ~USD 5, covered by the GitHub Student credit of USD 13/month). Buildpacks: `heroku/nodejs` then `heroku/php`. | Fits the credit and gives one origin for app and API. |
| D-46 | **No worker dyno:** `QUEUE_CONNECTION=sync`. **Heroku Scheduler** runs `chain:sync` every 10 minutes and the Trust Score recalculation daily. | A worker dyno would exceed the credit. |
| D-47 | **File storage: Cloudflare R2** (S3 driver). PDF/JPG/PNG only, max 5 MB. Sensitive files are private and served through 5-minute signed URLs. | Heroku's filesystem is ephemeral. |
| D-48 | Email: Mailtrap (dev), Brevo free tier (prod). Credentials are kept in Heroku Config Vars. | Verification, reset and notifications. |
| D-49 | Notifications: an in-app bell (database notifications, no websockets) + email for: verification result, campaign decision, release, refund available, proof overdue. | Users must know when to act. |
| D-50 | **Monorepo:** the root is the Laravel project; `contracts/` (excluded via `.slugignore`) and `docs/` sit inside it. | One history, one deploy root. |
| D-51 | Local dev: Windows + Laragon (PHP) + Docker Desktop (PostgreSQL). | The student's existing environment. |

## 9. Quality

| ID | Decision | Reason |
|---|---|---|
| D-52 | **Testing:** Hardhat + Chai (contract), Pest (API, auth, RBAC), Vitest + React Testing Library (frontend), Playwright (non-wallet E2E), manual UAT checklist (MetaMask flows). | MetaMask automation is unreliable. |
| D-53 | Approved additions beyond the slides: email verification, password reset, admin audit log, Etherscan links, anonymous donation, notifications. | Each maps to a problem statement or a security baseline. |
| D-54 | The admin dashboard uses a **"Pending Actions" queue** sorted by due date. | Weekly releases multiply admin work. |
| D-55 | UI language is **English only**. | The evaluators and literature are in English. |
| D-56 | **Future work:** mainnet + contract audit, integrated off-ramp, stablecoin, auto-release, multi-admin, dark mode. | Explicit scope boundary. |
| D-57 | A user can **replace a linked wallet** only when they have no active campaign (fundraiser) and no unclaimed refund (donor). | Prevents releases or refunds from being sent to a wallet the user no longer controls. Approved after Phase 1 review. |
| D-58 | Each approved proof is recorded on-chain in **its own admin transaction** (`recordProof`), separate from `releaseStage`. Each stage therefore needs two admin transactions. | Every proof hash appears on-chain as soon as it is approved and can be verified independently on Etherscan. This also covers the final stage, which has no following release. Approved after Phase 1 review. |
| D-59 | The **30-day deadline extension applies to Project campaigns only**. | A Weekly Operational campaign has no fundraising deadline in the same sense: donations stay open until the last week. Confirmed in Phase 2 review. |
| D-60 | **UI design direction: Option A · Light Purple** (shadcn/ui, light app, purple `#6D28D9`, deep-purple landing hero, Plus Jakarta Sans + Inter). Option B · Public Ledger was explored on the same canvas and not chosen. | Familiar and friendly for general donors, matches the proposal slides, and all 14 screens were already designed. Option B stays on the canvas as a record of the alternative considered. |

## 10. Implementation decisions (Phase 4)

| ID | Decision | Reason |
|---|---|---|
| D-61 | The smart contract is built and fully tested in stage **S0**, before the Laravel modules (Q64). | Campaign creation (S2) already needs `createCampaign` and `donate`; every module depends on the contract. |
| D-62 | Wallet signatures are verified in PHP with `simplito/elliptic-php`, which needs the **gmp** extension (Q67). | Standard secp256k1 recovery; verified against a real ethers.js signature in the tests. |
| D-63 | The single admin is created by `AdminSeeder` from `ADMIN_EMAIL`/`ADMIN_PASSWORD` in `.env`; no default password, minimum 12 characters (Q68). | No credentials in source code (NFR-SEC-07). |
| D-64 | Development stores uploads on the private local disk; production uses Cloudflare R2 via `DOCUMENTS_DISK` (Q69). Development email uses the `log` mailer (Q70). | No cloud accounts needed to develop. |
| D-65 | Development uses a **local Hardhat node** (chain id 31337) and a fixed ETH/MYR rate `RATE_FIXED_MYR_PER_ETH`; Sepolia and CoinGecko from Phase 7 (Q71, Q72). | Free, instant blocks, no internet dependency for demos. |
| D-66 | Campaign supporting documents are **private**; their combined SHA-256 is public and recorded on-chain as `docsHash` (Q73). | They may contain beneficiaries' personal data (PDPA). |
| D-67 | Weekly stages unlock at **00:00 Malaysia time** on the release day; the database stores UTC (Q74). | The admin can release any time that day. |
| D-68 | Proof files are **private until the admin approves**, then public; the fundraiser must confirm personal data is covered (Q76). | Transparency of spending (P1, P3) without leaking unreviewed files. |
| D-69 | `proof_hash = 0x + sha256(invoice_sha256 ‖ slip_sha256 [‖ exchange_sha256])` using lower-case hex (Q77). | Anyone can recompute it from the downloaded files. |
| D-70 | Spending more or less than the released amount is allowed and shown as a difference (Q78). Progress updates are plain text only (Q79). | NGOs may top up from their own funds; plain text prevents XSS. |
| D-71 | Weekly releases due appear in Pending Actions, computed on request (Q80). Project milestones are released only after the fundraiser requests them (Q81). | No extra scheduled job; the NGO confirms it is ready. |
| D-72 | Cancellation needs a category (`fraud`, `stage_late`, `organisation_request`, `other`) and a reason. Only **fraud** zeroes the history component of later Trust Scores (Q82). Refines D-39. | Fair to organisations that cancel for legitimate reasons. |
| D-73 | Release notifications: fundraiser email + in-app, donors in-app only; refund available: email + in-app; completion: in-app (Q83). | Avoids repetitive emails to donors. |
| D-74 | Ended projects appear in Pending Actions as "Settle ended campaign"; the admin signs `finalize()` (Q84). | The database status does not depend on a donor happening to claim. |
| D-75 | Laravel serves the React SPA: one Blade shell (`resources/views/app.blade.php`), a catch-all web route for every non-API path, and Vite via `laravel-vite-plugin`. Development opens `localhost:8000` with `npm run dev` running (Q85). | Same origin, so Sanctum cookies and CSRF work without CORS, and production on Heroku has the same shape. |
| D-76 | Wallet access uses **Ethers v6** with small custom hooks (`useWallet`, `useEscrow`); MetaMask only (Q86). | Matches the proposal (Ethers.js) and D-07; fewer dependencies than wagmi/RainbowKit and easier to explain. |
| D-77 | Fonts (Inter, Plus Jakarta Sans) are bundled from `@fontsource` packages (Q87). | Works offline during the demo; no third-party font requests. |
| D-78 | Frontend tests: Vitest + React Testing Library, with the API faked by MSW **in tests only**; Playwright for non-wallet flows against the real Laravel app; the web3 module with a fake `window.ethereum`; MetaMask flows by a manual UAT checklist (Q88). | MetaMask automation is unreliable (D-52). |
| D-79 | Admin signing buttons are enabled only when the connected MetaMask account equals `ADMIN_WALLET_ADDRESS` (from `/meta/options`) on the right network; otherwise the UI asks to connect the admin wallet (Q89). | A transaction that `onlyOwner` would reject is never sent. |
| D-80 | Forms use **react-hook-form + zod** for instant browser checks; Laravel stays the authority and every 422 is shown under its field (Q90). | One validation library, typed values; no rule exists only in the browser. |
| D-81 | `useWallet` reads the chain id from `/meta/options` and offers **Switch network**, adding the network to MetaMask when missing (Q91). | The same code works on Hardhat (31337) now and Sepolia in Phase 7. |
| D-82 | The organisation wizard keeps entered data **in memory only** and sends one multipart request at the end; nothing goes to localStorage (Q92). | The IC and bank account numbers are personal data (PDPA). |
| D-83 | Admin lists use the shadcn `Table` with server-side filters and pagination; no TanStack Table (Q93). | The API already paginates and filters; fewer dependencies. |
| D-84 | Playwright runs against the real Laravel app with `APP_ENV=e2e` (`.env.e2e`, database `crowdchain_e2e`) on port 8001; `E2eSeeder` refuses to run in any other environment (Q94). | Development data is never touched; test-only passwords cannot reach a real database. |
| D-85 | The email-verification link lands on `/dashboard?verified=1`; the SPA shows a toast and removes the parameter (Q95). After login or registration, `GuestOnly` alone decides where to go (safe `?redirect=`, `/verify-email`, or home). | One place decides the destination, so two navigations cannot race. |
| D-86 | Donors type an **RM** amount (presets 20/50/100/200, minimum RM 5); the SPA converts it to wei at the live rate, rounding down, caps it at what the campaign still needs, and sends wei. "Donate anonymously" hides the name in the feed but not the wallet on-chain (Q96). | Donors think in ringgit; the contract only knows wei and rejects anything above the goal. |
| D-87 | `npm run abi:sync` compiles the contract and copies its ABI to `resources/frontend/lib/web3/abi/CrowdChainEscrow.json` (committed); a Vitest test checks every contract error has a plain-English message (Q97). | One source for the ABI; a new contract error cannot reach users untranslated. |
| D-88 | The campaign wizard saves a **draft on the server** after the details step, then uploads images and documents, then submits (Q98). | Uploads need the campaign id, and campaigns hold no personal data. |
| D-89 | After MetaMask sends a donation the browser waits for **one block**, then calls `…/donations/confirm`. If the confirm call fails, the user is told the donation is on-chain and will appear within 10 minutes (chain:sync) (Q99). | The page is safe to close; the sync job is the safety net. |
| D-90 | "Approve & create on blockchain" is enabled only for the admin wallet on the right network; amounts are fixed in wei at approval time (Q100). | `onlyOwner` would reject anything else (D-79). |
| D-91 | Campaign and premises images load through the same short-lived signed URLs as documents; without an image a purple panel with initials is shown, never a stock photo (Q101). | One storage path for every file; no misleading pictures. |
| D-92 | Phase 5 stage F2 is split into **F2a** (public pages + donate) and **F2b** (fundraiser wizard + admin review/create) (Q102). | Smaller pull requests to review and test. |
| D-93 | Vitest `testTimeout` is 15 s and Testing Library waits up to 3 s (Q103). | Slower laptops must not fail on time alone. |
| D-94 | The campaign wizard checks the same rules as `SaveCampaignRequest` in the browser, with exact RM arithmetic in sen (BigInt): limits from `/meta/options` (defaults fill missing keys), milestones = goal, items = weekly amount, milestone dates after the fundraising period and in order; a live "still to allocate" line (Q104). | Fewer rejected saves; Laravel stays the authority. |
| D-95 | `DELETE /my/campaigns/{id}/documents/{doc}` removes a wrong upload while the campaign is draft or rejected; after submission files are fixed (Q105). | A wrong file would otherwise enter the on-chain `docsHash`. |
| D-96 | `GET /campaigns?filter[organization]=` lists one organisation's campaigns on its public profile (Q106). | Donors can judge an organisation by its record. |
| D-97 | Before signing `createCampaign` the admin sees the on-chain id, fundraiser wallet, per-stage ETH, deadline and `docsHash`; a failed confirm call falls back to chain:sync; the page refreshes only after the dialog closes (Q107). | The values cannot change after signing; the admin must see the outcome. |
| D-98 | E2E seed data obeys the API rules (milestone dates after the fundraising period) (Q108). | Test data must not pass only because the seeder skips validation. |
| D-99 | MetaMask state (account, network) is one shared store for the whole page (`useSyncExternalStore`), not per component. | Connecting in one card (e.g. the admin wallet gate) must enable the button beside it without relying on MetaMask events. |
| D-100 | Proof of spending is submitted from the fundraiser's Manage page, per released stage, with the due date or an "Overdue" badge, the spent-vs-released difference, and a required "personal data covered" confirmation (Q109). | The files become public once approved (D-68). |
| D-101 | Anyone can **verify a proof in the browser**: the files are downloaded through signed links, hashed with WebCrypto, combined with the D-69 formula and compared with the on-chain hash (Q110). **Phase 7:** the R2 bucket must allow CORS `GET` from the app's domain. | Transparency that does not depend on trusting the server. |
| D-102 | `/admin/proofs` lists proofs by status; Pending Actions (F4) links to it (Q111). | One queue for proof review. |
| D-103 | `ProofResource.campaign` and `StageResource.proof_due_at` added (Q112). | The admin queue links to the campaign; the fundraiser sees the deadline. |
| D-104 | A frontend test fails when the page makes an API request that has no MSW handler (Q113). | Missing fakes and requests leaking between tests are caught, not only logged. |
| D-105 | E2E seed adds a second NGO whose campaign is funded with stage 1 released by the Hardhat setup script, through the real contract and chain:sync (Q114). | Proofs can be tested before the release UI (F4) exists. |
| D-106 | Stage `sequence` from the API is the on-chain index and starts at 0; the UI shows it plus one ("Milestone 1", "Week 1"). | Found in F3: F2 screens showed "0" for the first stage. |
| D-107 | Phase 5 stage F4 is split into **F4a** (release requests, extensions, Pending Actions, release/unfunded, settle, admin dashboard) and **F4b** (cancel, refunds, pause/unpause, restore, notifications) (Q115). | Smaller pull requests. |
| D-108 | Pending Actions is the admin's work queue: urgent first, each item links to where it is resolved (`?release=<n>` / `?settle=1` open the dialog directly); the admin sidebar shows the count, refreshed every 60 s (Q116). | One place to start the admin's day. |
| D-109 | Admin transactions in F4 share one dialog: server checks → summary → admin-wallet gate → MetaMask → 1 block → confirm. The sign button appears only when **every server check passes**, and it performs the server's suggested action (`release` or `mark_unfunded`) (Q117). | Contract rules stay in the backend (docs/17 §3.2). |
| D-110 | Cancelling a campaign will need its title typed to confirm (F4b, Q118). | It cannot be undone and affects the Trust Score. |
| D-111 | Refunds show the exact on-chain `refundableOf` amount and are claimed with `claimRefund()` from the linked wallet (F4b, Q119). | Donors claim what the contract holds, not an estimate. |
| D-112 | Notifications use 60-second polling, a bell with the unread count and a full page (F4b, Q120). | One Heroku dyno, no websocket server (D-46). |
| D-113 | The admin dashboard shows API totals as cards (ETH rounded to 4 decimals, exact value on hover) and campaigns per status, with no charts (Q121). | The data are counts; cards read faster than charts. |
| D-114 | Reason dialogs use the endpoint's minimum: 10 characters for `ReasonOnlyRequest` (campaign/proof rejection, extensions), 5 for `ReasonRequest` (organisation rejection, suspension). | Found in F4a: the dialog accepted 5–9 characters that the server then refused. |
| D-115 | After a successful transaction the UI keeps the finished item and its result on screen until the user closes or reloads (admin dialogs, refund rows), and refreshes lists only then. | Found three times in F2b–F4b: an immediate refetch removed the item before the user saw "done". |
| D-116 | Unpause is the only admin transaction allowed while the contract is paused (`allowWhilePaused`). | Every other action would revert with `EnforcedPause`. |
| D-117 | With F4b every screen in the route map (docs/17 §3.1) is built; the F0 `PlannedPage` placeholder is removed. | Phase 5 complete. |
| D-118 | The frontend test setup loads every lazy page once per test file (`preloadAllPages`, own 120 s limit) before the tests run. | On a slower laptop the first transform of a page took longer than Testing Library's 3 s wait; verified with a cold cache on one CPU core (76 s run, all passing). |
| D-119 | A donation at or above what a campaign still needs sends **exactly** the remaining wei ("Complete the goal in MetaMask"), and the RM 5 minimum does not apply to that final donation. The donate panel shows its sign/pending/result steps before the status guards. | Found in UAT: the goal and each donation are rounded down to whole wei, so many RM donations ended a few wei short of the goal, which the contract needs exactly (D-29), and no allowed amount could close the gap. The donation that reached the goal also lost its "Thank you" when the refetched campaign became funded (like D-115). No contract change. |
| D-120 | **Early milestone release (replaces D-28).** A Project milestone can be released as soon as the money raised covers it and every milestone before it (cumulative), while the campaign is still raising. Release stays in order, the fundraiser still requests it, the admin still approves it, and the previous milestone's proof must be recorded first. `releaseStage` checks `Σ amounts[0..i] ≤ raised` on an `Active` Project. The campaign completes only once it is `Funded` (goal reached or settled at the deadline) and every fundable milestone is proven. | Supervisor review, 2026-12-24: the NGO should not wait for the full goal when a milestone is already paid for. Contract change, so the contract is redeployed. |
| D-121 | **Repeat extensions (replaces D-24).** A Project campaign may be extended any number of times before its deadline while the goal is not reached. The fundraiser chooses the number of days (1–365) and gives a reason; only one request can be pending at a time; the admin approves each one. `extendDeadline(id, newDeadline)` takes the new deadline, which must be later than the current one. `campaigns.extensions_count` counts them. | Supervisor review, 2026-12-24 (ipin: "boleh extend berkali kali … Bebas"; admin approval kept). |
| D-122 | After a confirmed donation the donor can open and print a **receipt** (`GET /my/donations/{id}`, page `/dashboard/donations/:id/receipt`) with the amount in RM, the rate used, the campaign, the organisation's registration and the transaction link. | Supervisor review: donors asked for proof of their donation. Browser print/save as PDF, so no PDF library. |
| D-123 | The landing page shows recent **proof of spending** (`GET /proofs/recent`, approved proofs only) and a "Trusted by" strip of the JKM and state religious council logos, with a scope line: only organisations registered with JKM or a state religious council can raise funds. The campaign page shows the donor count and the Trust Score as a percentage. | Supervisor review: build donor trust on the first screen. |
| D-124 | **Light and dark theme, picked by the user.** Dark (the brand look) is the default; a Light / Dark switch sits in the top bar, the dashboard sidebar and the phone menu, and the choice is kept in `localStorage` (`cc-theme`) and applied by the Blade shell before the first paint. Light mode: lavender ground `#F8F5FC`, white cards, text `#1A1030`, Vibrant Purple `#8000A0` for buttons and links (Neon Pink is too faint for text on white). The admin sidebar is lavender `#EFE6F8` in light mode (white for donors and fundraisers) and near-black in dark mode. The "Your impact" card and the landing CTA band stay dark in both themes. "Donate now" buttons have a magenta glow that swells every 2 s (off with reduced motion). | ipin, 2026-12-25: users choose light or dark; admin sidebar light too; "cahaya berdenyut" chosen for the donate button. |
| D-125 | **Higher active-campaign limit (changes D-22).** A fundraiser may have up to 5 active Project and 5 active Weekly campaigns at a time (pending review, active, funded or under review count). | Requested by the developer (Dec 2026) so one organisation can run several needs at once; the admin review and trust score still guard against spam. |
| D-126 | **Demo donation bubbles.** Public pages show a small "{name} just donated RM {amount}" bubble that slides in from the bottom right, rises and fades after about 3 s, every 5–10 s. Names (or Anonymous) and amounts are random and made up; the campaign title is a real active campaign. Because the donations are not real it runs only under `npm run dev` or when `VITE_DEMO_DONATION_TOASTS=true`, never in a normal build, and it is hidden from screen readers. | ipin, 2026-12-25: bubbling donation notification with random names and amounts for the demo. Kept to demo mode so donors are never shown fake activity. |
| D-127 | **Encouraging lines on the donate card.** Above "Donate now" the card shows one line picked at random per visit (e.g. "Your RM 50.00 could help release the next milestone.", "Small gifts add up. 3 people have already helped."); after a confirmed donation it thanks the donor by first name, gives the donor count and offers a share box (WhatsApp link, copy link). Every number comes from the campaign; lines without data are left out; no guilt or made-up urgency. | ipin, 2026-12-25: persuasive lines before and after donating (groups 1 and 5 of the proposal). |
| D-128 | **Admin reports.** `/admin/reports` shows, for a chosen period (up to 24 months, Malaysian days): collected, released, refunded and held; a monthly bar chart; and tables for money by campaign, categories, organisations and proof compliance. The open table downloads as CSV and the whole report prints to A4 through the browser. Amounts use each campaign's own approval rate, like the dashboard, so the figures always balance. Categories count approved campaigns only. Statuses are the current ones, not those of the period. | Supervisor review, January 2027: the admin needs reporting. This moves one chart into scope (SRS 2.6). No chart or PDF library; bank and identity details are never in a report. |
| D-129 | The **donor Overview** (`/dashboard`) shows the donor's impact: total donated, donations, campaigns backed, RM released from those campaigns, the campaigns they back with progress, latest updates (notifications), recent donations with receipts, a refund banner and ending-soon suggestions. The setup checklist shows only while a step is left; a donor with no donations sees a first-donation prompt. Data from a read-only `GET /my/donations/summary`. The fundraiser Overview is unchanged. | The old page was only a finished checklist, so it looked empty. One query gives exact RM totals instead of paging through `/my/donations`. |
