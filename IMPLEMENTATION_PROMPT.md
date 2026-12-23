# Hushbook — Implementation Prompt for Coding Agents

You are working on **Hushbook**, a Privacy Pools v2 hackathon project on BNB Smart Chain. Read `README.md` and `SPEC.md` first. Do not invent SDK APIs; inspect `node_modules/@0xbow/privacy-pools-v2-sdk/dist/index.d.ts` when unsure.

## Mission

Build and maintain a browser app that lets a crypto-native service business:

1. derive Privacy Pools v2 keys from one EIP-712 signature;
2. register on the keystore;
3. create FDUSD payment-request invoices and share links;
4. receive payments (wallet deposit or private transfer) and reconcile them;
5. pay registered contractors privately;
6. wrap USDT into ppUSDT yield shares and withdraw to USDT;
7. export per-payment receipts that verify against `PoolVault.commitments` on BNB Chain.

No custom smart contracts. No backend. No server-side keys or note secrets.

## Stack and commands

- Vite 5 + React 18 + TypeScript strict + React Router (HashRouter) + viem 2.45.3.
- SDK: `@0xbow/privacy-pools-v2-sdk` 1.2.0 from `vendor/privacy-pools-v2-sdk-1.2.0.tgz`.
- Commands: `npm run dev`, `npm run typecheck`, `npm test`, `npm run build`, `npm run smoke:session`, `npm run smoke:browser`.
- Before finishing: run `npm run typecheck`, `npm test`, `npm run build`. Run `npm run smoke:browser` if Chrome is available.

## Architecture and file responsibilities

| Path | Responsibility |
|---|---|
| `src/lib/constants.ts` | BNB chain ID, official 0xbow addresses, tokens (FDUSD/ppUSDT/USDT/BNB), env defaults, ABIs, public-RPC warning flag |
| `src/lib/secretDerivationPayload.ts` | Exact EIP-712 payload for key derivation. Purpose string must stay byte-for-byte stable |
| `src/lib/sdk.ts` | `deriveProtocolKeys`, `fetchRelayerChainDetails`, `buildSession`, circuit artifact loader, manifest digest normalization, note computation factory, wallet-pay `buildWalletNoteData`, prepared-tx submit helper |
| `src/lib/wallet.ts` | Injected EIP-1193 connect, BSC switch/add, viem clients, `eth_signTypedData_v4`, wallet event subscriptions |
| `src/lib/invoices.ts` | Invoice types/store, share-link encode/decode, expiry, note selection, active balance sums, reconciliation with `AccountExport`, receipt note lookup |
| `src/lib/receipts.ts` | Receipt build/parse/verify; `verifyPaymentReceipt` takes injected hash + readCommitment for testability |
| `src/lib/format.ts`, `codec.ts`, `errors.ts` | Formatting, base64url, friendly error mapping |
| `src/context/SessionContext.tsx` | Wallet/session lifecycle, key derivation, session build, keystore registration, note sync, account export, business name |
| `src/components/AppLayout.tsx` | App nav, wallet controls, session/registration/sync banners |
| `src/components/ui.tsx`, `icons.tsx` | Buttons, cards, pills, callouts, fields, copy/explorer links, proof progress, onboarding panel |
| `src/pages/Landing.tsx` | Marketing landing page with the "confidential ledger" visual identity |
| `src/pages/Overview.tsx` | Balances (FDUSD, ppUSDT value via `previewRedeem`), invoice counts, quick actions, recent notes |
| `src/pages/Invoices.tsx` | Create invoice/payment request, share link, reconcile, receipt download, verify handoff |
| `src/pages/Checkout.tsx` | Public invoice link: wallet pay + private pay, balance display, expiry/paid states |
| `src/pages/Payouts.tsx` | Private transfer to a registered recipient |
| `src/pages/Treasury.tsx` | FDUSD deposit, USDT→ppUSDT yield deposit, ppUSDT→USDT yield withdraw |
| `src/pages/Audit.tsx` | Receipt paste/upload, Poseidon recomputation, on-chain `commitments` check |
| `src/pages/Privacy.tsx` | Privacy model, threat model, payment-mode differences, deployments |
| `src/styles.css` | Full design system; do not introduce a UI framework |

## Non-negotiable SDK integration details

1. **Deployment:** pass `deployment` explicitly; the SDK's `DEPLOYMENTS` map only lists Sepolia.
   - PoolVault `0x0Eb42804BF897662aF851370eaeAdcDBEC1b97ed`
   - Entrypoint `0xca1e072236D231130059eeA6Bfceb7F4e9a1F0C3`
   - Keystore `0x6E463391c79b7e1A88eF26E0B023f9A6C9938a71`
   - ASPRegistry `0x259C0BEa1d783c202509BD3b2688d23b8AEf58B0`
   - RelaySwaps `0xd0395c08DD8eA7671a7A65bDca8E473e8E8260a8`
   - `deploymentBlock: "0x71DEBE0"` (keystore deployment block 119401440).
2. **Relayer details:** fetch `${VITE_RELAYER_URL}/v1/details`, find chain id 56, build `RelayerInfo` with `relayerInfoFromDetails`, and call `.withRelayerDetails(details)`. This derives RelaySwaps and the ppUSDT yield deployment. Do not hardcode processor addresses from docs.
3. **Circuit manifest bug:** SDK 1.2.0 `DEFAULT_CIRCUIT_MANIFEST` sha256 digests lack `0x`; the builder schema requires `0x`. `src/lib/sdk.ts` normalizes them. Keep this.
4. **Yield typing:** `PoolSessionBuilder.create()` is typed as base `PoolSession`; cast to `EvmPoolSession` to access `yieldFor`.
5. **Wallet pay:** build `noteData` with `NoteComputationService.computePrecommitment`, `computeLabel`, `generatePaymentRequestNoteData(payload, request.paymentPubKey, request.tag)`, then call `prepareDepositFor({ tokenId, value, noteAddressHash, noteData, depositSecret })` and `executeDeposit(prepared)`. Never pass the request's `paymentPubKey` as `discoveryData.publicViewingKey`.
6. **Yield deposit:** `sizeSharesForBudget(budget)` → `prepareYieldDeposit({ value: shares, maxUnderlyingIn })` → submit `approvalTxs` then `depositTx` → `session.addNotes([{ pendingNote, txHash }])`. Wrap local persistence in try/catch; discovery is the backstop.
7. **Yield withdraw:** `prepareYieldWithdraw({ inputCommitments, amount, amountOut, recipient, slippageBps: 100n })` → submit `withdrawTx` → `addNotes(changePendingNotes)` + `markNotesSpent(spentNotes)` → refresh. Wrap persistence in try/catch.
8. **Receipts:** use `PoseidonHashService.create()`; `hash.hash([owner, secret])`, `hash.hash([noteAddressHash, tokenId, value, "0x0"])`, `hash.hash([precommitment, label])`; compare with `BigInt`; read `PoolVault.commitments(commitment)` and require non-zero.
9. **Note selection:** max 5 inputs; prefer a single note that covers the amount; otherwise group by label. Never spend `PENDING` notes.
10. **Keys:** derive only in memory; never write derived keys or the session object to storage. Never log `exportAccount()` or `noteSecret`.

## Design direction

"Confidential ledger": warm paper (`#f2eee3`), ink (`#101411`), moss (`#1f3d2b`), rust (`#b4552d`), gold (`#c9a227`). Instrument Serif for headlines, Inter for UI, IBM Plex Mono for numbers/hashes. Redaction bars, seal motif, subtle ledger lines and floating pills. Avoid generic SaaS and purple web3 gradients. Every interaction needs loading, empty, error, pending and success states.

## Acceptance criteria

- `npm run typecheck`, `npm test`, `npm run build` pass.
- `npm run smoke:session` builds a BNB session and prints the ppUSDT yield deployment.
- `npm run smoke:browser` reaches the Overview with a mock wallet and zero console/page errors.
- Invoice link encodes only public request + invoice metadata; never owner address or secrets.
- Checkout labels public vs private payment and explains what each reveals.
- Receipt verifier shows three checks and does not claim validity when any check fails.
- Privacy page and README honestly list leaks, limitations and the Aave/wrapper risk.
- No fabricated stats, transaction hashes, or testimonials.

## Testing requirements

- Unit tests for formatting, base64url round-trip, share encode/decode, note selection, invoice reconciliation and receipt verify (pass + tamper).
- Session smoke test with live `/v1/details` (no funds).
- Browser smoke test with a mocked EIP-1193 provider that returns a real EIP-712 signature (no funds).
- Manual funded run on BNB mainnet: register → shield FDUSD → invoice → client pay → sync → receipt verify → payout → USDT→ppUSDT → withdraw.

## Pitfalls

- Public `bsc-dataseed` does not serve `eth_getLogs`; note discovery needs an archive RPC. The app warns when the fallback is used.
- ASP attestation can take from under an hour up to 7 days. Pre-fund and pre-deposit before recording the demo.
- BNB Chain has no Privacy Pools testnet; the demo is mainnet only.
- FDUSD was listed by the live relayer on 2026-12-22 despite older docs; verify with a small live quote/transfer.
- `formatAmount` truncates display decimals; never use it for accounting math.
- Keep `HashRouter`; payment links use URL fragments (`#/pay/...`) so static hosts need no rewrites.
