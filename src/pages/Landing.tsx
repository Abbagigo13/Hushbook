import { useState } from "react";
import { Link } from "react-router-dom";

import {
  FlowIllustration,
  LedgerSplitIllustration,
  PrivacyShieldIllustration,
  ReceiptIllustration,
} from "../components/illustrations";
import { ParticleField } from "../components/ParticleField";
import { SiteFooter } from "../components/SiteFooter";
import { Brand } from "../components/ui";
import {
  IconArrow,
  IconClose,
  IconFile,
  IconLock,
  IconMenu,
  IconReceipt,
  IconSeal,
  IconShield,
  IconSpark,
} from "../components/icons";

const steps = [
  {
    n: "01",
    title: "Invoice from a private account",
    body: "Create an invoice in FDUSD and share a payment link. The link carries a payment request, not your wallet address.",
  },
  {
    n: "02",
    title: "Client pays, publicly or privately",
    body: "A first-time client can pay from their wallet. A client with a shielded balance pays privately through a relayer.",
  },
  {
    n: "03",
    title: "Get paid into the pool",
    body: "The payment lands as a private note. Keep it shielded, pay contractors privately, or put idle USDT to work in ppUSDT.",
  },
  {
    n: "04",
    title: "Give your accountant a receipt",
    body: "Export a per-payment receipt. Your accountant verifies the note commitment against BNB Chain without seeing your other activity.",
  },
];

const features = [
  {
    icon: <IconFile width={20} height={20} />,
    title: "Payment-request invoicing",
    body: "Shareable links built on Privacy Pools v2 payment requests. No address exchange, no public client list.",
  },
  {
    icon: <IconLock width={20} height={20} />,
    title: "Private transfers & payouts",
    body: "Pay contractors from shielded notes through a relayer. Sender, recipient and amount stay out of the public ledger.",
  },
  {
    icon: <IconSpark width={20} height={20} />,
    title: "Yield-bearing private dollars",
    body: "Idle USDT becomes ppUSDT, an Aave-backed yield share, without leaving the pool. Show USD value with previewRedeem.",
  },
  {
    icon: <IconReceipt width={20} height={20} />,
    title: "Audit-ready receipts",
    body: "Each receipt proves one payment with its noteSecret. Selective disclosure without handing over a viewing key.",
  },
];

export function Landing() {
  const [menuOpen, setMenuOpen] = useState(false);

  function scrollToId(id: string) {
    setMenuOpen(false);
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  return (
    <div className="landing">
      <ParticleField />
      <header className="landing-nav">
        <div className="landing-nav-inner">
          <Brand />
          <nav className="landing-links" aria-label="Landing">
            <button type="button" className="landing-anchor" onClick={() => scrollToId("problem")}>
              Problem
            </button>
            <button type="button" className="landing-anchor" onClick={() => scrollToId("how")}>
              How it works
            </button>
            <button type="button" className="landing-anchor" onClick={() => scrollToId("privacy")}>
              Privacy
            </button>
            <button type="button" className="landing-anchor" onClick={() => scrollToId("architecture")}>
              Architecture
            </button>
            <Link to="/docs/overview" className="landing-anchor landing-anchor-docs">
              Docs
            </Link>
          </nav>
          <div className="landing-nav-actions">
            <Link to="/app/audit" className="landing-text-link">
              Verify a receipt
            </Link>
            <Link to="/app" className="btn btn-primary btn-sm">
              Open Hushbook
            </Link>
            <button
              type="button"
              className="landing-menu-btn"
              aria-label={menuOpen ? "Close menu" : "Open menu"}
              aria-expanded={menuOpen}
              aria-controls="landing-mobile-menu"
              onClick={() => setMenuOpen((open) => !open)}
            >
              {menuOpen ? <IconClose width={22} height={22} /> : <IconMenu width={22} height={22} />}
            </button>
          </div>
        </div>
        {menuOpen ? (
          <nav id="landing-mobile-menu" className="landing-mobile-menu" aria-label="Landing menu">
            <button type="button" onClick={() => scrollToId("problem")}>Problem</button>
            <button type="button" onClick={() => scrollToId("how")}>How it works</button>
            <button type="button" onClick={() => scrollToId("privacy")}>Privacy</button>
            <button type="button" onClick={() => scrollToId("architecture")}>Architecture</button>
            <Link to="/docs/overview" onClick={() => setMenuOpen(false)}>Documentation</Link>
            <Link to="/app/audit" onClick={() => setMenuOpen(false)}>Verify a receipt</Link>
            <Link to="/app" className="landing-mobile-cta" onClick={() => setMenuOpen(false)}>
              Open Hushbook
            </Link>
          </nav>
        ) : null}
      </header>

      <main>
        <section className="hero">
          <div className="hero-grid">
            <div className="hero-copy">
              <div className="hero-eyebrow">
                <span className="hero-dot" />
                Privacy Pools v2 · BNB Smart Chain
              </div>
              <h1>
                Your books,
                <br />
                without the <em>broadcast.</em>
              </h1>
              <p className="hero-lede">
                Private invoicing, contractor payouts and audit-ready receipts for
                crypto-native service businesses. Keep client relationships, rates and
                runway off the public ledger.
              </p>
              <div className="hero-actions">
                <Link to="/app" className="btn btn-primary btn-lg">
                  Open Hushbook <IconArrow width={17} height={17} />
                </Link>
                <button type="button" className="btn btn-secondary btn-lg" onClick={() => scrollToId("how")}>
                  See the flow
                </button>
                <Link to="/docs/overview" className="btn btn-ghost btn-lg">
                  Documentation
                </Link>
              </div>
              <div className="hero-trust">
                <span>
                  <IconShield width={16} height={16} /> Official 0xbow contracts
                </span>
                <span>
                  <IconLock width={16} height={16} /> Client-side proving
                </span>
                <span>
                  <IconReceipt width={16} height={16} /> Selective disclosure
                </span>
              </div>
            </div>

            <div className="hero-visual" aria-hidden="true">
              <div className="hero-orbit hero-orbit-one" />
              <div className="hero-orbit hero-orbit-two" />
              <div className="mock-ledger">
                <div className="mock-ledger-top">
                  <div>
                    <div className="mock-kicker">Invoice INV-2026-0007</div>
                    <div className="mock-client">Northstar Labs</div>
                  </div>
                  <div className="mock-seal">
                    <IconSeal width={26} height={26} />
                  </div>
                </div>
                <div className="mock-lines">
                  <div className="mock-line">
                    <span>Brand system sprint</span>
                    <span className="mock-redact" />
                  </div>
                  <div className="mock-line">
                    <span>Retainer · May</span>
                    <span className="mock-redact short" />
                  </div>
                  <div className="mock-line">
                    <span>Contractor payout</span>
                    <span className="mock-redact shorter" />
                  </div>
                </div>
                <div className="mock-ledger-foot">
                  <div>
                    <div className="mock-kicker">Example · settled privately</div>
                    <div className="mock-hash mono">Sample data, not a real payment</div>
                  </div>
                  <div className="mock-total">
                    <span>Paid</span>
                    <strong>$4,800.00</strong>
                  </div>
                </div>
                <div className="mock-float mock-float-one">
                  <IconSpark width={15} height={15} />
                  <span>ppUSDT earning</span>
                </div>
                <div className="mock-float mock-float-two">
                  <IconReceipt width={15} height={15} />
                  <span>Receipt ready</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section id="problem" className="section problem-section">
          <div className="section-inner">
            <div className="section-head">
              <div className="eyebrow">The problem</div>
              <h2>A public ledger is a bad business partner.</h2>
              <p>
                When a service business runs on transparent wallets, every invoice, rate,
                client and supplier becomes competitive intelligence.
              </p>
            </div>
            <div className="illu-wrap">
              <LedgerSplitIllustration />
            </div>
            <div className="problem-grid">
              <div className="problem-card">
                <span className="problem-index">01</span>
                <h3>Client lists leak</h3>
                <p>
                  Anyone can map who pays you, how often and how much. Your pipeline
                  becomes public the moment it settles onchain.
                </p>
              </div>
              <div className="problem-card">
                <span className="problem-index">02</span>
                <h3>Rates leak</h3>
                <p>
                  Contractor payouts and retainer sizes are visible to competitors,
                  prospects and future hires.
                </p>
              </div>
              <div className="problem-card">
                <span className="problem-index">03</span>
                <h3>Runway leaks</h3>
                <p>
                  Treasury balances and idle cash are public. So is the timing of every
                  vendor payment and tax reserve.
                </p>
              </div>
              <div className="problem-card problem-card-accent">
                <span className="problem-index">04</span>
                <h3>Custodial tools don't fix it</h3>
                <p>
                  Payment processors solve checkout, not privacy. Hushbook keeps the
                  workflow of a business account and the privacy of a shielded pool.
                </p>
              </div>
            </div>
          </div>
        </section>

        <section id="how" className="section how-section">
          <div className="section-inner">
            <div className="section-head">
              <div className="eyebrow">How it works</div>
              <h2>From invoice to audit, inside Privacy Pools v2.</h2>
              <p>
                Hushbook is a business workflow on top of the official Privacy Pools v2
                TypeScript SDK. No custom contracts, no custodial keys.
              </p>
            </div>
            <div className="illu-wrap illu-wrap-flow">
              <FlowIllustration />
            </div>
            <div className="steps-grid">
              {steps.map((step) => (
                <div key={step.n} className="how-card">
                  <span className="how-num mono">{step.n}</span>
                  <h3>{step.title}</h3>
                  <p>{step.body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="section features-section">
          <div className="section-inner">
            <div className="section-head">
              <div className="eyebrow">What's inside</div>
              <h2>A small product that uses the right parts of v2.</h2>
            </div>
            <div className="features-grid">
              {features.map((feature) => (
                <div key={feature.title} className="feature-card">
                  <div className="feature-icon">{feature.icon}</div>
                  <h3>{feature.title}</h3>
                  <p>{feature.body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section id="privacy" className="section privacy-section">
          <div className="section-inner privacy-grid">
            <div>
              <div className="eyebrow">Privacy design</div>
              <h2>Private where it matters. Honest about the edges.</h2>
              <p className="privacy-lede">
                Hushbook is built on Privacy Pools v2's note model and association-set
                screening. Here is what stays private and what does not.
              </p>
              <Link to="/app/privacy" className="text-link">
                Read the full privacy model <IconArrow width={15} height={15} />
              </Link>
              <div className="illu-wrap illu-wrap-shield">
                <PrivacyShieldIllustration />
              </div>
            </div>
            <div className="privacy-columns">
              <div className="privacy-column">
                <h3>Stays private</h3>
                <ul>
                  <li>In-pool sender, recipient and amount</li>
                  <li>Client list and invoice relationships</li>
                  <li>Contractor rates and treasury composition</li>
                  <li>Other payments in your account</li>
                  <li>Linkage between a deposit and a later spend</li>
                </ul>
              </div>
              <div className="privacy-column privacy-column-leaks">
                <h3>Can still leak</h3>
                <ul>
                  <li>Deposits show depositor and amount</li>
                  <li>Withdrawals show destination and amount</li>
                  <li>Relayer sees request metadata and IP</li>
                  <li>ASP sees deposit labels and can deny or revoke</li>
                  <li>Timing and amount correlation, small anonymity set</li>
                </ul>
              </div>
            </div>
          </div>
        </section>

        <section id="architecture" className="section architecture-section">
          <div className="section-inner">
            <div className="section-head">
              <div className="eyebrow">Architecture</div>
              <h2>Real v2 primitives, no toy mocks.</h2>
            </div>
            <div className="architecture-grid">
              <div className="arch-card">
                <h3>Client-side SDK</h3>
                <p>
                  Keys derive from one EIP-712 signature. Notes, proofs and witnesses
                  stay in the browser; only finished proofs and encrypted payloads leave.
                </p>
              </div>
              <div className="arch-card">
                <h3>BNB Chain pool</h3>
                <p>
                  Uses the production Privacy Pools v2 PoolVault, Entrypoint, Keystore,
                  ASPRegistry and RelaySwaps deployments on chainId 56.
                </p>
              </div>
              <div className="arch-card">
                <h3>Receipts that verify</h3>
                <p>
                  A receipt carries one note's secret. The auditor recomputes the
                  Poseidon commitment and checks PoolVault.commitments onchain.
                </p>
              </div>
              <div className="arch-card">
                <h3>Local-first books</h3>
                <p>
                  Invoice metadata and receipts stay on your device. No server holds your
                  note secrets, derived keys or client list.
                </p>
              </div>
            </div>
          </div>
        </section>

        <section className="cta-section">
          <div className="cta-inner">
            <div className="cta-art">
              <ReceiptIllustration />
            </div>
            <h2>Open your books. Not your business.</h2>
            <p>
              Try the invoicing flow, pay a contractor privately, or verify a receipt.
              Connect a wallet on BNB Chain to start.
            </p>
            <div className="hero-actions">
              <Link to="/app" className="btn btn-primary btn-lg">
                Open Hushbook <IconArrow width={17} height={17} />
              </Link>
              <Link to="/app/audit" className="btn btn-secondary btn-lg">
                Verify a receipt
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="landing-footer">
        <div className="landing-footer-inner">
          <Brand />
          <p>
            Built for the BNB Privacy Hackathon · Privacy Pools v2 track. Uses official
            0xbow deployments on BNB Smart Chain.
          </p>
          <div className="footer-links">
            <Link to="/docs/overview">Documentation overview</Link>
            <a href="https://docs.privacypools.com" target="_blank" rel="noreferrer">
              Privacy Pools docs
            </a>
            <a href="https://github.com/0xbow-io/privacy-pools-v2-monorepo" target="_blank" rel="noreferrer">
              SDK repository
            </a>
            <Link to="/app/privacy">Privacy model</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
