import { useEffect } from "react";
import {
  HashRouter,
  Link,
  Navigate,
  Route,
  Routes,
  useLocation,
} from "react-router-dom";

import { AppLayout } from "./components/AppLayout";
import { SessionProvider } from "./context/SessionContext";
import { Audit } from "./pages/Audit";
import { Checkout } from "./pages/Checkout";
import { DocsOverview } from "./pages/DocsOverview";
import { Invoices } from "./pages/Invoices";
import { Landing } from "./pages/Landing";
import { PrivacyPolicy, Terms } from "./pages/Legal";
import { Overview } from "./pages/Overview";
import { Payouts } from "./pages/Payouts";
import { Privacy } from "./pages/Privacy";
import { Treasury } from "./pages/Treasury";

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
  }, [pathname]);
  return null;
}

function NotFound() {
  return (
    <div className="not-found">
      <div className="eyebrow">404</div>
      <h1>This page is not in the books.</h1>
      <p>The link may be old or mistyped.</p>
      <Link to="/" className="btn btn-primary">
        Back to Hushbook
      </Link>
    </div>
  );
}

export default function App() {
  return (
    <SessionProvider>
      <HashRouter>
        <ScrollToTop />
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/docs/overview" element={<DocsOverview />} />
          <Route path="/docs" element={<Navigate to="/docs/overview" replace />} />
          <Route path="/overview" element={<Navigate to="/docs/overview" replace />} />
          <Route path="/app" element={<AppLayout />}>
            <Route index element={<Overview />} />
            <Route path="invoices" element={<Invoices />} />
            <Route path="payouts" element={<Payouts />} />
            <Route path="treasury" element={<Treasury />} />
            <Route path="audit" element={<Audit />} />
            <Route path="privacy" element={<Privacy />} />
          </Route>
          <Route path="/privacy-policy" element={<PrivacyPolicy />} />
          <Route path="/terms" element={<Terms />} />
          <Route path="/pay/:encoded" element={<Checkout />} />
          <Route path="/audit" element={<Navigate to="/app/audit" replace />} />
          <Route path="/privacy" element={<Navigate to="/app/privacy" replace />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </HashRouter>
    </SessionProvider>
  );
}
