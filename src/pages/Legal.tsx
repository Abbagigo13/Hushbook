import type { ReactNode } from "react";
import { Link } from "react-router-dom";

import { SiteFooter } from "../components/SiteFooter";
import { Brand } from "../components/ui";
import { IconArrow } from "../components/icons";
import { LEGAL_LAST_UPDATED, REPO_URL } from "../lib/constants";

type Section = { title: string; body: ReactNode };

function LegalPage({
  eyebrow,
  title,
  intro,
  sections,
  other,
}: {
  eyebrow: string;
  title: string;
  intro: string;
  sections: Section[];
  other: { to: string; label: string };
}) {
  return (
    <div className="legal-shell">
      <header className="legal-top">
        <div className="legal-top-inner">
          <Brand />
          <Link to="/" className="text-link">
            Back to home <IconArrow width={15} height={15} />
          </Link>
        </div>
      </header>
      <main className="legal-main">
        <article className="legal-doc">
          <div className="eyebrow">{eyebrow}</div>
          <h1>{title}</h1>
          <p className="legal-updated">Last updated {LEGAL_LAST_UPDATED}</p>
          <p className="legal-intro">{intro}</p>
          <div className="legal-note" role="note">
            This page is a plain-language policy for a hackathon prototype. It is not legal advice.
            Have a lawyer review it before using Hushbook in a commercial setting.
          </div>
          <nav className="legal-toc" aria-label="On this page">
            {sections.map((section, index) => (
              <a key={section.title} href={`#legal-${index + 1}`} onClick={(event) => jumpTo(event, index + 1)}>
                {index + 1}. {section.title}
              </a>
            ))}
          </nav>
          {sections.map((section, index) => (
            <section key={section.title} id={`legal-${index + 1}`} className="legal-section">
              <h2>
                {index + 1}. {section.title}
              </h2>
              {section.body}
            </section>
          ))}
          <p className="legal-other">
            See also: <Link to={other.to}>{other.label}</Link>
          </p>
        </article>
      </main>
      <SiteFooter compact />
    </div>
  );
}

/** The app uses hash routing, so in-page anchors scroll by id instead of changing the hash. */
function jumpTo(event: React.MouseEvent, index: number) {
  event.preventDefault();
  document.getElementById(`legal-${index}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
}

const ext = { target: "_blank", rel: "noopener noreferrer" } as const;

export function PrivacyPolicy() {
  const sections: Section[] = [
    {
      title: "The short version",
      body: (
        <>
          <p>
            Hushbook runs in your browser. It has no user accounts, no database and no server that
            receives your invoices, client names, notes or keys. It sets no cookies and includes no
            analytics or advertising trackers.
          </p>
          <p>
            Using it still sends requests to services it depends on (a BNB Chain RPC provider, the
            Privacy Pools relayer and ASP, IPFS gateways, a font host and the web host). Those are
            listed below. What you do onchain is public and permanent.
          </p>
        </>
      ),
    },
    {
      title: "What is stored on your device",
      body: (
        <ul>
          <li>
            Your invoice book, note state and payment-request state are saved in your browser's
            local storage. They are encrypted with a key derived from your wallet signature. The
            key is kept in memory only and is never stored or sent anywhere.
          </li>
          <li>Your business name and small flags such as "this browser already paid this link".</li>
          <li>
            A receipt you open from the invoice list is held briefly in session storage and
            removed as soon as the Audit page reads it.
          </li>
          <li>
            Clearing your browser data deletes all of this. Nobody, including the operator, can
            recover it for you.
          </li>
        </ul>
      ),
    },
    {
      title: "Services your browser contacts",
      body: (
        <>
          <p>
            These services receive normal request data such as your IP address and browser details,
            under their own policies.
          </p>
          <ul>
            <li>
              <strong>BNB Chain RPC provider</strong> configured by the operator. It sees the
              addresses and contracts you query and the transactions you broadcast.
            </li>
            <li>
              <strong>Privacy Pools relayer and ASP</strong> (operated by 0xbow). The relayer sees
              the request metadata and IP for private transfers it submits. The ASP sees deposit
              labels it screens.
            </li>
            <li>
              <strong>IPFS gateways</strong> (ipfs.io, dweb.link, gateway.pinata.cloud) that serve
              the public proving circuits. They see which files you download.
            </li>
            <li>
              <strong>Google Fonts</strong> serves the typefaces used by the app.
            </li>
            <li>
              <strong>The web host</strong> (Vercel) keeps standard server logs when it serves the
              app.
            </li>
            <li>
              <strong>Your wallet</strong> and its provider handle your keys and signatures. Hushbook
              never sees your private key.
            </li>
          </ul>
        </>
      ),
    },
    {
      title: "Public blockchain data",
      body: (
        <p>
          Deposits, withdrawals, keystore registration and ragequits are public transactions on BNB
          Chain. They show addresses, amounts and timing and cannot be deleted. Transfers inside the
          pool hide sender, recipient and amount, but timing and amount correlation can still reveal
          patterns, and the anonymity set is limited. The in-app Privacy page explains what stays
          private and what can leak.
        </p>
      ),
    },
    {
      title: "Invoice links and receipts",
      body: (
        <>
          <p>
            An invoice link carries the merchant name, client name, description, amount, payment
            request, signer address and signature inside the part of the URL after the # symbol.
            Browsers do not send that part to the web host when loading a page, but anyone you give
            the link to, and any chat, email or messaging service you send it through, can read it.
          </p>
          <p>
            A receipt file contains a secret for one note and the invoice details. Share it only
            with people who should be able to see that single payment.
          </p>
        </>
      ),
    },
    {
      title: "Cookies and tracking",
      body: <p>Hushbook sets no cookies and runs no analytics, fingerprinting or ad scripts.</p>,
    },
    {
      title: "Your choices",
      body: (
        <p>
          You can disconnect your wallet at any time, remove invoices from the ledger, and clear your
          browser's site data to erase everything stored locally. Because there is no account, there
          is nothing for the operator to export or delete on your behalf.
        </p>
      ),
    },
    {
      title: "Children",
      body: <p>Hushbook is not intended for anyone under 18.</p>,
    },
    {
      title: "Changes and contact",
      body: (
        <p>
          If this policy changes, the date above changes with it. Questions or concerns can be raised
          as an issue on the{" "}
          <a href={`${REPO_URL}/issues`} {...ext}>
            project's GitHub repository
          </a>
          .
        </p>
      ),
    },
  ];

  return (
    <LegalPage
      eyebrow="Legal"
      title="Privacy Policy"
      intro="How Hushbook handles your information, and what it deliberately never collects."
      sections={sections}
      other={{ to: "/terms", label: "Terms of Use" }}
    />
  );
}

export function Terms() {
  const sections: Section[] = [
    {
      title: "Acceptance",
      body: (
        <p>
          By using Hushbook you agree to these terms. If you do not agree, do not use it. If you use
          it for a business, you confirm you can accept these terms for that business.
        </p>
      ),
    },
    {
      title: "What Hushbook is",
      body: (
        <p>
          Hushbook is a non-custodial web interface for invoicing, payouts and receipts built on the
          Privacy Pools v2 protocol on BNB Smart Chain. It was built for a hackathon and is a
          prototype. It has not been independently audited. It deploys no smart contracts of its own,
          and it never holds your funds or keys.
        </p>
      ),
    },
    {
      title: "Your responsibilities",
      body: (
        <ul>
          <li>You are responsible for your wallet, keys, devices and the transactions you sign.</li>
          <li>
            You are responsible for following the laws that apply to you, including sanctions, tax,
            accounting and anti-money-laundering rules. Using a privacy tool does not exempt you.
          </li>
          <li>
            Before paying an invoice, check that the signer address shown on the page belongs to the
            business you mean to pay. A valid signature proves who issued a link, not who they are.
          </li>
          <li>Treat receipt files and invoice links as sensitive.</li>
          <li>Do not use Hushbook for unlawful activity or to harm others.</li>
        </ul>
      ),
    },
    {
      title: "Risks you accept",
      body: (
        <ul>
          <li>Mainnet transactions use real funds and cannot be reversed.</li>
          <li>
            Privacy Pools contracts, the relayer and the ASP are run by third parties. They may
            change, go offline, charge fees or refuse a deposit. If the ASP denies a deposit you may
            have to exit with a public ragequit.
          </li>
          <li>
            ppUSDT is an Aave-backed yield share and carries market, smart contract and wrapper-fee
            risk.
          </li>
          <li>
            Privacy is not absolute. Deposits and withdrawals are public, and timing or amount
            patterns can link activity.
          </li>
          <li>
            If you lose your wallet or clear your browser data you can lose access to local invoice
            records. Funds in the pool can still be recovered only with your wallet.
          </li>
          <li>Software can contain bugs. Test with small amounts first.</li>
        </ul>
      ),
    },
    {
      title: "No advice",
      body: (
        <p>
          Nothing in Hushbook is financial, legal, tax or accounting advice. Amounts, yield values
          and receipt checks are informational.
        </p>
      ),
    },
    {
      title: "Third-party services",
      body: (
        <p>
          Hushbook depends on services it does not control. Their availability, pricing and terms are
          their own, and the operator is not responsible for them.
        </p>
      ),
    },
    {
      title: "Open-source license",
      body: (
        <p>
          The Hushbook source code is released under the MIT License, available in the{" "}
          <a href={`${REPO_URL}/blob/main/LICENSE`} {...ext}>
            repository
          </a>
          . These terms govern your use of the hosted app. The license governs the code.
        </p>
      ),
    },
    {
      title: "No warranty",
      body: (
        <p>
          Hushbook is provided "as is" and "as available", without warranties of any kind, including
          merchantability, fitness for a particular purpose, non-infringement, accuracy or
          uninterrupted operation.
        </p>
      ),
    },
    {
      title: "Limitation of liability",
      body: (
        <p>
          To the maximum extent the law allows, the operator and contributors are not liable for
          indirect, incidental or consequential damages, or for lost funds, profits, data or
          business, arising from your use of Hushbook, even if advised of the possibility. Some
          places do not allow these limits, so they apply only as far as the law permits.
        </p>
      ),
    },
    {
      title: "Changes and contact",
      body: (
        <p>
          These terms may change; the date above shows the latest version. Continued use after a
          change means you accept it. Questions can be raised as an issue on the{" "}
          <a href={`${REPO_URL}/issues`} {...ext}>
            project's GitHub repository
          </a>
          .
        </p>
      ),
    },
  ];

  return (
    <LegalPage
      eyebrow="Legal"
      title="Terms of Use"
      intro="The rules for using Hushbook, and the risks you take on when you use a privacy protocol with real funds."
      sections={sections}
      other={{ to: "/privacy-policy", label: "Privacy Policy" }}
    />
  );
}
