# Hushbook — Security & Privacy Guide

> Hushbook is hackathon software. It has not been independently audited. Do not use it with meaningful value until you have reviewed the code and the official Privacy Pools v2 audits.

## 1. Scope

This document covers:

- key handling and session security;
- the privacy threat model for invoices, payments, payouts, yield and receipts;
- application and dependency risks;
- protocol and smart-contract assumptions inherited from Privacy Pools v2;
- operational security for the funded demo.

It does **not** cover the internal security of 0xbow's ASP, relayer, contracts, circuits, Aave v3, or the user's wallet software.

## 2. Assets to protect

| Asset | Why it matters |
|---|---|
| Derived protocol keys | Nullifying, revocable and viewing keys control spending and note discovery |
| Wallet signing key | Can re-derive all protocol keys |
| Note secrets (`noteSecret`) | Required to spend a note; a receipt reveals one payment to whoever holds it |
| Payment request private state | `paymentPrivKey` and slot secrets let the recipient discover and spend incoming notes |
| Invoice metadata | Client names, emails, descriptions, amounts, due dates |
| Shielded balances | Funds and financial privacy |
| Receipts | Selective disclosure artifacts; sensitive because they include a `noteSecret` |
| Local browser storage | Holds SDK note state and invoice metadata in cleartext in this MVP |

## 3. Key management

- Keys are derived deterministically from one EIP-712 signature using the exact payload in `src/lib/secretDerivationPayload.ts`. The purpose string and domain must remain byte-for-byte stable.
- Derived keys live in React state / memory only. They are never written to localStorage, sessionStorage, logs, analytics, or the network.
- The `PoolSession` object is never persisted. Reloading the page requires a fresh wallet signature.
- The wallet interactor is bound to chain 56 and the connected account; the SDK checks the wallet's account and chain before sending.
- **Wallet compromise:** an attacker with the wallet key can re-derive every protocol key. Move funds to a fresh wallet as fast as possible.
- **Viewing-key compromise:** reveals incoming notes, past and future, but not spending. Migrate to a new wallet for future activity.
- **Revocable key rotation:** supported by the protocol, but rotation is a recovery step, not a panic button; the old keystore root can remain valid for up to 20 minutes (`keystoreRootLiveness` 1200s).

## 4. Privacy model

### 4.1 What stays private

- Sender, recipient and amount of an in-pool transfer.
- Client list and invoice relationships when clients pay privately.
- Contractor rates and the composition of shielded balances.
- Other notes and payments in the account.
- Which deposit a later spend came from, subject to anonymity-set size.
- Anything beyond the single payment covered by a shared receipt.

### 4.2 What is public or observable

| Leak | Detail | Mitigation |
|---|---|---|
| Deposits | Depositor address and amount are public, including **Pay from wallet** | Use private transfer from a shielded balance when sender privacy matters; label wallet pay clearly |
| Withdrawals | Destination address and amount are public | Withdraw to a fresh address; avoid identity-linked destinations; consider stealth withdrawal as a roadmap item |
| Keystore registration | Registration transactions are public | Accepted protocol cost |
| Relayer metadata | Asset, fee, proof shape, encrypted payloads, request metadata such as IP | Use a trusted relayer; consider Tor/anon RPC in future; multiple relayers where available |
| ASP visibility | Deposit labels and pool events; ASP can decline or revoke attestation | ASP cannot decrypt notes or derive nullifiers; ragequit is the public recovery path |
| Timing and amount correlation | Unique amounts and timing can link deposits to spends | Use standard amounts; keep funds in the pool; bucket yield in standard share amounts |
| Anonymity set | Privacy depends on pool volume; BNB Chain's v2 pool is smaller than Ethereum's | Disclose honestly; avoid overpromising |
| Payment request link | Carries amount, token, description, merchant name, note slot hashes, payment key, tag | Treat as a bearer link; do not post publicly; the tag is not authenticated |
| Receipt | Includes the note's `noteSecret`; reveals that one payment | Share only with the intended auditor; deliver over a secure channel |
| ppUSDT yield | Aave position; wrapper fee up to 20% of yield; reserve pause/freeze can block unwrap | Disclose in UI; `previewRedeem` for value; Aave liquidity risk |
| RPC provider | Sees IP, queried addresses, note-event scans, and reads | Use a provider you trust; prefer a privacy-preserving RPC or your own node for real use |
| Browser profile | SDK note state and invoice metadata are stored in cleartext localStorage | Treat the profile as sensitive; use a dedicated profile; roadmap: encrypted storage |

### 4.3 Payment modes

| Mode | On-chain visibility | Requirements |
|---|---|---|
| **Pay from wallet** | Ordinary deposit: payer address and amount public; recipient note private and tagged to the request | No pool balance or keystore registration |
| **Pay privately** | Shielded transfer via relayer: sender, recipient and amount hidden in-pool | Registered account + active note in the invoice asset |

Hushbook must never describe a wallet deposit as private.

## 5. Threat model

| Adversary / failure | Capability | Impact | Mitigation |
|---|---|---|---|
| Honest-but-curious chain observer | Sees deposits, withdrawals, events | Cannot see in-pool transfer sender/recipient/amount or link inputs | Privacy Pools notes + zero-knowledge proofs; disclose anonymity-set limits |
| Malicious or offline ASP | Refuses or revokes attestation; sees labels | Deposit cannot be spent privately until attested; ragequit remains available | Ragequit to recover; liveness-only trust |
| Compromised relayer | Sees asset, fee, proof shape, encrypted payloads, IP; can censor | Cannot steal funds; can refuse to submit | Proof binds destination/route; self-submit paths exist for withdrawals; alternative relayers |
| Compromised viewing key | Reads incoming notes | Privacy loss, not spending | Migrate to a new wallet |
| Compromised wallet key | Re-derives all protocol keys | Full account compromise | Move funds immediately; fresh wallet |
| Tampered payment link | Alters amount, description or request fields | Payer could pay the wrong request | Link is not signed by default; verify with the merchant; future: signed requests / EIP-712 request signature |
| Malicious payer / phantom notes | Sends 0-value or duplicate-slot payments | Should not close a request | SDK's consumed-slot accounting ignores 0-value and duplicate slots |
| Receipt forgery | Tries to alter a receipt | Verifier recomputes Poseidon hashes and checks chain | `verifyPaymentReceipt` fails on any mismatch |
| Trusted setup compromise | Forges proofs | Defeats all on-chain checks | Depends on 0xbow's Groth16 ceremony; review published transcripts before trusting with real value |
| Verifier/governance change | `UPGRADER_ROLE` can swap verifiers | Changes protocol rules | Governance trust assumption; review 0xbow governance |
| Root freshness | ASP root equality; keystore root liveness 20 min | In-flight proofs may need rebuilding; rotation delay | Re-quote/re-prove; retry UX |
| Aave failure | Reserve paused/frozen/underutilized | ppUSDT unwrap may revert; share value at risk | Withdraw shares as shares or redeem to aToken; disclose Aave risk |
| Wrapper owner | Can set fee up to 20% of yield, pause new deposits, rescue non-backing tokens | Fee/yield changes; principal not reachable | Disclose in UI; monitor |
| XSS / malicious dependency | Steals note state or keys from the page | Full compromise | No third-party scripts; keep dependencies pinned; CSP recommended; review before production |
| Lost browser profile | Local note state and payment requests lost | Notes may be unrecoverable without backup | Roadmap: sealed account export/import; recovery through note secrets |

## 6. Application security

### 6.1 Client-side only

- No backend, no database, no server-side keys.
- Proof generation and Poseidon hashing happen in the browser.
- Invoice metadata is stored locally; payment request private state is stored by the SDK in localStorage.

### 6.2 Environment variables

- `VITE_*` variables are embedded in the client bundle and are **public**. Never put a private key, seed phrase, or secret in a `VITE_` variable.
- An RPC API key in `VITE_BSC_RPC_URL` is visible to users. Use a restricted key (domain/origin restrictions, rate limits) and monitor usage.
- ASP and relayer URLs are public endpoints.

### 6.3 Local storage

- SDK note state, payment request state, invoices, and business name are stored in localStorage in cleartext in the MVP.
- `hushbook:lastReceipt` in sessionStorage contains a `noteSecret` until the tab closes.
- Do not run Hushbook on a shared or untrusted browser profile.
- Roadmap: use the SDK's `.withEncryptedStorage(...)` with a passkey-derived key, plus sealed account export/import.

### 6.4 Input and output handling

- Receipt verification recomputes commitments rather than trusting receipt fields.
- Payment links are validated for shape before use; malformed or tampered links are rejected.
- Amounts are parsed with viem `parseUnits`; display formatting truncates for readability and is not used for accounting math.
- React escapes rendered strings; avoid `dangerouslySetInnerHTML` (not used).
- Explorer links are constructed from known chain explorer base + hashes/addresses.

### 6.5 Error handling and logging

- Friendly error mapping avoids dumping raw SDK errors to users.
- Do not log `exportAccount()`, `noteSecret`, derived keys, session objects, or full receipts.
- Avoid adding analytics or error-reporting SDKs that could capture sensitive state.

### 6.6 Supply chain

- The SDK is vendored as a tarball (`vendor/privacy-pools-v2-sdk-1.2.0.tgz`) to keep the version aligned with the BNB production deployment.
- `package-lock.json` is committed; prefer `npm ci` in CI/production.
- Review dependency updates; the SDK pulls crypto libraries (snarkjs, circomlibjs, noble, viem).
- SDK: MIT. Contracts: BUSL-1.1. Circuits/relayer: GPL-3.0-or-later. See the Privacy Pools v2 monorepo.

## 7. Protocol and contract assumptions

- **Official deployments only:** Hushbook deploys no contracts. It uses the 0xbow production deployments on BNB Chain (PoolVault, Entrypoint, Keystore, ASPRegistry, PrivacyPoolRelay, RelaySwaps, PPRouter, verifiers).
- **Deployment matching:** SDK, circuits, verifiers and addresses must match. Mixing sets produces invalid proofs (`PoolVault_InvalidTransactProof`).
- **ASP compliance:** every private spend is gated by ASP attestation; ragequit bypasses the ASP root and is the recovery path.
- **Trusted setup:** Groth16 requires a sound phase-2 ceremony. Review the 0xbow ceremony transcript and verifier bytecode before trusting with real value.
- **Root freshness:** ASP root has no history; in-flight proofs may need rebuilding when a new root is published. Keystore root liveness is 1200 seconds.
- **Relayer fee/route binding:** proofs bind the destination and swap routing; a relayer can submit the proven transaction or refuse, not redirect it.
- **Processor binding:** transfers, withdrawals, swaps and yield withdrawals bind different processors. Hushbook reads `/v1/details` at runtime and uses `withRelayerDetails` rather than hard-coded processor addresses.

## 8. Operational security for the funded demo

- Use dedicated wallets and browser profiles for business, client and contractor roles.
- Keep seed phrases offline; never paste them into the app, chat, or a terminal.
- Never commit `.env.local`, exported note state, or receipts.
- Pre-fund and pre-deposit early; ASP attestation can take from under an hour up to 7 days.
- Verify the relayer's live `/v1/details` and FDUSD listing before recording.
- Test with small amounts first.
- Keep the browser tab open during proving; do not refresh mid-proof.
- Deliver receipts over a secure channel and delete them from shared machines.
- Record the exact transaction hashes you will cite in the submission; do not fabricate any.

## 9. Pre-production hardening checklist

- [ ] Serve circuit artifacts same-origin (`VITE_CIRCUIT_ARTIFACTS_URL`) and cache them.
- [ ] Move proving to web workers; keep the main thread responsive.
- [ ] Add a strict Content-Security-Policy (no inline scripts, restricted connect-src to chosen RPC/ASP/relayer/IPFS).
- [ ] Use a restricted, origin-bound RPC key; consider an own node or privacy-preserving RPC.
- [ ] Enable encrypted local storage + sealed account export/import.
- [ ] Add signed payment requests (EIP-712) so tampered links are rejected.
- [ ] Add viewing-key disclosure flow and receipt import/export hardening.
- [ ] Add tests for error paths, chain switching, and malformed receipts.
- [ ] Review the official Privacy Pools audits and ceremony transcript.
- [ ] Perform an independent security review of the app and dependencies.
- [ ] Publish a clear privacy policy and incident contact.

## 10. Reporting

This is a hackathon project. If you find a security issue in Hushbook, report it privately to the repository owner rather than opening a public issue with exploit details. For issues in Privacy Pools v2 itself, follow 0xbow's disclosure process.
