import { useEffect, useState } from "react";
import { createPublicClient, http } from "viem";
import { bsc } from "viem/chains";
import { PoseidonHashService } from "@0xbow/privacy-pools-v2-sdk";

import { BNB_DEPLOYMENT, BSC_RPC_URL, POOL_VAULT_COMMITMENTS_ABI } from "../lib/constants";
import { friendlyError } from "../lib/errors";
import { formatAmount } from "../lib/format";
import {
  parsePaymentReceipt,
  verifyPaymentReceipt,
  type PaymentReceipt,
  type ReceiptCheck,
} from "../lib/receipts";
import {
  Button,
  Callout,
  Card,
  ExplorerLink,
  PageHeader,
  StatusPill,
} from "../components/ui";
import { IconAlert, IconCheck, IconReceipt } from "../components/icons";

export function Audit() {
  const [raw, setRaw] = useState("");
  const [receipt, setReceipt] = useState<PaymentReceipt | null>(null);
  const [checks, setChecks] = useState<ReceiptCheck[]>([]);
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    try {
      const stored = sessionStorage.getItem("hushbook:lastReceipt");
      if (stored) {
        // Consume the handed-off receipt so its noteSecret does not linger in
        // session storage, then verify it straight away.
        sessionStorage.removeItem("hushbook:lastReceipt");
        setRaw(stored);
        void handleVerify(stored);
      }
    } catch {
      // ignore
    }
    // Runs once on arrival from the invoice ledger.
  }, []);

  async function handleVerify(input?: string) {
    setError(null);
    setChecks([]);
    setReceipt(null);
    const text = (input ?? raw).trim();
    if (!text) {
      setError("Paste a receipt JSON or choose a receipt file first.");
      return;
    }
    setVerifying(true);
    try {
      const parsed = parsePaymentReceipt(text);
      const hashService = await PoseidonHashService.create();
      const publicClient = createPublicClient({
        chain: bsc,
        transport: http(BSC_RPC_URL),
      });
      const result = await verifyPaymentReceipt(parsed, {
        hash: (inputs) => hashService.hash(inputs as `0x${string}`[]),
        readCommitment: async (commitment) => {
          const value = await publicClient.readContract({
            address: BNB_DEPLOYMENT.poolAddress as `0x${string}`,
            abi: POOL_VAULT_COMMITMENTS_ABI,
            functionName: "commitments",
            args: [BigInt(commitment)],
          });
          return value as bigint;
        },
      });
      setReceipt(parsed);
      setChecks(result);
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setVerifying(false);
    }
  }

  async function handleFile(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setRaw(text);
    void handleVerify(text);
  }

  const overallOk = checks.length > 0 && checks.every((check) => check.ok);
  const failed = checks.filter((check) => !check.ok);

  return (
    <div className="page">
      <PageHeader
        eyebrow="Audit"
        title="Verify a payment receipt"
        description="A receipt reveals exactly one payment. The auditor recomputes its Poseidon commitment in the browser and checks it against PoolVault on BNB Chain."
      />

      <div className="audit-grid">
        <Card className="panel">
          <div className="panel-head">
            <div>
              <div className="eyebrow">Receipt input</div>
              <h2>Paste or upload JSON</h2>
            </div>
            <StatusPill tone="neutral">Read-only</StatusPill>
          </div>
          <label className="file-drop">
            <input type="file" accept="application/json,.json" onChange={(event) => void handleFile(event)} />
            <span className="file-drop-icon"><IconReceipt width={20} height={20} /></span>
            <span>
              <strong>Choose a receipt file</strong>
              <small>or paste the JSON below</small>
            </span>
          </label>
          <textarea
            className="input textarea receipt-input"
            rows={14}
            value={raw}
            onChange={(event) => setRaw(event.target.value)}
            placeholder='{ "type": "privacy-pools-v2-payment-receipt", ... }'
            spellCheck={false}
          />
          {error ? <div className="form-error">{error}</div> : null}
          <div className="form-actions">
            <Button onClick={() => void handleVerify()} loading={verifying} icon={<IconCheck width={16} height={16} />}>
              {verifying ? "Verifying against BNB Chain…" : "Verify receipt"}
            </Button>
            <Button variant="ghost" onClick={() => { setRaw(""); setReceipt(null); setChecks([]); setError(null); }}>
              Clear
            </Button>
          </div>
          <p className="muted">
            Nothing leaves this page except a read-only RPC call to BNB Chain. The receipt's
            noteSecret is never sent to a server.
          </p>
        </Card>

        <div className="audit-side">
          {checks.length > 0 ? (
            <Card className="panel">
              <div className="panel-head">
                <div>
                  <div className="eyebrow">Result</div>
                  <h2>{overallOk ? "Receipt verified" : "Verification failed"}</h2>
                </div>
                <StatusPill tone={overallOk ? "success" : "danger"}>
                  {checks.length - failed.length} of {checks.length} checks passed
                </StatusPill>
              </div>
              <div className="check-list">
                {checks.map((check) => (
                  <div key={check.id} className={`check-row ${check.ok ? "check-ok" : "check-fail"}`}>
                    <span className="check-icon">
                      {check.ok ? <IconCheck width={16} height={16} /> : <IconAlert width={16} height={16} />}
                    </span>
                    <div>
                      <strong>{check.label}</strong>
                      <p>{check.detail}</p>
                    </div>
                  </div>
                ))}
              </div>
              {overallOk && receipt ? (
                <Callout tone="success" title="What this proves">
                  This exact value of this asset was inserted into Privacy Pools on BNB Chain at
                  this commitment, addressed to this recipient. It does not reveal any other
                  payment, balance or note in the merchant's account.
                </Callout>
              ) : (
                <Callout tone="danger" title="Do not rely on this receipt">
                  At least one check failed. Ask the merchant for a fresh receipt and verify it
                  again before treating the payment as settled.
                </Callout>
              )}
            </Card>
          ) : (
            <Card className="panel">
              <div className="panel-head">
                <div>
                  <div className="eyebrow">How it works</div>
                  <h2>Checks run on every receipt</h2>
                </div>
              </div>
              <div className="check-list">
                <div className="check-row">
                  <span className="check-icon check-icon-neutral">1</span>
                  <div>
                    <strong>Recompute noteAddressHash</strong>
                    <p>Poseidon(ownerAddress, noteSecret) must equal the receipt's noteAddressHash.</p>
                  </div>
                </div>
                <div className="check-row">
                  <span className="check-icon check-icon-neutral">2</span>
                  <div>
                    <strong>Recompute commitment</strong>
                    <p>Poseidon(precommitment, label) must equal the receipt's commitment.</p>
                  </div>
                </div>
                <div className="check-row">
                  <span className="check-icon check-icon-neutral">3</span>
                  <div>
                    <strong>Confirm on BNB Chain</strong>
                    <p>PoolVault.commitments(commitment) must return a non-zero timestamp.</p>
                  </div>
                </div>
                <div className="check-row">
                  <span className="check-icon check-icon-neutral">4</span>
                  <div>
                    <strong>Receipt fields agree with the note</strong>
                    <p>The shown amount, token and recipient must match the verified note.</p>
                  </div>
                </div>
                <div className="check-row">
                  <span className="check-icon check-icon-neutral">5</span>
                  <div>
                    <strong>Payment covers the invoice</strong>
                    <p>When the receipt names an invoice, the note must be at least that amount.</p>
                  </div>
                </div>
              </div>
              <Callout tone="info" title="Selective disclosure">
                A receipt is scoped to one payment. Sharing it does not hand over a viewing key,
                spending key or any other transaction. Treat the JSON as sensitive: its
                noteSecret reveals that one payment to whoever reads it.
              </Callout>
            </Card>
          )}

          {receipt ? (
            <Card className="panel receipt-summary">
              <div className="panel-head">
                <div>
                  <div className="eyebrow">Receipt details</div>
                  <h2>{receipt.invoice?.number ?? "Payment receipt"}</h2>
                </div>
                <StatusPill tone="neutral">{receipt.payment.amountFormatted}</StatusPill>
              </div>
              <dl className="receipt-dl">
                <div>
                  <dt>Recipient</dt>
                  <dd className="mono">{receipt.payment.toRecipientWallet}</dd>
                </div>
                <div>
                  <dt>Amount</dt>
                  <dd>{formatAmount(BigInt(receipt.note.value), 18, 4)} (raw {receipt.note.value})</dd>
                </div>
                <div>
                  <dt>Transaction</dt>
                  <dd>
                    <ExplorerLink hash={receipt.payment.txHash} label={receipt.payment.txHash} />
                  </dd>
                </div>
                <div>
                  <dt>Pool</dt>
                  <dd className="mono">{receipt.pool.poolAddress}</dd>
                </div>
                <div>
                  <dt>Commitment</dt>
                  <dd className="mono break">{receipt.note.commitment}</dd>
                </div>
                {receipt.invoice ? (
                  <>
                    <div>
                      <dt>Client</dt>
                      <dd>{receipt.invoice.clientName}</dd>
                    </div>
                    <div>
                      <dt>Description</dt>
                      <dd>{receipt.invoice.description}</dd>
                    </div>
                    {receipt.invoice.signer ? (
                      <div>
                        <dt>Invoice signed by</dt>
                        <dd className="mono break">{receipt.invoice.signer}</dd>
                      </div>
                    ) : null}
                  </>
                ) : null}
              </dl>
            </Card>
          ) : null}
        </div>
      </div>
    </div>
  );
}
