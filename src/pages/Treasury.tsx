import { useEffect, useMemo, useState } from "react";
import { NoteStatus } from "@0xbow/privacy-pools-v2-sdk";
import { isAddress } from "viem";
import type { Address, Hex } from "viem";

import { useSession } from "../context/SessionContext";
import { TOKENS } from "../lib/constants";
import { friendlyError } from "../lib/errors";
import { formatAmount, formatTokenAmount, parseAmount, toHexAmount } from "../lib/format";
import { activeNotesForToken, sumActiveNotes } from "../lib/invoices";
import { submitPreparedTransaction } from "../lib/sdk";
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
import { IconArrow, IconLock, IconSpark, IconWallet } from "../components/icons";

const MIN_FDUSD = 10n * 10n ** 18n;
const MIN_USDT = 10n * 10n ** 18n;

export function Treasury() {
  const {
    session,
    status,
    walletClient,
    publicClient,
    keystoreRegistered,
    notes,
    refreshNotes,
    isSyncing,
  } = useSession();

  const [fdusdAmount, setFdusdAmount] = useState("");
  const [usdtAmount, setUsdtAmount] = useState("");
  const [fdusdBusy, setFdusdBusy] = useState(false);
  const [yieldBusy, setYieldBusy] = useState(false);
  const [withdrawBusy, setWithdrawBusy] = useState(false);
  const [fdusdError, setFdusdError] = useState<string | null>(null);
  const [yieldError, setYieldError] = useState<string | null>(null);
  const [withdrawError, setWithdrawError] = useState<string | null>(null);
  const [fdusdTx, setFdusdTx] = useState<string | null>(null);
  const [yieldTx, setYieldTx] = useState<string | null>(null);
  const [withdrawTx, setWithdrawTx] = useState<string | null>(null);
  const [yieldNotice, setYieldNotice] = useState<string | null>(null);
  const [withdrawNotice, setWithdrawNotice] = useState<string | null>(null);
  const [ppUsdtUnderlying, setPpUsdtUnderlying] = useState<bigint | null>(null);
  const [selectedNote, setSelectedNote] = useState<string>("");
  const [withdrawShares, setWithdrawShares] = useState("");
  const [withdrawRecipient, setWithdrawRecipient] = useState("");

  const fdusdBalance = sumActiveNotes(notes, TOKENS.FDUSD.address);
  const ppusdtShares = sumActiveNotes(notes, TOKENS.PPUSDT.address);
  const ppusdtNotes = activeNotesForToken(notes, TOKENS.PPUSDT.address);
  const pendingNotes = notes.filter((note) => note.isOwned && note.status === NoteStatus.PENDING);

  useEffect(() => {
    if (!selectedNote && ppusdtNotes[0]) {
      setSelectedNote(ppusdtNotes[0].commitment);
      setWithdrawShares(formatAmount(ppusdtNotes[0].value, 18, 6).replace(/,/g, ""));
    }
  }, [ppusdtNotes, selectedNote]);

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

  const selectedPpNote = useMemo(
    () => ppusdtNotes.find((note) => note.commitment === selectedNote),
    [ppusdtNotes, selectedNote],
  );

  if (status !== "ready" || !session) {
    return (
      <div className="page">
        <PageHeader
          eyebrow="Treasury"
          title="Fund your private balance and put idle dollars to work"
          description="Sign in to shield FDUSD, wrap USDT into ppUSDT, and withdraw to a public address."
        />
        <OnboardingPanel />
      </div>
    );
  }

  async function handleFdusdDeposit(event: React.FormEvent) {
    event.preventDefault();
    setFdusdError(null);
    setFdusdTx(null);
    if (!session) return;
    let amountBase: bigint;
    try {
      amountBase = parseAmount(fdusdAmount, 18);
    } catch (err) {
      setFdusdError(friendlyError(err));
      return;
    }
    if (amountBase < MIN_FDUSD) {
      setFdusdError("The pool minimum is 10 FDUSD.");
      return;
    }
    setFdusdBusy(true);
    try {
      const receipt = await session.deposit({
        tokenId: TOKENS.FDUSD.address,
        value: toHexAmount(amountBase),
      });
      setFdusdTx(receipt.txHash);
      setFdusdAmount("");
      void refreshNotes();
    } catch (err) {
      setFdusdError(friendlyError(err));
    } finally {
      setFdusdBusy(false);
    }
  }

  async function handleYieldDeposit(event: React.FormEvent) {
    event.preventDefault();
    setYieldError(null);
    setYieldTx(null);
    setYieldNotice(null);
    if (!session || !walletClient || !publicClient) return;
    let budget: bigint;
    try {
      budget = parseAmount(usdtAmount, 18);
    } catch (err) {
      setYieldError(friendlyError(err));
      return;
    }
    if (budget < MIN_USDT) {
      setYieldError("Use at least 10 USDT so the minted ppUSDT clears the 10-share pool minimum.");
      return;
    }
    setYieldBusy(true);
    try {
      const yieldSession = session.yieldFor(TOKENS.PPUSDT.address);
      if (!yieldSession) {
        throw new Error("No ppUSDT yield deployment is configured for BNB Chain.");
      }
      const sized = await yieldSession.deposit.sizeSharesForBudget(budget);
      const prepared = await yieldSession.deposit.prepareYieldDeposit({
        value: sized.shares,
        maxUnderlyingIn: sized.maxUnderlyingIn,
      });
      for (const approvalTx of prepared.approvalTxs) {
        const approval = await submitPreparedTransaction({
          walletClient,
          publicClient,
          tx: approvalTx,
        });
        if (approval.status !== "success") throw new Error("USDT approval reverted.");
      }
      const deposit = await submitPreparedTransaction({
        walletClient,
        publicClient,
        tx: prepared.depositTx,
      });
      if (deposit.status !== "success") throw new Error("Yield deposit reverted.");
      try {
        await session.addNotes([{ pendingNote: prepared.pendingNote, txHash: deposit.txHash }]);
      } catch {
        // Discovery is the backstop if local note persistence fails.
      }
      setYieldTx(deposit.txHash);
      setYieldNotice(
        `Shielded ${formatAmount(prepared.sharesValue, 18, 4)} ppUSDT shares for at most ${formatAmount(prepared.maxUnderlyingIn, 18, 2)} USDT. The note is pending ASP attestation.`,
      );
      setUsdtAmount("");
      void refreshNotes();
    } catch (err) {
      setYieldError(friendlyError(err));
    } finally {
      setYieldBusy(false);
    }
  }

  async function handleYieldWithdraw(event: React.FormEvent) {
    event.preventDefault();
    setWithdrawError(null);
    setWithdrawTx(null);
    setWithdrawNotice(null);
    if (!session || !walletClient || !publicClient) return;
    if (!keystoreRegistered) {
      setWithdrawError("Register your private account before withdrawing.");
      return;
    }
    if (!selectedPpNote) {
      setWithdrawError("Select a ppUSDT note to withdraw.");
      return;
    }
    if (!isAddress(withdrawRecipient)) {
      setWithdrawError("Enter a valid recipient address.");
      return;
    }
    let shares: bigint;
    try {
      shares = parseAmount(withdrawShares, 18);
    } catch (err) {
      setWithdrawError(friendlyError(err));
      return;
    }
    if (shares > BigInt(selectedPpNote.value)) {
      setWithdrawError("Amount exceeds the selected note value.");
      return;
    }
    setWithdrawBusy(true);
    try {
      const yieldSession = session.yieldFor(TOKENS.PPUSDT.address);
      if (!yieldSession) {
        throw new Error("No ppUSDT yield deployment is configured for BNB Chain.");
      }
      const prepared = await yieldSession.withdraw.prepareYieldWithdraw({
        inputCommitments: [selectedPpNote.commitment],
        amount: shares,
        amountOut: shares,
        recipient: withdrawRecipient as Address,
        slippageBps: 100n,
      });
      const result = await submitPreparedTransaction({
        walletClient,
        publicClient,
        tx: prepared.withdrawTx,
      });
      if (result.status !== "success") throw new Error("Yield withdrawal reverted.");
      try {
        if (prepared.changePendingNotes.length > 0) {
          await session.addNotes(
            prepared.changePendingNotes.map((pendingNote) => ({
              pendingNote,
              txHash: result.txHash,
            })),
          );
        }
        if (prepared.spentNotes.length > 0) {
          const blockHex = `0x${result.blockNumber.toString(16)}` as Hex;
          await session.markNotesSpent(
            prepared.spentNotes.map((note) => ({
              commitment: note.commitment,
              spentAtBlock: blockHex,
            })),
          );
        }
      } catch {
        // Discovery reconciles local note state from chain on the next sync.
      }
      setWithdrawTx(result.txHash);
      setWithdrawNotice(
        `Unwrapped ${formatAmount(prepared.recipientShares, 18, 4)} ppUSDT to at least ${formatAmount(prepared.minUnderlyingOut, 18, 2)} USDT for ${withdrawRecipient}.`,
      );
      void refreshNotes();
    } catch (err) {
      setWithdrawError(friendlyError(err));
    } finally {
      setWithdrawBusy(false);
    }
  }

  return (
    <div className="page">
      <PageHeader
        eyebrow="Treasury"
        title="Treasury"
        description="Shield FDUSD for invoices, wrap USDT into ppUSDT for yield, and withdraw to a public address when you need fiat."
        actions={<SyncButton />}
      />

      {!keystoreRegistered ? (
        <Callout tone="warning" title="Register before spending">
          Deposits can be made now, but transfers and yield withdrawals require a registered
          private account. Use the register button in the banner above.
        </Callout>
      ) : null}

      <div className="stat-grid">
        <Card className="stat-card">
          <div className="stat-label">Shielded FDUSD</div>
          <div className="stat-value">{formatAmount(fdusdBalance, 18, 2)}</div>
          <div className="stat-sub">Ready for invoice settlement and payouts</div>
          <div className="stat-icon"><IconWallet width={18} height={18} /></div>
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
              : "Aave-backed yield share"}
          </div>
          <div className="stat-icon stat-icon-gold"><IconSpark width={18} height={18} /></div>
        </Card>
        <Card className="stat-card">
          <div className="stat-label">Pending notes</div>
          <div className="stat-value">{pendingNotes.length}</div>
          <div className="stat-sub">Waiting for ASP attestation</div>
          <div className="stat-icon"><IconLock width={18} height={18} /></div>
        </Card>
      </div>

      <div className="treasury-grid">
        <Card className="panel">
          <div className="panel-head">
            <div>
              <div className="eyebrow">Shield</div>
              <h2>Deposit FDUSD</h2>
            </div>
            <StatusPill tone="neutral">Plain deposit</StatusPill>
          </div>
          <form className="form-grid" onSubmit={(event) => void handleFdusdDeposit(event)}>
            <div className="form-span">
              <Field label="Amount" hint="Minimum 10 FDUSD. Deposit is public: depositor and amount are visible onchain." htmlFor="fdusd-amount">
                <div className="input-affix">
                  <input
                    id="fdusd-amount"
                    className="input"
                    inputMode="decimal"
                    value={fdusdAmount}
                    onChange={(event) => setFdusdAmount(event.target.value)}
                    placeholder="250"
                    autoComplete="off"
                  />
                  <span>FDUSD</span>
                </div>
              </Field>
            </div>
            {fdusdError ? <div className="form-error form-span">{fdusdError}</div> : null}
            <div className="form-span form-actions">
              <Button type="submit" loading={fdusdBusy} icon={<IconWallet width={16} height={16} />}>
                {fdusdBusy ? "Proving & depositing…" : "Shield FDUSD"}
              </Button>
              <span className="muted">FDUSD is the invoice settlement asset.</span>
            </div>
          </form>
          <ProofProgress active={fdusdBusy} label="Generating deposit proof & submitting…" />
          {fdusdTx ? (
            <Callout tone="success" title="Deposit submitted">
              <ExplorerLink hash={fdusdTx} label="View transaction" />
              <div>The note stays pending until the ASP attests it. Use Sync notes to refresh.</div>
            </Callout>
          ) : null}
        </Card>

        <Card className="panel">
          <div className="panel-head">
            <div>
              <div className="eyebrow">Earn</div>
              <h2>USDT → ppUSDT</h2>
            </div>
            <StatusPill tone="gold">Aave yield</StatusPill>
          </div>
          <form className="form-grid" onSubmit={(event) => void handleYieldDeposit(event)}>
            <div className="form-span">
              <Field
                label="USDT budget"
                hint="Minimum 10 USDT. The router wraps USDT into ppUSDT shares and shields them in one flow."
                htmlFor="usdt-amount"
              >
                <div className="input-affix">
                  <input
                    id="usdt-amount"
                    className="input"
                    inputMode="decimal"
                    value={usdtAmount}
                    onChange={(event) => setUsdtAmount(event.target.value)}
                    placeholder="100"
                    autoComplete="off"
                  />
                  <span>USDT</span>
                </div>
              </Field>
            </div>
            {yieldError ? <div className="form-error form-span">{yieldError}</div> : null}
            <div className="form-span form-actions">
              <Button type="submit" loading={yieldBusy} icon={<IconSpark width={16} height={16} />}>
                {yieldBusy ? "Wrapping & shielding…" : "Shield ppUSDT"}
              </Button>
              <span className="muted">Yield accrues in the share price, not a rebasing balance.</span>
            </div>
          </form>
          <ProofProgress active={yieldBusy} label="Sizing, approving & depositing into ppUSDT…" />
          {yieldTx ? (
            <Callout tone="success" title="ppUSDT deposit submitted">
              <ExplorerLink hash={yieldTx} label="View transaction" />
              <div>{yieldNotice}</div>
            </Callout>
          ) : null}
        </Card>

        <Card className="panel">
          <div className="panel-head">
            <div>
              <div className="eyebrow">Exit</div>
              <h2>Withdraw ppUSDT → USDT</h2>
            </div>
            <StatusPill tone="neutral">Self-submit</StatusPill>
          </div>
          {ppusdtNotes.length === 0 ? (
            <EmptyState
              title="No active ppUSDT notes"
              description="Shield USDT into ppUSDT first. The note becomes spendable after ASP attestation."
            />
          ) : (
            <form className="form-grid" onSubmit={(event) => void handleYieldWithdraw(event)}>
              <div className="form-span">
                <Field label="ppUSDT note" htmlFor="pp-note">
                  <select
                    id="pp-note"
                    className="input"
                    value={selectedNote}
                    onChange={(event) => {
                      const next = event.target.value;
                      setSelectedNote(next);
                      const note = ppusdtNotes.find((item) => item.commitment === next);
                      if (note) setWithdrawShares(formatAmount(note.value, 18, 6));
                    }}
                  >
                    {ppusdtNotes.map((note) => (
                      <option key={note.commitment} value={note.commitment}>
                        {formatAmount(note.value, 18, 4)} ppUSDT · {note.commitment.slice(0, 12)}…
                      </option>
                    ))}
                  </select>
                </Field>
              </div>
              <Field label="Shares to withdraw" htmlFor="withdraw-shares">
                <div className="input-affix">
                  <input
                    id="withdraw-shares"
                    className="input"
                    inputMode="decimal"
                    value={withdrawShares}
                    onChange={(event) => setWithdrawShares(event.target.value)}
                    autoComplete="off"
                  />
                  <span>ppUSDT</span>
                </div>
              </Field>
              <Field label="USDT recipient" hint="Public address. Withdrawal destination and amount are visible onchain." htmlFor="withdraw-recipient">
                <input
                  id="withdraw-recipient"
                  className="input mono"
                  value={withdrawRecipient}
                  onChange={(event) => setWithdrawRecipient(event.target.value.trim())}
                  placeholder="0x…"
                  autoComplete="off"
                  spellCheck={false}
                />
              </Field>
              {withdrawError ? <div className="form-error form-span">{withdrawError}</div> : null}
              <div className="form-span form-actions">
                <Button
                  type="submit"
                  loading={withdrawBusy}
                  disabled={!keystoreRegistered}
                  icon={<IconLock width={16} height={16} />}
                >
                  {withdrawBusy ? "Unwrapping & withdrawing…" : "Withdraw to USDT"}
                </Button>
                <span className="muted">Slippage floor: 1%.</span>
              </div>
            </form>
          )}
          <ProofProgress active={withdrawBusy} label="Generating withdraw proof & unwrapping shares…" />
          {withdrawTx ? (
            <Callout tone="success" title="Yield withdrawal submitted">
              <ExplorerLink hash={withdrawTx} label="View transaction" />
              <div>{withdrawNotice}</div>
            </Callout>
          ) : null}
        </Card>
      </div>

      <Callout tone="warning" title="Yield is an Aave position">
        ppUSDT shares are backed by Aave v3 aBnbUSDT. You are exposed to Aave; the pool cannot
        insulate you from a reserve loss or paused/frozen market. The wrapper charges a fee of up
        to 20% of yield, never principal. The displayed USD value uses the live{" "}
        <code>previewRedeem</code> rate.
      </Callout>

      <div className="overview-links">
        <Button variant="ghost" size="sm" onClick={() => void refreshNotes()} loading={isSyncing}>
          Refresh balances
        </Button>
      </div>
    </div>
  );
}
