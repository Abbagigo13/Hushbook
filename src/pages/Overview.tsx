import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { NoteStatus } from "@0xbow/privacy-pools-v2-sdk";

import { useSession } from "../context/SessionContext";
import { TOKENS } from "../lib/constants";
import {
  activeNotesForToken,
  loadInvoices,
  sumActiveNotes,
  syncInvoicesWithAccount,
  type Invoice,
} from "../lib/invoices";
import { formatAmount, formatDateTime, formatTokenAmount, noteTimestampMs, shortAddress } from "../lib/format";
import {
  Button,
  Callout,
  Card,
  EmptyState,
  OnboardingPanel,
  PageHeader,
  StatusPill,
  SyncButton,
} from "../components/ui";
import {
  IconArrow,
  IconFile,
  IconReceipt,
  IconSpark,
  IconWallet,
} from "../components/icons";

export function Overview() {
  const {
    address,
    session,
    status,
    keystoreRegistered,
    notes,
    accountExport,
    isSyncing,
    lastSync,
    storagePassphrase,
  } = useSession();
  const [ppUsdtUnderlying, setPpUsdtUnderlying] = useState<bigint | null>(null);
  const [yieldError, setYieldError] = useState<string | null>(null);
  const [localInvoices, setLocalInvoices] = useState<Invoice[]>([]);

  const ppusdtShares = sumActiveNotes(notes, TOKENS.PPUSDT.address);

  useEffect(() => {
    let cancelled = false;
    if (!address || !storagePassphrase) {
      setLocalInvoices([]);
      return;
    }
    loadInvoices(address, storagePassphrase)
      .then((loaded) => {
        if (!cancelled) setLocalInvoices(loaded);
      })
      .catch(() => {
        if (!cancelled) setLocalInvoices([]);
      });
    return () => {
      cancelled = true;
    };
  }, [address, storagePassphrase]);

  useEffect(() => {
    let cancelled = false;
    if (!session || ppusdtShares === 0n) {
      setPpUsdtUnderlying(null);
      setYieldError(null);
      return;
    }
    const yieldSession = session.yieldFor(TOKENS.PPUSDT.address);
    if (!yieldSession) {
      setPpUsdtUnderlying(null);
      setYieldError("No ppUSDT yield deployment is configured for this chain.");
      return;
    }
    yieldSession.token
      .previewRedeem(ppusdtShares)
      .then((value) => {
        if (!cancelled) {
          setPpUsdtUnderlying(value);
          setYieldError(null);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) setYieldError(err instanceof Error ? err.message : "Could not read ppUSDT value.");
      });
    return () => {
      cancelled = true;
    };
  }, [ppusdtShares, session]);

  const fdusdBalance = sumActiveNotes(notes, TOKENS.FDUSD.address);
  const pendingNotes = notes.filter((note) => note.status === NoteStatus.PENDING);
  const activeNotes = notes.filter((note) => note.status === NoteStatus.ACTIVE);

  const syncedInvoices = accountExport
    ? syncInvoicesWithAccount(localInvoices, accountExport).invoices
    : localInvoices;
  const openInvoices = syncedInvoices.filter((invoice) => invoice.status === "open").length;
  const paidInvoices = syncedInvoices.filter((invoice) => invoice.status === "paid").length;

  if (status !== "ready" || !session) {
    return (
      <div className="page">
        <PageHeader
          eyebrow="Overview"
          title="Your private books"
          description="Connect a wallet, derive your session keys and register once to start invoicing and paying privately."
        />
        <OnboardingPanel />
      </div>
    );
  }

  const recentNotes = [...notes]
    .sort((a, b) => (noteTimestampMs(b.createdAtBlock) ?? 0) - (noteTimestampMs(a.createdAtBlock) ?? 0))
    .slice(0, 6);

  return (
    <div className="page">
      <PageHeader
        eyebrow="Overview"
        title={`Good to see you, ${shortAddress(address, 3)}`}
        description={
          lastSync
            ? `Books synced ${formatDateTime(lastSync)}. ${keystoreRegistered ? "Private account registered." : "Register your account before spending."}`
            : "Your session is ready. Sync notes to pull your shielded balances from BNB Chain."
        }
        actions={<SyncButton />}
      />

      <div className="stat-grid">
        <Card className="stat-card">
          <div className="stat-label">Shielded FDUSD</div>
          <div className="stat-value">{formatAmount(fdusdBalance, 18, 2)}</div>
          <div className="stat-sub">Invoice settlement asset</div>
          <div className="stat-icon">
            <IconWallet width={18} height={18} />
          </div>
        </Card>
        <Card className="stat-card">
          <div className="stat-label">Shielded ppUSDT</div>
          <div className="stat-value">
            {formatAmount(ppusdtShares, 18, 2)}
            <span className="stat-unit">shares</span>
          </div>
          <div className="stat-sub">
            {ppUsdtUnderlying !== null
              ? `≈ ${formatAmount(ppUsdtUnderlying, 18, 2)} USDT redeemable`
              : yieldError ?? "Yield-bearing USDT share"}
          </div>
          <div className="stat-icon stat-icon-gold">
            <IconSpark width={18} height={18} />
          </div>
        </Card>
        <Card className="stat-card">
          <div className="stat-label">Invoices</div>
          <div className="stat-value">
            {openInvoices}
            <span className="stat-unit">open</span>
          </div>
          <div className="stat-sub">{paidInvoices} paid · {syncedInvoices.length} total</div>
          <div className="stat-icon">
            <IconFile width={18} height={18} />
          </div>
        </Card>
        <Card className="stat-card">
          <div className="stat-label">Active notes</div>
          <div className="stat-value">
            {activeNotes.length}
            <span className="stat-unit">spendable</span>
          </div>
          <div className="stat-sub">{pendingNotes.length} pending ASP attestation</div>
          <div className="stat-icon">
            <IconReceipt width={18} height={18} />
          </div>
        </Card>
      </div>

      <div className="overview-grid">
        <Card className="panel">
          <div className="panel-head">
            <div>
              <div className="eyebrow">Quick actions</div>
              <h2>Run the business</h2>
            </div>
          </div>
          <div className="quick-grid">
            <Link to="/app/invoices" className="quick-card">
              <span className="quick-icon"><IconFile width={19} height={19} /></span>
              <span>
                <strong>Create an invoice</strong>
                <small>Share a payment request link</small>
              </span>
              <IconArrow width={16} height={16} />
            </Link>
            <Link to="/app/payouts" className="quick-card">
              <span className="quick-icon"><IconWallet width={19} height={19} /></span>
              <span>
                <strong>Pay a contractor</strong>
                <small>Private transfer from notes</small>
              </span>
              <IconArrow width={16} height={16} />
            </Link>
            <Link to="/app/treasury" className="quick-card">
              <span className="quick-icon"><IconSpark width={19} height={19} /></span>
              <span>
                <strong>Fund & earn</strong>
                <small>Deposit FDUSD or USDT → ppUSDT</small>
              </span>
              <IconArrow width={16} height={16} />
            </Link>
            <Link to="/app/audit" className="quick-card">
              <span className="quick-icon"><IconReceipt width={19} height={19} /></span>
              <span>
                <strong>Verify a receipt</strong>
                <small>Check a payment against chain</small>
              </span>
              <IconArrow width={16} height={16} />
            </Link>
          </div>
        </Card>

        <Card className="panel">
          <div className="panel-head">
            <div>
              <div className="eyebrow">Recent notes</div>
              <h2>Shielded activity</h2>
            </div>
            <SyncButton />
          </div>
          {recentNotes.length === 0 ? (
            <EmptyState
              title={isSyncing ? "Syncing notes…" : "No notes yet"}
              description={
                isSyncing
                  ? "Reading pool events from your RPC. This can take a moment."
                  : "Fund your shielded balance in Treasury, or receive an invoice payment."
              }
              action={
                <Link to="/app/treasury" className="btn btn-secondary btn-sm">
                  Open Treasury
                </Link>
              }
            />
          ) : (
            <div className="note-list">
              {recentNotes.map((note) => (
                <div key={note.commitment} className="note-row">
                  <div>
                    <div className="note-amount">{formatTokenAmount(note.value, note.tokenId, 2)}</div>
                    <div className="note-meta mono">{shortAddress(note.commitment, 6)}</div>
                  </div>
                  <div className="note-side">
                    <StatusPill
                      tone={
                        note.status === NoteStatus.ACTIVE
                          ? "success"
                          : note.status === NoteStatus.PENDING
                            ? "pending"
                            : "neutral"
                      }
                    >
                      {note.status === NoteStatus.ACTIVE
                        ? "Active"
                        : note.status === NoteStatus.PENDING
                          ? "Pending ASP"
                          : note.status}
                    </StatusPill>
                    <span className="muted">{formatDateTime(noteTimestampMs(note.createdAtBlock))}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      <Callout tone="info" title="What stays private">
        In-pool transfers hide who paid whom and how much. Deposits and withdrawals are public,
        and a first-time client paying from their wallet makes a public deposit. Read the{" "}
        <Link to="/app/privacy" className="inline-link">privacy model</Link> before you promise
        confidentiality to a client.
      </Callout>

      <div className="overview-links">
        <Button variant="ghost" size="sm" onClick={() => window.location.reload()}>
          Refresh page
        </Button>
      </div>
    </div>
  );
}
