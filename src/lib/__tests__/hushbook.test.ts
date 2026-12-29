import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LocalStorageService, NoteStatus } from "@0xbow/privacy-pools-v2-sdk";
import type { AccountExport, Address, Hex, Note, PaymentRequest } from "@0xbow/privacy-pools-v2-sdk";
import { privateKeyToAccount } from "viem/accounts";

import { fromBase64Url, toBase64Url } from "../codec";
import { formatAmount, parseAmount, shortAddress, toHexAmount } from "../format";
import {
  buildUnsignedInvoicePayload,
  decodeInvoiceShare,
  encodeInvoicePayload,
  encodeInvoiceShare,
  invoiceStorageKey,
  loadInvoices,
  selectNotesForAmount,
  syncInvoicesWithAccount,
  type Invoice,
  type InvoiceSharePayload,
} from "../invoices";
import { buildPaymentReceipt, parsePaymentReceipt, verifyPaymentReceipt } from "../receipts";
import { createEncryptedStorage } from "../sdk";
import {
  SDK_STORAGE_KEYS,
  deriveStoragePassphrase,
  readSealed,
  writeSealed,
} from "../secureStorage";
import { canonicalJson, invoiceSigningMessage, verifyInvoiceSignature } from "../signing";
import { TOKENS } from "../constants";

const OWNER = "0x1111111111111111111111111111111111111111" as Address;
const TOKEN = TOKENS.FDUSD.address;

function hex(value: number): Hex {
  return `0x${value.toString(16).padStart(64, "0")}` as Hex;
}

function makeNote(overrides: Partial<Note> & Pick<Note, "commitment" | "noteAddressHash" | "value" | "label">): Note {
  return {
    tokenId: TOKEN,
    status: NoteStatus.ACTIVE,
    ownerAddress: OWNER,
    noteSecret: hex(999),
    isOwned: true,
    createdAtBlock: "0x68000000",
    spentAtBlock: null,
    txHash: hex(1234),
    ...overrides,
  };
}

function makeRequest(overrides: Partial<PaymentRequest> = {}): PaymentRequest {
  return {
    paymentId: hex(1),
    noteAddressHashes: [hex(2), hex(3)],
    amount: toHexAmount(100n * 10n ** 18n),
    tokenId: TOKEN,
    tag: hex(4),
    paymentPubKey: hex(5),
    ...overrides,
  };
}

function makeInvoice(overrides: Partial<Invoice> = {}): Invoice {
  const request = overrides.paymentRequest ?? makeRequest();
  return {
    id: "inv-1",
    number: "INV-2026-0001",
    owner: OWNER,
    clientName: "Northstar Labs",
    description: "Brand sprint",
    amount: "100",
    amountBaseUnits: request.amount,
    tokenId: TOKEN,
    tokenSymbol: "FDUSD",
    createdAt: 1_700_000_000_000,
    status: "open",
    paymentRequest: request,
    ...overrides,
  };
}

describe("format helpers", () => {
  it("parses and formats 18-decimal amounts", () => {
    const parsed = parseAmount("123.45");
    expect(parsed).toBe(123450000000000000000n);
    expect(formatAmount(parsed, 18, 2)).toBe("123.45");
    expect(toHexAmount(parsed)).toBe("0x6b13680ef11f90000");
  });

  it("rejects empty and zero amounts", () => {
    expect(() => parseAmount("")).toThrow();
    expect(() => parseAmount("0")).toThrow();
    expect(() => parseAmount("abc")).toThrow();
  });

  it("shortens addresses", () => {
    expect(shortAddress("0x1234567890abcdef", 3)).toBe("0x123…def");
    expect(shortAddress(null)).toBe("—");
  });
});

describe("share codec", () => {
  it("round-trips UTF-8 payloads", () => {
    const text = JSON.stringify({ hello: "café ☕", nested: { n: 1 } });
    expect(fromBase64Url(toBase64Url(text))).toBe(text);
  });

  it("encodes and decodes an invoice share payload", () => {
    const invoice = makeInvoice();
    const encoded = encodeInvoiceShare(invoice, "Hushbook Studio");
    const decoded = decodeInvoiceShare(encoded);
    expect(decoded.invoiceNumber).toBe(invoice.number);
    expect(decoded.merchantName).toBe("Hushbook Studio");
    expect(decoded.request.paymentId).toBe(invoice.paymentRequest.paymentId);
    expect(decoded.request.noteAddressHashes).toEqual(invoice.paymentRequest.noteAddressHashes);
  });

  it("rejects a damaged link", () => {
    expect(() => decodeInvoiceShare("not-a-link")).toThrow();
  });
});

describe("note selection", () => {
  it("prefers a single note that covers the amount", () => {
    const notes = [
      makeNote({ commitment: hex(10), noteAddressHash: hex(11), value: toHexAmount(80n), label: hex(20) }),
      makeNote({ commitment: hex(12), noteAddressHash: hex(13), value: toHexAmount(120n), label: hex(21) }),
    ];
    const selection = selectNotesForAmount(notes, TOKEN, 100n);
    expect(selection?.notes).toHaveLength(1);
    expect(selection?.notes[0].commitment).toBe(hex(12));
  });

  it("combines notes from one label when no single note covers the amount", () => {
    const notes = [
      makeNote({ commitment: hex(10), noteAddressHash: hex(11), value: toHexAmount(60n), label: hex(20) }),
      makeNote({ commitment: hex(12), noteAddressHash: hex(13), value: toHexAmount(50n), label: hex(20) }),
    ];
    const selection = selectNotesForAmount(notes, TOKEN, 100n);
    expect(selection?.notes).toHaveLength(2);
    expect(selection?.total).toBe(110n);
  });

  it("ignores pending and other-asset notes", () => {
    const notes = [
      makeNote({
        commitment: hex(10),
        noteAddressHash: hex(11),
        value: toHexAmount(500n),
        label: hex(20),
        status: NoteStatus.PENDING,
      }),
      makeNote({
        commitment: hex(12),
        noteAddressHash: hex(13),
        value: toHexAmount(500n),
        label: hex(21),
        tokenId: TOKENS.PPUSDT.address,
      }),
    ];
    expect(selectNotesForAmount(notes, TOKEN, 100n)).toBeNull();
  });
});

describe("invoice reconciliation", () => {
  it("marks an invoice paid when a matching note is discovered", () => {
    const request = makeRequest();
    const invoice = makeInvoice({ paymentRequest: request });
    const note = makeNote({
      commitment: hex(77),
      noteAddressHash: request.noteAddressHashes[0],
      value: request.amount,
      label: hex(88),
      txHash: hex(99),
    });
    const account = {
      notes: [note],
      syncCursor: "0x0",
      paymentRequests: [
        {
          ...request,
          recipientAddress: OWNER,
          status: "FULFILLED",
          createdAt: "0x1",
          fulfilledByCommitments: [note.commitment],
          consumedSlots: [note.noteAddressHash],
          noteSecretsMap: [[note.noteAddressHash, hex(0)]],
        },
      ],
    } as unknown as AccountExport;
    const result = syncInvoicesWithAccount([invoice], account);
    expect(result.changed).toBe(true);
    expect(result.invoices[0].status).toBe("paid");
    expect(result.invoices[0].paidNoteCommitment).toBe(note.commitment);
    expect(result.invoices[0].paidTxHash).toBe(note.txHash);
  });

  it("leaves an invoice open when nothing matches", () => {
    const invoice = makeInvoice();
    const account = { notes: [], syncCursor: "0x0", paymentRequests: [] } as unknown as AccountExport;
    const result = syncInvoicesWithAccount([invoice], account);
    expect(result.changed).toBe(false);
    expect(result.invoices[0].status).toBe("open");
  });

  function accountWith(notes: Note[]): AccountExport {
    return { notes, syncCursor: "0x0", paymentRequests: [] } as unknown as AccountExport;
  }

  it("marks a pending (not yet attested) payment as pending, never paid", () => {
    const request = makeRequest();
    const note = makeNote({
      commitment: hex(70),
      noteAddressHash: request.noteAddressHashes[0],
      value: request.amount,
      label: hex(80),
      status: NoteStatus.PENDING,
    });
    const result = syncInvoicesWithAccount([makeInvoice({ paymentRequest: request })], accountWith([note]));
    expect(result.invoices[0].status).toBe("pending");
  });

  it("upgrades a pending invoice to paid once the note is active", () => {
    const request = makeRequest();
    const pending = makeNote({
      commitment: hex(70),
      noteAddressHash: request.noteAddressHashes[0],
      value: request.amount,
      label: hex(80),
      status: NoteStatus.PENDING,
    });
    const first = syncInvoicesWithAccount([makeInvoice({ paymentRequest: request })], accountWith([pending]));
    const active = { ...pending, status: NoteStatus.ACTIVE };
    const second = syncInvoicesWithAccount(first.invoices, accountWith([active]));
    expect(second.invoices[0].status).toBe("paid");
  });

  it("downgrades a legacy paid invoice whose note is still pending", () => {
    const request = makeRequest();
    const pending = makeNote({
      commitment: hex(70),
      noteAddressHash: request.noteAddressHashes[0],
      value: request.amount,
      label: hex(80),
      status: NoteStatus.PENDING,
    });
    const legacy = makeInvoice({
      paymentRequest: request,
      status: "paid",
      paidNoteCommitment: pending.commitment,
    });
    const result = syncInvoicesWithAccount([legacy], accountWith([pending]));
    expect(result.invoices[0].status).toBe("pending");
  });

  it("accepts an overpayment and flags extra payments", () => {
    const request = makeRequest();
    const over = makeNote({
      commitment: hex(71),
      noteAddressHash: request.noteAddressHashes[0],
      value: toHexAmount(150n * 10n ** 18n),
      label: hex(81),
    });
    const dup = makeNote({
      commitment: hex(72),
      noteAddressHash: request.noteAddressHashes[0],
      value: request.amount,
      label: hex(82),
    });
    const result = syncInvoicesWithAccount([makeInvoice({ paymentRequest: request })], accountWith([over, dup]));
    expect(result.invoices[0].status).toBe("paid");
    expect(result.invoices[0].extraPayments).toBe(1);
  });

  it("reports a partial payment without marking the invoice paid", () => {
    const request = makeRequest();
    const partial = makeNote({
      commitment: hex(73),
      noteAddressHash: request.noteAddressHashes[0],
      value: toHexAmount(40n * 10n ** 18n),
      label: hex(83),
    });
    const result = syncInvoicesWithAccount([makeInvoice({ paymentRequest: request })], accountWith([partial]));
    expect(result.invoices[0].status).toBe("open");
    expect(result.invoices[0].receivedBaseUnits).toBe((40n * 10n ** 18n).toString());
  });

  it("does not assign one note to two invoices", () => {
    const request = makeRequest();
    const note = makeNote({
      commitment: hex(74),
      noteAddressHash: request.noteAddressHashes[0],
      value: request.amount,
      label: hex(84),
    });
    const a = makeInvoice({ id: "a", number: "INV-1", paymentRequest: request });
    const b = makeInvoice({ id: "b", number: "INV-2", paymentRequest: request });
    const result = syncInvoicesWithAccount([a, b], accountWith([note]));
    expect(result.invoices.map((invoice) => invoice.status)).toEqual(["paid", "open"]);
  });
});

describe("invoice link security", () => {
  const account = privateKeyToAccount(
    "0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d",
  );

  async function signedPayload(): Promise<InvoiceSharePayload> {
    const unsigned = buildUnsignedInvoicePayload(makeInvoice(), "Hushbook Studio");
    const signature = await account.signMessage({ message: invoiceSigningMessage(unsigned) });
    return { ...unsigned, signer: account.address, signature };
  }

  it("produces the same canonical JSON regardless of key order", () => {
    expect(canonicalJson({ b: 1, a: { d: 2, c: undefined } })).toBe(canonicalJson({ a: { d: 2 }, b: 1 }));
  });

  it("verifies an untouched signed link", async () => {
    const payload = await signedPayload();
    const decoded = decodeInvoiceShare(encodeInvoicePayload(payload));
    const result = await verifyInvoiceSignature(decoded);
    expect(result).toEqual({ status: "valid", signer: account.address });
  });

  it("flags an unsigned link", async () => {
    const unsigned = buildUnsignedInvoicePayload(makeInvoice(), "Hushbook Studio");
    const decoded = decodeInvoiceShare(encodeInvoicePayload(unsigned));
    expect((await verifyInvoiceSignature(decoded)).status).toBe("unsigned");
  });

  it("rejects a link whose merchant name was edited after signing", async () => {
    const payload = await signedPayload();
    const forged = decodeInvoiceShare(encodeInvoicePayload({ ...payload, merchantName: "Trusted Corp" }));
    expect((await verifyInvoiceSignature(forged)).status).toBe("invalid");
  });

  it("rejects a link whose payment request was swapped", async () => {
    const payload = await signedPayload();
    const forged = {
      ...payload,
      request: makeRequest({ noteAddressHashes: [hex(666)] }),
    };
    expect((await verifyInvoiceSignature(forged)).status).toBe("invalid");
  });

  it("refuses links that ask for a token outside the allowlist", () => {
    const unsigned = buildUnsignedInvoicePayload(makeInvoice(), "Hushbook Studio");
    const evil = { ...unsigned, request: makeRequest({ tokenId: hex(0xdead) }) };
    expect(() => decodeInvoiceShare(encodeInvoicePayload(evil))).toThrow(/token/i);
  });

  it("refuses oversized fields", () => {
    const unsigned = buildUnsignedInvoicePayload(makeInvoice(), "x".repeat(500));
    expect(() => decodeInvoiceShare(encodeInvoicePayload(unsigned))).toThrow(/oversized/i);
  });
});

class MemoryStorage {
  private readonly data = new Map<string, string>();
  get length(): number {
    return this.data.size;
  }
  key(index: number): string | null {
    return Array.from(this.data.keys())[index] ?? null;
  }
  getItem(key: string): string | null {
    return this.data.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.data.set(key, value);
  }
  removeItem(key: string): void {
    this.data.delete(key);
  }
  clear(): void {
    this.data.clear();
  }
  dump(): string {
    return JSON.stringify(Array.from(this.data.entries()));
  }
}

describe("encrypted storage", () => {
  const passphrase = deriveStoragePassphrase(("0x" + "ab".repeat(65)) as Hex);
  let storage: MemoryStorage;

  beforeEach(() => {
    storage = new MemoryStorage();
    vi.stubGlobal("localStorage", storage);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("seals the invoice book and refuses the wrong passphrase", async () => {
    const prefix = invoiceStorageKey(OWNER);
    const book = [makeInvoice({ clientName: "Northstar Labs" })];
    await writeSealed(prefix, book, passphrase);
    expect(storage.dump()).not.toContain("Northstar");
    await expect(readSealed(prefix, passphrase)).resolves.toEqual(book);
    await expect(readSealed(prefix, "wrong passphrase")).rejects.toThrow();
  }, 30_000);

  it("migrates a plaintext invoice book to the sealed store and removes the plaintext", async () => {
    const legacyKey = `hushbook:invoices:${OWNER.toLowerCase()}`;
    storage.setItem(legacyKey, JSON.stringify([makeInvoice({ clientName: "Northstar Labs" })]));
    const loaded = await loadInvoices(OWNER, passphrase);
    expect(loaded).toHaveLength(1);
    expect(storage.getItem(legacyKey)).toBeNull();
    expect(storage.dump()).not.toContain("Northstar");
    await expect(loadInvoices(OWNER, passphrase)).resolves.toHaveLength(1);
  }, 30_000);

  it("moves plaintext note state into the sealed store", async () => {
    const owner = OWNER.toLowerCase();
    const legacy = new LocalStorageService({ prefix: `hushbook:${owner}` });
    await legacy.set(SDK_STORAGE_KEYS.noteManagerState, { notes: [{ noteSecret: "very-secret-value" }] });
    expect(storage.dump()).toContain("very-secret-value");

    const sealed = await createEncryptedStorage(OWNER, passphrase);
    expect(await legacy.get(SDK_STORAGE_KEYS.noteManagerState)).toBeNull();
    expect(storage.dump()).not.toContain("very-secret-value");
    expect(await sealed.get(SDK_STORAGE_KEYS.noteManagerState)).toEqual({
      notes: [{ noteSecret: "very-secret-value" }],
    });
  }, 30_000);
});

describe("payment receipts", () => {
  function fakeHash(inputs: string[]): Hex {
    let acc = 7n;
    for (const input of inputs) {
      for (const ch of input.toLowerCase()) acc = (acc * 131n + BigInt(ch.charCodeAt(0))) % 2n ** 64n;
    }
    return `0x${acc.toString(16).padStart(64, "0")}` as Hex;
  }

  function makeReceipt() {
    const noteAddressHash = fakeHash([OWNER, hex(999)]);
    const precommitment = fakeHash([noteAddressHash, TOKEN, toHexAmount(100n), "0x0"]);
    const label = hex(55);
    const commitment = fakeHash([precommitment, label]);
    const note = makeNote({
      commitment,
      noteAddressHash,
      value: toHexAmount(100n),
      label,
      txHash: hex(1234),
    });
    const receipt = buildPaymentReceipt({
      note,
      invoice: makeInvoice({ amountBaseUnits: toHexAmount(100n) }),
    });
    return { receipt, fakeHash };
  }

  it("builds a parseable receipt that verifies", async () => {
    const { receipt, fakeHash: hash } = makeReceipt();
    const parsed = parsePaymentReceipt(JSON.stringify(receipt));
    const checks = await verifyPaymentReceipt(parsed, {
      hash: (inputs) => hash(inputs),
      readCommitment: async () => 123n,
    });
    expect(checks.map((check) => check.id)).toEqual([
      "noteAddressHash",
      "commitment",
      "onchain",
      "consistency",
      "covers-invoice",
    ]);
    expect(checks.every((check) => check.ok)).toBe(true);
  });

  it("fails when the displayed amount is edited", async () => {
    const { receipt, fakeHash: hash } = makeReceipt();
    const tampered = {
      ...receipt,
      payment: { ...receipt.payment, amount: toHexAmount(999n) },
    };
    const checks = await verifyPaymentReceipt(tampered, {
      hash: (inputs) => hash(inputs),
      readCommitment: async () => 123n,
    });
    expect(checks.find((check) => check.id === "consistency")?.ok).toBe(false);
  });

  it("fails when the note does not cover the invoice", async () => {
    const { receipt, fakeHash: hash } = makeReceipt();
    const tampered = {
      ...receipt,
      invoice: { ...receipt.invoice!, amountBaseUnits: toHexAmount(500n) },
    };
    const checks = await verifyPaymentReceipt(tampered, {
      hash: (inputs) => hash(inputs),
      readCommitment: async () => 123n,
    });
    expect(checks.find((check) => check.id === "covers-invoice")?.ok).toBe(false);
  });

  it("rejects a receipt with no payment section", () => {
    const { receipt } = makeReceipt();
    const { payment: _payment, ...rest } = receipt;
    expect(() => parsePaymentReceipt(JSON.stringify(rest))).toThrow();
  });

  it("fails when the label is tampered", async () => {
    const { receipt, fakeHash: hash } = makeReceipt();
    const tampered = {
      ...receipt,
      note: { ...receipt.note, label: hex(56) },
    };
    const checks = await verifyPaymentReceipt(tampered, {
      hash: (inputs) => hash(inputs),
      readCommitment: async () => 123n,
    });
    expect(checks.find((check) => check.id === "commitment")?.ok).toBe(false);
  });
});
