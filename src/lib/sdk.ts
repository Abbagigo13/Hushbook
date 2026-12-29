import {
  CryptoService,
  DEFAULT_CIRCUIT_MANIFEST,
  LocalStorageService,
  NoteComputationService,
  PoolSessionBuilder,
  PoseidonHashService,
  relayerInfoFromDetails,
  type CircuitManifest,
  type EncryptedStorageService,
  type EvmPoolSession,
  type Hex,
  type ICircuitArtifacts,
  type PaymentRequest,
  type PreparedTransaction,
  type ProtocolKeys,
  type RelayerChainDetails,
} from "@0xbow/privacy-pools-v2-sdk";
import type { Account, Address, Chain, PublicClient, Transport, WalletClient } from "viem";

import { SDK_STORAGE_KEYS, openEncryptedStore } from "./secureStorage";
import {
  ASP_URL,
  BNB_DEPLOYMENT,
  BNB_DEPLOYMENT_BLOCK,
  BSC_CHAIN_ID,
  CIRCUIT_ARTIFACTS_URL,
  CIRCUIT_GATEWAY_URLS,
  RELAYER_URL,
} from "./constants";

export type AnyWalletClient = WalletClient<Transport, Chain, Account>;

export class FetchCircuitArtifacts implements ICircuitArtifacts {
  private readonly baseUrl: string;

  constructor(baseUrl: string) {
    this.baseUrl = baseUrl.replace(/\/$/, "");
  }

  async getWasm(circuitName: string): Promise<Uint8Array> {
    return this.fetchBinary(
      `${this.baseUrl}/${circuitName}/${circuitName}_js/${circuitName}.wasm`,
    );
  }

  async getProvingKey(circuitName: string): Promise<Uint8Array> {
    return this.fetchBinary(`${this.baseUrl}/${circuitName}/groth16_pkey.zkey`);
  }

  async getVerificationKey(circuitName: string): Promise<Uint8Array> {
    const url = `${this.baseUrl}/${circuitName}/groth16_vkey.json`;
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Failed to fetch ${url}: ${response.status}`);
    return new TextEncoder().encode(await response.text());
  }

  private async fetchBinary(url: string): Promise<Uint8Array> {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Failed to fetch ${url}: ${response.status}`);
    return new Uint8Array(await response.arrayBuffer());
  }
}

function withHexPrefix(value: string): Hex {
  return (value.startsWith("0x") ? value : `0x${value}`) as Hex;
}

/**
 * The SDK 1.2.0 `DEFAULT_CIRCUIT_MANIFEST` stores sha256 digests without a
 * 0x prefix, while the builder's config schema requires 0x-prefixed hex.
 * Normalise the digests so the IPFS artifact path validates and still verifies
 * every downloaded file against the pinned hashes.
 */
function normalizeCircuitManifest(manifest: typeof DEFAULT_CIRCUIT_MANIFEST): CircuitManifest {
  const normalized: Record<string, unknown> = {};
  for (const [name, entry] of Object.entries(manifest)) {
    normalized[name] = {
      ...entry,
      ...(entry.wasmSha256 ? { wasmSha256: withHexPrefix(entry.wasmSha256) } : {}),
      ...(entry.provingKeySha256 ? { provingKeySha256: withHexPrefix(entry.provingKeySha256) } : {}),
      ...(entry.verificationKeySha256
        ? { verificationKeySha256: withHexPrefix(entry.verificationKeySha256) }
        : {}),
    };
  }
  return normalized as CircuitManifest;
}

export function deriveProtocolKeys(params: {
  signature: Hex;
  signerAddress: Address;
  addressHash: Hex;
}): ProtocolKeys {
  const cryptoService = new CryptoService();
  const keys = cryptoService.deriveKeysFromSignature({
    signature: params.signature,
    signerAddress: params.signerAddress,
    addressHash: params.addressHash,
    revocableKeyIndex: "0x0",
  });
  return { ...keys, revocableKeyIndex: "0x0" };
}

export async function fetchRelayerChainDetails(
  relayerUrl = RELAYER_URL,
): Promise<RelayerChainDetails> {
  const base = relayerUrl.replace(/\/$/, "");
  const response = await fetch(`${base}/v1/details`);
  if (!response.ok) {
    throw new Error(`Relayer details request failed (${response.status}).`);
  }
  const data = (await response.json()) as { chains?: RelayerChainDetails[] };
  const chain = data.chains?.find((entry) => entry.id === BSC_CHAIN_ID);
  if (!chain) {
    throw new Error("The relayer does not publish a BNB Chain (chainId 56) configuration.");
  }
  return chain;
}

/**
 * Note and payment-request state is sealed at rest (XChaCha20-Poly1305 with a
 * scrypt-derived key) under a passphrase that exists only in memory. State
 * written in plaintext by an earlier version is copied into the sealed store
 * once and then removed.
 */
export async function createEncryptedStorage(
  ownerAddress: Address,
  passphrase: string,
): Promise<EncryptedStorageService> {
  const owner = ownerAddress.toLowerCase();
  const sealed = openEncryptedStore(`hushbook:enc:${owner}`, passphrase);
  const legacy = new LocalStorageService({ prefix: `hushbook:${owner}` });
  for (const key of Object.values(SDK_STORAGE_KEYS)) {
    let legacyValue: unknown = null;
    try {
      legacyValue = await legacy.get(key);
    } catch {
      continue;
    }
    if (legacyValue === null) continue;
    const existing = await sealed.get(key).catch(() => null);
    if (existing === null) await sealed.set(key, legacyValue);
    await legacy.delete(key);
  }
  return sealed;
}

export async function buildSession(params: {
  ownerAddress: Address;
  rpcUrl: string;
  walletClient: AnyWalletClient;
  protocolKeys: ProtocolKeys;
  chainDetails: RelayerChainDetails;
  storagePassphrase: string;
  relayerUrl?: string;
  aspUrl?: string;
  circuitArtifactsUrl?: string;
}): Promise<EvmPoolSession> {
  const relayerUrl = params.relayerUrl ?? RELAYER_URL;
  const relayerInfo = relayerInfoFromDetails(
    { url: relayerUrl, name: "0xBow Relayer" },
    params.chainDetails,
  );
  const storage = await createEncryptedStorage(params.ownerAddress, params.storagePassphrase);

  const baseConfig = {
    chainId: BSC_CHAIN_ID,
    rpcUrl: params.rpcUrl,
    ownerAddress: params.ownerAddress,
    protocolKeys: params.protocolKeys,
    aspUrl: params.aspUrl ?? ASP_URL,
    relayers: [relayerInfo],
    deployment: BNB_DEPLOYMENT,
    deploymentBlock: BNB_DEPLOYMENT_BLOCK,
    walletInteractor: { type: "viem" as const, walletClient: params.walletClient },
  };

  const artifactsUrl = params.circuitArtifactsUrl ?? CIRCUIT_ARTIFACTS_URL;
  if (artifactsUrl) {
    const session = await PoolSessionBuilder.fromConfig(baseConfig)
      .withRelayerDetails(params.chainDetails)
      .withStorageService(storage)
      .withCircuitArtifacts(new FetchCircuitArtifacts(artifactsUrl))
      .create();
    return session as unknown as EvmPoolSession;
  }

  const session = await PoolSessionBuilder.fromConfig({
    ...baseConfig,
    circuitGatewayUrls: CIRCUIT_GATEWAY_URLS,
    circuitManifest: normalizeCircuitManifest(DEFAULT_CIRCUIT_MANIFEST),
  })
    .withRelayerDetails(params.chainDetails)
    .withStorageService(storage)
    .create();
  return session as unknown as EvmPoolSession;
}

export async function makeNoteComputationService(): Promise<{
  noteComputation: NoteComputationService;
  hashService: PoseidonHashService;
}> {
  const hashService = await PoseidonHashService.create();
  const cryptoService = new CryptoService();
  const noteComputation = new NoteComputationService({ hashService, cryptoService });
  return { noteComputation, hashService };
}

export function randomHex32(): Hex {
  const bytes = new Uint8Array(32);
  for (let attempt = 0; attempt < 8; attempt += 1) {
    globalThis.crypto.getRandomValues(bytes);
    if (bytes.some((byte) => byte !== 0)) {
      return `0x${Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("")}` as Hex;
    }
  }
  throw new Error("Could not generate a random deposit secret.");
}

/**
 * Build the caller-owned note payload that makes a wallet deposit discoverable
 * as the fulfilment of an SDK-native payment request. Mirrors the v2 frontend's
 * `buildPaymentRequestDepositNoteData` recipe: the deposit carries the request
 * tag as its hint and encrypts to the request's ephemeral payment key.
 */
export function buildWalletNoteData(params: {
  request: PaymentRequest;
  noteComputation: NoteComputationService;
  depositSecret: Hex;
}): {
  noteAddressHash: Hex;
  noteData: { hint: Hex; data: Hex };
  depositSecret: Hex;
  label: Hex;
} {
  const slot = params.request.noteAddressHashes[0];
  if (!slot) {
    throw new Error("This payment request has no note slots. Ask for a fresh link.");
  }
  const precommitment = params.noteComputation.computePrecommitment(
    slot,
    params.request.tokenId,
    params.request.amount,
  );
  const label = params.noteComputation.computeLabel(precommitment, params.depositSecret);
  const noteData = params.noteComputation.generatePaymentRequestNoteData(
    {
      noteAddressHash: slot,
      value: params.request.amount,
      tokenId: params.request.tokenId,
      label,
    },
    params.request.paymentPubKey,
    params.request.tag,
  );
  if (noteData.hint.toLowerCase() !== params.request.tag.toLowerCase()) {
    throw new Error("The payment note was not tagged for this request. Nothing was sent.");
  }
  return {
    noteAddressHash: slot,
    noteData: { hint: noteData.hint, data: noteData.data },
    depositSecret: params.depositSecret,
    label,
  };
}

export async function submitPreparedTransaction(params: {
  walletClient: AnyWalletClient;
  publicClient: PublicClient;
  tx: PreparedTransaction;
}): Promise<{ txHash: Hex; blockNumber: bigint; status: "success" | "reverted" }> {
  const { walletClient, publicClient, tx } = params;
  const hash = await walletClient.sendTransaction({
    to: tx.to,
    data: tx.data,
    value: BigInt(tx.value || "0x0"),
  });
  const receipt = await publicClient.waitForTransactionReceipt({ hash });
  return {
    txHash: hash,
    blockNumber: receipt.blockNumber,
    status: receipt.status,
  };
}
