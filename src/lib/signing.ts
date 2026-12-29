import { keccak256, recoverMessageAddress, toBytes } from "viem";
import type { Address, Hex } from "viem";

import type { InvoiceSharePayload } from "./invoices";

/**
 * Invoice links are public bearer data: anyone can build one. A merchant
 * signature does not make a link trustworthy by itself, but it lets the payer
 * see WHICH wallet vouches for the invoice and detects any later edit to the
 * merchant name, amount, description or payment request.
 */
export type UnsignedInvoicePayload = Omit<InvoiceSharePayload, "signer" | "signature">;

export type SignatureCheck =
  | { status: "valid"; signer: Address }
  | { status: "unsigned" }
  | { status: "invalid"; reason: string };

/** Deterministic JSON: sorted keys, no undefined values. */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value) ?? "null";
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalJson(item)).join(",")}]`;
  }
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`);
  return `{${entries.join(",")}}`;
}

export function stripSignature(payload: InvoiceSharePayload): UnsignedInvoicePayload {
  const { signer: _signer, signature: _signature, ...rest } = payload;
  return rest;
}

export function invoiceDigest(payload: UnsignedInvoicePayload): Hex {
  return keccak256(toBytes(canonicalJson(payload)));
}

function oneLine(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

/** The exact text the merchant's wallet shows when signing. */
export function invoiceSigningMessage(payload: UnsignedInvoicePayload): string {
  return [
    "Hushbook invoice",
    `Invoice: ${oneLine(payload.invoiceNumber)}`,
    `From: ${oneLine(payload.merchantName)}`,
    `Payment request: ${payload.request.paymentId}`,
    `Digest: ${invoiceDigest(payload)}`,
    "",
    "Signing proves you issued this payment link. It is not a transaction and costs no gas.",
  ].join("\n");
}

const SIGNATURE_PATTERN = /^0x[0-9a-fA-F]{130}$/;

export async function verifyInvoiceSignature(
  payload: InvoiceSharePayload,
): Promise<SignatureCheck> {
  if (!payload.signature || !payload.signer) return { status: "unsigned" };
  if (!SIGNATURE_PATTERN.test(payload.signature)) {
    return { status: "invalid", reason: "The signature is malformed." };
  }
  try {
    const recovered = await recoverMessageAddress({
      message: invoiceSigningMessage(stripSignature(payload)),
      signature: payload.signature,
    });
    if (recovered.toLowerCase() !== payload.signer.toLowerCase()) {
      return {
        status: "invalid",
        reason: "The invoice was changed after it was signed, or the signer does not match.",
      };
    }
    return { status: "valid", signer: recovered };
  } catch {
    return { status: "invalid", reason: "The signature could not be verified." };
  }
}
