import { EncryptedStorageService, LocalStorageService } from "@0xbow/privacy-pools-v2-sdk";
import { keccak256, toBytes } from "viem";
import type { Hex } from "viem";

/**
 * Storage keys the SDK uses for note and payment-request state. SDK 1.2.0
 * declares `STORAGE_KEYS` in its types but does not export it at runtime, so
 * the two documented values are repeated here.
 */
export const SDK_STORAGE_KEYS = {
  noteManagerState: "note-manager-state",
  paymentRequestState: "payment-request-state",
} as const;

/**
 * Derives the at-rest passphrase from the wallet's secret-derivation signature.
 * It lives in memory only and is domain-separated from the protocol keys, so
 * the stored note state and invoice book are unreadable without the wallet.
 */
export function deriveStoragePassphrase(signature: Hex): string {
  return keccak256(toBytes(`hushbook:at-rest:v1:${signature}`));
}

const stores = new Map<string, { passphrase: string; store: EncryptedStorageService }>();

/** Sealed (XChaCha20-Poly1305, scrypt-derived key) store over localStorage under a prefix. */
export function openEncryptedStore(prefix: string, passphrase: string): EncryptedStorageService {
  const cached = stores.get(prefix);
  if (cached && cached.passphrase === passphrase) return cached.store;
  const store = new EncryptedStorageService({
    inner: new LocalStorageService({ prefix }),
    passphrase,
  });
  stores.set(prefix, { passphrase, store });
  return store;
}

const BOOK_KEY = "book";

export async function writeSealed<T>(prefix: string, value: T, passphrase: string): Promise<void> {
  await openEncryptedStore(prefix, passphrase).set(BOOK_KEY, value);
}

/**
 * Returns null when nothing is stored. Throws when a record exists but cannot
 * be opened, so callers never mistake a decryption failure for an empty book
 * and overwrite it.
 */
export async function readSealed<T>(prefix: string, passphrase: string): Promise<T | null> {
  return openEncryptedStore(prefix, passphrase).get<T>(BOOK_KEY);
}
