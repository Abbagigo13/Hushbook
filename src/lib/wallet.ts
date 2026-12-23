import { createPublicClient, createWalletClient, custom, http } from "viem";
import type { EIP1193Provider } from "viem";
import { bsc } from "viem/chains";
import type { Account, Address, Chain, PublicClient, Transport, WalletClient } from "viem";
import type { Hex } from "@0xbow/privacy-pools-v2-sdk";

import { BSC_CHAIN_ID } from "./constants";
import { buildSecretDerivationPayload } from "./secretDerivationPayload";

export type InjectedProvider = {
  request(args: { method: string; params?: unknown }): Promise<unknown>;
  on?(event: string, listener: (...args: unknown[]) => void): void;
  removeListener?(event: string, listener: (...args: unknown[]) => void): void;
};

declare global {
  interface Window {
    ethereum?: InjectedProvider;
  }
}

export function getInjectedProvider(): InjectedProvider {
  if (typeof window === "undefined" || !window.ethereum) {
    throw new Error("No EIP-1193 wallet found. Install MetaMask or another browser wallet.");
  }
  return window.ethereum;
}

export async function connectWallet(): Promise<{ address: Address; chainId: number }> {
  const provider = getInjectedProvider();
  const accounts = (await provider.request({ method: "eth_requestAccounts" })) as string[];
  if (!accounts?.[0]) throw new Error("Wallet returned no accounts.");
  const chainIdHex = (await provider.request({ method: "eth_chainId" })) as string;
  return { address: accounts[0] as Address, chainId: Number(chainIdHex) };
}

export async function switchToBsc(): Promise<void> {
  const provider = getInjectedProvider();
  try {
    await provider.request({
      method: "wallet_switchEthereumChain",
      params: [{ chainId: `0x${BSC_CHAIN_ID.toString(16)}` }],
    });
  } catch (error) {
    const code = (error as { code?: number })?.code;
    const message = error instanceof Error ? error.message : String(error);
    if (code === 4902 || message.toLowerCase().includes("unrecognized chain")) {
      await provider.request({
        method: "wallet_addEthereumChain",
        params: [
          {
            chainId: `0x${BSC_CHAIN_ID.toString(16)}`,
            chainName: "BNB Smart Chain",
            nativeCurrency: { name: "BNB", symbol: "BNB", decimals: 18 },
            rpcUrls: ["https://bsc-dataseed.binance.org"],
            blockExplorerUrls: ["https://bscscan.com"],
          },
        ],
      });
      await provider.request({
        method: "wallet_switchEthereumChain",
        params: [{ chainId: `0x${BSC_CHAIN_ID.toString(16)}` }],
      });
      return;
    }
    throw error;
  }
}

export type AnyWalletClient = WalletClient<Transport, Chain, Account>;

export function createClients(address: Address, rpcUrl: string): {
  walletClient: AnyWalletClient;
  publicClient: PublicClient;
} {
  const provider = getInjectedProvider();
  const walletClient = createWalletClient({
    account: address,
    chain: bsc,
    transport: custom(provider as unknown as EIP1193Provider),
  }) as unknown as AnyWalletClient;
  const publicClient = createPublicClient({
    chain: bsc,
    transport: http(rpcUrl),
  }) as PublicClient;
  return { walletClient, publicClient };
}

export async function signSecretDerivation(
  walletClient: AnyWalletClient,
  address: Address,
): Promise<{ payload: ReturnType<typeof buildSecretDerivationPayload>; signature: Hex }> {
  const payload = buildSecretDerivationPayload(address);
  const signature = (await walletClient.request({
    method: "eth_signTypedData_v4",
    params: [address, JSON.stringify(payload)],
  } as Parameters<AnyWalletClient["request"]>[0])) as Hex;
  return { payload, signature };
}

export function onWalletChange(handlers: {
  onAccountsChanged?: (accounts: string[]) => void;
  onChainChanged?: (chainIdHex: string) => void;
}): () => void {
  if (typeof window === "undefined" || !window.ethereum) return () => undefined;
  const provider = window.ethereum;
  const accountsHandler = (...args: unknown[]) => {
    handlers.onAccountsChanged?.((args[0] as string[]) ?? []);
  };
  const chainHandler = (...args: unknown[]) => {
    handlers.onChainChanged?.((args[0] as string) ?? "0x0");
  };
  provider.on?.("accountsChanged", accountsHandler);
  provider.on?.("chainChanged", chainHandler);
  return () => {
    provider.removeListener?.("accountsChanged", accountsHandler);
    provider.removeListener?.("chainChanged", chainHandler);
  };
}
