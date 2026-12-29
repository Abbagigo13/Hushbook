import { Link } from "react-router-dom";

import { SiteFooter } from "../components/SiteFooter";
import { Brand, Callout, Card, StatusPill } from "../components/ui";
import {
  IconArrow,
  IconFile,
  IconLock,
  IconReceipt,
  IconSeal,
  IconShield,
  IconSpark,
  IconWallet,
} from "../components/icons";
import { BNB_DEPLOYMENT } from "../lib/constants";

const sections = [
  { id: "what-is-hushbook", label: "What is Hushbook" },
  { id: "problem", label: "The problem" },
  { id: "how-it-works", label: "How it works" },
  { id: "sdk-features", label: "SDK features used" },
  { id: "privacy", label: "Privacy model" },
  { id: "architecture", label: "Architecture" },
  { id: "quick-start", label: "Quick start" },
  { id: "testing", label: "Testing" },
  { id: "deployments", label: "Deployments" },
  { id: "repository-docs", label: "Repository docs" },
];

const sdkFeatures = [
  {
    feature: "Payment requests",
    sdk: "session.generatePaymentRequest, prepareFulfillPaymentRequest",
    use: "Invoice links without exchanging wallet addresses.",
  },
  {
    feature: "Wallet pay",
    sdk: "prepareDepositFor + executeDeposit with request-tagged noteData",
    use: "First-time client pays without a pool balance or registration.",
  },
  {
    feature: "Private transfer",
    sdk: "prepareTransfer + relayTransfer",
    use: "Shielded invoice settlement and contractor payouts.",
  },
  {
    feature: "Yield deposit / withdraw",
    sdk: "session.yieldFor(ppUSDT).deposit / withdraw",
    use: "USDT → ppUSDT over Aave v3, and back to USDT with a slippage floor.",
  },
  {
    feature: "Selective disclosure",
    sdk: "PoseidonHashService + PoolVault.commitments",
    use: "Per-payment receipts that verify against BNB Chain.",
  },
  {
    feature: "Keystore & notes",
    sdk: "registerKeystore, discoverNotes, exportAccount",
    use: "Account registration, note discovery and reconciliation.",
  },
];

const deployments = [
  { label: "PoolVault", value: BNB_DEPLOYMENT.poolAddress },
  { label: "Entrypoint", value: BNB_DEPLOYMENT.entrypointAddress },
  { label: "Keystore", value: BNB_DEPLOYMENT.keystoreAddress },
  { label: "ASPRegistry", value: BNB_DEPLOYMENT.aspRegistryAddress },
  { label: "RelaySwaps", value: BNB_DEPLOYMENT.relaySwapsAddress },
];

export function DocsOverview() {
  function scrollToSection(id: string) {
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  return (
    <div className="docs-shell">
      <header className="docs-topbar">
        <div className="docs-topbar-inner">
          <Brand />
          <div className="docs-topbar-meta">
            <StatusPill tone="neutral">Documentation</StatusPill>
            <span className="docs-topbar-sep">/</span>
            <span className="docs-topbar-current">Overview</span>
          </div>
          <div className="docs-topbar-actions">
            <Link to="/" className="docs-text-link">
              Back to landing
            </Link>
            <Link to="/app" className="btn btn-primary btn-sm">
              Open Hushbook
            </Link>
          </div>
        </div>
      </header>

      <section className="docs-hero">
        <div className="docs-hero-inner">
          <div className="eyebrow">Documentation · Overview</div>
          <h1>
            Hushbook in <em>one page.</em>
          </h1>
          <p>
            Private invoicing, contractor payouts, and audit-ready receipts for
            crypto-native service businesses on BNB Chain, built on the Privacy Pools v2
            TypeScript SDK.
          </p>
          <div className="docs-hero-actions">
            <Link to="/app" className="btn btn-primary">
              Open the app <IconArrow width={16} height={16} />
            </Link>
            <Link to="/app/audit" className="btn btn-secondary">
              Verify a receipt
            </Link>
            <Link to="/app/privacy" className="btn btn-ghost">
              Privacy model
            </Link>
          </div>
        </div>
      </section>

      <div className="docs-layout">
        <aside className="docs-sidebar" aria-label="Documentation sections">
          <div className="docs-sidebar-title">On this page</div>
          {sections.map((section) => (
            <button
              key={section.id}
              type="button"
              className="docs-nav-link"
              onClick={() => scrollToSection(section.id)}
            >
              {section.label}
            </button>
          ))}
          <div className="docs-sidebar-card">
            <div className="eyebrow">Track</div>
            <strong>Privacy Pools v2</strong>
            <span>BNB Privacy Hackathon</span>
            <span className="mono">BNB Chain · 56</span>
          </div>
        </aside>

        <main className="docs-body">
          <Card className="panel docs-section" >
            <div id="what-is-hushbook" className="docs-anchor" />
            <div className="docs-section-head">
              <span className="docs-section-icon"><IconSeal width={19} height={19} /></span>
              <div>
                <div className="eyebrow">01 · Overview</div>
                <h2>What is Hushbook?</h2>
              </div>
            </div>
            <p className="docs-lead">
              Hushbook is a business workflow on top of Privacy Pools v2. It turns private
              pool primitives into the everyday jobs of a service business: invoice a
              client, get paid, pay a contractor, keep idle cash productive, and give an
              accountant a receipt that verifies onchain.
            </p>
            <div className="docs-feature-grid">
              <div className="docs-feature">
                <span className="docs-feature-icon"><IconFile width={18} height={18} /></span>
                <strong>Private invoices</strong>
                <p>Payment-request links that never reveal your wallet address.</p>
              </div>
              <div className="docs-feature">
                <span className="docs-feature-icon"><IconWallet width={18} height={18} /></span>
                <strong>Private payouts</strong>
                <p>Pay registered contractors from shielded notes via a relayer.</p>
              </div>
              <div className="docs-feature">
                <span className="docs-feature-icon"><IconSpark width={18} height={18} /></span>
                <strong>Shielded yield</strong>
                <p>Wrap USDT into ppUSDT, an Aave-backed yield share, inside the pool.</p>
              </div>
              <div className="docs-feature">
                <span className="docs-feature-icon"><IconReceipt width={18} height={18} /></span>
                <strong>Audit receipts</strong>
                <p>One receipt proves one payment against PoolVault on BNB Chain.</p>
              </div>
            </div>
            <div className="docs-facts">
              <div>
                <span>Network</span>
                <strong>BNB Smart Chain</strong>
                <small className="mono">chainId 56</small>
              </div>
              <div>
                <span>Invoice asset</span>
                <strong>FDUSD</strong>
                <small>18 decimals</small>
              </div>
              <div>
                <span>Yield asset</span>
                <strong>ppUSDT</strong>
                <small>Aave v3 aBnbUSDT</small>
              </div>
              <div>
                <span>Custom contracts</span>
                <strong>None</strong>
                <small>Official 0xbow deployments</small>
              </div>
            </div>
          </Card>

          <Card className="panel docs-section">
            <div id="problem" className="docs-anchor" />
            <div className="docs-section-head">
              <span className="docs-section-icon"><IconShield width={19} height={19} /></span>
              <div>
                <div className="eyebrow">02 · Problem</div>
                <h2>A public ledger is a bad business partner.</h2>
              </div>
            </div>
            <p className="docs-lead">
              When a service business runs on transparent wallets, every invoice, rate,
              client and supplier becomes competitive intelligence. Custodial payment
              processors solve checkout, not onchain privacy.
            </p>
            <div className="docs-problem-grid">
              <div>
                <strong>Client lists leak</strong>
                <p>Anyone can map who pays you, how often and how much.</p>
              </div>
              <div>
                <strong>Rates leak</strong>
                <p>Contractor payouts and retainer sizes are visible to competitors.</p>
              </div>
              <div>
                <strong>Runway leaks</strong>
                <p>Treasury balances and vendor payment timing are public.</p>
              </div>
            </div>
            <Callout tone="info" title="The gap Hushbook fills">
              Privacy Pools v2 ships the private primitives and a wallet. Hushbook adds the
              business workflow: invoices, reconciliation, payouts, treasury and audit.
            </Callout>
          </Card>

          <Card className="panel docs-section">
            <div id="how-it-works" className="docs-anchor" />
            <div className="docs-section-head">
              <span className="docs-section-icon"><IconArrow width={19} height={19} /></span>
              <div>
                <div className="eyebrow">03 · Flow</div>
                <h2>How it works</h2>
              </div>
            </div>
            <ol className="docs-flow">
              <li>
                <span className="docs-flow-num mono">01</span>
                <div>
                  <strong>Business connects and signs in</strong>
                  <p>One EIP-712 signature derives keys in memory. Nothing is uploaded or persisted.</p>
                </div>
              </li>
              <li>
                <span className="docs-flow-num mono">02</span>
                <div>
                  <strong>Business registers on the keystore</strong>
                  <p>Two wallet transactions enable transfers, withdrawals and ragequit.</p>
                </div>
              </li>
              <li>
                <span className="docs-flow-num mono">03</span>
                <div>
                  <strong>Business creates an FDUSD invoice</strong>
                  <p>A payment request is generated and encoded into a share link.</p>
                </div>
              </li>
              <li>
                <span className="docs-flow-num mono">04</span>
                <div>
                  <strong>Client pays</strong>
                  <p>From wallet (public deposit, no onboarding) or privately from shielded notes.</p>
                </div>
              </li>
              <li>
                <span className="docs-flow-num mono">05</span>
                <div>
                  <strong>Business reconciles and exports a receipt</strong>
                  <p>Note discovery matches the request; the receipt verifies against BNB Chain.</p>
                </div>
              </li>
              <li>
                <span className="docs-flow-num mono">06</span>
                <div>
                  <strong>Business pays contractors and earns yield</strong>
                  <p>Private transfers from notes; idle USDT wraps into ppUSDT inside the pool.</p>
                </div>
              </li>
            </ol>
          </Card>

          <Card className="panel docs-section">
            <div id="sdk-features" className="docs-anchor" />
            <div className="docs-section-head">
              <span className="docs-section-icon"><IconLock width={19} height={19} /></span>
              <div>
                <div className="eyebrow">04 · Integration</div>
                <h2>Privacy Pools v2 features used</h2>
              </div>
            </div>
            <div className="docs-table-wrap">
              <table className="docs-table">
                <thead>
                  <tr>
                    <th>Feature</th>
                    <th>SDK surface</th>
                    <th>Where it is used</th>
                  </tr>
                </thead>
                <tbody>
                  {sdkFeatures.map((row) => (
                    <tr key={row.feature}>
                      <td><strong>{row.feature}</strong></td>
                      <td className="mono">{row.sdk}</td>
                      <td>{row.use}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="docs-note">
              SDK: <code>@0xbow/privacy-pools-v2-sdk</code> 1.2.0. Relayer details are read
              live from <code>/v1/details</code>; no processor addresses are hard-coded.
            </p>
          </Card>

          <Card className="panel docs-section">
            <div id="privacy" className="docs-anchor" />
            <div className="docs-section-head">
              <span className="docs-section-icon"><IconShield width={19} height={19} /></span>
              <div>
                <div className="eyebrow">05 · Privacy</div>
                <h2>What stays private, what leaks</h2>
              </div>
            </div>
            <div className="docs-privacy-grid">
              <div className="docs-privacy-col docs-privacy-private">
                <h3>Stays private</h3>
                <ul className="check-ul">
                  <li>In-pool sender, recipient and amount.</li>
                  <li>Client list and invoice relationships on private pay.</li>
                  <li>Contractor rates and shielded balance composition.</li>
                  <li>Other payments in the account.</li>
                  <li>Anything beyond the single payment in a receipt.</li>
                </ul>
              </div>
              <div className="docs-privacy-col docs-privacy-public">
                <h3>Can still leak</h3>
                <ul className="check-ul check-ul-warn">
                  <li>Deposits show depositor and amount.</li>
                  <li>Withdrawals show destination and amount.</li>
                  <li>Relayer sees request metadata and IP.</li>
                  <li>ASP sees deposit labels and can deny or revoke.</li>
                  <li>Timing, amount correlation and anonymity-set size.</li>
                </ul>
              </div>
            </div>
            <div className="docs-pay-modes">
              <div>
                <StatusPill tone="pending">Public deposit</StatusPill>
                <strong>Pay from wallet</strong>
                <p>No pool balance or registration. Payer address and amount are public; the merchant's note stays private.</p>
              </div>
              <div>
                <StatusPill tone="success">Shielded transfer</StatusPill>
                <strong>Pay privately</strong>
                <p>Sender, recipient and amount are hidden in-pool. Needs a registered account and an active note.</p>
              </div>
            </div>
            <Link to="/app/privacy" className="text-link">
              Read the full privacy model <IconArrow width={15} height={15} />
            </Link>
          </Card>

          <Card className="panel docs-section">
            <div id="architecture" className="docs-anchor" />
            <div className="docs-section-head">
              <span className="docs-section-icon"><IconSeal width={19} height={19} /></span>
              <div>
                <div className="eyebrow">06 · Architecture</div>
                <h2>Client-side, local-first, no custom contracts</h2>
              </div>
            </div>
            <div className="docs-arch-grid">
              <div>
                <strong>Browser session</strong>
                <p>Keys derive from one wallet signature. Notes, witnesses and proofs stay in the browser; only finished proofs and encrypted payloads leave.</p>
              </div>
              <div>
                <strong>Official BNB pool</strong>
                <p>Uses the production PoolVault, Entrypoint, Keystore, ASPRegistry, PrivacyPoolRelay and RelaySwaps deployments on chainId 56.</p>
              </div>
              <div>
                <strong>Local books</strong>
                <p>Invoice metadata, note state and payment requests stay on device, encrypted in localStorage under a key derived from your wallet signature and held only in memory.</p>
              </div>
              <div>
                <strong>Receipt verifier</strong>
                <p>Recomputes two Poseidon hashes in the browser, checks PoolVault.commitments on BNB Chain, and confirms the receipt fields match the note and cover the invoice.</p>
              </div>
            </div>
          </Card>

          <Card className="panel docs-section">
            <div id="quick-start" className="docs-anchor" />
            <div className="docs-section-head">
              <span className="docs-section-icon"><IconArrow width={19} height={19} /></span>
              <div>
                <div className="eyebrow">07 · Quick start</div>
                <h2>Run it locally</h2>
              </div>
            </div>
            <pre className="docs-code"><code>{`npm install
cp .env.example .env.local   # set VITE_BSC_RPC_URL to an archive BSC RPC
npm run dev                  # http://localhost:5173
npm run check                # typecheck + tests + build`}</code></pre>
            <Callout tone="warning" title="Use an archive RPC">
              The public BNB Chain dataseed RPC does not serve <code>eth_getLogs</code>. Note
              discovery needs an archive-capable provider such as Alchemy BSC. The app shows a
              banner when the public fallback is active.
            </Callout>
            <p className="docs-note">
              BNB Chain has no Privacy Pools testnet deployment. The funded demo runs on BNB
              mainnet with small amounts; ASP attestation can take from under an hour up to 7
              days.
            </p>
          </Card>

          <Card className="panel docs-section">
            <div id="testing" className="docs-anchor" />
            <div className="docs-section-head">
              <span className="docs-section-icon"><IconReceipt width={19} height={19} /></span>
              <div>
                <div className="eyebrow">08 · Verification</div>
                <h2>Testing and smoke checks</h2>
              </div>
            </div>
            <div className="docs-check-grid">
              <div>
                <strong>Unit tests</strong>
                <p>13 Vitest tests cover formatting, codec, share links, note selection, reconciliation and receipt verification.</p>
              </div>
              <div>
                <strong>Session smoke</strong>
                <p><code>npm run smoke:session</code> builds a real BNB PoolSession from live <code>/v1/details</code> and derives ppUSDT yield. No funds.</p>
              </div>
              <div>
                <strong>Browser smoke</strong>
                <p><code>npm run smoke:browser</code> launches headless Chrome with a mocked wallet, derives keys and reaches Overview. No funds.</p>
              </div>
              <div>
                <strong>Funded run</strong>
                <p>Register → shield FDUSD → invoice → pay → sync → receipt → payout → USDT→ppUSDT → withdraw.</p>
              </div>
            </div>
          </Card>

          <Card className="panel docs-section">
            <div id="deployments" className="docs-anchor" />
            <div className="docs-section-head">
              <span className="docs-section-icon"><IconSeal width={19} height={19} /></span>
              <div>
                <div className="eyebrow">09 · Deployments</div>
                <h2>Official BNB Chain contracts</h2>
              </div>
            </div>
            <p className="docs-lead">
              Hushbook deploys no custom contracts. These are the production Privacy Pools v2
              addresses on BNB Smart Chain (chainId 56).
            </p>
            <div className="docs-address-list">
              {deployments.map((item) => (
                <div key={item.label}>
                  <span>{item.label}</span>
                  <code className="mono">{item.value}</code>
                </div>
              ))}
            </div>
            <p className="docs-note">
              ASP: <code>https://api-v2.0xbow.io</code> · Relayer:{" "}
              <code>https://v2.fastrelay.xyz</code> · Explorer:{" "}
              <code>https://bscscan.com</code>
            </p>
          </Card>

          <Card className="panel docs-section">
            <div id="repository-docs" className="docs-anchor" />
            <div className="docs-section-head">
              <span className="docs-section-icon"><IconFile width={19} height={19} /></span>
              <div>
                <div className="eyebrow">10 · Repository docs</div>
                <h2>Go deeper</h2>
              </div>
            </div>
            <div className="docs-doc-links">
              <div><code>README.md</code><span>Product overview, funded demo script, submission checklist.</span></div>
              <div><code>setup.md</code><span>Install, env vars, wallet funding, deploy and troubleshooting.</span></div>
              <div><code>testing.md</code><span>Unit tests, smoke tests and the funded mainnet acceptance checklist.</span></div>
              <div><code>architecture.md</code><span>Runtime flows, SDK wiring, data model and trust boundaries.</span></div>
              <div><code>security.md</code><span>Key handling, privacy leaks, threat model and hardening checklist.</span></div>
              <div><code>SPEC.md</code><span>Functional requirements, data model and acceptance criteria.</span></div>
            </div>
            <div className="docs-external-links">
              <a href="https://docs.privacypools.com/introduction/quickstart" target="_blank" rel="noreferrer" className="text-link">
                Privacy Pools quickstart <IconArrow width={15} height={15} />
              </a>
              <a href="https://docs.privacypools.com/sdk" target="_blank" rel="noreferrer" className="text-link">
                SDK documentation <IconArrow width={15} height={15} />
              </a>
              <a href="https://docs.privacypools.com/deployments/bnb" target="_blank" rel="noreferrer" className="text-link">
                BNB Chain deployment <IconArrow width={15} height={15} />
              </a>
            </div>
          </Card>

          <div className="docs-footer-cta">
            <Link to="/app" className="btn btn-primary btn-lg">
              Open Hushbook <IconArrow width={17} height={17} />
            </Link>
            <Link to="/" className="btn btn-secondary btn-lg">
              Back to landing
            </Link>
          </div>
        </main>
      </div>
      <SiteFooter compact />
    </div>
  );
}
