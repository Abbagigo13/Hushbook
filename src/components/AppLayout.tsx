import { useState } from "react";
import { NavLink, Outlet } from "react-router-dom";

import { useSession } from "../context/SessionContext";
import { IS_PUBLIC_RPC_FALLBACK } from "../lib/constants";
import { shortAddress } from "../lib/format";
import { Brand, Button, Callout, StatusPill } from "./ui";
import { IconLock, IconRefresh, IconWallet } from "./icons";

const NAV = [
  { to: "/app", label: "Overview", end: true },
  { to: "/app/invoices", label: "Invoices" },
  { to: "/app/payouts", label: "Payouts" },
  { to: "/app/treasury", label: "Treasury" },
  { to: "/app/audit", label: "Audit" },
  { to: "/app/privacy", label: "Privacy" },
];

export function AppLayout() {
  const {
    address,
    chainId,
    status,
    error,
    syncError,
    session,
    keystoreRegistered,
    isSyncing,
    connect,
    switchNetwork,
    signIn,
    registerKeystore,
    refreshNotes,
    disconnect,
  } = useSession();
  const [registering, setRegistering] = useState(false);

  const busy = status === "connecting" || status === "signing" || status === "building";
  const onBsc = chainId === 56;

  async function handleRegister() {
    setRegistering(true);
    try {
      await registerKeystore();
    } catch {
      // surfaced through session error
    } finally {
      setRegistering(false);
    }
  }

  return (
    <div className="app-shell">
      <header className="app-topbar">
        <div className="app-topbar-inner">
          <Brand />
          <nav className="app-nav" aria-label="Application">
            {NAV.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) => `app-nav-link ${isActive ? "active" : ""}`}
              >
                {item.label}
              </NavLink>
            ))}
          </nav>
          <div className="app-wallet">
            {!address ? (
              <Button size="sm" onClick={() => void connect()} loading={status === "connecting"} icon={<IconWallet width={15} height={15} />}>
                Connect wallet
              </Button>
            ) : !onBsc ? (
              <Button size="sm" variant="secondary" onClick={() => void switchNetwork()}>
                Switch to BNB Chain
              </Button>
            ) : !session ? (
              <Button size="sm" onClick={() => void signIn()} loading={status === "signing" || status === "building" || busy}>
                {status === "signing" ? "Signing…" : status === "building" ? "Building…" : "Sign in"}
              </Button>
            ) : (
              <div className="wallet-ready">
                <StatusPill tone="success">Private session</StatusPill>
                <span className="mono wallet-address">{shortAddress(address, 4)}</span>
                <button type="button" className="text-btn" onClick={disconnect}>
                  Disconnect
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      <div className="app-content">
        {IS_PUBLIC_RPC_FALLBACK ? (
          <Callout tone="warning" title="Use an archive RPC for note discovery">
            This build is using the public BNB Chain dataseed RPC, which does not serve
            <code> eth_getLogs</code>. Set <code>VITE_BSC_RPC_URL</code> to an archive-capable
            provider (for example Alchemy BSC) in <code>.env</code> before syncing notes or paying.
          </Callout>
        ) : null}

        {status === "error" && error ? (
          <Callout tone="danger" title="Session error">
            {error}
          </Callout>
        ) : null}

        {session && !keystoreRegistered ? (
          <Callout tone="warning" title="Register before spending">
            <div className="banner-row">
              <span>
                Your session is ready, but this wallet has not registered a private account yet.
                Registration is two wallet transactions and is required before transfers or withdrawals.
              </span>
              <Button size="sm" onClick={() => void handleRegister()} loading={registering} icon={<IconLock width={15} height={15} />}>
                Register account
              </Button>
            </div>
          </Callout>
        ) : null}

        {syncError ? (
          <Callout tone="warning" title="Note sync needs attention">
            <div className="banner-row">
              <span>{syncError}</span>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => void refreshNotes()}
                loading={isSyncing}
                icon={<IconRefresh width={15} height={15} />}
              >
                Retry sync
              </Button>
            </div>
          </Callout>
        ) : null}

        <Outlet />
      </div>

      <footer className="app-footer">
        <span>Hushbook · Privacy Pools v2 on BNB Chain</span>
        <span className="muted">No custom contracts deployed · official 0xbow deployments</span>
      </footer>
    </div>
  );
}
