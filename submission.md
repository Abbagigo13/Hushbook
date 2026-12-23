# Hushbook — Hosting & Submission Guide

This file covers deploying Hushbook to Vercel and filling out the HackQuest submission form for the **BNB Privacy Hackathon — Privacy Pools v2 track**.

---

## 1. Hosting on Vercel

The repo includes `vercel.json` with Vite settings. Hushbook uses `HashRouter`, so payment links (`#/pay/...`) work on Vercel without rewrite rules.

### Option A — Vercel dashboard (easiest)

1. Push the project to a **public GitHub repo**:

   ```bash
   git init
   git add .
   git commit -m "Hushbook: private invoicing on BNB Chain with Privacy Pools v2"
   git branch -M main
   git remote add origin https://github.com/<you>/hushbook.git
   git push -u origin main
   ```

   `.gitignore` already excludes `.env.local`, `node_modules`, `dist`, logs and screenshots.

2. In Vercel: **Add New → Project → Import** the repo.
3. Project settings:
   - **Framework Preset:** Vite
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
   - **Install Command:** `npm install`
   - **Node Version:** 22.x
4. Add environment variables for **Production**, **Preview** and **Development**:

   | Key | Value |
   |---|---|
   | `VITE_BSC_RPC_URL` | `https://bnb-mainnet.g.alchemy.com/v2/YOUR_KEY` **(required)** |
   | `VITE_ASP_URL` | `https://api-v2.0xbow.io` |
   | `VITE_RELAYER_URL` | `https://v2.fastrelay.xyz` |
   | `VITE_BUSINESS_NAME` | `Hushbook` |
   | `VITE_BSC_EXPLORER` | `https://bscscan.com` |

5. **Deploy**. The resulting URL (for example `https://hushbook.vercel.app`) is both your **app website** and **landing page**.

> `VITE_*` values are embedded in the public client bundle at build time. Restrict the Alchemy key by domain and rate limit. Changing an env var requires a redeploy.

### Option B — Vercel CLI

```bash
npm i -g vercel
vercel login
vercel link

vercel env add VITE_BSC_RPC_URL production
vercel env add VITE_ASP_URL production
vercel env add VITE_RELAYER_URL production
vercel env add VITE_BUSINESS_NAME production
vercel env add VITE_BSC_EXPLORER production

vercel --prod
```

Repeat `vercel env add` for `preview` and `development` if you want preview deployments to work too.

### After deploy — quick test

- Open `https://your-app.vercel.app/` — landing page, particle field and **Docs** link render.
- Click **Docs** — `#/docs/overview` loads.
- Open `#/app` — the public-RPC warning banner should **not** appear if `VITE_BSC_RPC_URL` is configured.
- Open **Verify a receipt** — the audit page loads.
- For the funded flow, use the video; judges do not need to spend mainnet funds to inspect the app.

---

## 2. HackQuest submission form

Field labels may differ slightly; use the matching values below.

### Track

**Privacy Pools — Private Payments, Swaps, and Yield**

### Project name

**Hushbook**

### One-line tagline

> Private invoicing, contractor payouts, and audit-ready receipts for crypto-native service businesses on BNB Chain.

### Short description

> Hushbook is a private invoicing, contractor payout, and audit-receipt app for crypto-native service businesses on BNB Chain. It uses the Privacy Pools v2 TypeScript SDK for payment-request invoicing, wallet or private settlement, shielded contractor payouts, USDT→ppUSDT yield, and per-payment receipts verified against PoolVault. No custom contracts; everything runs client-side against the official 0xbow BNB Chain deployment.

### Problem

> Crypto-native agencies and consultancies run on transparent wallets, exposing client lists, rates, contractor payouts and treasury runway. Custodial payment processors solve checkout but not onchain privacy. Privacy Pools v2 provides private primitives, but not a business workflow.

### Solution

> Hushbook turns Privacy Pools v2 primitives into invoices, checkout, reconciliation, payouts, treasury and audit. A business creates an FDUSD payment request, shares a link, receives payment into a shielded note, pays contractors privately, wraps idle USDT into ppUSDT, and exports a one-payment receipt an accountant verifies on BNB Chain.

### SDK features used

> `generatePaymentRequest` / `prepareFulfillPaymentRequest`; `prepareDepositFor` + `executeDeposit` with request-tagged `noteData` (wallet pay); `prepareTransfer` + `relayTransfer` (private payouts); `yieldFor(ppUSDT).deposit` / `.withdraw` (USDT→ppUSDT over Aave v3); `PoseidonHashService` + `PoolVault.commitments` (receipt verification); keystore registration and note discovery.

### What stays private

> In-pool sender, recipient and amount; client list and invoice relationships when paid privately; contractor rates and shielded balance composition; other notes and payments; anything beyond the single payment in a receipt. Deposits and withdrawals remain public; wallet pay exposes payer address and amount; the relayer sees request metadata/IP; the ASP sees deposit labels and can deny or revoke; BNB Chain's anonymity set is smaller than Ethereum's. ppUSDT exposes Aave and wrapper-fee risk.

### Tech stack

> React 18, Vite 5, TypeScript, React Router, viem, `@0xbow/privacy-pools-v2-sdk` 1.2.0, Privacy Pools v2, BNB Smart Chain (chainId 56), Aave v3 ppUSDT, Poseidon, Vercel.

### Links

| Form field | What to put |
|---|---|
| **Project codebase / GitHub** | Your public repo URL |
| **App website / live demo** | Your Vercel URL |
| **Video pitch** | YouTube/Loom link, **≤ 3 minutes**, public or unlisted |
| **X post** | Public X post introducing Hushbook |

**Suggested X post:**

> Introducing Hushbook — private invoicing, contractor payouts, and audit-ready receipts for crypto-native service businesses on @BNBCHAIN. Built on @0xbowio Privacy Pools v2 SDK. Payment-request invoices, private payouts, ppUSDT yield, and on-chain verifiable receipts. Demo: [your Vercel URL] #BNBPrivacyHackathon

### Contract addresses

> **No custom contracts deployed.** Uses official 0xbow Privacy Pools v2 deployments on BNB Smart Chain (chainId 56):
> - PoolVault: `0x0Eb42804BF897662aF851370eaeAdcDBEC1b97ed`
> - Entrypoint: `0xca1e072236D231130059eeA6Bfceb7F4e9a1F0C3`
> - Keystore: `0x6E463391c79b7e1A88eF26E0B023f9A6C9938a71`
> - ASPRegistry: `0x259C0BEa1d783c202509BD3b2688d23b8AEf58B0`
> - PrivacyPoolRelay: `0x01a8Fa4dbb60187aD8d3c3d08E7Fb8C14198A461`
> - RelaySwaps: `0xd0395c08DD8eA7671A7A65bDca8E473e8E8260a8`

### Demo / judge notes

> Funded demo runs on BNB mainnet because Privacy Pools v2 has no BNB testnet deployment. The app requires an archive BSC RPC for note discovery (configured in the live deployment). ASP attestation can take from under an hour up to 7 days, so deposits were pre-funded for the video. No custom contracts were deployed; no backend or server-side keys exist.

### Team

> Solo developer — adjust if you have teammates.

---

## 3. Demo transaction hashes

Fill these after the funded BNB mainnet run and mirror them in `README.md`.

| Action | Transaction |
|---|---|
| Keystore registration (2 txs) | _add after funded run_ |
| FDUSD deposit | _add after funded run_ |
| Invoice payment (private or wallet) | _add after funded run_ |
| Contractor payout | _add after funded run_ |
| USDT → ppUSDT yield deposit | _add after funded run_ |

---

## 4. Pre-submit checklist

- [ ] Funded BNB mainnet run completed: register → shield FDUSD → invoice → pay → sync → receipt verify → payout → USDT→ppUSDT.
- [ ] Transaction hashes added to `README.md` and the table above.
- [ ] Vercel live URL opens and `VITE_BSC_RPC_URL` is configured in Vercel.
- [ ] Video ≤ 3 minutes uploaded and public/unlisted.
- [ ] X post published and public.
- [ ] GitHub repo is public, README setup steps work, `.env.local` is not committed.
- [ ] Contract address field says **no custom contracts deployed** + official addresses.
- [ ] Submission includes all four required links: repo, website, X post, video.
- [ ] Write-up covers user problem, SDK features used, and what stays private (README + `#/docs/overview` + Privacy page).
