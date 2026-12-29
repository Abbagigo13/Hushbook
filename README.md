# Hushbook

**Private invoicing, contractor payouts, and audit-ready receipts for crypto-native service businesses on BNB Chain.**

Built for the **BNB Privacy Hackathon — Privacy Pools v2 track**.

> Live demo: _add your deployed URL here after `vercel deploy`_  
> Demo video: _add your 3-minute video URL here_  
> X post: _add your X post URL here_  
> Mainnet transaction hashes: _add after your funded run_

**Project docs:** [submission.md](submission.md) · [setup.md](setup.md) · [testing.md](testing.md) · [architecture.md](architecture.md) · [security.md](security.md) · [agents.md](agents.md) · [SPEC.md](SPEC.md) · [IMPLEMENTATION_PROMPT.md](IMPLEMENTATION_PROMPT.md)

**In-app documentation overview:** open `/#/docs/overview` or click **Docs** on the landing page.

**Brand assets:** `public/banner.svg` + `public/banner.png` (1600×900) and `public/logo.svg` + `public/logo.png` (1024×1024).

---

## 1. Project overview

Hushbook is a business workflow on top of the official **Privacy Pools v2 TypeScript SDK** on BNB Smart Chain (chainId 56). It lets a crypto-native agency, studio or consultancy:

- create an invoice as a **payment request link** (no wallet address exchange);
- get paid in **FDUSD** into a shielded note;
- pay contractors with **private transfers** through a relayer;
- keep idle USDT productive as **ppUSDT**, an Aave-backed yield share, without leaving the pool;
- export **per-payment receipts** that an accountant verifies against `PoolVault` on BNB Chain.

Hushbook deploys **no custom smart contracts**. It uses the production 0xbow deployments on BNB Chain and reads the relayer's live `/v1/details` at runtime.

---

## 2. Problem statement

When a service business runs on transparent wallets, its books become public:

- **Client lists leak.** Anyone can map who pays you, how often and how much.
- **Rates leak.** Contractor payouts and retainer sizes become competitive intelligence.
- **Runway leaks.** Treasury balances, idle cash and vendor payment timing are visible.
- **Custodial payment processors don't solve onchain privacy.** They solve checkout, not confidentiality.

Privacy Pools v2 provides the private primitives (notes, payment requests, private transfers, yield shares, selective disclosure). Hushbook turns them into a business workflow with invoices, reconciliation, payouts, treasury and audit.

---

## 3. Solution

Hushbook has four product surfaces:

| Surface | What it does | Privacy Pools v2 primitives |
|---|---|---|
| **Invoices** | Create an invoice, share a payment request link, reconcile payments | `generatePaymentRequest`, `prepareFulfillPaymentRequest`, note discovery |
| **Checkout** | Client pays from wallet (public deposit) or from shielded balance (private transfer) | `prepareDepositFor` + payment-request `noteData`; `relayTransfer` |
| **Payouts** | Pay a registered contractor from shielded notes | `prepareTransfer` + `relayTransfer` |
| **Treasury** | Shield FDUSD; wrap USDT into ppUSDT; withdraw ppUSDT to USDT | `deposit`, `yieldFor(ppUSDT).deposit`, `yieldFor(ppUSDT).withdraw` |
| **Audit** | Verify a per-payment receipt against BNB Chain | `PoseidonHashService`, `PoolVault.commitments` |

---

## 4. Features

- **Private invoicing** — payment request links carry a request, not the merchant's wallet address.
- **Two payment modes, clearly labelled** — `Pay from wallet` (public deposit, no pool onboarding) and `Pay privately` (shielded transfer).
- **Contractor payouts** — private transfers from active notes; recipient must have a registered viewing key.
- **Yield-bearing private dollars** — USDT → ppUSDT via the Aave-backed router; value displayed with `previewRedeem`.
- **Audit-ready receipts** — one `noteSecret` per receipt; verifier recomputes two Poseidon hashes and checks `PoolVault.commitments`.
- **Local-first books** — invoice metadata, settings and receipts stay in the browser; no server holds note secrets or derived keys.
- **Honest privacy model** — a dedicated page explains what stays private, what leaks, and the threat model.

---

## 5. How it works

1. **Business connects** an EIP-1193 wallet on BNB Smart Chain and signs one EIP-712 message. Keys are derived in memory; nothing is uploaded.
2. **Business registers** on the Privacy Pools keystore (two wallet transactions).
3. **Business creates an invoice** in FDUSD (minimum 10 FDUSD). The app calls `session.generatePaymentRequest({ amount, tokenId })` and stores the public request in the share link. The SDK persists the recipient-side private record locally.
4. **Client opens the link**:
   - **Pay from wallet**: builds the request-tagged `noteData` (the same recipe the official v2 app uses) and calls `prepareDepositFor` + `executeDeposit`. No pool balance or registration needed. The payer address and amount are public.
   - **Pay privately**: discovers active FDUSD notes, calls `prepareFulfillPaymentRequest` + `relayTransfer`. Sender, recipient and amount stay out of the public ledger.
5. **Business syncs notes** (`discoverNotes`). The payment request record flips to `FULFILLED`; the matching note is marked paid.
6. **Business exports a receipt** for the paid note. The accountant opens **Audit**, uploads/pastes the JSON, and the app verifies the Poseidon commitment and `PoolVault.commitments(commitment)` on BNB Chain.
7. **Business pays contractors** from shielded notes; **Treasury** can wrap idle USDT into ppUSDT and withdraw to USDT when needed.

---

## 6. Architecture

```
Browser (Vite + React + TypeScript)
  ├─ SessionContext
  │    ├─ EIP-712 key derivation (CryptoService.deriveKeysFromSignature)
  │    ├─ PoolSessionBuilder (BNB chain 56 deployment + live /v1/details)
  │    ├─ Note discovery / note state (SDK LocalStorageService)
  │    └─ Local invoice + note store (encrypted localStorage; receipts handed off in memory)
  ├─ SDK: @0xbow/privacy-pools-v2-sdk 1.2.0
  │    ├─ Payment requests + private transfers
  │    ├─ Yield deposit/withdraw (ppUSDT over Aave v3)
  │    └─ Poseidon + note computation (client-side)
  └─ Read-only audit: viem public client → PoolVault.commitments

No backend. No custom contracts. No server-side keys or note secrets.
```

### Why the SDK is wired this way

- `relayerInfoFromDetails()` + `.withRelayerDetails(details)` derives the RelaySwaps address and the ppUSDT yield deployment from the relayer's live `/v1/details`. No hand-copied processor addresses.
- `DEFAULT_CIRCUIT_MANIFEST` ships sha256 digests without a `0x` prefix in SDK 1.2.0, while the builder schema requires `0x`-prefixed hex. `src/lib/sdk.ts` normalizes the digests before passing them. The SDK still verifies every downloaded artifact against the pinned hashes.
- By default, circuit artifacts are fetched from IPFS gateways using the SDK's pinned manifest. Set `VITE_CIRCUIT_ARTIFACTS_URL` to serve them same-origin from `/artifacts` for production performance.
- Proving runs in the browser. It can take tens of seconds; the UI shows a proof-progress panel and asks the user to keep the tab open.

---

## 7. Technology stack

- **Frontend:** React 18, Vite 5, TypeScript, React Router (hash routing so payment links work on any static host)
- **Web3:** viem 2.45.3, injected EIP-1193 wallet
- **Privacy Pools:** `@0xbow/privacy-pools-v2-sdk` 1.2.0 (vendored tarball in `vendor/`)
- **Styling:** hand-written CSS design system (no UI framework)
- **Tests:** Vitest (pure logic), Node smoke session test, Playwright-core browser smoke test (mock wallet)
- **Hosting:** any static host (Vercel config included)

---

## 8. Installation

Prerequisites: Node.js ≥ 18, npm ≥ 9, a browser wallet (MetaMask/Rabby/etc.), and an archive-capable BNB Chain RPC (Alchemy BSC recommended).

```bash
npm install
cp .env.example .env.local
# edit .env.local: set VITE_BSC_RPC_URL to your archive RPC
npm run dev
```

Open `http://localhost:5173`.

Build for production:

```bash
npm run build
npm run preview
```

---

## 9. Environment variables

| Variable | Required | Purpose |
|---|---|---|
| `VITE_BSC_RPC_URL` | **Yes for real use** | Archive-capable BSC RPC. Public `bsc-dataseed` does not serve `eth_getLogs`, so note discovery will fail. |
| `VITE_ASP_URL` | No | Defaults to `https://api-v2.0xbow.io` |
| `VITE_RELAYER_URL` | No | Defaults to `https://v2.fastrelay.xyz` |
| `VITE_CIRCUIT_ARTIFACTS_URL` | No | If set, serve circuit artifacts from this base URL instead of IPFS. |
| `VITE_BUSINESS_NAME` | No | Default merchant name on links (`Hushbook Studio`). |
| `VITE_BSC_EXPLORER` | No | Defaults to `https://bscscan.com`. |

The app shows a warning banner when it detects the public dataseed RPC fallback.

---

## 10. BNB Chain deployments (official 0xbow contracts)

Hushbook deploys **no contracts of its own**. These are the production Privacy Pools v2 deployments on BNB Smart Chain (chainId 56):

| Contract | Address |
|---|---|
| PoolVault (UUPS proxy) | `0x0Eb42804BF897662aF851370eaeAdcDBEC1b97ed` |
| Entrypoint | `0xca1e072236D231130059eeA6Bfceb7F4e9a1F0C3` |
| Keystore | `0x6E463391c79b7e1A88eF26E0B023f9A6C9938a71` |
| ASPRegistry | `0x259C0BEa1d783c202509BD3b2688d23b8AEf58B0` |
| PrivacyPoolRelay | `0x01a8Fa4dbb60187aD8d3c3d08E7Fb8C14198A461` |
| RelaySwaps | `0xd0395c08DD8eA7671a7A65bDca8E473e8E8260a8` |
| Deposit verifier | `0x49Ab3f48Ff9fa603EE81E5f28eB4214798E29862` |
| Ragequit verifier | `0x687059Fc9C2488f333e06aa72CBea7E4b1D05B57` |
| ppUSDT (yield share) | `0x6C17bE9c864254CA4b2d36223f31AdE94B4d64c2` |
| USDT | `0x55d398326f99059fF775485246999027B3197955` |
| FDUSD | `0xc5f0f7b66764F6ec8C8Dff7BA683102295E16409` |
| PPRouter | `0x9929Ad2Edc2E0B5D59C3f5b2910812D0c8b84E16` |
| ppUSDT zap | `0xc0FBB5D5936a6f089C1B30Ff0Fd0BEAd27b9F766` |
| Aave v3 aBnbUSDT | `0xa9251ca9DE909CB71783723713B21E4233fbf1B1` |

Endpoints: ASP `https://api-v2.0xbow.io` · Relayer `https://v2.fastrelay.xyz` (read `/v1/details` at runtime).

Docs: [Privacy Pools quickstart](https://docs.privacypools.com/introduction/quickstart) · [SDK](https://docs.privacypools.com/sdk) · [BNB deployment](https://docs.privacypools.com/deployments/bnb) · [SDK repository](https://github.com/0xbow-io/privacy-pools-v2-monorepo)

---

## 11. Running the end-to-end demo (BNB mainnet)

> BNB Chain has no Privacy Pools testnet deployment; the demo runs on **BNB mainnet** with small amounts. Budget roughly 0.05 BNB for gas plus the asset amounts below.

1. **Set your archive RPC** in `.env.local` (`VITE_BSC_RPC_URL`). Restart `npm run dev`.
2. **Business wallet**: fund with BNB for gas + at least 10 FDUSD. Connect, sign in, register the private account (two transactions). Go to **Treasury** and shield FDUSD (minimum 10). Wait for the ASP to attest the note (often under an hour, up to 7 days). Click **Sync notes** until the note is Active.
3. **Create an invoice** in **Invoices** (minimum 10 FDUSD). Copy the payment link.
4. **Client wallet** (use a second browser profile or incognito): open the link, connect, sign in.
   - `Pay from wallet` works without a pool balance or registration (public deposit).
   - `Pay privately` needs a registered account and an active FDUSD note.
5. **Business**: click **Sync payments** in Invoices. The invoice flips to Paid.
6. **Receipt**: click **Receipt** to download the JSON, then **Verify** (or open **Audit** and paste/upload the JSON). All three checks should pass.
7. **Contractor payout**: the contractor wallet must register a viewing key first. Then use **Payouts** to send a private FDUSD or ppUSDT transfer.
8. **Yield**: in **Treasury**, wrap at least 10 USDT into ppUSDT. After attestation, the balance shows shares and a `previewRedeem` USDT value. Use **Withdraw ppUSDT → USDT** to exit to a public address.

### Demo video outline (≤ 3 minutes)

- `0:00–0:20` Problem: public ledgers expose client lists, rates and runway.
- `0:20–0:40` Solution: Hushbook, private invoicing and payouts on BNB Chain with Privacy Pools v2.
- `0:40–1:20` Business creates an invoice; client pays privately; show the BscScan transaction with no in-pool amount/parties; business discovers the payment.
- `1:20–1:50` Business pays a contractor privately; Treasury shows idle USDT earning ppUSDT yield.
- `1:50–2:20` Accountant verifies a receipt onchain; explain selective disclosure and what still leaks.
- `2:20–2:50` Architecture, SDK calls and official contract addresses.
- `2:50–3:00` Roadmap and close.

---

## 12. Testing

```bash
npm run typecheck
npm test                 # 13 unit tests for codec, note selection, reconciliation, receipts
npm run smoke:session    # builds a real BNB-chain PoolSession from live /v1/details
npm run smoke:browser    # Vite + headless Chrome + mock wallet: key derivation + session UI
npm run build
```

`smoke:session` and `smoke:browser` do not send transactions and need no funds. `smoke:browser` requires Chrome at the default Windows path or `CHROME_PATH` set.

---

## 13. Privacy model

### Stays private

- Sender, recipient and amount of an in-pool transfer.
- Client list and invoice relationships when clients pay privately.
- Contractor rates and shielded balance composition.
- Other payments and notes in the account.
- Which deposit a later spend came from, subject to anonymity-set size.
- Anything beyond the single payment covered by a shared receipt.

### Can still leak

- Deposits show the depositor and amount (including `Pay from wallet`).
- Withdrawals show destination and amount.
- Keystore registration transactions.
- Relayer sees asset, fee, proof shape, encrypted payloads and request metadata such as IP.
- ASP sees deposit labels and can decline or revoke attestation.
- Timing and amount correlation; BNB Chain's pool anonymity set is smaller than Ethereum's.
- Payment request links carry amount, token and description to the payer; the tag is not authenticated.
- ppUSDT exposes you to Aave and the wrapper's yield fee (up to 20% of yield, never principal).

### Mitigations

- Keep funds in the pool between receipt and payout.
- Use private transfer when the payer has a shielded balance.
- Avoid unique amounts; bucket in standard share amounts for yield.
- Never reuse withdrawal addresses.
- Share per-payment receipts instead of viewing keys.
- Use client-side proving; never persist derived keys or the session object.
- Use an archive RPC you trust; do not log note secrets.
- Disclose the BNB anonymity-set size honestly.

Full threat model: [Privacy Pools threat model](https://docs.privacypools.com/introduction/threat-model).

---

## 14. Known limitations

- **BNB mainnet only.** Privacy Pools v2 has no BNB testnet deployment in the docs.
- **ASP latency.** A deposit note is `PENDING` until attested. The demo requires pre-funding and waiting; the UI explains this.
- **FDUSD relayer support.** Live `/v1/details` listed FDUSD on 2026-12-22; the docs previously said it was not relayer-listed. Verify with a small live quote/transfer before recording.
- **No swaps in the MVP.** Swap-and-deposit / reshield / withdraw-and-swap are stretch goals; the MVP focuses on payment requests, transfers, yield and receipts.
- **No batch payouts.** Transfers are one recipient per transaction; the SDK supports up to 5 inputs/outputs per proof.
- **Local-only books.** Invoice metadata and receipts live in browser storage. There is no multi-device sync or team login.
- **Local state is sealed at rest.** Note and payment-request state, and the invoice book, are encrypted in localStorage (XChaCha20-Poly1305, scrypt-derived key) under a key derived from your wallet signature that lives only in memory. Plaintext data written by earlier versions is migrated and removed on first sign-in. Receipts you export still contain a `noteSecret`, so treat those files as sensitive.
- **Invoice links are signed by the merchant wallet.** Checkout verifies the signature, shows the signer address, refuses unsigned or edited links, and only accepts allow-listed tokens. A signature proves who issued the link, not that the signer is who they claim to be: payers must recognise the address.
- **Paid means spendable.** An invoice shows "Awaiting ASP" until the ASP attests the payment, and only then "Paid". Overpayments are accepted, partial payments are shown, and extra qualifying payments are flagged.
- **No fiat off-ramp, KYC, or custody.** Hushbook is non-custodial.
- **Recipient registration.** Private transfers require the recipient to have registered a viewing key. Unregistered contractors can be paid through a payment request link instead.
- **Anonymity set.** Privacy depends on pool volume; BNB Chain's v2 pool is newer than Ethereum's.
- **Browser proving performance.** Proof generation can take tens of seconds and the bundle is large. Web-worker proving and same-origin artifact hosting are production improvements.
- **Payment request links are bearer links.** Anyone with the link can pay the request; do not post it publicly.

---

## 15. Future roadmap

- Batch contractor payouts and recurring invoices/subscriptions.
- ppUSDT-denominated invoices and reshield/swap-and-deposit for FDUSD proceeds.
- Viewing-key disclosure flow for full-account audits.
- Stealth withdrawals for fiat off-ramp.
- Encrypted local storage with a passkey-derived key and account export/import.
- Web-worker proving and CDN-hosted circuit artifacts.
- Optional invoice metadata sync with end-to-end encryption.
- Multi-asset support as the BNB Chain pool enables more assets.

---

## 16. Hackathon submission checklist

- [ ] Public GitHub repository (this repo)
- [ ] App website URL (deploy `dist/` to Vercel or any static host)
- [ ] X post introducing Hushbook
- [ ] Video pitch (≤ 3 minutes)
- [ ] Short write-up: user problem, SDK features used, what stays private (this README + Privacy page)
- [ ] Contract addresses for any contracts deployed — **none deployed**; official 0xbow addresses listed above
- [ ] BNB Chain mainnet transaction hashes for the demo (add below)

### Demo transaction hashes

| Action | Transaction |
|---|---|
| Keystore registration (2 txs) | _add after funded run_ |
| FDUSD deposit | _add after funded run_ |
| Invoice payment (private or wallet) | _add after funded run_ |
| Contractor payout | _add after funded run_ |
| USDT → ppUSDT yield deposit | _add after funded run_ |

---

## 17. Security notes

- Never commit `.env.local`, private keys, seed phrases, or exported note state.
- A receipt contains the note's `noteSecret`; it reveals that single payment to anyone who reads it. Share it only with the intended auditor.
- A compromised viewing key reveals incoming notes but not spending. A compromised wallet key re-derives all protocol keys; move funds to a fresh wallet.
- This is hackathon software. Review the code and the official Privacy Pools audits before using it with meaningful value.

---

## 18. Attribution and licenses

- Privacy Pools v2 SDK: MIT (`@0xbow/privacy-pools-v2-sdk`); contracts BUSL-1.1, circuits/relayer GPL-3.0-or-later. See the [monorepo](https://github.com/0xbow-io/privacy-pools-v2-monorepo).
- The wallet-pay note-data recipe follows the official v2 frontend's `buildPaymentRequestDepositNoteData` pattern (CC BY-NC 4.0 app; this repo re-implements the pure recipe against the SDK).
- Hushbook application code: MIT, copyright (c) 2026 Abbagigo13. See [LICENSE](LICENSE) and [NOTICE](NOTICE).
- In-app legal pages: Privacy Policy (`#/privacy-policy`) and Terms of Use (`#/terms`). They are plain-language templates, not legal advice; have a lawyer review them before commercial use.
