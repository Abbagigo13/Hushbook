import type { Note } from "@0xbow/privacy-pools-v2-sdk";

import { BNB_DEPLOYMENT, BSC_CHAIN_ID, EXPLORER_URL, getTokenInfo, getTokenSymbol } from "./constants";
import { formatAmount } from "./format";
import type { Invoice } from "./invoices";

export type PaymentReceipt = {
  type: "privacy-pools-v2-payment-receipt";
  version: "1";
  pool: {
    chainId: number;
    poolAddress: string;
    tokenId: string;
  };
  payment: {
    fromSenderWallet: string | null;
    toRecipientWallet: string;
    amount: string;
    amountFormatted: string;
    txHash: string;
    explorerUrl: string;
  };
  note: {
    commitment: string;
    value: string;
    tokenId: string;
    label: string;
    ownerAddress: string;
    noteSecret: string;
    noteAddressHash: string;
  };
  invoice?: {
    id: string;
    number: string;
    clientName: string;
    description: string;
    /** Payment request the invoice was issued against (links the receipt to the signed link). */
    paymentId?: string;
    /** Invoice amount in base units; the receipt note must cover it. */
    amountBaseUnits?: string;
    merchantName?: string;
    /** Wallet that signed the invoice link, when it was signed. */
    signer?: string;
  };
  verification: {
    commitmentFormula: string[];
    onChainCheck: string;
  };
};

export function buildPaymentReceipt(params: {
  note: Note;
  invoice?: Invoice;
  explorerUrl?: string;
}): PaymentReceipt {
  const { note, invoice } = params;
  const token = getTokenInfo(note.tokenId);
  const decimals = token?.decimals ?? 18;
  const symbol = getTokenSymbol(note.tokenId);
  const explorer = (params.explorerUrl ?? EXPLORER_URL).replace(/\/$/, "");
  return {
    type: "privacy-pools-v2-payment-receipt",
    version: "1",
    pool: {
      chainId: BSC_CHAIN_ID,
      poolAddress: BNB_DEPLOYMENT.poolAddress,
      tokenId: note.tokenId,
    },
    payment: {
      fromSenderWallet: null,
      toRecipientWallet: note.ownerAddress,
      amount: note.value,
      amountFormatted: `${formatAmount(BigInt(note.value), decimals)} ${symbol}`,
      txHash: note.txHash,
      explorerUrl: `${explorer}/tx/${note.txHash}`,
    },
    note: {
      commitment: note.commitment,
      value: note.value,
      tokenId: note.tokenId,
      label: note.label,
      ownerAddress: note.ownerAddress,
      noteSecret: note.noteSecret,
      noteAddressHash: note.noteAddressHash,
    },
    ...(invoice
      ? {
          invoice: {
            id: invoice.id,
            number: invoice.number,
            clientName: invoice.clientName,
            description: invoice.description,
            paymentId: invoice.paymentRequest.paymentId,
            amountBaseUnits: invoice.amountBaseUnits,
            ...(invoice.share
              ? { merchantName: invoice.share.merchantName, signer: invoice.share.signer }
              : {}),
          },
        }
      : {}),
    verification: {
      commitmentFormula: [
        "noteAddressHash = Poseidon(note.ownerAddress, note.noteSecret)",
        "precommitment   = Poseidon(noteAddressHash, note.tokenId, note.value, 0x0)",
        "commitment      = Poseidon(precommitment, note.label)",
      ],
      onChainCheck: "PoolVault.commitments(commitment) returns non-zero",
    },
  };
}

function isHex(value: unknown): value is string {
  return typeof value === "string" && /^0x[0-9a-fA-F]+$/.test(value);
}

export function parsePaymentReceipt(raw: string): PaymentReceipt {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error("Receipt is not valid JSON.");
  }
  if (!parsed || typeof parsed !== "object") {
    throw new Error("Receipt is not a JSON object.");
  }
  const r = parsed as Partial<PaymentReceipt>;
  const note = r.note as Partial<PaymentReceipt["note"]> | undefined;
  const pool = r.pool as Partial<PaymentReceipt["pool"]> | undefined;
  const payment = r.payment as Partial<PaymentReceipt["payment"]> | undefined;
  if (
    r.type !== "privacy-pools-v2-payment-receipt" ||
    r.version !== "1" ||
    !payment ||
    !isHex(payment.txHash) ||
    typeof payment.amountFormatted !== "string" ||
    !isHex(payment.amount) ||
    !isHex(payment.toRecipientWallet) ||
    !pool ||
    pool.chainId !== BSC_CHAIN_ID ||
    !isHex(pool.poolAddress) ||
    !isHex(pool.tokenId) ||
    !note ||
    !isHex(note.commitment) ||
    !isHex(note.value) ||
    !isHex(note.tokenId) ||
    !isHex(note.label) ||
    !isHex(note.ownerAddress) ||
    !isHex(note.noteSecret) ||
    !isHex(note.noteAddressHash)
  ) {
    throw new Error("Receipt is missing required payment fields.");
  }
  return parsed as PaymentReceipt;
}

export type ReceiptCheck = {
  id: string;
  label: string;
  ok: boolean;
  detail: string;
};

export function sameHex(a: string, b: string): boolean {
  try {
    return BigInt(a) === BigInt(b);
  } catch {
    return a.toLowerCase() === b.toLowerCase();
  }
}

export async function verifyPaymentReceipt(
  receipt: PaymentReceipt,
  deps: {
    hash: (inputs: string[]) => Promise<string> | string;
    readCommitment: (commitment: string) => Promise<bigint>;
  },
): Promise<ReceiptCheck[]> {
  const checks: ReceiptCheck[] = [];
  const { note } = receipt;

  const computedNoteAddressHash = await deps.hash([note.ownerAddress, note.noteSecret]);
  checks.push({
    id: "noteAddressHash",
    label: "Recompute noteAddressHash",
    ok: sameHex(computedNoteAddressHash, note.noteAddressHash),
    detail: "Poseidon(ownerAddress, noteSecret) must equal the receipt's noteAddressHash.",
  });

  const precommitment = await deps.hash([note.noteAddressHash, note.tokenId, note.value, "0x0"]);
  const computedCommitment = await deps.hash([precommitment, note.label]);
  checks.push({
    id: "commitment",
    label: "Recompute commitment",
    ok: sameHex(computedCommitment, note.commitment),
    detail: "Poseidon(Poseidon(noteAddressHash, tokenId, value, 0), label) must equal the receipt's commitment.",
  });

  try {
    const createdAt = await deps.readCommitment(note.commitment);
    checks.push({
      id: "onchain",
      label: "Confirm commitment on BNB Chain",
      ok: createdAt !== 0n,
      detail:
        createdAt !== 0n
          ? `PoolVault.commitments(commitment) returned a non-zero timestamp (${createdAt.toString()}).`
          : "PoolVault.commitments(commitment) returned zero — this commitment is not in the pool.",
    });
  } catch (error) {
    checks.push({
      id: "onchain",
      label: "Confirm commitment on BNB Chain",
      ok: false,
      detail: error instanceof Error ? error.message : "On-chain read failed.",
    });
  }

  const consistent =
    sameHex(receipt.payment.amount, note.value) &&
    sameHex(receipt.pool.tokenId, note.tokenId) &&
    sameHex(receipt.payment.toRecipientWallet, note.ownerAddress);
  checks.push({
    id: "consistency",
    label: "Receipt fields agree with the note",
    ok: consistent,
    detail: consistent
      ? "Payment amount, token and recipient match the note that was verified."
      : "The payment amount, token or recipient differs from the verified note. The receipt was edited.",
  });

  if (receipt.invoice?.amountBaseUnits) {
    let covers = false;
    try {
      covers = BigInt(note.value) >= BigInt(receipt.invoice.amountBaseUnits);
    } catch {
      covers = false;
    }
    checks.push({
      id: "covers-invoice",
      label: `Payment covers invoice ${receipt.invoice.number}`,
      ok: covers,
      detail: covers
        ? "The verified note is at least the invoiced amount."
        : "The verified note is smaller than the invoiced amount.",
    });
  }

  return checks;
}
