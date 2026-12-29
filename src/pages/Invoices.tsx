import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import { useSession } from "../context/SessionContext";
import { MIN_INVOICE_AMOUNT, TOKENS } from "../lib/constants";
import { friendlyError } from "../lib/errors";
import { formatDate, formatTokenAmount, parseAmount, toHexAmount } from "../lib/format";
import {
  buildUnsignedInvoicePayload,
  findInvoiceNote,
  hasValidShareSignature,
  invoiceShareUrl,
  loadInvoices,
  nextInvoiceNumber,
  saveInvoices,
  syncInvoicesWithAccount,
  type Invoice,
} from "../lib/invoices";
import { buildPaymentReceipt } from "../lib/receipts";
import { invoiceSigningMessage } from "../lib/signing";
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

export function Invoices() {
  const {
    address,
    session,
    status,
    walletClient,
    storagePassphrase,
    businessName,
    setBusinessName,
    accountExport,
    isSyncing,
    refreshNotes,
  } = useSession();
  const navigate = useNavigate();
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [bookLoaded, setBookLoaded] = useState(false);
  const [storageError, setStorageError] = useState<string | null>(null);
  const [signingId, setSigningId] = useState<string | null>(null);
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
    let cancelled = false;
    setBookLoaded(false);
    setStorageError(null);
    if (!address || !storagePassphrase) {
      setInvoices([]);
      return;
    }
    loadInvoices(address, storagePassphrase)
      .then((loaded) => {
        if (cancelled) return;
        setInvoices(loaded);
        setBookLoaded(true);
      })
      .catch(() => {
        if (cancelled) return;
        setStorageError(
          "Your saved invoices could not be decrypted. They were left untouched. Sign in with the same wallet that created them.",
        );
      });
    return () => {
      cancelled = true;
    };
  }, [address, storagePassphrase]);

  useEffect(() => {
    if (!address || !storagePassphrase || !accountExport || !bookLoaded) return;
    const { invoices: next, changed } = syncInvoicesWithAccount(invoices, accountExport);
    if (!changed) return;
    setInvoices(next);
    void saveInvoices(address, next, storagePassphrase).catch((err) =>
      setStorageError(friendlyError(err)),
    );
    // Reconcile only when new notes arrive or the book finishes loading.
  }, [accountExport, address, storagePassphrase, bookLoaded]);

  async function persist(next: Invoice[]): Promise<void> {
    if (!address || !storagePassphrase || !bookLoaded) {
      throw new Error("Your invoice book is still locked. Wait for it to load and try again.");
    }
    setInvoices(next);
    await saveInvoices(address, next, storagePassphrase);
  }

  async function signInvoice(invoice: Invoice): Promise<Invoice> {
    if (!walletClient || !address) throw new Error("Connect your wallet to sign the link.");
    const unsigned = buildUnsignedInvoicePayload(invoice, businessName);
    const signature = await walletClient.signMessage({
      message: invoiceSigningMessage(unsigned),
    });
    return {
      ...invoice,
      share: { merchantName: businessName, signer: address, signature },
    };
  }

  async function handleSign(invoice: Invoice, thenCopy: boolean) {
    setActionError(null);
    setSigningId(invoice.id);
    try {
      const signed = await signInvoice(invoice);
      await persist(invoices.map((item) => (item.id === invoice.id ? signed : item)));
      if (thenCopy) {
        await navigator.clipboard.writeText(invoiceShareUrl(signed, businessName));
        setReceiptNotice(`Signed link for ${invoice.number} copied.`);
      }
    } catch (err) {
      setActionError(friendlyError(err));
    } finally {
      setSigningId(null);
    }
  }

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
    if (!bookLoaded) {
      setFormError("Your invoice book is still unlocking. Try again in a moment.");
      return;
    }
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
    if (amountBase < MIN_INVOICE_AMOUNT) {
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
      let stored = invoice;
      try {
        // The merchant wallet vouches for the link. If this is rejected the
        // invoice is still saved and can be signed later from the ledger.
        stored = await signInvoice(invoice);
      } catch {
        setActionError("The invoice was saved without a signature. Sign it before sharing the link.");
      }
      await persist([stored, ...invoices]);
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
    persist(invoices.filter((item) => item.id !== invoice.id)).catch((err) =>
      setActionError(friendlyError(err)),
    );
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

      {storageError ? (
        <Callout tone="danger" title="Invoice book unavailable">
          {storageError}
        </Callout>
      ) : null}
      {receiptNotice ? (
        <Callout tone="success" title="Done">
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
              {hasValidShareSignature(lastCreated, businessName) ? (
                <div className="share-link-row">
                  <code className="share-link">{invoiceShareUrl(lastCreated, businessName)}</code>
                  <CopyButton text={invoiceShareUrl(lastCreated, businessName)} label="Copy link" />
                </div>
              ) : (
                <div className="share-link-row">
                  <span className="muted">
                    This link is not signed yet. Payers will refuse unsigned links.
                  </span>
                  <Button
                    size="sm"
                    onClick={() => void handleSign(lastCreated, true)}
                    loading={signingId === lastCreated.id}
                  >
                    Sign & copy link
                  </Button>
                </div>
              )}
              <p className="muted">
                The link is signed by your wallet, so any edit to the amount, name or description
                invalidates it. Payers see your wallet address as the signer, so tell them which
                address to expect. Anyone with the link can pay the request.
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
          <Field
            label="Shown on payment links"
            hint="Stored only on this device. Changing it means links must be signed again."
            htmlFor="business-name"
          >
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
              <span>Awaiting ASP</span>
              <strong>{invoices.filter((invoice) => invoice.status === "pending").length}</strong>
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
            <strong>Sync notes</strong> after a client pays. An invoice is marked paid only once
            the ASP has attested the payment and it is spendable; until then it shows as awaiting
            ASP.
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
                    <StatusPill
                      tone={
                        invoice.status === "paid"
                          ? "success"
                          : invoice.status === "pending"
                            ? "gold"
                            : "pending"
                      }
                    >
                      {invoice.status === "paid"
                        ? "Paid"
                        : invoice.status === "pending"
                          ? "Awaiting ASP"
                          : invoice.receivedBaseUnits
                            ? "Partly paid"
                            : "Open"}
                    </StatusPill>
                    {invoice.paidTxHash ? <ExplorerLink hash={invoice.paidTxHash} label="View tx" /> : null}
                    {invoice.status === "pending" ? (
                      <span className="muted">Received, not spendable until the ASP attests it.</span>
                    ) : null}
                    {invoice.status === "open" && invoice.receivedBaseUnits ? (
                      <span className="muted">
                        Received {formatTokenAmount(BigInt(invoice.receivedBaseUnits), invoice.tokenId, 2)} of{" "}
                        {formatTokenAmount(invoice.amountBaseUnits, invoice.tokenId, 2)}
                      </span>
                    ) : null}
                    {invoice.extraPayments ? (
                      <span className="form-error">
                        {invoice.extraPayments} extra payment{invoice.extraPayments > 1 ? "s" : ""} received. Check for a double payment.
                      </span>
                    ) : null}
                    {invoice.status === "paid" && !paidNote ? (
                      <span className="muted">Note not synced yet</span>
                    ) : null}
                  </div>
                  <div className="invoice-actions">
                    {invoice.status !== "paid" ? (
                      hasValidShareSignature(invoice, businessName) ? (
                        <CopyButton text={link} label="Copy link" />
                      ) : (
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => void handleSign(invoice, true)}
                          loading={signingId === invoice.id}
                        >
                          Sign & copy link
                        </Button>
                      )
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
