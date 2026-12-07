# Manual UAT Checklist — MetaMask flows

MetaMask itself cannot be automated reliably (D-52), so the flows that open a
real MetaMask window are checked by hand (D-78). Automated tests already cover
the same screens with a stand-in wallet: Vitest (`resources/frontend/**/wallet.test.tsx`)
and Playwright (`e2e/wallet.spec.ts`, which signs with a public Hardhat test key
and lets the PHP server verify the signature).

Record each run: date, tester, browser + MetaMask version, network, result (Pass/Fail) and notes.

## Setup

1. `cd contracts` → `npx hardhat node` (keep it running).
2. In MetaMask: import Hardhat account #1 or #2 using the private key the node prints
   (test keys only, never for real funds).
3. Laravel and Vite running (`php artisan serve`, `npm run dev`), open http://localhost:8000.

## F1 — Link wallet (S06, FR-UM-13, FR-UM-14)

| # | Step | Expected result | Pass/Fail |
|---|---|---|---|
| W1 | Open Profile & wallet in a browser **without** MetaMask | Step 1 shows "Get MetaMask" and the guide link; "Sign to link" is disabled | |
| W2 | With MetaMask installed, press **Connect MetaMask** | MetaMask asks to connect; after approving, step 2 shows the short address | |
| W3 | Reject the connect request | Red message: "You cancelled the request in MetaMask. Nothing was changed." | |
| W4 | Put MetaMask on another network (e.g. Ethereum Mainnet) | Step 3 says "MetaMask is on …" and shows **Switch network** | |
| W5 | Press **Switch network** (Hardhat Local not yet added) | MetaMask offers to add "Hardhat Local" (chain 31337), then switches | |
| W6 | Press **Sign to link** | MetaMask shows the CrowdChain message with a nonce; no gas fee | |
| W7 | Reject the signature | Plain-English "cancelled" message; wallet not linked | |
| W8 | Sign | "Wallet linked." toast; card shows the linked address and date | |
| W9 | Switch to another MetaMask account and link it as a different CrowdChain user | Refused: the wallet is already linked to another account | |
| W10 | Fundraiser account: open Profile & wallet | Yellow warning that releases go to this wallet | |
| W11 | **Unlink** → confirm | Wallet removed; Overview shows "Link your MetaMask wallet" again | |
| W12 | Wait 5 minutes after pressing Sign (leave MetaMask open), then sign | Refused: "This signing request has expired. Please try again." | |

## F2a — Donate (S04, FR-CC-12, FR-CC-13)

Setup: an active campaign (create it with the admin flow in F2b, or run the Playwright suite once and use
its database), a donor with a linked wallet holding test ETH.

| # | Step | Expected result | Pass/Fail |
|---|---|---|---|
| D1 | Open an active campaign as a guest | "Log in to donate"; after logging in you return to the campaign | |
| D2 | Log in as a fundraiser or admin | "Only donor accounts can donate" | |
| D3 | Donor, MetaMask on another **account** than the linked wallet | Message naming both addresses; no Continue button | |
| D4 | MetaMask on another **network** | "Switch to Hardhat Local" (or Sepolia) switches MetaMask | |
| D5 | Type RM 3, then more than the campaign needs | Minimum RM 5 message; "needs only ≈ RM … more" message; Continue disabled | |
| D6 | RM 50 → Continue in MetaMask | MetaMask shows **donate**, the contract address and ≈ 0.0046 ETH + gas | |
| D7 | Reject in MetaMask | "You cancelled the request…"; nothing recorded | |
| D8 | Confirm in MetaMask | "Waiting for 1 confirmation", then "Thank you"; the feed, the campaign total and My donations update; anonymous donations show "Anonymous" | |
| D9 | Confirm, then close the tab before "Thank you"; wait for `php artisan chain:sync` | The donation appears in My donations | |
| D10 | Admin pauses the contract (F4), open the campaign | "Donations are paused…" | |

## F2b — Create and approve a campaign (S09, S10, S12)

| # | Step | Expected result | Pass/Fail |
|---|---|---|---|
| C1 | Fundraiser without a verified organisation or linked wallet opens My campaigns | "New campaign" disabled, with links to fix what is missing | |
| C2 | Project plan: goal RM 2,000, milestones RM 800 + RM 1,000 | "Still to allocate: RM 200.00"; Save is refused until they match | |
| C3 | Milestone date inside the fundraising period | "Milestone dates must be after the fundraising deadline." | |
| C4 | Save draft, upload cover, gallery photo and a quotation, remove the gallery photo | Files listed with size and SHA-256; the removed photo disappears | |
| C5 | Submit without a supporting document | Server message "Upload at least one supporting document." | |
| C6 | Submit a complete campaign | "Waiting for the admin"; the plan can no longer be edited | |
| A1 | Admin opens the campaign with MetaMask on a non-admin account | "Switch MetaMask to the admin wallet …"; no Approve button | |
| A2 | Admin wallet on the wrong network | "Switch to …" button switches MetaMask | |
| A3 | Approve & create | Summary shows on-chain id, fundraiser wallet, ETH per stage, deadline, documents hash | |
| A4 | Sign in MetaMask (function createCampaign, no ETH sent) | "Waiting for 1 confirmation", then "Campaign is live."; after Done the campaign shows as Active with its transaction | |
| A5 | Reject a campaign with a reason | The fundraiser sees the reason, edits, and submits again | |

## F3 — Proof of spending and updates (FR-PP-01 to FR-PP-08)

Setup: a funded campaign with stage 1 released (F4 adds the release screen; until then use the
Playwright database, or release with a Hardhat script).

| # | Step | Expected result | Pass/Fail |
|---|---|---|---|
| P1 | Fundraiser opens Manage campaign | Stage 1 shows "Proof due … (n days left)" and **Submit proof** | |
| P2 | Submit without files or without ticking "personal data covered" | Messages under each missing item; nothing sent | |
| P3 | Amount spent above / below the released amount | "RM x more than released (your own funds)" / "RM x less than released" | |
| P4 | Submit a complete proof | "waiting for the admin"; the admin queue lists it | |
| P5 | Admin rejects with a reason | The fundraiser sees the reason and **Submit a new proof** | |
| P6 | Fundraiser posts an update with a photo | It appears on the public Updates tab as plain text | |
| R1 | Admin opens the proof with a non-admin MetaMask account | "Switch MetaMask to the admin wallet …" | |
| R2 | Approve & record on blockchain | Summary shows campaign id, stage (and on-chain index) and the proof hash | |
| R3 | Sign recordProof in MetaMask | "Proof approved and recorded on-chain."; files become public; Trust Score updates | |
| R4 | Visitor opens the Proofs tab and presses **Verify this proof** | "Matches the blockchain record"; each file's SHA-256 and the computed hash equal the on-chain hash | |

## F4a — Releases, settlement, extensions, Pending Actions

| # | Step | Expected result | Pass/Fail |
|---|---|---|---|
| L1 | Fundraiser: Project, goal not reached, deadline not passed | Next milestone says it can be requested once the goal is reached or the period ends | |
| L2 | Fundraiser: goal reached, previous proof recorded → **Request release** | "Release requested — waiting for the admin"; Pending Actions lists it | |
| L3 | Admin: Pending Actions → **Review release** | The release dialog opens with every contract rule ✓, amount, escrow balance and fundraiser wallet | |
| L4 | Release in MetaMask (releaseStage, no ETH sent by the admin) | "Released to the organisation wallet."; the fundraiser's MetaMask balance rises by the stage amount; a proof is now due | |
| L5 | Weekly: a week is due but the escrow is short | The dialog offers **Mark unfunded** instead of Release | |
| L6 | Fundraiser requests a 30-day extension (≥ 10 characters); admin approves with extendDeadline | New deadline shown to the fundraiser; the button does not come back | |
| L7 | Project whose deadline has passed | Pending Actions shows "Settle ended campaign"; **Settle** calls finalize(); the status becomes Funded or Refunding | |

Later stages (F4b) add cancel, refund, pause and notification rows to this checklist.
