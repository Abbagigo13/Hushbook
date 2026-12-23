# Hushbook — Product Specification

## 1. Product definition

- **Name:** Hushbook
- **One-liner:** Private invoicing, contractor payouts, and audit-ready receipts for crypto-native service businesses on BNB Chain.
- **Track:** BNB Privacy Hackathon — Privacy Pools v2.
- **Primary chain:** BNB Smart Chain (chainId 56), production 0xbow deployment.
- **Primary assets:** FDUSD (invoice settlement), USDT → ppUSDT (yield treasury), USDT (yield withdrawal).
- **Status:** MVP implemented in this repository; live mainnet demo requires funded wallets and an archive RPC.

## 2. Problem

Crypto-native agencies, studios and consultancies run their business on transparent wallets. Every invoice, client, rate, contractor payout and treasury balance becomes public competitive intelligence. Custodial payment processors solve checkout but not onchain privacy. Privacy Pools v2 provides private primitives, but not a business workflow.

**Evidence:**
- OpenZeppelin (Jul 2026): public chains expose positions, counterparties and client data; institutions need selective disclosure.
- Bankless (Oct 2026): Privacy Pools v2 adds private payments, payment request links, Aave yield and LiFi swaps; SDK is built to embed.
- GTM 8020 (2026, vendor content): enterprise privacy buyers include PSPs, payroll platforms and OTC desks; they need sender, recipient and amount shielded.
- 0xbow docs already ship Payroll and OTC PoCs, so a generic payroll or OTC clone is not original.

## 3. Target users

- **Primary:** 2–20 person crypto-native agencies, studios, consultancies, and DAOs with contractor payouts.
- **Secondary:** Their clients (payers) and contractors (recipients).
- **Tertiary:** Accountants/auditors who verify per-payment receipts.

## 4. Value proposition

- Get paid without publishing your client list.
- Pay contractors without publishing their rates.
- Keep idle dollars productive without leaving the pool.
- Give an accountant proof of a single payment without handing over a viewing key.

## 5. Core user journeys

1. **Onboarding:** connect wallet → sign EIP-712 → derive keys in memory → build PoolSession → register keystore.
2. **Fund:** shield FDUSD (plain deposit) and/or wrap USDT into ppUSDT (yield deposit). Wait for ASP attestation.
3. **Invoice:** create an FDUSD invoice → `generatePaymentRequest` → share a payment link.
4. **Pay:** client opens link → `Pay from wallet` (public deposit, no onboarding) or `Pay privately` (shielded transfer).
5. **Reconcile:** business syncs notes → request status `FULFILLED` → invoice marked paid.
6. **Payout:** business sends private transfer to a registered contractor.
7. **Treasury:** wrap idle USDT into ppUSDT; withdraw ppUSDT to USDT when needed.
8. **Audit:** export receipt JSON → auditor verifies Poseidon commitment + `PoolVault.commitments` on BNB Chain.

## 6. Functional requirements (MVP)

### Session
- FR-1: Connect an injected EIP-1193 wallet and require BNB Chain (56).
- FR-2: Derive protocol keys from one EIP-712 signature using the SDK's reference payload.
- FR-3: Build a PoolSession with the BNB deployment, live `/v1/details`, IPFS circuit artifacts (or local override).
- FR-4: Check and perform keystore registration.
- FR-5: Persist note state and payment request state locally via the SDK; never persist derived keys or the session object.

### Invoices
- FR-6: Create an FDUSD invoice (min 10 FDUSD) with client, description, amount and optional due date.
- FR-7: Generate a public payment request and encode it into a URL-fragment share link.
- FR-8: List invoices, show status, copy link, remove local invoice.
- FR-9: Reconcile paid invoices from discovered notes and payment-request records.
- FR-10: Export a per-payment receipt and hand off to the Audit page.

### Checkout
- FR-11: Decode the payment link and display merchant, invoice number, client, description, due date, amount.
- FR-12: `Pay from wallet`: build the request-tagged `noteData`, call `prepareDepositFor` + `executeDeposit`.
- FR-13: `Pay privately`: discover notes, select inputs, call `prepareFulfillPaymentRequest` + `relayTransfer`.
- FR-14: Show wallet balance, insufficient balance warning, expired-link state, local paid state, tx hashes.
- FR-15: Label clearly which payment mode is public and which is private.

### Payouts
- FR-16: Validate recipient address and amount.
- FR-17: Select active notes for the chosen asset (FDUSD or ppUSDT), respecting the 5-input cap.
- FR-18: Prepare and relay a private transfer.
- FR-19: Surface a clear message when the recipient has no registered viewing key.

### Treasury
- FR-20: Deposit FDUSD (plain).
- FR-21: Yield deposit USDT → ppUSDT using `sizeSharesForBudget` + `prepareYieldDeposit`; submit approvals then deposit; persist the pending note.
- FR-22: Yield withdraw ppUSDT → USDT using `prepareYieldWithdraw`; submit, persist change notes, mark spent notes; show slippage floor.
- FR-23: Display ppUSDT share balance and USD value via `previewRedeem`.
- FR-24: Display pending ASP notes and Aave/wrapper risk disclosure.

### Audit
- FR-25: Accept receipt JSON by paste or file upload; preload the last exported receipt from sessionStorage.
- FR-26: Recompute `noteAddressHash` and `commitment` with Poseidon; read `PoolVault.commitments` on BNB Chain.
- FR-27: Show pass/fail per check, receipt summary, and what the receipt proves/does not reveal.

### Privacy page
- FR-28: Document private data, leaks, payment-mode differences, threat model, deployments and limitations.

## 7. Non-functional requirements

- NFR-1: Client-side proving only; no server receives note secrets or derived keys.
- NFR-2: Responsive layout down to mobile widths.
- NFR-3: Loading, empty, error, pending and success states for every core action.
- NFR-4: Friendly error mapping for user rejection, ASP pending, quote expiry, unregistered recipient, min amount, chain mismatch, insufficient balance.
- NFR-5: Accessible labels and semantic controls; reduced-motion support.
- NFR-6: TypeScript strict mode; unit tests for pure logic; smoke tests for session and browser.
- NFR-7: No fabricated statistics or fake transaction hashes in the product or docs.

## 8. Architecture

- **Frontend:** Vite + React + TypeScript, hash routing.
- **SDK:** `@0xbow/privacy-pools-v2-sdk` 1.2.0 vendored in `vendor/`.
- **Session:** `PoolSessionBuilder.fromConfig(...).withRelayerDetails(details).create()`, cast to `EvmPoolSession` for `yieldFor`.
- **Circuit artifacts:** IPFS gateways + normalized `DEFAULT_CIRCUIT_MANIFEST`; optional same-origin `/artifacts` via `FetchCircuitArtifacts`.
- **RPC:** archive-capable BSC RPC via `VITE_BSC_RPC_URL` for `eth_getLogs`; public fallback for reads with a visible warning.
- **Storage:** SDK local storage for notes and payment requests; app localStorage for invoices/business name; sessionStorage for the last receipt; no backend.
- **Contracts:** none deployed; official 0xbow BNB Chain addresses.

## 9. Data model

- **Invoice:** id, number, owner, clientName, clientEmail?, description, amount (display), amountBaseUnits (hex), tokenId, tokenSymbol, createdAt, dueDate?, status (`open` | `paid`), paymentRequest (public), paidNoteCommitment?, paidTxHash?, paidAt?, paidValue?.
- **Share payload:** v=1, kind=`hushbook-invoice`, invoiceId, invoiceNumber, merchantName, clientName, description, dueDate?, request (public PaymentRequest).
- **Receipt:** type=`privacy-pools-v2-payment-receipt`, version=`1`, pool, payment, note (including noteSecret), invoice?, verification.
- **Note:** SDK `Note` (commitment, noteAddressHash, value, tokenId, label, status, ownerAddress, noteSecret, isOwned, createdAtBlock, spentAtBlock, txHash).

## 10. Privacy and security

See README §13 and the in-app Privacy page. Key points:
- Private: in-pool transfer sender/recipient/amount, client relationships (private pay), rates, balances, receipt scoping.
- Public/leaks: deposits, withdrawals, registration txs, relayer metadata/IP, ASP labels, timing/amount correlation, payment link contents, Aave exposure.
- Receipts reveal one payment via `noteSecret`; treat as sensitive.
- Never store derived keys or the session object.
- Ragequit is the public recovery path if the ASP denies or revokes attestation.

## 11. Acceptance criteria

- AC-1: `npm run typecheck`, `npm test`, `npm run build` pass.
- AC-2: `npm run smoke:session` builds a BNB PoolSession and derives the ppUSDT yield deployment.
- AC-3: `npm run smoke:browser` reaches the Overview with a mock wallet, zero console/page errors.
- AC-4: A funded business can register, shield FDUSD, create an invoice link, and see it paid after a client pays.
- AC-5: A client can pay from wallet without pool registration; a registered client with an active note can pay privately.
- AC-6: A business can pay a registered contractor privately from an active note.
- AC-7: A business can wrap USDT into ppUSDT and withdraw ppUSDT to USDT.
- AC-8: An accountant can verify an exported receipt with all three checks passing.
- AC-9: The app clearly labels public vs private payment modes and shows the public-RPC warning when applicable.
- AC-10: README includes setup, env vars, official addresses, demo steps, limitations and submission checklist.

## 12. Out of scope (MVP)

Custom contracts, fiat on/off-ramp, KYC, custody, swaps/reshield, batch payouts, stealth withdrawals, multi-device sync, team accounts, server-side invoice storage.

## 13. Roadmap

See README §15.
