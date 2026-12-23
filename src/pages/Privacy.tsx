import { Link } from "react-router-dom";

import { BNB_DEPLOYMENT } from "../lib/constants";
import { Callout, Card, PageHeader, StatusPill } from "../components/ui";
import { IconLock, IconReceipt, IconShield } from "../components/icons";

const contracts = [
  { label: "PoolVault (UUPS proxy)", address: BNB_DEPLOYMENT.poolAddress },
  { label: "Entrypoint", address: BNB_DEPLOYMENT.entrypointAddress },
  { label: "Keystore", address: BNB_DEPLOYMENT.keystoreAddress },
  { label: "ASPRegistry", address: BNB_DEPLOYMENT.aspRegistryAddress },
  { label: "RelaySwaps", address: BNB_DEPLOYMENT.relaySwapsAddress },
];

export function Privacy() {
  return (
    <div className="page">
      <PageHeader
        eyebrow="Privacy model"
        title="What stays private, what leaks, and why"
        description="Hushbook is a business workflow on Privacy Pools v2. This page is the honest version of the privacy promise, including the edges we cannot hide."
      />

      <div className="privacy-cards">
        <Card className="panel">
          <div className="panel-head">
            <div>
              <div className="eyebrow">Private</div>
              <h2>Hidden from the public ledger</h2>
            </div>
            <span className="privacy-card-icon"><IconLock width={18} height={18} /></span>
          </div>
          <ul className="check-ul">
            <li>Sender, recipient and amount of an in-pool transfer.</li>
            <li>Your client list and invoice relationships, when clients pay privately.</li>
            <li>Contractor rates and the composition of your shielded balance.</li>
            <li>Other payments and notes in your account.</li>
            <li>Which deposit a later spend came from, subject to anonymity-set size.</li>
            <li>Any payment other than the one covered by a shared receipt.</li>
          </ul>
        </Card>

        <Card className="panel">
          <div className="panel-head">
            <div>
              <div className="eyebrow">Public / observable</div>
              <h2>What can still leak</h2>
            </div>
            <span className="privacy-card-icon privacy-card-icon-warn"><IconShield width={18} height={18} /></span>
          </div>
          <ul className="check-ul check-ul-warn">
            <li>Deposits: the depositor address and amount are public.</li>
            <li>Withdrawals: the destination address and amount are public.</li>
            <li>Keystore registration transactions.</li>
            <li>Relayer request metadata: asset, fee, proof shape, encrypted payloads and originating IP.</li>
            <li>ASP sees deposit labels and can decline or revoke attestation.</li>
            <li>Timing and amount correlation; a quiet pool has a smaller anonymity set.</li>
            <li>Payment request links carry the amount, token and description to the payer.</li>
            <li>ppUSDT exposes you to Aave and the wrapper's yield fee.</li>
          </ul>
        </Card>
      </div>

      <div className="privacy-grid-2">
        <Card className="panel">
          <div className="eyebrow">Payment choices</div>
          <h2>Wallet pay vs. private pay</h2>
          <div className="privacy-choice">
            <div className="privacy-choice-head">
              <strong>Pay from wallet</strong>
              <StatusPill tone="pending">Public deposit</StatusPill>
            </div>
            <p>
              An ordinary deposit made for the payment request. The payer needs no pool balance
              or registration, and the merchant's note stays private. But the payer's wallet
              address and amount are visible onchain. Use this for a first-time client when
              convenience matters more than sender privacy.
            </p>
          </div>
          <div className="privacy-choice">
            <div className="privacy-choice-head">
              <strong>Pay privately</strong>
              <StatusPill tone="success">Shielded transfer</StatusPill>
            </div>
            <p>
              Spends the payer's shielded notes through a relayer. Sender, recipient and amount
              are hidden from the public ledger. The payer needs a registered account and an
              active note in the invoice asset. Use this for repeat clients, contractors and
              anyone who wants the full privacy property.
            </p>
          </div>
          <Callout tone="info" title="Choose the right promise">
            Hushbook does not claim that a public wallet deposit is private. The checkout page
            labels both options and explains what each one reveals before the payer signs.
          </Callout>
        </Card>

        <Card className="panel">
          <div className="eyebrow">Threat model</div>
          <h2>Who sees what</h2>
          <dl className="receipt-dl">
            <div>
              <dt>Chain observer</dt>
              <dd>Sees deposits and withdrawals. Cannot see which input note is spent, the recipient of an in-pool transfer, or the amount moved inside the pool.</dd>
            </div>
            <div>
              <dt>Relayer</dt>
              <dd>Sees the asset, fee, proof shape, encrypted payloads and request metadata such as IP. Cannot steal funds; can censor or refuse to submit.</dd>
            </div>
            <div>
              <dt>ASP</dt>
              <dd>Sees deposit labels and pool events. Cannot decrypt notes or derive nullifiers. Can decline or revoke attestation; ragequit remains available.</dd>
            </div>
            <div>
              <dt>Viewing key leak</dt>
              <dd>Reveals incoming notes, not spending. Migrate to a new wallet for future activity.</dd>
            </div>
            <div>
              <dt>Wallet compromise</dt>
              <dd>Can re-derive all protocol keys. Move funds to a fresh wallet as fast as possible.</dd>
            </div>
          </dl>
        </Card>
      </div>

      <Card className="panel">
        <div className="panel-head">
          <div>
            <div className="eyebrow">Receipts</div>
            <h2>Selective disclosure without a viewing key</h2>
          </div>
          <span className="privacy-card-icon"><IconReceipt width={18} height={18} /></span>
        </div>
        <p className="privacy-copy">
          Every output note gets a fresh <code>noteSecret</code>. Knowing one secret lets an
          auditor recompute exactly one note's commitment and nothing else. Hushbook exports a
          per-payment receipt containing that note's fields and the payment metadata. The auditor
          page recomputes two Poseidon hashes and checks <code>PoolVault.commitments</code> on
          BNB Chain. The merchant keeps spend control and never hands over a viewing key.
        </p>
        <div className="privacy-actions">
          <Link to="/app/audit" className="btn btn-secondary btn-sm">
            Open the receipt verifier
          </Link>
          <Link to="/app" className="btn btn-ghost btn-sm">
            Back to the app
          </Link>
        </div>
      </Card>

      <Card className="panel">
        <div className="panel-head">
          <div>
            <div className="eyebrow">Deployments</div>
            <h2>Official BNB Chain contracts</h2>
          </div>
          <StatusPill tone="success">Chain 56</StatusPill>
        </div>
        <p className="privacy-copy">
          Hushbook deploys no custom contracts. It uses the production Privacy Pools v2
          deployments operated by 0xbow on BNB Smart Chain.
        </p>
        <div className="address-table">
          {contracts.map((contract) => (
            <div key={contract.label} className="address-row">
              <span>{contract.label}</span>
              <code className="mono">{contract.address}</code>
            </div>
          ))}
        </div>
        <p className="muted">
          SDK: <code>@0xbow/privacy-pools-v2-sdk</code> 1.2.0 · ASP: api-v2.0xbow.io · Relayer:
          v2.fastrelay.xyz (read <code>/v1/details</code> at runtime). No custom contracts were
          deployed for this project.
        </p>
      </Card>
    </div>
  );
}
