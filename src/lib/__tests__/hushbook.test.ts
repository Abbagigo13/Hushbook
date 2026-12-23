import { describe, expect, it } from "vitest";
import { NoteStatus } from "@0xbow/privacy-pools-v2-sdk";
import type { AccountExport, Address, Hex, Note, PaymentRequest } from "@0xbow/privacy-pools-v2-sdk";

import { fromBase64Url, toBase64Url } from "../codec";
import { formatAmount, parseAmount, shortAddress, toHexAmount } from "../format";
import {
  decodeInvoiceShare,
  encodeInvoiceShare,
  selectNotesForAmount,
  syncInvoicesWithAccount,
  type Invoice,
} from "../invoices";
import { buildPaymentReceipt, parsePaymentReceipt, verifyPaymentReceipt } from "../receipts";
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
    const receipt = buildPaymentReceipt({ note, invoice: makeInvoice() });
    return { receipt, fakeHash };
  }

  it("builds a parseable receipt that verifies", async () => {
    const { receipt, fakeHash: hash } = makeReceipt();
    const parsed = parsePaymentReceipt(JSON.stringify(receipt));
    const checks = await verifyPaymentReceipt(parsed, {
      hash: (inputs) => hash(inputs),
      readCommitment: async () => 123n,
    });
    expect(checks).toHaveLength(3);
    expect(checks.every((check) => check.ok)).toBe(true);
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
