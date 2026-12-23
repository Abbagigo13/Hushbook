import { NoteStatus } from "@0xbow/privacy-pools-v2-sdk";
import type {
  AccountExport,
  Address,
  Hex,
  Note,
  PaymentRequest,
  SerializedPaymentRequestRecord,
} from "@0xbow/privacy-pools-v2-sdk";

import { toBase64Url, fromBase64Url } from "./codec";
import { formatAmount, noteTimestampMs } from "./format";
import { getTokenInfo, getTokenSymbol } from "./constants";

export type InvoiceStatus = "open" | "paid";

export type InvoiceSharePayload = {
  v: 1;
  kind: "hushbook-invoice";
  invoiceId: string;
  invoiceNumber: string;
  merchantName: string;
  clientName: string;
  description: string;
  dueDate?: string;
  request: PaymentRequest;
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
  paidNoteCommitment?: string;
  paidTxHash?: string;
  paidAt?: number;
  paidValue?: string;
};

const STORAGE_PREFIX = "hushbook:invoices:";

export function invoiceStorageKey(owner: string): string {
  return `${STORAGE_PREFIX}${owner.toLowerCase()}`;
}

export function loadInvoices(owner: string): Invoice[] {
  try {
    const raw = localStorage.getItem(invoiceStorageKey(owner));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isInvoice);
  } catch {
    return [];
  }
}

export function saveInvoices(owner: string, invoices: Invoice[]): void {
  localStorage.setItem(invoiceStorageKey(owner), JSON.stringify(invoices));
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

export function encodeInvoiceShare(invoice: Invoice, merchantName: string): string {
  const payload: InvoiceSharePayload = {
    v: 1,
    kind: "hushbook-invoice",
    invoiceId: invoice.id,
    invoiceNumber: invoice.number,
    merchantName,
    clientName: invoice.clientName,
    description: invoice.description,
    ...(invoice.dueDate ? { dueDate: invoice.dueDate } : {}),
    request: invoice.paymentRequest,
  };
  return toBase64Url(JSON.stringify(payload));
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
    p.v !== 1 ||
    p.kind !== "hushbook-invoice" ||
    typeof p.invoiceId !== "string" ||
    typeof p.invoiceNumber !== "string" ||
    typeof p.merchantName !== "string" ||
    typeof p.clientName !== "string" ||
    typeof p.description !== "string" ||
    !isPaymentRequest(p.request)
  ) {
    throw new Error("This payment link is not a valid Hushbook invoice.");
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

function findMatchingRequestRecord(
  account: AccountExport,
  invoice: Invoice,
): SerializedPaymentRequestRecord | undefined {
  const id = invoice.paymentRequest.paymentId.toLowerCase();
  return account.paymentRequests?.find((record) => record.paymentId.toLowerCase() === id);
}

export function findInvoiceNote(account: AccountExport | null, invoice: Invoice): Note | undefined {
  if (!account) return undefined;
  if (invoice.paidNoteCommitment) {
    const byCommitment = account.notes.find(
      (note) => note.commitment.toLowerCase() === invoice.paidNoteCommitment!.toLowerCase(),
    );
    if (byCommitment) return byCommitment;
  }
  const slots = new Set(invoice.paymentRequest.noteAddressHashes.map((h) => h.toLowerCase()));
  const wantValue = BigInt(invoice.amountBaseUnits);
  return account.notes.find(
    (note) =>
      note.isOwned &&
      slots.has(note.noteAddressHash.toLowerCase()) &&
      note.tokenId.toLowerCase() === invoice.tokenId.toLowerCase() &&
      BigInt(note.value) === wantValue,
  );
}

export function syncInvoicesWithAccount(
  invoices: Invoice[],
  account: AccountExport,
): { invoices: Invoice[]; changed: boolean } {
  let changed = false;
  const usedCommitments = new Set(
    invoices
      .filter((invoice) => invoice.status === "paid" && invoice.paidNoteCommitment)
      .map((invoice) => invoice.paidNoteCommitment!.toLowerCase()),
  );

  const next = invoices.map((invoice) => {
    if (invoice.status === "paid") return invoice;

    const record = findMatchingRequestRecord(account, invoice);
    const recordFulfilled =
      !!record &&
      (record.status === "FULFILLED" || (record.consumedSlots?.length ?? 0) > 0);

    const slots = new Set(invoice.paymentRequest.noteAddressHashes.map((h) => h.toLowerCase()));
    const wantValue = BigInt(invoice.amountBaseUnits);
    const matchingNotes = account.notes
      .filter(
        (note) =>
          note.isOwned &&
          slots.has(note.noteAddressHash.toLowerCase()) &&
          note.tokenId.toLowerCase() === invoice.tokenId.toLowerCase() &&
          BigInt(note.value) === wantValue &&
          !usedCommitments.has(note.commitment.toLowerCase()),
      )
      .sort((a, b) => {
        const ta = noteTimestampMs(a.createdAtBlock) ?? 0;
        const tb = noteTimestampMs(b.createdAtBlock) ?? 0;
        return tb - ta;
      });
    const note = matchingNotes[0];

    if (!recordFulfilled && !note) return invoice;

    changed = true;
    if (note) usedCommitments.add(note.commitment.toLowerCase());
    return {
      ...invoice,
      status: "paid" as const,
      paidNoteCommitment: note?.commitment ?? invoice.paidNoteCommitment,
      paidTxHash: note?.txHash ?? invoice.paidTxHash,
      paidAt: note ? noteTimestampMs(note.createdAtBlock) ?? Date.now() : Date.now(),
      paidValue: note?.value ?? invoice.amountBaseUnits,
    };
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
