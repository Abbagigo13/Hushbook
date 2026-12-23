# AGENTS.md — Working in the Hushbook repository

This file tells coding agents how to work in this repo without breaking the Privacy Pools v2 integration.

## Read first

1. `README.md` — product overview, setup, demo script, limitations.
2. `SPEC.md` — requirements, data model, acceptance criteria.
3. `IMPLEMENTATION_PROMPT.md` — self-contained build brief and SDK pitfalls.
4. `architecture.md` — runtime flows, trust boundaries, file map.
5. `security.md` — threat model, key handling, privacy leaks.
6. `testing.md` — test strategy and commands.

## What this project is

**Hushbook** is a private invoicing, contractor payout, treasury, and audit-receipt app for crypto-native service businesses on **BNB Smart Chain (chainId 56)**. It is built for the **BNB Privacy Hackathon — Privacy Pools v2 track**.

- Frontend: Vite 5 + React 18 + TypeScript strict + React Router (`HashRouter`) + viem.
- SDK: `@0xbow/privacy-pools-v2-sdk` **1.2.0**, vendored at `vendor/privacy-pools-v2-sdk-1.2.0.tgz`.
- No backend. No custom smart contracts. No server-side keys or note secrets.
- Primary invoice asset: **FDUSD**. Yield asset: **ppUSDT** (USDT → ppUSDT via PPRouter/Aave v3).

## Commands

```bash
npm install
npm run dev            # Vite dev server on http://localhost:5173
npm run typecheck      # tsc --noEmit
npm test               # Vitest unit tests
npm run build          # typecheck + production build
npm run check          # typecheck + test + build
npm run smoke:session  # builds a real BNB PoolSession from live /v1/details (no funds)
npm run smoke:browser  # Vite + headless Chrome + mocked wallet (no funds)
```

Run `npm run check` before declaring work complete. Run `npm run smoke:browser` when touching session, SDK config, or onboarding.

## Repository map

| Path | Responsibility |
|---|---|
| `src/lib/constants.ts` | BNB chain ID, official 0xbow addresses, token addresses, env defaults, ABIs, public-RPC warning flag |
| `src/lib/secretDerivationPayload.ts` | Exact EIP-712 payload for key derivation; purpose string must stay byte-for-byte stable |
| `src/lib/sdk.ts` | Key derivation, relayer details, session builder, circuit artifact loader, manifest normalization, wallet-pay note data, tx submit helper |
| `src/lib/wallet.ts` | Injected EIP-1193 connect, BSC switch/add, viem clients, `eth_signTypedData_v4`, wallet events |
| `src/lib/invoices.ts` | Invoice types/store, share-link encode/decode, expiry, note selection, reconciliation, receipt note lookup |
| `src/lib/receipts.ts` | Receipt build/parse/verify with injected hash + readCommitment |
| `src/lib/format.ts`, `codec.ts`, `errors.ts` | Formatting, base64url, friendly errors |
| `src/context/SessionContext.tsx` | Wallet/session lifecycle, keystore registration, note sync, account export, business name |
| `src/components/AppLayout.tsx` | Nav, wallet controls, session/registration/sync/RPC banners |
| `src/components/ui.tsx`, `icons.tsx` | UI primitives, onboarding panel, proof progress |
| `src/components/ParticleField.tsx` | Canvas particle network behind the landing page (reduced-motion aware) |
| `src/pages/*` | Landing, DocsOverview, Overview, Invoices, Checkout, Payouts, Treasury, Audit, Privacy |
| `src/styles.css` | Hand-written design system; do not add a UI framework |
| `scripts/smoke-session.mjs` | Node smoke test for session config and yield derivation |
| `scripts/browser-smoke.mjs` | Playwright-core + system Chrome + mock EIP-1193 provider smoke test |
| `public/favicon.svg` | Brand mark |

## Non-negotiable integration rules

1. **Use the vendored SDK 1.2.0** (`@0xbow/privacy-pools-v2-sdk`). Do not switch to the monorepo main branch or a prerelease tarball without re-verifying against the BNB production verifiers.
2. **Pass the BNB deployment explicitly.** The SDK's `DEPLOYMENTS` map only carries Sepolia.
   - PoolVault `0x0Eb42804BF897662aF851370eaeAdcDBEC1b97ed`
   - Entrypoint `0xca1e072236D231130059eeA6Bfceb7F4e9a1F0C3`
   - Keystore `0x6E463391c79b7e1A88eF26E0B023f9A6C9938a71`
   - ASPRegistry `0x259C0BEa1d783c202509BD3b2688d23b8AEf58B0`
   - RelaySwaps `0xd0395c08DD8eA7671a7A65bDca8E473e8E8260a8`
   - `deploymentBlock: "0x71DEBE0"` (keystore deployment block 119401440)
3. **Read relayer config at runtime.** Fetch `${VITE_RELAYER_URL}/v1/details`, find chain id 56, use `relayerInfoFromDetails`, and call `.withRelayerDetails(details)`. This derives RelaySwaps and the ppUSDT yield deployment. Do not hardcode processor addresses from docs.
4. **Keep the circuit manifest normalization.** SDK 1.2.0 `DEFAULT_CIRCUIT_MANIFEST` sha256 digests lack `0x`; the builder schema requires `0x`. `src/lib/sdk.ts` normalizes them before passing. Do not remove it.
5. **Yield typing.** `PoolSessionBuilder.create()` returns base `PoolSession` in types; cast to `EvmPoolSession` to access `yieldFor`.
6. **Wallet pay recipe.** Build the request-tagged `noteData` with `NoteComputationService.computePrecommitment`, `computeLabel`, and `generatePaymentRequestNoteData(payload, request.paymentPubKey, request.tag)`, then `prepareDepositFor({ tokenId, value, noteAddressHash, noteData, depositSecret })` + `executeDeposit`. Never pass `paymentPubKey` as `discoveryData.publicViewingKey`.
7. **Yield deposit/withdraw persistence.** After yield deposit, call `session.addNotes([{ pendingNote, txHash }])`; after yield withdraw, add change notes and `markNotesSpent`. Wrap local persistence in try/catch — discovery is the backstop.
8. **Receipts.** Use `PoseidonHashService.create()`; hash `[owner, secret]`, `[noteAddressHash, tokenId, value, "0x0"]`, `[precommitment, label]`; compare with `BigInt`; read `PoolVault.commitments(commitment)` and require non-zero.
9. **Note selection.** Max 5 inputs; prefer a single note that covers the amount; otherwise group by label. Never spend `PENDING` notes.
10. **Keys.** Derive only in memory. Never persist derived keys or the session object. Never log `exportAccount()`, `noteSecret`, or receipts containing secrets.

## Code and UX conventions

- TypeScript strict mode; keep `npm run typecheck` clean.
- Use existing UI primitives in `src/components/ui.tsx` and CSS variables in `src/styles.css`.
- Preserve the "confidential ledger" visual direction: warm paper, ink, moss, rust, gold, Instrument Serif + Inter + IBM Plex Mono.
- Every core action needs loading, empty, error, pending, and success states.
- Never fabricate stats, transaction hashes, testimonials, or live-demo results.
- Label public vs private payment modes clearly. Do not claim a public wallet deposit is private.
- Use `HashRouter` so payment links (`#/pay/...`) work on static hosts without rewrites.
- Keep `Hackathon.md` untouched; it is the user's personal master prompt.

## SDK source of truth

When unsure about an API, inspect:

```text
node_modules/@0xbow/privacy-pools-v2-sdk/dist/index.d.ts
node_modules/@0xbow/privacy-pools-v2-sdk/dist/core-sdk.d.ts
```

Official docs:

- https://docs.privacypools.com/introduction/quickstart
- https://docs.privacypools.com/sdk
- https://docs.privacypools.com/deployments/bnb
- https://github.com/0xbow-io/privacy-pools-v2-monorepo

## Known pitfalls

- Public `bsc-dataseed.binance.org` does **not** serve `eth_getLogs`; note discovery needs an archive RPC. The app warns when the fallback is active.
- BNB Chain has no Privacy Pools testnet deployment; the funded demo is **BNB mainnet only**.
- ASP attestation can take under an hour up to 7 days. Pre-fund and pre-deposit before recording.
- FDUSD was listed by the live relayer on 2026-12-22 despite older docs; verify with a small live quote/transfer before relying on it.
- `VITE_*` variables are embedded in the client bundle. Never put a secret in a `VITE_` variable.
- Local note state is stored by the SDK in browser localStorage (cleartext in the current MVP). Treat the browser profile as sensitive.

## Git / change discipline

- Do not commit, amend, push, or open PRs unless the user explicitly asks.
- Do not commit `.env.local`, private keys, seed phrases, exported note state, or receipts.
- If you change behavior, update `README.md`, `SPEC.md`, `architecture.md`, `security.md`, or `testing.md` as appropriate.
