import {
  NATIVE_ASSET_ADDRESS,
  type Address,
  type DeploymentAddresses,
  type Hex,
} from "@0xbow/privacy-pools-v2-sdk";

export const BSC_CHAIN_ID = 56;

export const REPO_URL = "https://github.com/Abbagigo13/Hushbook";
export const COPYRIGHT_HOLDER = "Abbagigo13";
export const COPYRIGHT_YEAR = 2026;
export const LEGAL_LAST_UPDATED = "December 29, 2026";

export const BNB_DEPLOYMENT: DeploymentAddresses = {
  poolAddress: "0x0Eb42804BF897662aF851370eaeAdcDBEC1b97ed",
  entrypointAddress: "0xca1e072236D231130059eeA6Bfceb7F4e9a1F0C3",
  keystoreAddress: "0x6E463391c79b7e1A88eF26E0B023f9A6C9938a71",
  aspRegistryAddress: "0x259C0BEa1d783c202509BD3b2688d23b8AEf58B0",
  relaySwapsAddress: "0xd0395c08DD8eA7671a7A65bDca8E473e8E8260a8",
};

// Keystore went live at block 119401440; the ASP indexes the pool from 119614738.
export const BNB_DEPLOYMENT_BLOCK = "0x71DEBE0" as Hex;

export const ASP_URL = import.meta.env.VITE_ASP_URL || "https://api-v2.0xbow.io";
export const RELAYER_URL = import.meta.env.VITE_RELAYER_URL || "https://v2.fastrelay.xyz";
export const BSC_RPC_URL =
  import.meta.env.VITE_BSC_RPC_URL || "https://bsc-dataseed.binance.org";
export const IS_PUBLIC_RPC_FALLBACK = BSC_RPC_URL.includes("bsc-dataseed");
export const CIRCUIT_ARTIFACTS_URL = import.meta.env.VITE_CIRCUIT_ARTIFACTS_URL || "";
export const EXPLORER_URL = import.meta.env.VITE_BSC_EXPLORER || "https://bscscan.com";
export const DEFAULT_BUSINESS_NAME =
  import.meta.env.VITE_BUSINESS_NAME || "Hushbook Studio";

export const CIRCUIT_GATEWAY_URLS = [
  "https://ipfs.io/ipfs",
  "https://dweb.link/ipfs",
  "https://gateway.pinata.cloud/ipfs",
];

export const TOKENS = {
  FDUSD: {
    address: "0xc5f0f7b66764F6ec8C8Dff7BA683102295E16409" as Address,
    symbol: "FDUSD",
    decimals: 18,
    kind: "plain" as const,
  },
  PPUSDT: {
    address: "0x6C17bE9c864254CA4b2d36223f31AdE94B4d64c2" as Address,
    symbol: "ppUSDT",
    decimals: 18,
    kind: "yield" as const,
  },
  USDT: {
    address: "0x55d398326f99059fF775485246999027B3197955" as Address,
    symbol: "USDT",
    decimals: 18,
    kind: "underlying" as const,
  },
  BNB: {
    address: NATIVE_ASSET_ADDRESS as Address,
    symbol: "BNB",
    decimals: 18,
    kind: "native" as const,
  },
} as const;

export type TokenInfo = (typeof TOKENS)[keyof typeof TOKENS];

/** Tokens an invoice link may ask for. Anything else is refused at checkout. */
export const INVOICE_ALLOWED_TOKENS: readonly string[] = [TOKENS.FDUSD.address.toLowerCase()];

export function isInvoiceTokenAllowed(tokenId: string): boolean {
  return INVOICE_ALLOWED_TOKENS.includes(tokenId.toLowerCase());
}

/** Pool minimum for FDUSD (10 tokens, 18 decimals). */
export const MIN_INVOICE_AMOUNT = 10n * 10n ** 18n;

export const MAX_SHARE_FIELD_LENGTH = { merchantName: 80, clientName: 120, description: 500 } as const;

export function getTokenInfo(tokenId: string): TokenInfo | undefined {
  const needle = tokenId.toLowerCase();
  return Object.values(TOKENS).find((t) => t.address.toLowerCase() === needle);
}

export function getTokenSymbol(tokenId: string): string {
  return getTokenInfo(tokenId)?.symbol ?? "TOKEN";
}

export const POOL_VAULT_COMMITMENTS_ABI = [
  {
    type: "function",
    name: "commitments",
    inputs: [{ name: "_commitmentHash", type: "uint256" }],
    outputs: [{ name: "createdAt_", type: "uint256" }],
    stateMutability: "view",
  },
] as const;

export const ERC20_BALANCE_ABI = [
  {
    type: "function",
    name: "balanceOf",
    inputs: [{ name: "account", type: "address" }],
    outputs: [{ name: "", type: "uint256" }],
    stateMutability: "view",
  },
] as const;
