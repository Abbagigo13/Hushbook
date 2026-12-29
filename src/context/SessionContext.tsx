import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type {
  AccountExport,
  EvmPoolSession,
  Note,
  NoteComputationService,
  RelayerChainDetails,
} from "@0xbow/privacy-pools-v2-sdk";
import type { Address, PublicClient } from "viem";

import { BSC_CHAIN_ID, BSC_RPC_URL, DEFAULT_BUSINESS_NAME } from "../lib/constants";
import { friendlyError } from "../lib/errors";
import { deriveStoragePassphrase } from "../lib/secureStorage";
import {
  buildSession,
  deriveProtocolKeys,
  fetchRelayerChainDetails,
  makeNoteComputationService,
  type AnyWalletClient,
} from "../lib/sdk";
import {
  connectWallet as connectInjected,
  createClients,
  onWalletChange,
  signSecretDerivation,
  switchToBsc,
} from "../lib/wallet";

export type SessionStatus =
  | "idle"
  | "connecting"
  | "connected"
  | "signing"
  | "building"
  | "ready"
  | "error";

type SessionContextValue = {
  address: Address | null;
  chainId: number | null;
  status: SessionStatus;
  error: string | null;
  syncError: string | null;
  session: EvmPoolSession | null;
  walletClient: AnyWalletClient | null;
  publicClient: PublicClient | null;
  noteComputation: NoteComputationService | null;
  relayerDetails: RelayerChainDetails | null;
  /** In-memory key for sealing local data at rest; null until signed in. */
  storagePassphrase: string | null;
  keystoreRegistered: boolean;
  notes: Note[];
  accountExport: AccountExport | null;
  isSyncing: boolean;
  lastSync: number | null;
  businessName: string;
  setBusinessName: (name: string) => void;
  connect: () => Promise<void>;
  switchNetwork: () => Promise<void>;
  signIn: () => Promise<void>;
  registerKeystore: () => Promise<string[]>;
  refreshNotes: () => Promise<AccountExport | null>;
  disconnect: () => void;
  clearSession: () => void;
};

const SessionContext = createContext<SessionContextValue | null>(null);

const BUSINESS_NAME_KEY = "hushbook:businessName";

export function SessionProvider({ children }: { children: ReactNode }) {
  const [address, setAddress] = useState<Address | null>(null);
  const [chainId, setChainId] = useState<number | null>(null);
  const [status, setStatus] = useState<SessionStatus>("idle");
  const [error, setError] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [session, setSession] = useState<EvmPoolSession | null>(null);
  const [walletClient, setWalletClient] = useState<AnyWalletClient | null>(null);
  const [publicClient, setPublicClient] = useState<PublicClient | null>(null);
  const [noteComputation, setNoteComputation] = useState<NoteComputationService | null>(null);
  const [relayerDetails, setRelayerDetails] = useState<RelayerChainDetails | null>(null);
  const [storagePassphrase, setStoragePassphrase] = useState<string | null>(null);
  const [keystoreRegistered, setKeystoreRegistered] = useState(false);
  const [notes, setNotes] = useState<Note[]>([]);
  const [accountExport, setAccountExport] = useState<AccountExport | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [lastSync, setLastSync] = useState<number | null>(null);
  const [businessName, setBusinessNameState] = useState<string>(() => {
    try {
      return localStorage.getItem(BUSINESS_NAME_KEY) || DEFAULT_BUSINESS_NAME;
    } catch {
      return DEFAULT_BUSINESS_NAME;
    }
  });

  const setBusinessName = useCallback((name: string) => {
    const next = name.trim() || DEFAULT_BUSINESS_NAME;
    setBusinessNameState(next);
    try {
      localStorage.setItem(BUSINESS_NAME_KEY, next);
    } catch {
      // ignore storage failures
    }
  }, []);

  const clearSession = useCallback(() => {
    setSession(null);
    setNoteComputation(null);
    setRelayerDetails(null);
    setStoragePassphrase(null);
    setKeystoreRegistered(false);
    setNotes([]);
    setAccountExport(null);
    setLastSync(null);
    setSyncError(null);
    setStatus((prev) => (prev === "ready" ? "connected" : prev));
  }, []);

  const syncNotes = useCallback(async (activeSession: EvmPoolSession): Promise<AccountExport | null> => {
    setIsSyncing(true);
    setSyncError(null);
    try {
      await activeSession.discoverNotes();
      const exported = await activeSession.exportAccount();
      setNotes(exported.notes);
      setAccountExport(exported);
      setLastSync(Date.now());
      return exported;
    } catch (err) {
      setSyncError(friendlyError(err));
      return null;
    } finally {
      setIsSyncing(false);
    }
  }, []);

  const connect = useCallback(async () => {
    setStatus("connecting");
    setError(null);
    try {
      const connected = await connectInjected();
      if (connected.chainId !== BSC_CHAIN_ID) {
        await switchToBsc();
      }
      const clients = createClients(connected.address, BSC_RPC_URL);
      setAddress(connected.address);
      setChainId(BSC_CHAIN_ID);
      setWalletClient(clients.walletClient);
      setPublicClient(clients.publicClient);
      setSession(null);
      setNotes([]);
      setAccountExport(null);
      setKeystoreRegistered(false);
      setStatus("connected");
    } catch (err) {
      setError(friendlyError(err));
      setStatus("error");
    }
  }, []);

  const switchNetwork = useCallback(async () => {
    setError(null);
    try {
      await switchToBsc();
      setChainId(BSC_CHAIN_ID);
      if (address) {
        const clients = createClients(address, BSC_RPC_URL);
        setWalletClient(clients.walletClient);
        setPublicClient(clients.publicClient);
      }
      if (!session) setStatus("connected");
    } catch (err) {
      setError(friendlyError(err));
    }
  }, [address, session]);

  const signIn = useCallback(async () => {
    if (!address || !walletClient) {
      setError("Connect your wallet first.");
      return;
    }
    if (chainId !== BSC_CHAIN_ID) {
      setError("Switch your wallet to BNB Smart Chain (chainId 56) first.");
      return;
    }
    setStatus("signing");
    setError(null);
    setSyncError(null);
    try {
      const { payload, signature } = await signSecretDerivation(walletClient, address);
      const protocolKeys = deriveProtocolKeys({
        signature,
        signerAddress: address,
        addressHash: payload.message.addressHash,
      });
      setStatus("building");
      const passphrase = deriveStoragePassphrase(signature);
      const chainDetails = await fetchRelayerChainDetails();
      const nextSession = await buildSession({
        ownerAddress: address,
        rpcUrl: BSC_RPC_URL,
        walletClient,
        protocolKeys,
        chainDetails,
        storagePassphrase: passphrase,
      });
      const { noteComputation: computation } = await makeNoteComputationService();
      let registered = false;
      try {
        registered = await nextSession.isKeystoreRegistered();
      } catch {
        registered = false;
      }
      setSession(nextSession);
      setNoteComputation(computation);
      setRelayerDetails(chainDetails);
      setStoragePassphrase(passphrase);
      setKeystoreRegistered(registered);
      setStatus("ready");
      void syncNotes(nextSession);
    } catch (err) {
      setError(friendlyError(err));
      setStatus("error");
    }
  }, [address, chainId, syncNotes, walletClient]);

  const registerKeystore = useCallback(async (): Promise<string[]> => {
    if (!session) throw new Error("Sign in first.");
    setError(null);
    try {
      const receipts = await session.registerKeystore();
      setKeystoreRegistered(true);
      void syncNotes(session);
      return receipts.map((receipt) => receipt.txHash);
    } catch (err) {
      const name = err instanceof Error ? err.name : "";
      const message = err instanceof Error ? err.message : String(err);
      if (name === "AlreadyRegistered" || message.toLowerCase().includes("already registered")) {
        setKeystoreRegistered(true);
        return [];
      }
      setError(friendlyError(err));
      throw err;
    }
  }, [session, syncNotes]);

  const refreshNotes = useCallback(async (): Promise<AccountExport | null> => {
    if (!session) return null;
    return syncNotes(session);
  }, [session, syncNotes]);

  const disconnect = useCallback(() => {
    setAddress(null);
    setChainId(null);
    setWalletClient(null);
    setPublicClient(null);
    setSession(null);
    setNoteComputation(null);
    setRelayerDetails(null);
    setStoragePassphrase(null);
    setKeystoreRegistered(false);
    setNotes([]);
    setAccountExport(null);
    setLastSync(null);
    setError(null);
    setSyncError(null);
    setStatus("idle");
  }, []);

  useEffect(() => {
    const off = onWalletChange({
      onAccountsChanged: (accounts) => {
        const next = accounts[0] as Address | undefined;
        if (!next) {
          disconnect();
          return;
        }
        if (address && next.toLowerCase() !== address.toLowerCase()) {
          setAddress(next);
          clearSession();
          setStatus("connected");
          try {
            const clients = createClients(next, BSC_RPC_URL);
            setWalletClient(clients.walletClient);
            setPublicClient(clients.publicClient);
          } catch {
            // keep old clients until the user reconnects
          }
        }
      },
      onChainChanged: (chainIdHex) => {
        const nextChain = Number(chainIdHex);
        setChainId(nextChain);
        if (nextChain !== BSC_CHAIN_ID) {
          clearSession();
        } else if (address) {
          try {
            const clients = createClients(address, BSC_RPC_URL);
            setWalletClient(clients.walletClient);
            setPublicClient(clients.publicClient);
          } catch {
            // ignore
          }
        }
      },
    });
    return off;
  }, [address, clearSession, disconnect]);

  const value = useMemo<SessionContextValue>(
    () => ({
      address,
      chainId,
      status,
      error,
      syncError,
      session,
      walletClient,
      publicClient,
      noteComputation,
      relayerDetails,
      storagePassphrase,
      keystoreRegistered,
      notes,
      accountExport,
      isSyncing,
      lastSync,
      businessName,
      setBusinessName,
      connect,
      switchNetwork,
      signIn,
      registerKeystore,
      refreshNotes,
      disconnect,
      clearSession,
    }),
    [
      storagePassphrase,
      address,
      chainId,
      status,
      error,
      syncError,
      session,
      walletClient,
      publicClient,
      noteComputation,
      relayerDetails,
      keystoreRegistered,
      notes,
      accountExport,
      isSyncing,
      lastSync,
      businessName,
      setBusinessName,
      connect,
      switchNetwork,
      signIn,
      registerKeystore,
      refreshNotes,
      disconnect,
      clearSession,
    ],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionContextValue {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error("useSession must be used inside SessionProvider.");
  return ctx;
}
