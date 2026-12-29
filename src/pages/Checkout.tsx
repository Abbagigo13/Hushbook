import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import type { PaymentRequest } from "@0xbow/privacy-pools-v2-sdk";

import { SiteFooter } from "../components/SiteFooter";
import { useSession } from "../context/SessionContext";
import { BSC_CHAIN_ID, ERC20_BALANCE_ABI, getTokenInfo, getTokenSymbol } from "../lib/constants";
import { verifyInvoiceSignature, type SignatureCheck } from "../lib/signing";
import { friendlyError } from "../lib/errors";
import { formatAmount, formatDate, shortAddress } from "../lib/format";
import {
  decodeInvoiceShare,
  isPaymentRequestExpired,
  selectNotesForAmount,
  type InvoiceSharePayload,
} from "../lib/invoices";
import { buildWalletNoteData, randomHex32 } from "../lib/sdk";
import {
  Button,
  Callout,
  Card,
  ExplorerLink,
  ProofProgress,
  StatusPill,
} from "../components/ui";
import {
  IconArrow,
  IconCheck,
  IconLock,
  IconReceipt,
  IconWallet,
} from "../components/icons";

function paidStorageKey(owner: string, paymentId: string): string {
  return `hushbook:paid:${owner.toLowerCase()}:${paymentId.toLowerCase()}`;
}

export function Checkout() {
  const { encoded } = useParams<{ encoded: string }>();
  const {
    address,
    chainId,
    status,
    error: sessionError,
    session,
    walletClient,
    publicClient,
    noteComputation,
    keystoreRegistered,
    connect,
    switchNetwork,
    signIn,
    registerKeystore,
    refreshNotes,
  } = useSession();

  const [share, setShare] = useState<InvoiceSharePayload | null>(null);
  const [decodeError, setDecodeError] = useState<string | null>(null);
  const [walletPaying, setWalletPaying] = useState(false);
  const [privatePaying, setPrivatePaying] = useState(false);
  const [walletError, setWalletError] = useState<string | null>(null);
  const [privateError, setPrivateError] = useState<string | null>(null);
  const [walletTxHash, setWalletTxHash] = useState<string | null>(null);
  const [privateTxHash, setPrivateTxHash] = useState<string | null>(null);
  const [paidLocally, setPaidLocally] = useState(false);
  const [registering, setRegistering] = useState(false);
  const [walletBalance, setWalletBalance] = useState<bigint | null>(null);

  useEffect(() => {
    if (!encoded) {
      setDecodeError("This payment link is missing its request.");
      return;
    }
    try {
      setShare(decodeInvoiceShare(encoded));
      setDecodeError(null);
    } catch (err) {
      setShare(null);
      setDecodeError(friendlyError(err));
    }
  }, [encoded]);

  const request: PaymentRequest | null = share?.request ?? null;
  const [sigCheck, setSigCheck] = useState<SignatureCheck | null>(null);

  useEffect(() => {
    let cancelled = false;
    setSigCheck(null);
    if (!share) return;
    verifyInvoiceSignature(share).then((result) => {
      if (!cancelled) setSigCheck(result);
    });
    return () => {
      cancelled = true;
    };
  }, [share]);

  useEffect(() => {
    if (!address || !request) {
      setPaidLocally(false);
      return;
    }
    try {
      setPaidLocally(localStorage.getItem(paidStorageKey(address, request.paymentId)) === "1");
    } catch {
      setPaidLocally(false);
    }
  }, [address, request]);

  useEffect(() => {
    let cancelled = false;
    if (!address || !publicClient || !request) {
      setWalletBalance(null);
      return;
    }
    const token = getTokenInfo(request.tokenId);
    if (!token) {
      setWalletBalance(null);
      return;
    }
    const read =
      token.kind === "native"
        ? publicClient.getBalance({ address })
        : publicClient
            .readContract({
              address: token.address,
              abi: ERC20_BALANCE_ABI,
              functionName: "balanceOf",
              args: [address],
            })
            .then((value) => value as bigint);
    read
      .then((value) => {
        if (!cancelled) setWalletBalance(value);
      })
      .catch(() => {
        if (!cancelled) setWalletBalance(null);
      });
    return () => {
      cancelled = true;
    };
  }, [address, publicClient, request]);

  if (decodeError) {
    return (
      <div className="checkout-shell">
        <div className="checkout-top">
          <Link to="/" className="text-link">
            ← Back to Hushbook
          </Link>
        </div>
        <Card className="checkout-card">
          <Callout tone="danger" title="Invalid payment link">
            {decodeError}
          </Callout>
        </Card>
      </div>
    );
  }

  if (!share || !request) {
    return (
      <div className="checkout-shell">
        <div className="checkout-top">
          <Link to="/" className="text-link">
            ← Back to Hushbook
          </Link>
        </div>
        <Card className="checkout-card">
          <div className="skeleton-line" />
          <div className="skeleton-line short" />
        </Card>
      </div>
    );
  }

  const token = getTokenInfo(request.tokenId);
  const decimals = token?.decimals ?? 18;
  const symbol = getTokenSymbol(request.tokenId);
  const amountFormatted = `${formatAmount(BigInt(request.amount), decimals, 2)} ${symbol}`;
  const expired = isPaymentRequestExpired(request);
  const paid = paidLocally || !!walletTxHash || !!privateTxHash;
  const busy = walletPaying || privatePaying;
  const onBsc = chainId === BSC_CHAIN_ID;
  const signatureOk = sigCheck?.status === "valid";
  const insufficient =
    walletBalance !== null && walletBalance < BigInt(request.amount) ? true : false;

  function markPaidLocally() {
    if (!address) return;
    try {
      localStorage.setItem(paidStorageKey(address, request!.paymentId), "1");
    } catch {
      // ignore
    }
    setPaidLocally(true);
  }

  async function handleWalletPay() {
    if (!session || !noteComputation || !address) return;
    setWalletError(null);
    setPrivateError(null);
    if (!signatureOk) {
      setWalletError("This invoice link is not signed by a verified merchant wallet. Nothing was sent.");
      return;
    }
    if (expired) {
      setWalletError("This payment request has expired. Ask the merchant for a fresh link.");
      return;
    }
    if (paid) return;
    setWalletPaying(true);
    try {
      const depositSecret = randomHex32();
      const built = buildWalletNoteData({ request: request!, noteComputation, depositSecret });
      const prepared = await session.prepareDepositFor({
        tokenId: request!.tokenId,
        value: request!.amount,
        noteAddressHash: built.noteAddressHash,
        noteData: built.noteData,
        depositSecret: built.depositSecret,
      });
      const receipt = await session.executeDeposit(prepared);
      setWalletTxHash(receipt.txHash);
      markPaidLocally();
    } catch (err) {
      setWalletError(friendlyError(err));
    } finally {
      setWalletPaying(false);
    }
  }

  async function handlePrivatePay() {
    if (!session) return;
    setPrivateError(null);
    setWalletError(null);
    if (!signatureOk) {
      setPrivateError("This invoice link is not signed by a verified merchant wallet. Nothing was sent.");
      return;
    }
    if (expired) {
      setPrivateError("This payment request has expired. Ask the merchant for a fresh link.");
      return;
    }
    if (paid) return;
    if (!keystoreRegistered) {
      setPrivateError("Register your private account first. It is two wallet transactions.");
      return;
    }
    setPrivatePaying(true);
    try {
      const freshNotes = await session.discoverNotes();
      const selection = selectNotesForAmount(freshNotes, request!.tokenId, BigInt(request!.amount));
      if (!selection) {
        setPrivateError(
          `No spendable ${symbol} note covers this invoice. Fund your shielded balance first, or pay from your wallet.`,
        );
        return;
      }
      const prepared = await session.prepareFulfillPaymentRequest({
        paymentRequest: request!,
        inputCommitments: selection.notes.map((note) => note.commitment),
      });
      const result = await session.relayTransfer(prepared.relayOptions[0]);
      setPrivateTxHash(result.txReceipt.txHash);
      markPaidLocally();
      void refreshNotes();
    } catch (err) {
      setPrivateError(friendlyError(err));
    } finally {
      setPrivatePaying(false);
    }
  }

  async function handleRegister() {
    setRegistering(true);
    try {
      await registerKeystore();
    } catch {
      // surfaced through session error
    } finally {
      setRegistering(false);
    }
  }

  return (
    <div className="checkout-shell">
      <div className="checkout-top">
        <Link to="/" className="text-link">
          ← Hushbook
        </Link>
        <span className="pill pill-neutral">Private invoice</span>
      </div>

      <div className="checkout-grid">
        <Card className="checkout-card invoice-preview">
          <div className="invoice-preview-head">
            <div>
              <div className="eyebrow">Invoice from</div>
              <h1>{share.merchantName}</h1>
            </div>
            <div className="checkout-seal">
              <IconReceipt width={24} height={24} />
            </div>
          </div>
          <div className="invoice-preview-meta">
            <div>
              <span>Invoice</span>
              <strong className="mono">{share.invoiceNumber}</strong>
            </div>
            <div>
              <span>Client</span>
              <strong>{share.clientName || "—"}</strong>
            </div>
            <div>
              <span>Due</span>
              <strong>{share.dueDate ? formatDate(new Date(share.dueDate).getTime()) : "On receipt"}</strong>
            </div>
          </div>
          {sigCheck === null ? (
            <Callout tone="info" title="Checking the merchant signature…">
              Payment is disabled until the signature is verified.
            </Callout>
          ) : sigCheck.status === "valid" ? (
            <Callout tone="success" title="Signed by this wallet">
              <span className="mono">{sigCheck.signer}</span>
              <div>
                The invoice has not been altered since this wallet signed it. Only pay if you
                recognise this address as {share.merchantName}. Hushbook cannot check that for you.
              </div>
            </Callout>
          ) : sigCheck.status === "unsigned" ? (
            <Callout tone="danger" title="Unsigned invoice link">
              Anyone can create an unsigned link with any business name on it. Ask the merchant for
              a freshly signed link.
            </Callout>
          ) : (
            <Callout tone="danger" title="Signature check failed">
              {sigCheck.reason} Do not pay this invoice.
            </Callout>
          )}
          <div className="invoice-preview-desc">{share.description}</div>
          <div className="invoice-preview-total">
            <span>Amount due</span>
            <strong>{amountFormatted}</strong>
          </div>
          {paid ? (
            <Callout tone="success" title="Payment sent">
              This browser has already paid this request.
              {walletTxHash ? (
                <div>
                  <ExplorerLink hash={walletTxHash} label="View transaction" />
                </div>
              ) : null}
              {privateTxHash ? (
                <div>
                  <ExplorerLink hash={privateTxHash} label="View transaction" />
                </div>
              ) : null}
            </Callout>
          ) : expired ? (
            <Callout tone="warning" title="Request expired">
              The merchant stopped scanning for this request. Ask them for a fresh payment link.
            </Callout>
          ) : null}
          <p className="checkout-footnote">
            The merchant will find this payment through their payment request tag. The link itself
            does not reveal their wallet address.
          </p>
        </Card>

        <div className="checkout-side">
          {status !== "ready" || !session ? (
            <Card className="checkout-card">
              <div className="eyebrow">Pay this invoice</div>
              <h2>Connect and sign in</h2>
              <p className="muted">
                Hushbook derives session keys in your browser from one EIP-712 signature. No
                transaction, no gas, no key upload.
              </p>
              <div className="checkout-steps">
                {!address ? (
                  <Button onClick={() => void connect()} loading={status === "connecting"} icon={<IconWallet width={16} height={16} />}>
                    Connect wallet
                  </Button>
                ) : !onBsc ? (
                  <Button onClick={() => void switchNetwork()}>Switch to BNB Chain</Button>
                ) : (
                  <Button
                    onClick={() => void signIn()}
                    loading={status === "signing" || status === "building"}
                    icon={<IconLock width={16} height={16} />}
                  >
                    {status === "signing"
                      ? "Waiting for signature…"
                      : status === "building"
                        ? "Building session…"
                        : "Sign in with wallet"}
                  </Button>
                )}
                {sessionError ? <div className="form-error">{sessionError}</div> : null}
              </div>
              <div className="checkout-address">
                {address ? (
                  <>
                    <span className="muted">Connected</span>
                    <span className="mono">{shortAddress(address, 5)}</span>
                  </>
                ) : (
                  <span className="muted">No wallet connected</span>
                )}
              </div>
            </Card>
          ) : (
            <>
              <Card className="checkout-card">
                <div className="eyebrow">Choose how to pay</div>
                <h2>Two ways to settle</h2>
                <div className="pay-options">
                  <div className="pay-option">
                    <div className="pay-option-head">
                      <span className="pay-option-icon"><IconWallet width={18} height={18} /></span>
                      <div>
                        <strong>Pay from wallet</strong>
                        <span className="muted">Best for a first payment</span>
                      </div>
                    </div>
                    <p>
                      An ordinary deposit made for this request. No pool balance or registration
                      needed. Your wallet address and amount are public onchain; the merchant's
                      note stays private.
                    </p>
                    {walletBalance !== null ? (
                      <div className="pay-balance">
                        Wallet balance: {formatAmount(walletBalance, decimals, 2)} {symbol}
                      </div>
                    ) : null}
                    {insufficient ? (
                      <div className="form-error">
                        Your wallet holds less {symbol} than this invoice. Top up first.
                      </div>
                    ) : null}
                    <Button
                      onClick={() => void handleWalletPay()}
                      loading={walletPaying}
                      disabled={busy || paid || expired || insufficient || !signatureOk}
                      icon={<IconWallet width={16} height={16} />}
                    >
                      {walletPaying ? "Depositing…" : `Pay ${amountFormatted} from wallet`}
                    </Button>
                    {walletError ? <div className="form-error">{walletError}</div> : null}
                    {walletTxHash ? (
                      <Callout tone="success">
                        Payment sent. <ExplorerLink hash={walletTxHash} label="View transaction" />
                      </Callout>
                    ) : null}
                  </div>

                  <div className="pay-option pay-option-private">
                    <div className="pay-option-head">
                      <span className="pay-option-icon pay-option-icon-dark"><IconLock width={18} height={18} /></span>
                      <div>
                        <strong>Pay privately</strong>
                        <span className="muted">From your shielded balance</span>
                      </div>
                    </div>
                    <p>
                      Spends your shielded {symbol} notes through a relayer. Sender, recipient and
                      amount stay out of the public ledger. Needs a registered account and an
                      active {symbol} note.
                    </p>
                    {!keystoreRegistered ? (
                      <div className="pay-register-row">
                        <span className="muted">Registration required for private pay.</span>
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => void handleRegister()}
                          loading={registering}
                        >
                          Register account
                        </Button>
                      </div>
                    ) : null}
                    <Button
                      variant="secondary"
                      onClick={() => void handlePrivatePay()}
                      loading={privatePaying}
                      disabled={busy || paid || expired || !keystoreRegistered || !signatureOk}
                      icon={<IconLock width={16} height={16} />}
                    >
                      {privatePaying ? "Proving & relaying…" : `Pay ${amountFormatted} privately`}
                    </Button>
                    {privateError ? <div className="form-error">{privateError}</div> : null}
                    {privateTxHash ? (
                      <Callout tone="success">
                        Private payment sent. <ExplorerLink hash={privateTxHash} label="View transaction" />
                      </Callout>
                    ) : null}
                    <div className="pay-option-foot">
                      Need a shielded balance?{" "}
                      <Link to="/app/treasury" className="inline-link">
                        Fund in Treasury <IconArrow width={13} height={13} />
                      </Link>
                    </div>
                  </div>
                </div>
                <ProofProgress
                  active={busy}
                  label={privatePaying ? "Generating proof & relaying payment…" : "Generating deposit proof…"}
                />
                <div className="checkout-address">
                  <span className="muted">Paying as</span>
                  <span className="mono">{shortAddress(address, 5)}</span>
                  <StatusPill tone={keystoreRegistered ? "success" : "neutral"}>
                    {keystoreRegistered ? "Registered" : "Wallet pay only"}
                  </StatusPill>
                </div>
              </Card>
              <Card className="checkout-card checkout-note">
                <div className="pay-option-head">
                  <span className="pay-option-icon"><IconCheck width={17} height={17} /></span>
                  <strong>After you pay</strong>
                </div>
                <p>
                  Keep the transaction hash. The merchant syncs notes and exports a receipt they
                  can share with their accountant. A receipt reveals only this payment.
                </p>
              </Card>
            </>
          )}
        </div>
      </div>
      <SiteFooter compact />
    </div>
  );
}
