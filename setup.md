# Hushbook — Setup Guide

This guide takes a fresh checkout to a running Hushbook app on BNB Smart Chain, and then through a funded mainnet demo.

## 1. Prerequisites

- Node.js **≥ 18** (tested on Node 24)
- npm **≥ 9**
- A browser with an EIP-1193 wallet (MetaMask, Rabby, etc.)
- An **archive-capable BNB Chain RPC** — Alchemy BSC is recommended. The public `bsc-dataseed` RPC does not serve `eth_getLogs`, which Privacy Pools v2 needs for note discovery.
- BNB for gas and small amounts of **FDUSD** (min 10) and **USDT** (min 10) for the funded demo.

## 2. Install and configure

```bash
npm install
```

Create a local env file:

```bash
# macOS / Linux
cp .env.example .env.local

# Windows PowerShell
Copy-Item .env.example .env.local
```

Edit `.env.local` and set the archive RPC:

```dotenv
VITE_BSC_RPC_URL=https://bnb-mainnet.g.alchemy.com/v2/YOUR_ALCHEMY_KEY
```

Start the dev server:

```bash
npm run dev
```

Open `http://localhost:5173`.

> `VITE_*` variables are embedded in the client bundle. Do not put private keys or secrets in them. Use a restricted RPC key.

## 3. Environment variables

| Variable | Required | Default | Purpose |
|---|---|---|---|
| `VITE_BSC_RPC_URL` | Yes for real use | `https://bsc-dataseed.binance.org` | Archive-capable BSC RPC used for chain reads, `eth_getLogs`, and note discovery. |
| `VITE_ASP_URL` | No | `https://api-v2.0xbow.io` | Privacy Pools v2 production ASP. |
| `VITE_RELAYER_URL` | No | `https://v2.fastrelay.xyz` | Production relayer. `/v1/details` is read at runtime for RelaySwaps, yield, assets and fees. |
| `VITE_CIRCUIT_ARTIFACTS_URL` | No | _(unset)_ | If set, circuit artifacts are fetched from this base URL instead of IPFS. |
| `VITE_BUSINESS_NAME` | No | `Hushbook Studio` | Default merchant name on payment links. |
| `VITE_BSC_EXPLORER` | No | `https://bscscan.com` | Explorer used for transaction links. |

The app shows a warning banner whenever it detects the public `bsc-dataseed` fallback.

## 4. Wallets and funding

The funded demo uses three roles. Use separate wallets or separate browser profiles so each role has its own Privacy Pools account.

| Role | Needs | Minimum | Notes |
|---|---|---|---|
| Business | BNB + FDUSD + USDT | 0.05 BNB, 10 FDUSD, 10 USDT | Registers keystore, receives invoices, pays contractors, wraps USDT. |
| Client | BNB + FDUSD (wallet pay) or a shielded FDUSD note (private pay) | 0.02 BNB + invoice amount | Wallet pay needs no registration. Private pay needs registration + an active note. |
| Contractor | BNB | small | Must register a viewing key to receive private transfers. |

Budget roughly **$40–60** for a comfortable multi-wallet mainnet demo. Gas on BNB Chain is cheap, but the Privacy Pools pool minimums apply:

- FDUSD deposit minimum: **10 FDUSD**
- Native BNB deposit minimum: **0.02 BNB**
- ppUSDT minimum: **10 shares**
- USDT → ppUSDT: use at least **10 USDT** so the minted shares clear the pool minimum

## 5. First run

1. Open `http://localhost:5173`.
2. Click **Open Hushbook**.
3. **Connect wallet** and approve the BNB Smart Chain switch/add if prompted.
4. **Sign in with wallet**. This is one EIP-712 signature; it is not a transaction and costs no gas.
5. **Register private account**. This is two wallet transactions and is required before transfers or withdrawals.
6. Go to **Treasury** and shield FDUSD (minimum 10). The note starts as `PENDING` until the ASP attests it.
7. Click **Sync notes** until the FDUSD note shows as Active.
8. Go to **Invoices**, create an invoice (minimum 10 FDUSD), and copy the payment link.
9. Open the link in the client browser profile, connect and sign in, then pay:
   - **Pay from wallet** — public deposit; no pool balance or registration needed.
   - **Pay privately** — shielded transfer; needs registration and an active FDUSD note.
10. Back in the business profile, click **Sync payments** in Invoices. The invoice should flip to Paid.
11. Click **Receipt** to download the JSON, then **Verify** (or open **Audit** and upload/paste it).
12. To test payouts, have the contractor register first, then use **Payouts** to send a private FDUSD or ppUSDT transfer.
13. To test yield, wrap USDT into ppUSDT in **Treasury**, wait for attestation, then withdraw ppUSDT to USDT.

## 6. Production build and deploy

```bash
npm run build
npm run preview   # local check of the production bundle
```

The output is in `dist/`. Hushbook uses `HashRouter`, so payment links (`#/pay/...`) work on any static host without rewrite rules. `vercel.json` is included for Vercel:

```bash
vercel deploy --prod
```

Set `VITE_BSC_RPC_URL` (and optionally the other env vars) in the host's environment settings before building.

## 7. Serving circuit artifacts locally (optional)

By default, the app fetches circuit artifacts from IPFS gateways using the SDK's pinned manifest and verifies every file against its sha256 digest. For production performance or reliability, serve the artifacts from your own origin.

Expected layout:

```text
public/artifacts/{circuit}/{circuit}_js/{circuit}.wasm
public/artifacts/{circuit}/groth16_pkey.zkey
public/artifacts/{circuit}/groth16_vkey.json
```

Copy the circuit directories from the Privacy Pools v2 monorepo (`packages/circuits/build/`) for the shapes you use (deposit, ragequit, and the `transact_NxM` shapes), then set:

```dotenv
VITE_CIRCUIT_ARTIFACTS_URL=/artifacts
```

The app will then use `FetchCircuitArtifacts` instead of IPFS. The manifest digest normalization in `src/lib/sdk.ts` is still required for the IPFS path.

## 8. Useful checks

```bash
npm run typecheck
npm test
npm run smoke:session
npm run smoke:browser
npm run check
```

- `smoke:session` builds a real BNB-chain `PoolSession` from live `/v1/details` and verifies the ppUSDT yield deployment. No funds needed.
- `smoke:browser` starts Vite, launches headless Chrome with a mocked EIP-1193 provider, derives keys from a real EIP-712 signature, and waits for the Overview. No funds needed. Set `CHROME_PATH` if Chrome is not at the default Windows path.

## 9. Troubleshooting

| Symptom | Likely cause | Fix |
|---|---|---|
| Note sync fails / hangs; `eth_getLogs` error | Public `bsc-dataseed` RPC | Set `VITE_BSC_RPC_URL` to an archive RPC (Alchemy BSC) and restart `npm run dev`. |
| Deposit stays `PENDING` | ASP has not attested it yet | Wait and click **Sync notes**. Attestation can take under an hour up to 7 days. |
| `AssetNotEnabled` / FDUSD errors | Asset config or relayer listing changed | Read live `/v1/details` and `Entrypoint.assets(FDUSD)`; test with a small amount. Fallback: native BNB or ppUSDT. |
| `RecipientViewingKeyUnregistered` on payout | Contractor has not registered | Ask the contractor to register in Hushbook/Privacy Pools, or pay them via a payment request link. |
| `FeeCommitmentExpired` | Proof generation outlasted the relayer quote | Retry the action; the app re-quotes and re-proves. |
| `InvalidBuilderConfig` mentioning `wasmSha256` | Manifest digests lost their `0x` normalization | Keep `normalizeCircuitManifest` in `src/lib/sdk.ts`. |
| `BelowMinimumAmount` | Amount below pool minimum | Use ≥ 10 FDUSD, ≥ 0.02 BNB, or ≥ 10 ppUSDT shares. |
| Insufficient funds / approval revert | Wallet lacks token or gas | Top up BNB and the relevant token; check token allowance behavior. |
| Wallet chain mismatch | Wallet not on BNB Smart Chain | Use **Switch to BNB Chain** (chainId 56). |
| Browser tab feels stuck during proving | Client-side Groth16 proving | Keep the tab open; the proof-progress panel shows elapsed time. Use local circuit artifacts for faster loads. |
| `smoke:browser` cannot launch Chrome | Chrome path differs | Set `CHROME_PATH` to your Chrome executable. |
| `Invalid payment link` | Share payload was truncated or altered | Create a fresh invoice link. |

## 10. Security reminders

- Never commit `.env.local`, private keys, seed phrases, exported note state, or receipts.
- A receipt contains a `noteSecret`; share it only with the intended auditor.
- Treat the browser profile as sensitive: the SDK stores note state in localStorage in cleartext in this MVP.
- Review `security.md` before using the app with meaningful value.
