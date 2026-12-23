import {
  useEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type ReactNode,
} from "react";
import { Link } from "react-router-dom";

import { useSession } from "../context/SessionContext";
import { EXPLORER_URL } from "../lib/constants";
import { shortAddress } from "../lib/format";
import {
  IconAlert,
  IconArrow,
  IconCheck,
  IconCopy,
  IconExternal,
  IconLock,
  IconRefresh,
  IconSeal,
  IconWallet,
} from "./icons";

export function Brand({ light = false }: { light?: boolean }) {
  return (
    <Link to="/" className={`brand ${light ? "brand-light" : ""}`} aria-label="Hushbook home">
      <span className="brand-mark">
        <IconSeal width={22} height={22} />
      </span>
      <span className="brand-word">Hushbook</span>
    </Link>
  );
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger" | "paper";
  size?: "sm" | "md" | "lg";
  loading?: boolean;
  icon?: ReactNode;
};

export function Button({
  variant = "primary",
  size = "md",
  loading = false,
  icon,
  children,
  className = "",
  disabled,
  ...rest
}: ButtonProps) {
  return (
    <button
      className={`btn btn-${variant} btn-${size} ${className}`}
      disabled={disabled || loading}
      {...rest}
    >
      {loading ? <span className="spinner" aria-hidden="true" /> : icon}
      <span>{children}</span>
    </button>
  );
}

export function Card({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return <div className={`card ${className}`}>{children}</div>;
}

export function StatusPill({
  tone = "neutral",
  children,
}: {
  tone?: "neutral" | "success" | "pending" | "danger" | "info" | "gold";
  children: ReactNode;
}) {
  return <span className={`pill pill-${tone}`}>{children}</span>;
}

export function Field({
  label,
  hint,
  error,
  children,
  htmlFor,
}: {
  label: string;
  hint?: string;
  error?: string;
  children: ReactNode;
  htmlFor?: string;
}) {
  return (
    <label className="field" htmlFor={htmlFor}>
      <span className="field-label">{label}</span>
      {children}
      {hint && !error ? <span className="field-hint">{hint}</span> : null}
      {error ? <span className="field-error">{error}</span> : null}
    </label>
  );
}

export function CopyButton({
  text,
  label = "Copy",
  className = "",
}: {
  text: string;
  label?: string;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);
  const timeout = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timeout.current) window.clearTimeout(timeout.current);
    };
  }, []);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      if (timeout.current) window.clearTimeout(timeout.current);
      timeout.current = window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  }

  return (
    <button type="button" className={`copy-btn ${className}`} onClick={copy}>
      {copied ? <IconCheck width={15} height={15} /> : <IconCopy width={15} height={15} />}
      <span>{copied ? "Copied" : label}</span>
    </button>
  );
}

export function ExplorerLink({
  hash,
  kind = "tx",
  label,
}: {
  hash: string;
  kind?: "tx" | "address";
  label?: string;
}) {
  const href = `${EXPLORER_URL.replace(/\/$/, "")}/${kind}/${hash}`;
  return (
    <a className="explorer-link" href={href} target="_blank" rel="noreferrer">
      <span>{label ?? shortAddress(hash, 6)}</span>
      <IconExternal width={14} height={14} />
    </a>
  );
}

export function Callout({
  tone = "info",
  title,
  children,
}: {
  tone?: "info" | "success" | "warning" | "danger" | "neutral";
  title?: string;
  children: ReactNode;
}) {
  return (
    <div className={`callout callout-${tone}`}>
      <div className="callout-icon">
        {tone === "success" ? (
          <IconCheck width={17} height={17} />
        ) : tone === "warning" || tone === "danger" ? (
          <IconAlert width={17} height={17} />
        ) : (
          <IconLock width={17} height={17} />
        )}
      </div>
      <div>
        {title ? <div className="callout-title">{title}</div> : null}
        <div className="callout-body">{children}</div>
      </div>
    </div>
  );
}

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <header className="page-header">
      <div>
        {eyebrow ? <div className="eyebrow">{eyebrow}</div> : null}
        <h1>{title}</h1>
        {description ? <p>{description}</p> : null}
      </div>
      {actions ? <div className="page-actions">{actions}</div> : null}
    </header>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="empty-state">
      <div className="empty-mark">
        <IconSeal width={26} height={26} />
      </div>
      <h3>{title}</h3>
      <p>{description}</p>
      {action ? <div>{action}</div> : null}
    </div>
  );
}

export function ProofProgress({ active, label }: { active: boolean; label?: string }) {
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    if (!active) {
      setElapsed(0);
      return;
    }
    const started = Date.now();
    const timer = window.setInterval(() => setElapsed(Math.floor((Date.now() - started) / 1000)), 500);
    return () => window.clearInterval(timer);
  }, [active]);

  if (!active) return null;

  return (
    <div className="proof-progress" role="status" aria-live="polite">
      <div className="proof-progress-head">
        <span className="spinner" aria-hidden="true" />
        <span>{label ?? "Generating proof locally…"}</span>
        <span className="mono">{elapsed}s</span>
      </div>
      <div className="proof-bar">
        <span />
      </div>
      <p>
        Proving runs in this browser. It can take tens of seconds; keep this tab open.
        No secret leaves your device.
      </p>
    </div>
  );
}

export function OnboardingPanel() {
  const {
    address,
    chainId,
    status,
    error,
    session,
    keystoreRegistered,
    connect,
    switchNetwork,
    signIn,
    registerKeystore,
    disconnect,
  } = useSession();
  const [registering, setRegistering] = useState(false);
  const [txHashes, setTxHashes] = useState<string[]>([]);

  const busy = status === "connecting" || status === "signing" || status === "building";
  const onBsc = chainId === 56;

  async function handleRegister() {
    setRegistering(true);
    try {
      const hashes = await registerKeystore();
      setTxHashes(hashes);
    } catch {
      // error is surfaced by the session context
    } finally {
      setRegistering(false);
    }
  }

  return (
    <Card className="onboarding-card">
      <div className="onboarding-head">
        <div className="eyebrow">Private session</div>
        <h2>Three steps to open your books</h2>
        <p>
          Hushbook never stores your derived keys. They are rebuilt in memory from one
          wallet signature each session.
        </p>
      </div>

      <ol className="steps">
        <li className={address ? "step step-done" : "step"}>
          <div className="step-num">{address ? <IconCheck width={16} height={16} /> : "1"}</div>
          <div className="step-body">
            <h3>Connect your wallet</h3>
            <p>Use an EIP-1193 wallet on BNB Smart Chain (chainId 56).</p>
            {!address ? (
              <Button onClick={() => void connect()} loading={status === "connecting"} icon={<IconWallet width={16} height={16} />}>
                Connect wallet
              </Button>
            ) : (
              <div className="step-meta">
                <span className="mono">{shortAddress(address, 6)}</span>
                {!onBsc ? (
                  <Button variant="secondary" size="sm" onClick={() => void switchNetwork()}>
                    Switch to BNB Chain
                  </Button>
                ) : (
                  <StatusPill tone="success">BNB Chain</StatusPill>
                )}
              </div>
            )}
          </div>
        </li>

        <li className={session ? "step step-done" : "step"}>
          <div className="step-num">{session ? <IconCheck width={16} height={16} /> : "2"}</div>
          <div className="step-body">
            <h3>Sign in to derive your private keys</h3>
            <p>
              One EIP-712 signature derives your nullifying, revocable and viewing keys.
              It is not a transaction and costs no gas.
            </p>
            {!session ? (
              <Button
                onClick={() => void signIn()}
                disabled={!address || !onBsc || busy}
                loading={status === "signing" || status === "building"}
                icon={<IconLock width={16} height={16} />}
              >
                {status === "signing"
                  ? "Waiting for signature…"
                  : status === "building"
                    ? "Building session…"
                    : "Sign in with wallet"}
              </Button>
            ) : (
              <div className="step-meta">
                <StatusPill tone="success">Session ready</StatusPill>
                <span className="muted">Keys held in memory only</span>
              </div>
            )}
          </div>
        </li>

        <li className={keystoreRegistered ? "step step-done" : "step"}>
          <div className="step-num">{keystoreRegistered ? <IconCheck width={16} height={16} /> : "3"}</div>
          <div className="step-body">
            <h3>Register your private account</h3>
            <p>
              Registration is two wallet transactions. It is required before transferring,
              withdrawing or ragequitting. Deposit after registering so your first note is
              spendable as soon as the ASP attests it.
            </p>
            {session && !keystoreRegistered ? (
              <Button
                onClick={() => void handleRegister()}
                loading={registering}
                icon={<IconLock width={16} height={16} />}
              >
                Register private account
              </Button>
            ) : keystoreRegistered ? (
              <div className="step-meta">
                <StatusPill tone="success">Registered</StatusPill>
                {txHashes.length > 0 ? <span className="muted">{txHashes.length} transaction(s) confirmed</span> : null}
              </div>
            ) : (
              <span className="muted">Available after sign-in.</span>
            )}
          </div>
        </li>
      </ol>

      {error ? (
        <Callout tone="danger" title="Session error">
          {error}
        </Callout>
      ) : null}

      {session ? (
        <div className="onboarding-foot">
          <Link to="/app" className="text-link">
            Go to overview <IconArrow width={15} height={15} />
          </Link>
          <button type="button" className="text-btn" onClick={disconnect}>
            Disconnect
          </button>
        </div>
      ) : null}
    </Card>
  );
}

export function SyncButton() {
  const { refreshNotes, isSyncing, session } = useSession();
  return (
    <Button
      variant="secondary"
      size="sm"
      onClick={() => void refreshNotes()}
      disabled={!session || isSyncing}
      loading={isSyncing}
      icon={<IconRefresh width={15} height={15} />}
    >
      {isSyncing ? "Syncing…" : "Sync notes"}
    </Button>
  );
}
