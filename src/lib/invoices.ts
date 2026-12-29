import { NoteStatus } from "@0xbow/privacy-pools-v2-sdk";
import type {
  AccountExport,
  Address,
  Hex,
  Note,
  PaymentRequest,
} from "@0xbow/privacy-pools-v2-sdk";

import { toBase64Url, fromBase64Url } from "./codec";
import { MAX_SHARE_FIELD_LENGTH, getTokenInfo, getTokenSymbol, isInvoiceTokenAllowed } from "./constants";
import { formatAmount, noteTimestampMs } from "./format";
import { readSealed, writeSealed } from "./secureStorage";

/**
 * open: nothing received yet (or only part of the amount).
 * pending: a payment landed but the ASP has not attested it, so it cannot be spent yet.
 * paid: an active (spendable) or already-spent note covers the invoice.
 */
export type InvoiceStatus = "open" | "pending" | "paid";

export type InvoiceSharePayload = {
  v: 1 | 2;
  kind: "hushbook-invoice";
  invoiceId: string;
  invoiceNumber: string;
  merchantName: string;
  clientName: string;
  description: string;
  dueDate?: string;
  request: PaymentRequest;
  /** Wallet that vouches for this link (v2). */
  signer?: Address;
  /** EIP-191 signature over the invoice digest (v2). */
  signature?: Hex;
};

export type InvoiceShareSignature = {
  merchantName: string;
  signer: Address;
  signature: Hex;
};

export type Invoice = {
  id: string;
  number: string;
  owner: string;
  clientName: string;
  clientEmail?: string;
  description: string;
  amount: string;
  amountBaseUnits: string;
  tokenId: Address;
  tokenSymbol: string;
  createdAt: number;
  dueDate?: string;
  status: InvoiceStatus;
  paymentRequest: PaymentRequest;
  /** Signature over the share payload, valid only while merchantName is unchanged. */
  share?: InvoiceShareSignature;
  paidNoteCommitment?: string;
  paidTxHash?: string;
  paidAt?: number;
  paidValue?: string;
  /** Base units received so far when the total is still below the invoice amount. */
  receivedBaseUnits?: string;
  /** Additional qualifying payments beyond the one counted (a possible double payment). */
  extraPayments?: number;
};

const LEGACY_STORAGE_PREFIX = "hushbook:invoices:";
const SEALED_STORAGE_PREFIX = "hushbook:invoicebook:";

/** Prefix of the sealed invoice book for one owner. */
export function invoiceStorageKey(owner: string): string {
  return `${SEALED_STORAGE_PREFIX}${owner.toLowerCase()}`;
}

function legacyInvoiceStorageKey(owner: string): string {
  return `${LEGACY_STORAGE_PREFIX}${owner.toLowerCase()}`;
}

function isInvoice(value: unknown): value is Invoice {
  if (!value || typeof value !== "object") return false;
  const v = value as Partial<Invoice>;
  return (
    typeof v.id === "string" &&
    typeof v.number === "string" &&
    typeof v.owner === "string" &&
    typeof v.amount === "string" &&
    typeof v.tokenId === "string" &&
    typeof v.status === "string" &&
    !!v.paymentRequest &&
    typeof v.paymentRequest.paymentId === "string"
  );
}

/**
 * Loads the encrypted invoice book. A plaintext book written by an earlier
 * version is migrated once: sealed first, then the plaintext copy is removed.
 * Throws if an encrypted book exists but cannot be opened, so callers never
 * overwrite it with an empty list.
 */
export async function loadInvoices(owner: string, passphrase: string): Promise<Invoice[]> {
  const sealed = await readSealed<unknown>(invoiceStorageKey(owner), passphrase);
  if (Array.isArray(sealed)) return sealed.filter(isInvoice);

  const legacyRaw = localStorage.getItem(legacyInvoiceStorageKey(owner));
  if (!legacyRaw) return [];
  let legacy: Invoice[] = [];
  try {
    const parsed = JSON.parse(legacyRaw) as unknown;
    if (Array.isArray(parsed)) legacy = parsed.filter(isInvoice);
  } catch {
    return [];
  }
  await writeSealed(invoiceStorageKey(owner), legacy, passphrase);
  localStorage.removeItem(legacyInvoiceStorageKey(owner));
  return legacy;
}

export async function saveInvoices(
  owner: string,
  invoices: Invoice[],
  passphrase: string,
): Promise<void> {
  await writeSealed(invoiceStorageKey(owner), invoices, passphrase);
}

export function nextInvoiceNumber(invoices: Invoice[]): string {
  const year = new Date().getFullYear();
  const prefix = `INV-${year}-`;
  const highest = invoices.reduce((max, invoice) => {
    if (!invoice.number.startsWith(prefix)) return max;
    const n = Number(invoice.number.slice(prefix.length));
    return Number.isFinite(n) ? Math.max(max, n) : max;
  }, 0);
  return `${prefix}${String(highest + 1).padStart(4, "0")}`;
}

export function buildUnsignedInvoicePayload(
  invoice: Invoice,
  merchantName: string,
): Omit<InvoiceSharePayload, "signer" | "signature"> {
  return {
    v: 2,
    kind: "hushbook-invoice",
    invoiceId: invoice.id,
    invoiceNumber: invoice.number,
    merchantName,
    clientName: invoice.clientName,
    description: invoice.description,
    ...(invoice.dueDate ? { dueDate: invoice.dueDate } : {}),
    request: invoice.paymentRequest,
  };
}

/** True when the stored signature still matches the merchant name shown on the link. */
export function hasValidShareSignature(invoice: Invoice, merchantName: string): boolean {
  return !!invoice.share && invoice.share.merchantName === merchantName;
}

export function encodeInvoicePayload(payload: InvoiceSharePayload): string {
  return toBase64Url(JSON.stringify(payload));
}

export function encodeInvoiceShare(invoice: Invoice, merchantName: string): string {
  const base = buildUnsignedInvoicePayload(invoice, merchantName);
  const payload: InvoiceSharePayload = hasValidShareSignature(invoice, merchantName)
    ? { ...base, signer: invoice.share!.signer, signature: invoice.share!.signature }
    : base;
  return encodeInvoicePayload(payload);
}

function isHex(value: unknown): value is string {
  return typeof value === "string" && /^0x[0-9a-fA-F]+$/.test(value);
}

function isPaymentRequest(value: unknown): value is PaymentRequest {
  if (!value || typeof value !== "object") return false;
  const r = value as Partial<PaymentRequest>;
  return (
    isHex(r.paymentId) &&
    isHex(r.tag) &&
    isHex(r.paymentPubKey) &&
    isHex(r.amount) &&
    isHex(r.tokenId) &&
    Array.isArray(r.noteAddressHashes) &&
    r.noteAddressHashes.length > 0 &&
    r.noteAddressHashes.length <= 16 &&
    r.noteAddressHashes.every(isHex) &&
    (r.expiresAt === undefined || isHex(r.expiresAt))
  );
}

export function decodeInvoiceShare(encoded: string): InvoiceSharePayload {
  let parsed: unknown;
  try {
    parsed = JSON.parse(fromBase64Url(encoded));
  } catch {
    throw new Error("This payment link is damaged or incomplete.");
  }
  if (!parsed || typeof parsed !== "object") {
    throw new Error("This payment link is invalid.");
  }
  const p = parsed as Partial<InvoiceSharePayload>;
  if (
    (p.v !== 1 && p.v !== 2) ||
    p.kind !== "hushbook-invoice" ||
    typeof p.invoiceId !== "string" ||
    typeof p.invoiceNumber !== "string" ||
    typeof p.merchantName !== "string" ||
    typeof p.clientName !== "string" ||
    typeof p.description !== "string" ||
    !isPaymentRequest(p.request) ||
    (p.signer !== undefined && typeof p.signer !== "string") ||
    (p.signature !== undefined && typeof p.signature !== "string")
  ) {
    throw new Error("This payment link is not a valid Hushbook invoice.");
  }
  if (
    p.merchantName.length > MAX_SHARE_FIELD_LENGTH.merchantName ||
    p.clientName.length > MAX_SHARE_FIELD_LENGTH.clientName ||
    p.description.length > MAX_SHARE_FIELD_LENGTH.description
  ) {
    throw new Error("This payment link contains oversized fields and was rejected.");
  }
  if (!isInvoiceTokenAllowed(p.request.tokenId)) {
    throw new Error("This invoice asks for a token Hushbook does not accept. Nothing was sent.");
  }
  let amount: bigint;
  try {
    amount = BigInt(p.request.amount);
  } catch {
    throw new Error("This payment link has an invalid amount.");
  }
  if (amount <= 0n) {
    throw new Error("This payment link has an invalid amount.");
  }
  return p as InvoiceSharePayload;
}

export function isPaymentRequestExpired(request: PaymentRequest, nowMs = Date.now()): boolean {
  if (request.expiresAt === undefined) return false;
  try {
    return BigInt(Math.floor(nowMs)) > BigInt(request.expiresAt);
  } catch {
    return true;
  }
}

export type NoteSelection = {
  notes: Note[];
  total: bigint;
};

export function selectNotesForAmount(
  notes: Note[],
  tokenId: string,
  amount: bigint,
): NoteSelection | null {
  const candidates = notes.filter(
    (note) =>
      note.isOwned &&
      note.status === NoteStatus.ACTIVE &&
      note.tokenId.toLowerCase() === tokenId.toLowerCase() &&
      BigInt(note.value) > 0n,
  );
  if (candidates.length === 0) return null;

  const single = candidates
    .filter((note) => BigInt(note.value) >= amount)
    .sort((a, b) => (BigInt(a.value) < BigInt(b.value) ? -1 : 1))[0];
  if (single) return { notes: [single], total: BigInt(single.value) };

  const byLabel = new Map<string, Note[]>();
  for (const note of candidates) {
    const list = byLabel.get(note.label.toLowerCase()) ?? [];
    list.push(note);
    byLabel.set(note.label.toLowerCase(), list);
  }

  const labelGroups = Array.from(byLabel.values()).sort((a, b) => {
    const totalA = a.reduce((sum, n) => sum + BigInt(n.value), 0n);
    const totalB = b.reduce((sum, n) => sum + BigInt(n.value), 0n);
    return totalA > totalB ? -1 : totalA < totalB ? 1 : 0;
  });

  for (const group of labelGroups) {
    const picked: Note[] = [];
    let total = 0n;
    for (const note of [...group].sort((a, b) => (BigInt(a.value) > BigInt(b.value) ? -1 : 1))) {
      if (picked.length >= 5) break;
      picked.push(note);
      total += BigInt(note.value);
      if (total >= amount) return { notes: picked, total };
    }
  }

  const picked: Note[] = [];
  let total = 0n;
  for (const note of [...candidates].sort((a, b) => (BigInt(a.value) > BigInt(b.value) ? -1 : 1))) {
    if (picked.length >= 5) break;
    picked.push(note);
    total += BigInt(note.value);
    if (total >= amount) return { notes: picked, total };
  }
  return null;
}

export function sumActiveNotes(notes: Note[], tokenId: string): bigint {
  return notes
    .filter(
      (note) =>
        note.isOwned &&
        note.status === NoteStatus.ACTIVE &&
        note.tokenId.toLowerCase() === tokenId.toLowerCase(),
    )
    .reduce((sum, note) => sum + BigInt(note.value), 0n);
}

export function activeNotesForToken(notes: Note[], tokenId: string): Note[] {
  return notes.filter(
    (note) =>
      note.isOwned &&
      note.status === NoteStatus.ACTIVE &&
      note.tokenId.toLowerCase() === tokenId.toLowerCase(),
  );
}

/** Notes a payer created against this invoice's pre-committed slots. */
function notesForInvoice(account: AccountExport, invoice: Invoice): Note[] {
  const slots = new Set(invoice.paymentRequest.noteAddressHashes.map((h) => h.toLowerCase()));
  return account.notes.filter(
    (note) =>
      note.isOwned &&
      slots.has(note.noteAddressHash.toLowerCase()) &&
      note.tokenId.toLowerCase() === invoice.tokenId.toLowerCase(),
  );
}

function isSettled(note: Note): boolean {
  return note.status === NoteStatus.ACTIVE || note.status === NoteStatus.SPENT;
}

function isCounted(note: Note): boolean {
  return isSettled(note) || note.status === NoteStatus.PENDING;
}

export function findInvoiceNote(account: AccountExport | null, invoice: Invoice): Note | undefined {
  if (!account) return undefined;
  if (invoice.paidNoteCommitment) {
    const byCommitment = account.notes.find(
      (note) => note.commitment.toLowerCase() === invoice.paidNoteCommitment!.toLowerCase(),
    );
    if (byCommitment) return byCommitment;
  }
  const want = BigInt(invoice.amountBaseUnits);
  return notesForInvoice(account, invoice).find(
    (note) => isCounted(note) && BigInt(note.value) >= want,
  );
}

type InvoiceOutcome = Pick<
  Invoice,
  | "status"
  | "paidNoteCommitment"
  | "paidTxHash"
  | "paidAt"
  | "paidValue"
  | "receivedBaseUnits"
  | "extraPayments"
>;

function outcomeKey(outcome: InvoiceOutcome): string {
  return [
    outcome.status,
    outcome.paidNoteCommitment ?? "",
    outcome.paidTxHash ?? "",
    outcome.paidValue ?? "",
    outcome.receivedBaseUnits ?? "",
    outcome.extraPayments ?? 0,
  ].join("|");
}

/**
 * Reconciles the invoice book with discovered notes.
 * A note only settles an invoice once it is ACTIVE (attested and spendable) or
 * already SPENT. A PENDING note marks the invoice "pending", never "paid".
 * Overpayments count; extra qualifying notes are surfaced as `extraPayments`.
 */
export function syncInvoicesWithAccount(
  invoices: Invoice[],
  account: AccountExport,
): { invoices: Invoice[]; changed: boolean } {
  let changed = false;
  const claimed = new Set(
    invoices
      .filter((invoice) => invoice.status !== "open" && invoice.paidNoteCommitment)
      .map((invoice) => invoice.paidNoteCommitment!.toLowerCase()),
  );

  const next = invoices.map((invoice) => {
    const want = BigInt(invoice.amountBaseUnits);
    const own = invoice.paidNoteCommitment?.toLowerCase();
    const candidates = notesForInvoice(account, invoice).filter(
      (note) => isCounted(note) && (note.commitment.toLowerCase() === own || !claimed.has(note.commitment.toLowerCase())),
    );
    const covering = candidates
      .filter((note) => BigInt(note.value) >= want)
      .sort((a, b) => {
        const settledDiff = Number(isSettled(b)) - Number(isSettled(a));
        if (settledDiff !== 0) return settledDiff;
        return (noteTimestampMs(a.createdAtBlock) ?? 0) - (noteTimestampMs(b.createdAtBlock) ?? 0);
      });
    const note = covering[0];

    let outcome: InvoiceOutcome;
    if (note) {
      claimed.add(note.commitment.toLowerCase());
      const settled = isSettled(note);
      outcome = {
        status: settled ? "paid" : "pending",
        paidNoteCommitment: note.commitment,
        paidTxHash: note.txHash,
        paidAt: invoice.paidAt ?? (noteTimestampMs(note.createdAtBlock) ?? Date.now()),
        paidValue: note.value,
        receivedBaseUnits: undefined,
        extraPayments: covering.length > 1 ? covering.length - 1 : undefined,
      };
    } else if (invoice.status === "paid") {
      // Previously settled but the note is not in this export yet: keep it as is.
      return invoice;
    } else {
      const received = candidates.reduce((sum, n) => sum + BigInt(n.value), 0n);
      outcome = {
        status: "open",
        paidNoteCommitment: undefined,
        paidTxHash: undefined,
        paidAt: undefined,
        paidValue: undefined,
        receivedBaseUnits: received > 0n ? received.toString() : undefined,
        extraPayments: undefined,
      };
    }

    if (outcomeKey(outcome) === outcomeKey(invoice)) return invoice;
    changed = true;
    return { ...invoice, ...outcome };
  });

  return { invoices: next, changed };
}

export function describeInvoiceAmount(invoice: Pick<Invoice, "amountBaseUnits" | "tokenId">): string {
  const token = getTokenInfo(invoice.tokenId);
  const decimals = token?.decimals ?? 18;
  return `${formatAmount(BigInt(invoice.amountBaseUnits), decimals)} ${getTokenSymbol(invoice.tokenId)}`;
}

export function invoiceShareUrl(invoice: Invoice, merchantName: string): string {
  const encoded = encodeInvoiceShare(invoice, merchantName);
  return `${window.location.origin}${window.location.pathname}#/pay/${encoded}`;
}
