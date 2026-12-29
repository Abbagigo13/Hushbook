/**
 * Decorative SVG illustrations for the landing page. They use the Hushbook palette
 * (ink, moss, gold, rust, paper) and contain no figures or hashes, only abstract
 * shapes, so they never imply real balances or transactions.
 */

const INK = "#101411";
const MOSS = "#1f3d2b";
const MOSS_2 = "#2b5a3f";
const MOSS_SOFT = "#dfe8dc";
const GOLD = "#c9a227";
const RUST = "#b4552d";
const PAPER = "#faf7ee";
const LINE = "#bcb4a1";

type IllustrationProps = { className?: string };

function Wallet({ x, y, label, redacted }: { x: number; y: number; label: string; redacted?: boolean }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect width="104" height="46" rx="12" fill={PAPER} stroke={LINE} />
      <circle cx="22" cy="23" r="9" fill={redacted ? LINE : MOSS_SOFT} stroke={redacted ? "none" : MOSS_2} />
      <rect x="40" y="15" width={redacted ? 46 : 52} height="6" rx="3" fill={redacted ? LINE : MOSS_2} opacity={redacted ? 0.7 : 0.9} />
      <rect x="40" y="27" width={redacted ? 30 : 36} height="5" rx="2.5" fill={LINE} opacity="0.8" />
      <text x="52" y="62" textAnchor="middle" fontSize="10" fill="#6b7066" fontFamily="Inter, sans-serif">
        {label}
      </text>
    </g>
  );
}

/** Problem section: the same business seen on a public ledger and inside a shielded pool. */
export function LedgerSplitIllustration({ className = "" }: IllustrationProps) {
  return (
    <svg
      className={`illu illu-split ${className}`}
      viewBox="0 0 760 300"
      role="img"
      aria-label="On a public ledger every payment between a client, a business and its contractors is visible. Inside a shielded pool the links are hidden."
    >
      <defs>
        <linearGradient id="illu-split-fade" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor={RUST} stopOpacity="0.9" />
          <stop offset="1" stopColor={RUST} stopOpacity="0.35" />
        </linearGradient>
        <pattern id="illu-grid" width="14" height="14" patternUnits="userSpaceOnUse">
          <path d="M14 0H0V14" fill="none" stroke={LINE} strokeOpacity="0.35" strokeWidth="1" />
        </pattern>
      </defs>

      <rect x="6" y="6" width="354" height="288" rx="22" fill={PAPER} stroke={LINE} />
      <rect x="6" y="6" width="354" height="288" rx="22" fill="url(#illu-grid)" />
      <rect x="400" y="6" width="354" height="288" rx="22" fill={MOSS} />
      <path d="M400 150h-40" stroke={LINE} strokeDasharray="4 6" />

      <text x="26" y="34" fontSize="11" letterSpacing="1.6" fill={RUST} fontFamily="IBM Plex Mono, monospace">
        PUBLIC LEDGER
      </text>
      <text x="420" y="34" fontSize="11" letterSpacing="1.6" fill={GOLD} fontFamily="IBM Plex Mono, monospace">
        HUSHBOOK
      </text>

      {/* Public side: every link visible */}
      <g stroke="url(#illu-split-fade)" strokeWidth="2" fill="none">
        <path className="illu-flow" d="M130 108 C 170 108, 170 150, 205 150" />
        <path className="illu-flow" d="M130 208 C 170 208, 170 150, 205 150" />
        <path className="illu-flow" d="M255 150 C 285 150, 285 108, 300 108" />
        <path className="illu-flow" d="M255 150 C 285 150, 285 208, 300 208" />
      </g>
      <Wallet x={26} y={85} label="Client" />
      <Wallet x={26} y={185} label="Client" />
      <g transform="translate(205 127)">
        <rect width="50" height="46" rx="12" fill={INK} />
        <path d="M14 23h22M25 12v22" stroke={GOLD} strokeWidth="2.5" strokeLinecap="round" />
      </g>
      <text x="230" y="192" textAnchor="middle" fontSize="10" fill="#6b7066" fontFamily="Inter, sans-serif">
        Your wallet
      </text>
      <Wallet x={256} y={85} label="Contractor" />
      <Wallet x={256} y={185} label="Contractor" />
      <g transform="translate(26 252)" fill={RUST} opacity="0.9">
        <circle cx="6" cy="6" r="4" />
        <text x="18" y="10" fontSize="11" fill={INK} fontFamily="Inter, sans-serif">
          Clients, rates and runway are readable by anyone
        </text>
      </g>

      {/* Shielded side: the same shape, hidden behind a seal */}
      <g stroke={GOLD} strokeOpacity="0.55" strokeWidth="2" fill="none" strokeDasharray="3 7">
        <path d="M480 108 C 520 108, 520 150, 555 150" />
        <path d="M480 208 C 520 208, 520 150, 555 150" />
        <path d="M655 150 C 685 150, 685 108, 700 108" />
        <path d="M655 150 C 685 150, 685 208, 700 208" />
      </g>
      <g opacity="0.55">
        <rect x="420" y="85" width="104" height="46" rx="12" fill="none" stroke={PAPER} strokeOpacity="0.45" />
        <rect x="420" y="185" width="104" height="46" rx="12" fill="none" stroke={PAPER} strokeOpacity="0.45" />
        <rect x="650" y="85" width="104" height="46" rx="12" fill="none" stroke={PAPER} strokeOpacity="0.45" />
        <rect x="650" y="185" width="104" height="46" rx="12" fill="none" stroke={PAPER} strokeOpacity="0.45" />
      </g>
      <g>
        <circle cx="577" cy="150" r="62" fill={MOSS_2} fillOpacity="0.55" />
        <circle cx="577" cy="150" r="46" fill={INK} stroke={GOLD} strokeOpacity="0.7" />
        <path d="M577 122l22 8v16c0 14-9 24-22 30-13-6-22-16-22-30v-16z" fill="none" stroke={GOLD} strokeWidth="2.5" strokeLinejoin="round" />
        <path d="M568 148l7 7 12-14" fill="none" stroke={PAPER} strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
      </g>
      <g transform="translate(420 252)" fill={GOLD}>
        <circle cx="6" cy="6" r="4" />
        <text x="18" y="10" fontSize="11" fill={PAPER} fontFamily="Inter, sans-serif">
          Same business, payments shielded in the pool
        </text>
      </g>
    </svg>
  );
}

const FLOW_STEPS = [
  { label: "Invoice", sub: "Signed payment link" },
  { label: "Shielded pool", sub: "Private note" },
  { label: "Payout", sub: "Contractors, privately" },
  { label: "Receipt", sub: "One payment, verifiable" },
];

function FlowIcon({ index, x, y }: { index: number; x: number; y: number }) {
  const common = { fill: "none", stroke: PAPER, strokeWidth: 2.4, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  return (
    <g transform={`translate(${x} ${y})`}>
      {index === 0 ? (
        <g {...common}>
          <path d="M-12 -16h18l8 8v24h-26z" />
          <path d="M6 -16v8h8M-6 0h14M-6 8h14" />
        </g>
      ) : null}
      {index === 1 ? (
        <g {...common}>
          <path d="M0 -18l16 6v10c0 10-6 17-16 21-10-4-16-11-16-21v-10z" />
          <path d="M-6 0l5 5 9-10" />
        </g>
      ) : null}
      {index === 2 ? (
        <g {...common}>
          <rect x="-16" y="-10" width="32" height="22" rx="5" />
          <path d="M-16 -2h32M8 5h2" />
          <path d="M-8 -10l4-8h10" />
        </g>
      ) : null}
      {index === 3 ? (
        <g {...common}>
          <path d="M-13 -17h26v34l-6 -4 -7 4 -7 -4 -6 4z" />
          <path d="M-6 -6h12M-6 2h8" />
        </g>
      ) : null}
    </g>
  );
}

/** How-it-works: invoice to receipt. Renders a horizontal and a vertical layout; CSS shows one. */
export function FlowIllustration({ className = "" }: IllustrationProps) {
  const labelProps = { fontFamily: "Inter, sans-serif", textAnchor: "middle" as const };
  return (
    <div className={`illu-flow-wrap ${className}`}>
      <svg
        className="illu illu-flow-h"
        viewBox="0 0 880 190"
        role="img"
        aria-label="Flow from invoice to shielded pool to private payout to verifiable receipt."
      >
        <path className="illu-flow" d="M110 78 H 770" stroke={LINE} strokeWidth="2.5" strokeDasharray="4 8" fill="none" />
        {FLOW_STEPS.map((step, index) => {
          const cx = 110 + index * 220;
          return (
            <g key={step.label}>
              <circle cx={cx} cy={78} r={46} fill={index === 1 ? INK : MOSS} />
              <circle cx={cx} cy={78} r={56} fill="none" stroke={GOLD} strokeOpacity={index === 1 ? 0.8 : 0.35} />
              <FlowIcon index={index} x={cx} y={78} />
              <text x={cx} y={158} fontSize="15" fontWeight="600" fill={INK} {...labelProps}>
                {step.label}
              </text>
              <text x={cx} y={178} fontSize="12" fill="#6b7066" {...labelProps}>
                {step.sub}
              </text>
              {index < FLOW_STEPS.length - 1 ? (
                <path d={`M${cx + 70} 78l10 0m-5 -5l5 5l-5 5`} stroke={GOLD} strokeWidth="2.4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
              ) : null}
            </g>
          );
        })}
      </svg>

      <svg
        className="illu illu-flow-v"
        viewBox="0 0 320 560"
        role="img"
        aria-label="Flow from invoice to shielded pool to private payout to verifiable receipt."
      >
        <path className="illu-flow" d="M60 70 V 440" stroke={LINE} strokeWidth="2.5" strokeDasharray="4 8" fill="none" />
        {FLOW_STEPS.map((step, index) => {
          const cy = 60 + index * 125;
          return (
            <g key={step.label}>
              <circle cx={60} cy={cy} r={38} fill={index === 1 ? INK : MOSS} />
              <circle cx={60} cy={cy} r={47} fill="none" stroke={GOLD} strokeOpacity={index === 1 ? 0.8 : 0.35} />
              <FlowIcon index={index} x={60} y={cy} />
              <text x={124} y={cy - 2} fontSize="16" fontWeight="600" fill={INK} fontFamily="Inter, sans-serif">
                {step.label}
              </text>
              <text x={124} y={cy + 20} fontSize="12.5" fill="#6b7066" fontFamily="Inter, sans-serif">
                {step.sub}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

/** Privacy section: a sealed note inside a shield, with public edges kept outside. */
export function PrivacyShieldIllustration({ className = "" }: IllustrationProps) {
  return (
    <svg
      className={`illu illu-shield ${className}`}
      viewBox="0 0 360 300"
      role="img"
      aria-label="A shielded note protected by a seal, with public deposits and withdrawals shown outside the shield."
    >
      <circle cx="180" cy="150" r="128" fill={MOSS_SOFT} />
      <circle cx="180" cy="150" r="100" fill="none" stroke={MOSS_2} strokeOpacity="0.35" strokeDasharray="3 8" />
      <circle cx="180" cy="150" r="72" fill={PAPER} stroke={LINE} />
      <path d="M180 92l44 16v32c0 28-18 48-44 60-26-12-44-32-44-60v-32z" fill={MOSS} />
      <rect x="160" y="140" width="40" height="30" rx="7" fill={GOLD} />
      <path d="M168 140v-9a12 12 0 0 1 24 0v9" fill="none" stroke={GOLD} strokeWidth="5" strokeLinecap="round" />
      <circle cx="180" cy="155" r="4" fill={INK} />

      <g className="illu-float">
        <rect x="14" y="52" width="86" height="34" rx="10" fill={PAPER} stroke={LINE} />
        <text x="57" y="73" textAnchor="middle" fontSize="11" fill={RUST} fontFamily="Inter, sans-serif">
          Public deposit
        </text>
        <path d="M100 69 C 124 69, 130 100, 150 112" fill="none" stroke={RUST} strokeOpacity="0.7" strokeWidth="1.6" strokeDasharray="3 5" />
      </g>
      <g className="illu-float illu-float-b">
        <rect x="262" y="214" width="92" height="34" rx="10" fill={PAPER} stroke={LINE} />
        <text x="308" y="235" textAnchor="middle" fontSize="11" fill={RUST} fontFamily="Inter, sans-serif">
          Public withdrawal
        </text>
        <path d="M262 231 C 238 231, 228 200, 212 188" fill="none" stroke={RUST} strokeOpacity="0.7" strokeWidth="1.6" strokeDasharray="3 5" />
      </g>
      <g className="illu-float illu-float-c">
        <rect x="248" y="36" width="96" height="34" rx="10" fill={MOSS} />
        <text x="296" y="57" textAnchor="middle" fontSize="11" fill={PAPER} fontFamily="Inter, sans-serif">
          Private transfer
        </text>
      </g>
    </svg>
  );
}

/** Closing call to action: a receipt with a verified seal. */
export function ReceiptIllustration({ className = "" }: IllustrationProps) {
  return (
    <svg className={`illu illu-receipt ${className}`} viewBox="0 0 200 170" aria-hidden="true">
      <rect x="40" y="18" width="120" height="136" rx="10" fill={PAPER} opacity="0.12" transform="rotate(-6 100 86)" />
      <path d="M52 14h96v134l-12-8-12 8-12-8-12 8-12-8-12 8-12-8-12 8z" fill={PAPER} />
      <rect x="68" y="36" width="64" height="6" rx="3" fill={MOSS} opacity="0.85" />
      <rect x="68" y="52" width="44" height="5" rx="2.5" fill={LINE} />
      <rect x="68" y="68" width="64" height="5" rx="2.5" fill={LINE} />
      <rect x="68" y="82" width="52" height="5" rx="2.5" fill={LINE} />
      <circle cx="132" cy="112" r="26" fill={MOSS} stroke={GOLD} strokeWidth="2.5" />
      <path d="M120 112l8 8 15-17" fill="none" stroke={GOLD} strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
