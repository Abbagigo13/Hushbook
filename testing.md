# Hushbook — Testing Guide

Hushbook has four layers of verification: static typecheck, unit tests for pure logic, no-funds smoke tests for SDK/browser integration, and a funded BNB mainnet acceptance run.

## 1. Commands

```bash
npm run typecheck      # tsc --noEmit
npm test               # Vitest unit tests
npm run smoke:session  # live /v1/details + BNB PoolSession build (no funds)
npm run smoke:browser  # Vite + headless Chrome + mocked EIP-1193 wallet (no funds)
npm run build          # typecheck + production Vite build
npm run check          # typecheck + test + build
```

Run `npm run check` before declaring work complete. Run both smoke tests when touching session setup, SDK config, key derivation, relayer details, circuit artifacts, or onboarding.

## 2. Unit tests

File: `src/lib/__tests__/hushbook.test.ts` (Vitest, Node environment).

Current coverage (13 tests):

| Area | What is tested |
|---|---|
| Formatting (`format.ts`) | 18-decimal parsing/formatting, hex amount conversion, empty/zero/invalid input rejection, address shortening |
| Codec (`codec.ts`) | UTF-8 base64url round-trip |
| Share links (`invoices.ts`) | Invoice share payload encode/decode, damaged-link rejection |
| Note selection (`invoices.ts`) | Single-note preference, multi-note selection from one label, ignoring pending and other-asset notes |
| Reconciliation (`invoices.ts`) | Matching a fulfilled payment request + discovered note to mark an invoice paid; leaving unmatched invoices open |
| Receipts (`receipts.ts`) | Building/parsing a receipt, verifying three checks with injected hash/readCommitment, detecting a tampered label |

### Design notes

- Unit tests never touch the network, wallet, or browser storage.
- Receipt verification is tested by injecting a deterministic `hash` and `readCommitment` into `verifyPaymentReceipt`.
- Invoice reconciliation is tested with a synthetic `AccountExport` shape matching the SDK's exported notes and payment-request records.
- If you add logic to `invoices.ts`, `receipts.ts`, `format.ts`, or `codec.ts`, add a pure unit test for it.

### Adding a test

Put new tests under `src/lib/__tests__/*.test.ts`. Import the pure helper directly. Avoid importing React components or the live SDK in unit tests unless you are only using types/enums.

## 3. Session smoke test (no funds)

Script: `scripts/smoke-session.mjs` → `npm run smoke:session`.

What it does:

1. Fetches `https://v2.fastrelay.xyz/v1/details` and selects chain 56.
2. Builds a `RelayerInfo` with `relayerInfoFromDetails`.
3. Derives deterministic protocol keys from a dummy 65-byte signature (valid `v = 0x1b`) so no wallet is needed.
4. Builds a `PoolSession` with:
   - the explicit BNB Chain deployment addresses;
   - `deploymentBlock: "0x71DEBE0"`;
   - memory storage;
   - IPFS circuit gateways + normalized `DEFAULT_CIRCUIT_MANIFEST`;
   - `.withRelayerDetails(details)`.
5. Prints the relayer signer/processor, session chain ID, derived yields, and whether `yieldFor(ppUSDT)` resolves.

Expected output:

```text
relayer: 0x9e2f1B234953F46c6091636290E9035618EA3C07 processor: 0x01a8Fa4dbb60187aD8d3c3d08E7Fb8C14198A461
session chainId: 56
yields: [ { chainId: 56, underlying: 'USDT' } ]
yieldFor ppUSDT: true
```

This test catches deployment/config drift, relayer-detail parsing regressions, yield derivation failures, and the SDK manifest digest prefix issue.

It does not generate proofs or send transactions. It requires network access to the relayer.

## 4. Browser smoke test (no funds)

Script: `scripts/browser-smoke.mjs` → `npm run smoke:browser`.

Prerequisites: Chrome installed. Default path is `C:\Program Files\Google\Chrome\Application\chrome.exe`; override with `CHROME_PATH`.

What it does:

1. Spawns Vite on `127.0.0.1:5173` (make sure nothing else is using that port).
2. Launches headless Chrome via `playwright-core`.
3. Injects a mocked `window.ethereum` that:
   - returns a fixed account for `eth_requestAccounts` / `eth_accounts`;
   - returns `0x38` for `eth_chainId`;
   - returns a **real EIP-712 signature** for `eth_signTypedData_v4`, precomputed in Node with viem for the same derivation payload.
4. Opens `/#/app`, clicks **Connect wallet**, waits for **Sign in**, clicks it.
5. Waits for the Overview (`Shielded FDUSD`, `Shielded ppUSDT`) and checks the body includes the expected session UI.
6. Opens the landing page, confirms the `canvas.particle-field` particle field renders, clicks **Docs**, and confirms the `/docs/overview` documentation page loads.
7. Fails on any `pageerror` or `console.error`.
8. Saves `shot-session.png` for inspection.

Expected output:

```text
session UI ready: true
console/page errors: 0
```

The mocked wallet intentionally cannot send transactions. The test verifies browser bundling/polyfills, key derivation, session construction, relayer details, ASP/yield wiring, and the onboarding UI without spending funds. Note sync may still be in progress because the default RPC is the public dataseed; set `VITE_BSC_RPC_URL` to test sync behavior.

## 5. Funded BNB mainnet acceptance run

This is the final manual test before recording the demo. Use three separate wallets/profiles (business, client, contractor).

### Preconditions

- `.env.local` has an archive BSC RPC.
- Business wallet has ≥ 0.05 BNB, ≥ 10 FDUSD, ≥ 10 USDT.
- Client wallet has BNB + FDUSD (wallet pay) or an active shielded FDUSD note (private pay).
- Contractor wallet has BNB.
- Allow time for ASP attestation (under an hour up to 7 days). Pre-fund and pre-deposit early.

### Checklist

| # | Step | Expected result |
|---|---|---|
| 1 | Business connects wallet on chain 56 | Address shown; no chain warning |
| 2 | Business signs EIP-712 | Session ready; no gas spent |
| 3 | Business registers keystore | Two transactions confirmed; registered pill |
| 4 | Business shields ≥ 10 FDUSD in Treasury | Deposit tx hash; note appears as Pending ASP |
| 5 | Business clicks **Sync notes** after attestation | FDUSD note becomes Active; balance updates |
| 6 | Business creates ≥ 10 FDUSD invoice | Share link generated; invoice listed as Open |
| 7 | Client opens link and signs in | Invoice preview shows merchant, number, amount, description |
| 8 | Client uses **Pay from wallet** | Deposit tx hash; page shows Payment sent |
| 9 | Business clicks **Sync payments** | Invoice flips to Paid; paid tx hash shown |
| 10 | Business downloads receipt | `INV-...-receipt.json` saved |
| 11 | Auditor opens Audit and verifies receipt | All three checks pass: noteAddressHash, commitment, on-chain |
| 12 | Client with shielded FDUSD pays a second invoice privately | Private tx hash; no in-pool amount/parties visible on BscScan |
| 13 | Contractor registers viewing key | Registered pill on contractor wallet |
| 14 | Business pays contractor privately | Payout tx hash; contractor sees note after sync |
| 15 | Business wraps ≥ 10 USDT into ppUSDT | Deposit tx hash; ppUSDT shares shown with USDT `previewRedeem` value |
| 16 | Business withdraws ppUSDT to a public address | Withdraw tx hash; recipient receives USDT above the slippage floor |
| 17 | Negative: pay an unregistered address | Friendly `RecipientViewingKeyUnregistered` message |
| 18 | Negative: use an expired/edited link | Expired/invalid link state; pay buttons disabled |
| 19 | Negative: inspect a wallet deposit on BscScan | Depositor address and amount are public; privacy page wording matches |

Record the transaction hashes in `README.md` under "Demo transaction hashes".

## 6. Static checks

`npm run typecheck` covers all TypeScript in `src/` under strict mode. `npm run build` runs the typecheck again and produces the production bundle.

Expected build warnings (non-blocking):

- `fs/promises` and `vm` are externalized for browser compatibility by Vite; the browser paths used by Hushbook do not call them.
- The main bundle is large (~4.4 MB, mostly the SDK/crypto stack). Code-splitting and web-worker proving are roadmap items.

## 7. Test design constraints

- Never put real private keys, seed phrases, or exported note state in tests or fixtures.
- Do not send mainnet transactions from automated tests in this repo.
- Do not assert fabricated transaction hashes or fake "verified" results.
- Keep `verifyPaymentReceipt` dependency-injected so it stays unit-testable.
- Keep the browser smoke mock limited to read/sign methods; it must not pretend to submit transactions.

## 8. Troubleshooting

| Problem | Fix |
|---|---|
| `smoke:browser` cannot find Chrome | Set `CHROME_PATH` to your Chrome executable. |
| Port 5173 already in use | Stop the existing Vite process or change the port in `vite.config.ts` and the smoke script. |
| Browser smoke times out waiting for Overview | Check that `/v1/details` is reachable and that the mocked signature matches `buildSecretDerivationPayload`. |
| Session smoke fails on `/v1/details` | Relayer may be down or changed its response shape; inspect `https://v2.fastrelay.xyz/v1/details` and the SDK's `relayerInfoFromDetails`. |
| Unit test imports fail | Run `npm install`; ensure Vitest is using the project Vite config. |
| Note sync hangs in browser | Public RPC cannot serve `eth_getLogs`; set `VITE_BSC_RPC_URL` to an archive RPC. |
