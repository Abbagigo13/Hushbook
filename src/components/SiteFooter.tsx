import { Link } from "react-router-dom";

import { COPYRIGHT_HOLDER, COPYRIGHT_YEAR, REPO_URL } from "../lib/constants";
import { Brand } from "./ui";
import { IconGithub } from "./icons";

type SiteFooterProps = {
  /** Compact single-row footer for the app shell and checkout. */
  compact?: boolean;
};

const EXTERNAL = { target: "_blank", rel: "noopener noreferrer" } as const;

export function SiteFooter({ compact = false }: SiteFooterProps) {
  const legal = (
    <nav className="footer-legal" aria-label="Legal">
      <Link to="/privacy-policy">Privacy Policy</Link>
      <Link to="/terms">Terms</Link>
      <a href={`${REPO_URL}/blob/main/LICENSE`} {...EXTERNAL}>
        MIT License
      </a>
      <a href={REPO_URL} className="footer-github" {...EXTERNAL}>
        <IconGithub width={15} height={15} /> GitHub
      </a>
    </nav>
  );

  const copyright = (
    <p className="footer-copyright">
      &copy; {COPYRIGHT_YEAR} {COPYRIGHT_HOLDER}. Released under the MIT License.
    </p>
  );

  if (compact) {
    return (
      <footer className="site-footer site-footer-compact">
        <div className="site-footer-inner">
          {copyright}
          {legal}
        </div>
      </footer>
    );
  }

  return (
    <footer className="site-footer">
      <div className="site-footer-inner site-footer-grid">
        <div className="footer-about">
          <Brand />
          <p>
            Private invoicing, contractor payouts and audit-ready receipts on BNB Chain. Built for
            the BNB Privacy Hackathon, Privacy Pools v2 track. No custom contracts deployed.
          </p>
          <a href={REPO_URL} className="footer-repo" {...EXTERNAL}>
            <IconGithub width={16} height={16} /> Abbagigo13/Hushbook
          </a>
        </div>
        <div className="footer-col">
          <h4>Product</h4>
          <Link to="/app">Open Hushbook</Link>
          <Link to="/app/audit">Verify a receipt</Link>
          <Link to="/docs/overview">Documentation</Link>
          <Link to="/app/privacy">Privacy model</Link>
        </div>
        <div className="footer-col">
          <h4>Legal</h4>
          <Link to="/privacy-policy">Privacy Policy</Link>
          <Link to="/terms">Terms of Use</Link>
          <a href={`${REPO_URL}/blob/main/LICENSE`} {...EXTERNAL}>
            MIT License
          </a>
        </div>
        <div className="footer-col">
          <h4>Resources</h4>
          <a href="https://docs.privacypools.com" {...EXTERNAL}>
            Privacy Pools docs
          </a>
          <a href="https://github.com/0xbow-io/privacy-pools-v2-monorepo" {...EXTERNAL}>
            SDK repository
          </a>
          <a href={`${REPO_URL}/issues`} {...EXTERNAL}>
            Report an issue
          </a>
        </div>
      </div>
      <div className="site-footer-bottom">
        <div className="site-footer-inner">{copyright}</div>
      </div>
    </footer>
  );
}
