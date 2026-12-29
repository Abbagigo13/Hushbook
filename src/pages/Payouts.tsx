import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { NoteStatus } from "@0xbow/privacy-pools-v2-sdk";
import type { RelayTransferParams } from "@0xbow/privacy-pools-v2-sdk";
import { isAddress } from "viem";
import type { Address } from "viem";

import { useSession } from "../context/SessionContext";
import { TOKENS } from "../lib/constants";
import { friendlyError } from "../lib/errors";
import { formatAmount, formatTokenAmount, parseAmount, toHexAmount } from "../lib/format";
import { selectNotesForAmount, sumActiveNotes } from "../lib/invoices";
import {
  Button,
  Callout,
  Card,
  EmptyState,
  ExplorerLink,
  Field,
  OnboardingPanel,
  PageHeader,
  ProofProgress,
  StatusPill,
  SyncButton,
} from "../components/ui";
import { IconArrow, IconLock, IconWallet } from "../components/icons";

type AssetKey = "FDUSD" | "PPUSDT";

/** A proven transfer waiting for the user to approve the relayer fee. */
type PayoutReview = {
  option: RelayTransferParams;
  recipient: string;
  amount: bigint;
  symbol: string;
  fee: bigint | null;
};

export function Payouts() {
  const { session, status, keystoreRegistered, notes, refreshNotes, isSyncing } = useSession();

  const [assetKey, setAssetKey] = useState<AssetKey>("FDUSD");
  const [recipient, setRecipient] = useState("");
  const [amount, setAmount] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [txHash, setTxHash] = useState<string | null>(null);
  const [ppUsdtUnderlying, setPpUsdtUnderlying] = useState<bigint | null>(null);
  const [review, setReview] = useState<PayoutReview | null>(null);

  const token = assetKey === "FDUSD" ? TOKENS.FDUSD : TOKENS.PPUSDT;
  const balance = sumActiveNotes(notes, token.address);
  const ppusdtShares = sumActiveNotes(notes, TOKENS.PPUSDT.address);

  useEffect(() => {
    let cancelled = false;
    if (!session || ppusdtShares === 0n) {
      setPpUsdtUnderlying(null);
      return;
    }
    const yieldSession = session.yieldFor(TOKENS.PPUSDT.address);
    if (!yieldSession) return;
    yieldSession.token
      .previewRedeem(ppusdtShares)
      .then((value) => {
        if (!cancelled) setPpUsdtUnderlying(value);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [ppusdtShares, session]);

  const amountBase = useMemo(() => {
    try {
      return parseAmount(amount, 18);
    } catch {
      return null;
    }
  }, [amount]);

  const selection = useMemo(() => {
    if (!amountBase) return null;
    return selectNotesForAmount(notes, token.address, amountBase);
  }, [amountBase, notes, token.address]);

  if (status !== "ready" || !session) {
    return (
      <div className="page">
        <PageHeader
          eyebrow="Payouts"
          title="Pay contractors without publishing their rates"
          description="Sign in to send private transfers from your shielded balance."
        />
        <OnboardingPanel />
      </div>
    );
  }

  async function handlePayout(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setTxHash(null);
    if (!session) return;
    if (!isAddress(recipient)) {
      setError("Enter a valid recipient address.");
      return;
    }
    if (!amountBase) {
      setError("Enter a valid amount.");
      return;
    }
    if (!selection) {
      setError(
        `No active ${token.symbol} notes cover this amount. Sync notes or fund your shielded balance first.`,
      );
      return;
    }
    setSending(true);
    try {
      const prepared = await session.prepareTransfer({
        inputCommitments: selection.notes.map((note) => note.commitment),
        amount: toHexAmount(amountBase),
        tokenId: token.address,
        recipientDiscoveryData: { evmAddress: recipient as Address },
      });
      const option = prepared.relayOptions[0];
      if (!option) throw new Error("No relayer offered a quote for this payout. Try again shortly.");
      const feeHex = (option as { feeAmount?: string }).feeAmount;
      setReview({
        option,
        recipient,
        amount: amountBase,
        symbol: token.symbol,
        fee: feeHex ? BigInt(feeHex) : null,
      });
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setSending(false);
    }
  }

  async function handleConfirmPayout() {
    if (!session || !review) return;
    setError(null);
    setSending(true);
    try {
      const result = await session.relayTransfer(review.option);
      if (result.spentNullifiersConfirmed === false) {
        throw new Error("The relayer returned a transaction that did not spend the expected notes.");
      }
      setTxHash(result.txReceipt.txHash);
      setReview(null);
      setAmount("");
      setRecipient("");
      void refreshNotes();
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setSending(false);
    }
  }

  const activeForAsset = notes.filter(
    (note) =>
      note.isOwned &&
      note.status === NoteStatus.ACTIVE &&
      note.tokenId.toLowerCase() === token.address.toLowerCase(),
  );

  return (
    <div className="page">
      <PageHeader
        eyebrow="Payouts"
        title="Payouts"
        description="Send a private transfer from your shielded notes. The recipient must have registered a Privacy Pools viewing key."
        actions={<SyncButton />}
      />

      {!keystoreRegistered ? (
        <Callout tone="warning" title="Registration required">
          Register your private account before sending transfers. Use the register button in the
          banner above.
        </Callout>
      ) : null}

      <div className="payout-grid">
        <Card className="panel">
          <div className="panel-head">
            <div>
              <div className="eyebrow">Private transfer</div>
              <h2>Pay a contractor</h2>
            </div>
            <StatusPill tone="neutral">Relayer submitted</StatusPill>
          </div>
          <form className="form-grid" onSubmit={(event) => void handlePayout(event)}>
            <Field label="Recipient address" hint="Must be registered on the Privacy Pools keystore." htmlFor="recipient">
              <input
                id="recipient"
                className="input mono"
                value={recipient}
                onChange={(event) => setRecipient(event.target.value.trim())}
                placeholder="0x…"
                autoComplete="off"
                spellCheck={false}
              />
            </Field>
            <Field label="Asset" htmlFor="asset">
              <select
                id="asset"
                className="input"
                value={assetKey}
                onChange={(event) => setAssetKey(event.target.value as AssetKey)}
              >
                <option value="FDUSD">FDUSD</option>
                <option value="PPUSDT">ppUSDT (yield share)</option>
              </select>
            </Field>
            <Field
              label="Amount"
              hint={
                assetKey === "PPUSDT"
                  ? "Amount is in ppUSDT shares (18 decimals)."
                  : "Amount is in FDUSD (18 decimals)."
              }
              htmlFor="payout-amount"
            >
              <div className="input-affix">
                <input
                  id="payout-amount"
                  className="input"
                  inputMode="decimal"
                  value={amount}
                  onChange={(event) => setAmount(event.target.value)}
                  placeholder="250"
                  autoComplete="off"
                />
                <span>{token.symbol}</span>
              </div>
            </Field>
            <div className="form-span payout-preview">
              <div>
                <span className="muted">Shielded balance</span>
                <strong>{formatAmount(balance, 18, 2)} {token.symbol}</strong>
                {assetKey === "PPUSDT" && ppUsdtUnderlying !== null ? (
                  <span className="muted">≈ {formatAmount(ppUsdtUnderlying, 18, 2)} USDT</span>
                ) : null}
              </div>
              <div>
                <span className="muted">Notes selected</span>
                <strong>{selection ? selection.notes.length : 0}</strong>
              </div>
              <div>
                <span className="muted">Input total</span>
                <strong>{selection ? formatAmount(selection.total, 18, 2) : "—"} {token.symbol}</strong>
              </div>
            </div>
            {error ? <div className="form-error form-span">{error}</div> : null}
            <div className="form-span form-actions">
              <Button
                type="submit"
                loading={sending}
                disabled={!keystoreRegistered || !selection}
                icon={<IconLock width={16} height={16} />}
              >
                {sending && !review ? "Generating proof…" : "Review private payout"}
              </Button>
              <span className="muted">
                Sender, recipient and amount are hidden from the public ledger.
              </span>
            </div>
          </form>
          <ProofProgress active={sending} label="Generating transfer proof & relaying payout…" />
          {review ? (
            <Callout tone="warning" title="Confirm payout and relayer fee">
              <div>
                Send {formatAmount(review.amount, 18, 4)} {review.symbol} to{" "}
                <span className="mono">{review.recipient}</span>.
              </div>
              <div>
                Relayer fee:{" "}
                {review.fee !== null
                  ? `${formatAmount(review.fee, 18, 6)} ${review.symbol}`
                  : "set by the relayer quote (not shown by the SDK for this option)"}
                . The relayer charges a fixed fee and, on most assets, a small share of the amount.
              </div>
              <div className="form-actions">
                <Button onClick={() => void handleConfirmPayout()} loading={sending}>
                  Confirm and relay
                </Button>
                <Button variant="ghost" onClick={() => setReview(null)} disabled={sending}>
                  Cancel
                </Button>
              </div>
            </Callout>
          ) : null}
          {txHash ? (
            <Callout tone="success" title="Payout sent">
              <ExplorerLink hash={txHash} label="View transaction" />
            </Callout>
          ) : null}
          <Callout tone="info" title="Recipient not registered?">
            Ask the contractor to open Hushbook and register their wallet, or send them a payment
            request link from their side. A private transfer to an unregistered address will be
            refused by the SDK.
          </Callout>
        </Card>

        <Card className="panel">
          <div className="panel-head">
            <div>
              <div className="eyebrow">Spendable notes</div>
              <h2>{token.symbol} notes</h2>
            </div>
            <Button variant="ghost" size="sm" onClick={() => void refreshNotes()} loading={isSyncing}>
              Refresh
            </Button>
          </div>
          {activeForAsset.length === 0 ? (
            <EmptyState
              title={`No active ${token.symbol} notes`}
              description="Deposit or receive a payment, then wait for the ASP to attest the note."
              action={
                <Link to="/app/treasury" className="btn btn-secondary btn-sm">
                  Fund in Treasury
                </Link>
              }
            />
          ) : (
            <div className="note-list">
              {activeForAsset.map((note) => (
                <div key={note.commitment} className="note-row">
                  <div>
                    <div className="note-amount">{formatTokenAmount(note.value, note.tokenId, 2)}</div>
                    <div className="note-meta mono">{note.commitment.slice(0, 18)}…</div>
                  </div>
                  <StatusPill tone="success">Active</StatusPill>
                </div>
              ))}
            </div>
          )}
          <div className="overview-links">
            <Link to="/app/treasury" className="text-link">
              Open Treasury <IconArrow width={15} height={15} />
            </Link>
          </div>
        </Card>
      </div>
    </div>
  );
}
