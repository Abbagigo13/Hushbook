import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import { useSession } from "../context/SessionContext";
import { TOKENS } from "../lib/constants";
import { friendlyError } from "../lib/errors";
import { formatDate, formatTokenAmount, shortAddress, toHexAmount } from "../lib/format";
import {
  encodeInvoiceShare,
  findInvoiceNote,
  invoiceShareUrl,
  loadInvoices,
  nextInvoiceNumber,
  saveInvoices,
  syncInvoicesWithAccount,
  type Invoice,
} from "../lib/invoices";
import { buildPaymentReceipt } from "../lib/receipts";
import { parseAmount } from "../lib/format";
import {
  Button,
  Callout,
  Card,
  CopyButton,
  EmptyState,
  ExplorerLink,
  Field,
  OnboardingPanel,
  PageHeader,
  StatusPill,
  SyncButton,
} from "../components/ui";
import { IconArrow, IconCheck, IconFile, IconReceipt } from "../components/icons";

const MIN_FDUSD = 10n * 10n ** 18n;

export function Invoices() {
  const {
    address,
    session,
    status,
    businessName,
    setBusinessName,
    accountExport,
    isSyncing,
    refreshNotes,
  } = useSession();
  const navigate = useNavigate();
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [clientName, setClientName] = useState("");
  const [clientEmail, setClientEmail] = useState("");
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [lastCreatedId, setLastCreatedId] = useState<string | null>(null);
  const [receiptNotice, setReceiptNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    if (!address) {
      setInvoices([]);
      return;
    }
    setInvoices(loadInvoices(address));
  }, [address]);

  useEffect(() => {
    if (!address || !accountExport) return;
    setInvoices((prev) => {
      const { invoices: next, changed } = syncInvoicesWithAccount(prev, accountExport);
      if (!changed) return prev;
      saveInvoices(address, next);
      return next;
    });
  }, [accountExport, address]);

  if (status !== "ready" || !session || !address) {
    return (
      <div className="page">
        <PageHeader
          eyebrow="Invoices"
          title="Get paid without publishing your client list"
          description="Sign in to create payment-request links and reconcile incoming payments."
        />
        <OnboardingPanel />
      </div>
    );
  }

  async function handleCreate(event: React.FormEvent) {
    event.preventDefault();
    setFormError(null);
    setReceiptNotice(null);
    setActionError(null);
    if (!session || !address) return;
    if (!clientName.trim()) {
      setFormError("Add a client name so you can reconcile the payment later.");
      return;
    }
    if (!description.trim()) {
      setFormError("Add a short description for the invoice.");
      return;
    }
    let amountBase: bigint;
    try {
      amountBase = parseAmount(amount, 18);
    } catch (err) {
      setFormError(friendlyError(err));
      return;
    }
    if (amountBase < MIN_FDUSD) {
      setFormError("The pool minimum is 10 FDUSD. Use at least 10.");
      return;
    }
    setCreating(true);
    try {
      const request = await session.generatePaymentRequest({
        amount: toHexAmount(amountBase),
        tokenId: TOKENS.FDUSD.address,
      });
      const invoice: Invoice = {
        id: crypto.randomUUID(),
        number: nextInvoiceNumber(invoices),
        owner: address,
        clientName: clientName.trim(),
        clientEmail: clientEmail.trim() || undefined,
        description: description.trim(),
        amount: amount.trim(),
        amountBaseUnits: toHexAmount(amountBase),
        tokenId: TOKENS.FDUSD.address,
        tokenSymbol: "FDUSD",
        createdAt: Date.now(),
        dueDate: dueDate || undefined,
        status: "open",
        paymentRequest: request,
      };
      const next = [invoice, ...invoices];
      setInvoices(next);
      saveInvoices(address, next);
      setLastCreatedId(invoice.id);
      setClientName("");
      setClientEmail("");
      setDescription("");
      setAmount("");
      setDueDate("");
    } catch (err) {
      setFormError(friendlyError(err));
    } finally {
      setCreating(false);
    }
  }

  function handleDelete(invoice: Invoice) {
    if (!address) return;
    if (!window.confirm(`Remove ${invoice.number} from this device? This does not affect any on-chain payment.`)) {
      return;
    }
    const next = invoices.filter((item) => item.id !== invoice.id);
    setInvoices(next);
    saveInvoices(address, next);
  }

  function makeReceipt(invoice: Invoice): string | null {
    const note = findInvoiceNote(accountExport, invoice);
    if (!note) return null;
    const receipt = buildPaymentReceipt({ note, invoice });
    return JSON.stringify(receipt, null, 2);
  }

  function handleDownloadReceipt(invoice: Invoice) {
    setActionError(null);
    const json = makeReceipt(invoice);
    if (!json) {
      setActionError("The paid note has not been discovered yet. Click Sync notes and try again.");
      return;
    }
    try {
      sessionStorage.setItem("hushbook:lastReceipt", json);
    } catch {
      // ignore storage failures
    }
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${invoice.number}-receipt.json`;
    anchor.click();
    URL.revokeObjectURL(url);
    setReceiptNotice(`Receipt for ${invoice.number} downloaded. It reveals only this payment.`);
  }

  function handleOpenAudit(invoice: Invoice) {
    setActionError(null);
    const json = makeReceipt(invoice);
    if (!json) {
      setActionError("The paid note has not been discovered yet. Click Sync notes and try again.");
      return;
    }
    try {
      sessionStorage.setItem("hushbook:lastReceipt", json);
    } catch {
      // ignore
    }
    navigate("/app/audit");
  }

  const lastCreated = invoices.find((invoice) => invoice.id === lastCreatedId);

  return (
    <div className="page">
      <PageHeader
        eyebrow="Invoices"
        title="Invoices"
        description="Create a payment request, share the link, and reconcile payments when they land in the pool."
        actions={<SyncButton />}
      />

      {receiptNotice ? (
        <Callout tone="success" title="Receipt ready">
          {receiptNotice}{" "}
          <Link to="/app/audit" className="inline-link">
            Verify it in Audit
          </Link>
        </Callout>
      ) : null}
      {actionError ? (
        <Callout tone="danger" title="Could not build receipt">
          {actionError}
        </Callout>
      ) : null}

      <div className="invoices-grid">
        <Card className="panel">
          <div className="panel-head">
            <div>
              <div className="eyebrow">New invoice</div>
              <h2>Create a payment request</h2>
            </div>
            <span className="pill pill-neutral">FDUSD</span>
          </div>
          <form className="form-grid" onSubmit={(event) => void handleCreate(event)}>
            <Field label="Client name" htmlFor="client-name">
              <input
                id="client-name"
                className="input"
                value={clientName}
                onChange={(event) => setClientName(event.target.value)}
                placeholder="Northstar Labs"
                autoComplete="off"
              />
            </Field>
            <Field label="Client email (optional)" htmlFor="client-email">
              <input
                id="client-email"
                className="input"
                type="email"
                value={clientEmail}
                onChange={(event) => setClientEmail(event.target.value)}
                placeholder="ap@northstar.example"
                autoComplete="off"
              />
            </Field>
            <Field label="Amount" hint="Pool minimum: 10 FDUSD" htmlFor="amount">
              <div className="input-affix">
                <input
                  id="amount"
                  className="input"
                  inputMode="decimal"
                  value={amount}
                  onChange={(event) => setAmount(event.target.value)}
                  placeholder="1200"
                  autoComplete="off"
                />
                <span>FDUSD</span>
              </div>
            </Field>
            <Field label="Due date (optional)" htmlFor="due-date">
              <input
                id="due-date"
                className="input"
                type="date"
                value={dueDate}
                onChange={(event) => setDueDate(event.target.value)}
              />
            </Field>
            <div className="form-span">
              <Field label="Description" htmlFor="description">
                <textarea
                  id="description"
                  className="input textarea"
                  rows={3}
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  placeholder="Brand system sprint · May"
                />
              </Field>
            </div>
            {formError ? <div className="form-error form-span">{formError}</div> : null}
            <div className="form-span form-actions">
              <Button type="submit" loading={creating} icon={<IconFile width={16} height={16} />}>
                Create invoice & link
              </Button>
              <span className="muted">
                The link carries a payment request, never your wallet address.
              </span>
            </div>
          </form>

          {lastCreated ? (
            <div className="share-box">
              <div className="share-head">
                <div>
                  <div className="eyebrow">Share link</div>
                  <strong>{lastCreated.number}</strong>
                </div>
                <StatusPill tone="gold">Ready to send</StatusPill>
              </div>
              <div className="share-link-row">
                <code className="share-link">{invoiceShareUrl(lastCreated, businessName)}</code>
                <CopyButton text={invoiceShareUrl(lastCreated, businessName)} label="Copy link" />
              </div>
              <p className="muted">
                Keep this link private until you send it. Anyone with the link can pay the request,
                and the payer sees the amount and description.
              </p>
            </div>
          ) : null}
        </Card>

        <Card className="panel">
          <div className="panel-head">
            <div>
              <div className="eyebrow">Your details</div>
              <h2>Business name</h2>
            </div>
          </div>
          <Field label="Shown on payment links" hint="Stored only on this device." htmlFor="business-name">
            <input
              id="business-name"
              className="input"
              value={businessName}
              onChange={(event) => setBusinessName(event.target.value)}
              placeholder="Hushbook Studio"
            />
          </Field>
          <div className="mini-stats">
            <div>
              <span>Open</span>
              <strong>{invoices.filter((invoice) => invoice.status === "open").length}</strong>
            </div>
            <div>
              <span>Paid</span>
              <strong>{invoices.filter((invoice) => invoice.status === "paid").length}</strong>
            </div>
            <div>
              <span>Total</span>
              <strong>{invoices.length}</strong>
            </div>
          </div>
          <Callout tone="info" title="Reconciliation">
            Payments are matched by the request's pre-committed note slots. Click{" "}
            <strong>Sync notes</strong> after a client pays; the SDK scans the ASP note feed and
            marks the matching invoice paid.
          </Callout>
        </Card>
      </div>

      <Card className="panel">
        <div className="panel-head">
          <div>
            <div className="eyebrow">Ledger</div>
            <h2>All invoices</h2>
          </div>
          <div className="panel-actions">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void refreshNotes()}
              loading={isSyncing}
            >
              Sync payments
            </Button>
          </div>
        </div>

        {invoices.length === 0 ? (
          <EmptyState
            title="No invoices yet"
            description="Create your first payment request above. Nothing is published until a client pays."
          />
        ) : (
          <div className="invoice-list">
            {invoices.map((invoice) => {
              const paidNote = findInvoiceNote(accountExport, invoice);
              const link = invoiceShareUrl(invoice, businessName);
              return (
                <div key={invoice.id} className="invoice-row">
                  <div className="invoice-main">
                    <div className="invoice-number mono">{invoice.number}</div>
                    <div>
                      <div className="invoice-client">{invoice.clientName}</div>
                      <div className="invoice-desc">{invoice.description}</div>
                    </div>
                  </div>
                  <div className="invoice-amount">
                    <strong>{formatTokenAmount(invoice.amountBaseUnits, invoice.tokenId, 2)}</strong>
                    <span className="muted">
                      {invoice.dueDate ? `Due ${formatDate(new Date(invoice.dueDate).getTime())}` : `Created ${formatDate(invoice.createdAt)}`}
                    </span>
                  </div>
                  <div className="invoice-status">
                    <StatusPill tone={invoice.status === "paid" ? "success" : "pending"}>
                      {invoice.status === "paid" ? "Paid" : "Open"}
                    </StatusPill>
                    {invoice.paidTxHash ? <ExplorerLink hash={invoice.paidTxHash} label="View tx" /> : null}
                    {invoice.status === "paid" && !paidNote ? (
                      <span className="muted">Note not synced yet</span>
                    ) : null}
                  </div>
                  <div className="invoice-actions">
                    {invoice.status === "open" ? (
                      <CopyButton text={link} label="Copy link" />
                    ) : (
                      <>
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => handleDownloadReceipt(invoice)}
                          icon={<IconReceipt width={15} height={15} />}
                        >
                          Receipt
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleOpenAudit(invoice)}
                          icon={<IconCheck width={15} height={15} />}
                        >
                          Verify
                        </Button>
                      </>
                    )}
                    <Button variant="ghost" size="sm" onClick={() => handleDelete(invoice)}>
                      Remove
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      <div className="overview-links">
        <Link to="/app" className="text-link">
          Back to overview <IconArrow width={15} height={15} />
        </Link>
      </div>
    </div>
  );
}
