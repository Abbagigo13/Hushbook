import { formatUnits, parseUnits } from "viem";
import type { Hex } from "@0xbow/privacy-pools-v2-sdk";

import { getTokenInfo } from "./constants";

export function parseAmount(input: string, decimals = 18): bigint {
  const value = input.trim();
  if (!value) throw new Error("Enter an amount.");
  if (!/^\d*\.?\d+$/.test(value)) throw new Error("Enter a valid number.");
  const parsed = parseUnits(value, decimals);
  if (parsed <= 0n) throw new Error("Amount must be greater than zero.");
  return parsed;
}

export function formatAmount(
  value: bigint | string,
  decimals = 18,
  maxFractionDigits = 2,
): string {
  const raw = typeof value === "bigint" ? value : BigInt(value);
  const formatted = formatUnits(raw, decimals);
  const [whole, fraction = ""] = formatted.split(".");
  if (maxFractionDigits <= 0) return whole;
  const cut = fraction.slice(0, maxFractionDigits).replace(/0+$/, "");
  return cut ? `${whole}.${cut}` : whole;
}

export function formatTokenAmount(
  baseUnits: bigint | string,
  tokenId: string,
  maxFractionDigits = 2,
): string {
  const token = getTokenInfo(tokenId);
  const decimals = token?.decimals ?? 18;
  const symbol = token?.symbol ?? "TOKEN";
  return `${formatAmount(baseUnits, decimals, maxFractionDigits)} ${symbol}`;
}

export function toHexAmount(value: bigint): Hex {
  return `0x${value.toString(16)}` as Hex;
}

export function shortAddress(address?: string | null, chars = 4): string {
  if (!address) return "—";
  if (address.length <= chars * 2 + 2) return address;
  return `${address.slice(0, 2 + chars)}…${address.slice(-chars)}`;
}

export function formatDate(ms?: number | null): string {
  if (!ms) return "—";
  return new Date(ms).toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export function formatDateTime(ms?: number | null): string {
  if (!ms) return "—";
  return new Date(ms).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function noteTimestampMs(createdAtBlock?: string | null): number | null {
  if (!createdAtBlock) return null;
  try {
    const seconds = BigInt(createdAtBlock);
    if (seconds < 1_000_000_000n) return null;
    return Number(seconds) * 1000;
  } catch {
    return null;
  }
}

export function addressEquals(a?: string | null, b?: string | null): boolean {
  return !!a && !!b && a.toLowerCase() === b.toLowerCase();
}
