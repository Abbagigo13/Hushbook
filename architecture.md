# Hushbook — Architecture

## 1. Overview

Hushbook is a client-side React application on top of the Privacy Pools v2 TypeScript SDK. It has no backend and deploys no smart contracts. All keys, proofs, note state, invoice metadata and receipts live in the user's browser. The only network dependencies are BNB Chain RPC, the 0xbow ASP, the 0xbow relayer, IPFS (or a static circuit host), and BscScan for links.

```text
┌──────────────────────────────────────────────────────────────────────┐
│ Browser (Vite + React + TypeScript, HashRouter)                     │
│                                                                      │
│  Pages                                                               │
│   Landing · Overview · Invoices · Checkout · Payouts · Treasury      │
│   Audit · Privacy                                                    │
│                                                                      │
│  SessionContext                                                      │
│   wallet connect · EIP-712 key derivation · PoolSession lifecycle    │
│   keystore registration · note sync · account export · business name │
│                                                                      │
│  lib/                                                                │
│   sdk.ts · wallet.ts · invoices.ts · receipts.ts · format.ts         │
│   codec.ts · errors.ts · constants.ts · secretDerivationPayload.ts   │
│                                                                      │
│  Storage                                                             │
│   SDK LocalStorageService (notes + payment requests)                 │
│   App localStorage (invoices, business name, locally-paid flags)     │
│   sessionStorage (last exported receipt)                             │
└───────────────┬──────────────────────────────┬───────────────────────┘
                │                              │
                │ HTTPS / JSON-RPC             │ HTTPS
                ▼                              ▼
┌───────────────────────────┐   ┌──────────────────────────────────────┐
│ BNB Smart Chain (56)      │   │ 0xbow production services            │
│ PoolVault · Entrypoint    │   │ ASP  api-v2.0xbow.io                 │
│ Keystore · ASPRegistry    │   │ Relayer v2.fastrelay.xyz             │
│ PrivacyPoolRelay          │   │ IPFS gateways (circuit artifacts)    │
│ RelaySwaps · PPRouter     │   └──────────────────────────────────────┘
│ ppUSDT / Aave v3          │
└───────────────────────────┘
```

## 2. Routes

| Route | Component | Notes |
|---|---|---|
| `/` | `Landing` | Public marketing page with live particle field and Docs link |
| `/docs/overview` | `DocsOverview` | In-app documentation overview (sidebar sections, SDK features, privacy, deployments) |
| `/docs`, `/overview` | redirect | Redirect to `/docs/overview` |
| `/app` | `Overview` | Balances, invoice counts, quick actions, recent notes |
| `/app/invoices` | `Invoices` | Create invoice, share link, reconcile, receipts |
| `/app/payouts` | `Payouts` | Private transfer to a registered recipient |
| `/app/treasury` | `Treasury` | FDUSD deposit, USDT→ppUSDT, ppUSDT→USDT |
| `/app/audit` | `Audit` | Receipt paste/upload + verification |
| `/app/privacy` | `Privacy` | Privacy model, threat model, deployments |
| `/pay/:encoded` | `Checkout` | Public invoice link; wallet pay or private pay |
| `/audit`, `/privacy` | redirect | Redirect to `/app/audit`, `/app/privacy` |
| `*` | `NotFound` | 404 |

`HashRouter` is used so `/pay/:encoded` links work on static hosts without rewrite rules. The encoded payload is in the URL fragment and is never sent to a server.

## 3. Runtime flows

### 3.1 Session bootstrap

1. `connect()` requests accounts via the injected EIP-1193 provider, switches/adds BNB Smart Chain if needed, and creates a viem `walletClient` (injected transport) and `publicClient` (`VITE_BSC_RPC_URL`).
2. `signIn()` builds the exact EIP-712 payload from `src/lib/secretDerivationPayload.ts` and asks the wallet to sign it via `eth_signTypedData_v4`.
3. `deriveProtocolKeys()` calls `CryptoService.deriveKeysFromSignature` with the signature, signer address, address hash, and `revocableKeyIndex: "0x0"`.
4. `fetchRelayerChainDetails()` reads `${VITE_RELAYER_URL}/v1/details` and selects chain 56.
5. `buildSession()` calls `PoolSessionBuilder.fromConfig(...)` with the BNB deployment, `deploymentBlock: "0x71DEBE0"`, local storage prefix, and the viem wallet interactor. It calls `.withRelayerDetails(details)` to derive RelaySwaps and the ppUSDT yield deployment, and either `.withCircuitArtifacts(...)` (local URL) or IPFS gateways + normalized manifest. The result is cast to `EvmPoolSession`.
6. `makeNoteComputationService()` creates a `PoseidonHashService` and `NoteComputationService` for wallet-pay note data and receipt verification.
7. `isKeystoreRegistered()` checks the keystore; the UI prompts registration when false.
8. A background `discoverNotes()` + `exportAccount()` sync runs; results populate `notes` and `accountExport` in memory.

Derived keys and the session object are never written to storage. On reload the user signs again.

### 3.2 Invoice creation

1. `Invoices` validates amount (≥ 10 FDUSD) and metadata.
2. `session.generatePaymentRequest({ amount, tokenId: FDUSD })` creates a public `PaymentRequest` (paymentId, noteAddressHashes, amount, tokenId, tag, paymentPubKey, optional expiresAt) and persists the recipient-side private record via the SDK storage adapter.
3. The app creates an `Invoice` record in localStorage under `hushbook:invoices:<owner>`.
4. `encodeInvoiceShare()` wraps public invoice metadata + the public request in base64url JSON; the share link is `${origin}${pathname}#/pay/${encoded}`.

The share payload never contains the owner address, payment private key, or note secrets.

### 3.3 Checkout: wallet pay

`Pay from wallet` uses the SDK's blind deposit-for path so a first-time payer needs no pool balance or registration.

1. Generate a random 32-byte `depositSecret`.
2. `buildWalletNoteData()`:
   - takes `noteAddressHashes[0]` from the public request;
   - computes `precommitment = Poseidon(noteAddressHash, tokenId, value, 0)`;
   - computes `label = Poseidon(precommitment, depositSecret)`;
   - builds `noteData = generatePaymentRequestNoteData({ noteAddressHash, value, tokenId, label }, request.paymentPubKey, request.tag)`.
3. Verify `noteData.hint === request.tag` before sending.
4. `session.prepareDepositFor({ tokenId, value, noteAddressHash, noteData, depositSecret })`.
5. `session.executeDeposit(prepared)` submits approvals (if any) and the deposit transaction, and waits for receipts.

The payer's wallet address and amount are public as a deposit. The recipient's note is encrypted to the request's ephemeral key and tagged for request discovery.

### 3.4 Checkout: private pay

1. Require a registered keystore account.
2. `session.discoverNotes()` returns fresh notes; `selectNotesForAmount()` filters owned, `ACTIVE`, matching token, positive value, and picks inputs (single note preferred, otherwise one label group, max 5 inputs).
3. `session.prepareFulfillPaymentRequest({ paymentRequest, inputCommitments })` reuses the transfer pipeline with the request's `paymentPubKey`, `noteAddressHashes`, and `tag`.
4. `session.relayTransfer(prepared.relayOptions[0])` sends the proof through the relayer.
5. On success, the payer's local change note is persisted by the SDK; the merchant discovers the recipient note on their next sync.

### 3.5 Reconciliation

`syncInvoicesWithAccount(invoices, accountExport)` is pure:

- Finds the payment-request record by `paymentId`.
- Treats it as fulfilled when `status === "FULFILLED"` or `consumedSlots.length > 0`.
- Also looks for an owned note matching one of the request's `noteAddressHashes`, the invoice token, and the exact amount, excluding commitments already used by another paid invoice.
- Marks the invoice paid with `paidNoteCommitment`, `paidTxHash`, `paidAt`, and `paidValue`.

### 3.6 Payout

1. Validate recipient address and amount.
2. Select notes via `selectNotesForAmount()`.
3. `session.prepareTransfer({ inputCommitments, amount, tokenId, recipientDiscoveryData: { evmAddress: recipient } })`.
4. `session.relayTransfer(prepared.relayOptions[0])`.
5. If the recipient has no registered viewing key, the SDK throws `RecipientViewingKeyUnregistered`; the UI maps it to a friendly message.

### 3.7 Treasury: yield deposit

1. `session.yieldFor(ppUSDT)` resolves the ppUSDT deployment derived from `/v1/details`.
2. `yieldSession.deposit.sizeSharesForBudget(budget)` returns `{ shares, underlyingNeeded, maxUnderlyingIn, headroom }`.
3. `yieldSession.deposit.prepareYieldDeposit({ value: shares, maxUnderlyingIn })` returns `approvalTxs`, `depositTx`, `pendingNote`, sizing.
4. The app submits each approval transaction, then the deposit transaction, using the wallet client and waiting for receipts.
5. `session.addNotes([{ pendingNote, txHash }])` persists the pending note (wrapped in try/catch; discovery is the backstop).
6. The note becomes `ACTIVE` after ASP attestation on a later sync.

### 3.8 Treasury: yield withdraw

1. Require registration and an active ppUSDT note.
2. `yieldSession.withdraw.prepareYieldWithdraw({ inputCommitments, amount, amountOut, recipient, slippageBps: 100n })` builds the router transaction, change notes, spent notes, and `minUnderlyingOut`.
3. The app submits `withdrawTx` from the wallet.
4. Persist change notes with `session.addNotes(...)` and mark inputs with `session.markNotesSpent(...)`, wrapped in try/catch.
5. Refresh notes. A later sync reconciles any drift.

### 3.9 Receipt export and audit

1. `findInvoiceNote(accountExport, invoice)` locates the paid note by commitment or request slots.
2. `buildPaymentReceipt({ note, invoice })` creates the JSON receipt, including the note's `noteSecret`, pool address, payment metadata, and invoice metadata.
3. `Invoices` downloads the JSON and stores it in `sessionStorage` as `hushbook:lastReceipt`.
4. `Audit` parses the receipt and calls `verifyPaymentReceipt` with:
   - `PoseidonHashService.hash` for `[owner, secret]` and `[noteAddressHash, tokenId, value, "0x0"]` then `[precommitment, label]`;
   - a viem public client call to `PoolVault.commitments(commitment)`.
5. The UI shows three checks and only declares success when all pass.

## 4. SDK integration details

### Deployment config

`BNB_DEPLOYMENT` in `src/lib/constants.ts` supplies the five addresses the builder needs (`poolAddress`, `entrypointAddress`, `keystoreAddress`, `aspRegistryAddress`, `relaySwapsAddress`). `BNB_DEPLOYMENT_BLOCK = "0x71DEBE0"` covers the keystore deployment block 119401440.

### Relayer details

`fetchRelayerChainDetails()` fetches `/v1/details` and returns the chain 56 entry. `relayerInfoFromDetails()` maps it to `RelayerInfo` (signer address + `contracts.relay` as processor). `.withRelayerDetails(details)` supplies RelaySwaps and the yield deployment list to the builder. This avoids stale hand-copied processor addresses.

### Circuit artifacts

- **Default:** `circuitGatewayUrls` + `normalizeCircuitManifest(DEFAULT_CIRCUIT_MANIFEST)`. The SDK downloads wasm/zkey/vkey from IPFS and verifies sha256 digests.
- **Local:** if `VITE_CIRCUIT_ARTIFACTS_URL` is set, `FetchCircuitArtifacts` fetches `{base}/{circuit}/{circuit}_js/{circuit}.wasm`, `{base}/{circuit}/groth16_pkey.zkey`, and `{base}/{circuit}/groth16_vkey.json`.

`normalizeCircuitManifest` exists because SDK 1.2.0's default manifest digests lack the `0x` prefix that the builder schema requires.

### Payment request storage

The builder uses `persistentStorage: { type: "local", prefix: "hushbook:<owner>" }`. This gives the SDK a shared localStorage-backed storage service for note state and payment-request records. The app's own invoice store is separate and keyed by owner address.

### Yield namespace

The builder returns a base `PoolSession` in its TypeScript signature, but constructs an `EvmPoolSession` at runtime. `src/lib/sdk.ts` casts to `EvmPoolSession` so `yieldFor(token)` is typed. The ppUSDT address is `0x6C17bE9c864254CA4b2d36223f31AdE94B4d64c2`; the SDK's `yieldFor` matches share or underlying address case-insensitively.

## 5. Data model and storage

### App localStorage

| Key | Value |
|---|---|
| `hushbook:businessName` | Merchant display name |
| `hushbook:invoices:<owner>` | Array of `Invoice` records |
| `hushbook:paid:<owner>:<paymentId>` | `"1"` when this browser paid a request |

### App sessionStorage

| Key | Value |
|---|---|
| `hushbook:lastReceipt` | Last exported receipt JSON (includes noteSecret) |

### SDK localStorage

Prefix `hushbook:<owner>` (managed by the SDK's `LocalStorageService` / storage adapters) holds note state, lineages, sync cursor, and payment-request state. This contains note secrets in cleartext in the current MVP.

### Core types

- **`Invoice`:** id, number, owner, clientName, clientEmail?, description, amount, amountBaseUnits (hex), tokenId, tokenSymbol, createdAt, dueDate?, status (`open` | `paid`), paymentRequest, paidNoteCommitment?, paidTxHash?, paidAt?, paidValue?.
- **`InvoiceSharePayload`:** v=1, kind=`hushbook-invoice`, invoiceId, invoiceNumber, merchantName, clientName, description, dueDate?, request.
- **`PaymentReceipt`:** type, version, pool, payment, note, invoice?, verification.
- **SDK `Note`:** noteAddressHash, commitment, value, tokenId, label, status, ownerAddress, noteSecret, isOwned, depositSecret?, createdAtBlock, spentAtBlock, txHash.

## 6. File responsibilities

| File | Responsibility |
|---|---|
| `src/main.tsx`, `src/App.tsx` | React root, providers, routes, scroll-to-top |
| `src/context/SessionContext.tsx` | Wallet/session state machine, key derivation, registration, sync, account export |
| `src/lib/constants.ts` | Chain ID, addresses, tokens, env defaults, ABIs |
| `src/lib/sdk.ts` | Session builder, relayer details, artifacts, manifest normalization, note computation, wallet-pay note data, tx submit |
| `src/lib/wallet.ts` | Injected provider, chain switch/add, viem clients, EIP-712 signing, wallet events |
| `src/lib/invoices.ts` | Invoice store, share codec, expiry, note selection, reconciliation |
| `src/lib/receipts.ts` | Receipt build/parse/verify |
| `src/lib/format.ts` | Amount/date/address formatting, hex conversion |
| `src/lib/codec.ts` | UTF-8 base64url |
| `src/lib/errors.ts` | Friendly error mapping |
| `src/components/AppLayout.tsx` | App chrome, nav, wallet controls, banners |
| `src/components/ui.tsx` | Buttons, cards, pills, callouts, fields, copy/explorer links, proof progress, onboarding |
| `src/pages/*` | Route screens |
| `src/styles.css` | Design system and responsive layout |
| `scripts/smoke-session.mjs` | Node SDK/session smoke test |
| `scripts/browser-smoke.mjs` | Browser + mock-wallet smoke test |

## 7. External dependencies and failure behavior

| Dependency | Provides | If degraded |
|---|---|---|
| BSC archive RPC | Chain reads, `eth_getLogs`, receipts, `commitments` reads | Note discovery fails or stalls; the app shows a sync error and retry. Public dataseed works for calls but not logs. |
| ASP (`api-v2.0xbow.io`) | Association-set leaves, note events, attestation status, public key | Discovery may fall back or fail; deposits stay pending until reachable/attested. |
| Relayer (`v2.fastrelay.xyz`) | Fee quotes, gasless transfer submission, `/v1/details` | Transfers cannot relay; wallet-pay deposits and self-submit yield withdrawals still work. |
| IPFS gateways / static artifacts | Circuit wasm/zkey/vkey | Proof generation fails until artifacts load; use `VITE_CIRCUIT_ARTIFACTS_URL` for local hosting. |
| Aave v3 | Backing for ppUSDT | Yield share value and withdrawal depend on Aave liquidity; reserve pause/freeze can block unwrap. |
| BscScan | Explorer links | Cosmetic only. |

## 8. Design decisions and trade-offs

- **No backend:** maximizes privacy and removes custody, at the cost of local-only books and no multi-device sync.
- **No custom contracts:** reduces audit and deployment risk; relies on official 0xbow deployments and their governance/verifier assumptions.
- **FDUSD + ppUSDT:** FDUSD is a plain stablecoin with both payment-request modes; ppUSDT provides the v2 yield story on BNB Chain. Swaps/reshield are intentionally out of the MVP.
- **HashRouter:** payment links work on any static host with no rewrites; links look like `/#/pay/...`.
- **IPFS artifacts by default:** avoids shipping ~1 GB of circuit artifacts in the repo; local hosting is supported for production.
- **Injected wallet only:** no WalletConnect dependency in the MVP; simpler and keeps the session client-side.
- **Public/private modes labeled explicitly:** the product refuses to describe a wallet deposit as private.
- **Receipts as one-note selective disclosure:** simpler and more privacy-preserving than sharing a viewing key; the trade-off is that the JSON itself carries a `noteSecret`.

## 9. Extension points

- **Swaps/reshield:** add `LiFiSwapQuoteProvider` via `.withSwapQuoteProvider(...)` and build `swapAndDeposit`/`reshield` flows.
- **Batch payouts:** use the SDK's 5×5 transact shapes and label-aware output limits.
- **Viewing-key audit:** use the SDK's viewing-key disclosure methods alongside per-payment receipts.
- **Encrypted storage:** use the builder's `.withEncryptedStorage(...)` with a passkey-derived key.
- **Web-worker proving:** move witness/proof generation off the main thread and host artifacts same-origin.
- **Invoice sync:** add an end-to-end encrypted metadata store if multi-device books are needed.
