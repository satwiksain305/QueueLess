import { ArrowDown, ArrowUpRight, Menu, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, Outlet, useLocation } from "react-router";
import { ThemeControl } from "./theme";
import { ActionLink, Button } from "./ui";

const sections = [
  ["Product", "features"],
  ["How it works", "how-it-works"],
  ["Use cases", "use-cases"],
  ["FAQ", "faq"],
] as const;

function Wordmark({ onClick }: { onClick?: () => void }) {
  return (
    <Link to="/" className="wordmark" aria-label="QueueLess home" onClick={onClick}>
      queueless<span>.</span>
    </Link>
  );
}

export function SiteLayout() {
  const [menuOpen, setMenuOpen] = useState(false);
  const header = useRef<HTMLElement>(null);
  const location = useLocation();
  const workspace =
    /^\/app(?:\/|$)/.test(location.pathname) && location.pathname !== "/app/onboarding";

  useEffect(() => {
    if (location.hash) {
      const target = document.getElementById(location.hash.slice(1));
      target?.scrollIntoView();
      if (location.key !== "default") target?.focus({ preventScroll: true });
    } else if (location.key !== "default") {
      window.scrollTo(0, 0);
      document.getElementById("main-content")?.focus({ preventScroll: true });
    }
    document.title = workspace
      ? "Business workspace | queueless."
      : location.pathname === "/demo"
        ? "Queue demo | queueless."
        : "queueless. — Less waiting. More living.";
  }, [location, workspace]);

  if (workspace) return <Outlet />;

  return (
    <>
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>
      <header
        id="top"
        className="site-header"
        tabIndex={-1}
        ref={header}
        onKeyDown={(event) => {
          if (event.key === "Escape" && menuOpen) {
            setMenuOpen(false);
            header.current?.querySelector<HTMLButtonElement>(".menu-toggle")?.focus();
          }
        }}
      >
        <div className="container header-inner">
          <Wordmark onClick={() => setMenuOpen(false)} />
          <nav id="site-nav" className="site-nav" data-open={menuOpen} aria-label="Main navigation">
            {sections.map(([label, id]) => (
              <Link key={id} to={`/#${id}`} onClick={() => setMenuOpen(false)}>
                {label}
              </Link>
            ))}
            <Link className="mobile-demo" to="/demo" onClick={() => setMenuOpen(false)}>
              Try demo <ArrowUpRight size={17} aria-hidden="true" />
            </Link>
          </nav>
          <div className="header-actions">
            <ThemeControl />
            <ActionLink to="/demo" className="header-demo" onClick={() => setMenuOpen(false)}>
              Try demo <ArrowUpRight size={17} aria-hidden="true" />
            </ActionLink>
            <Button
              variant="secondary"
              className="menu-toggle"
              aria-label={menuOpen ? "Close menu" : "Open menu"}
              aria-expanded={menuOpen}
              aria-controls="site-nav"
              onClick={() => setMenuOpen(!menuOpen)}
            >
              {menuOpen ? (
                <X size={21} aria-hidden="true" />
              ) : (
                <Menu size={21} aria-hidden="true" />
              )}
            </Button>
          </div>
        </div>
      </header>
      <Outlet />
      <footer className="site-footer">
        <div className="container footer-inner">
          <div>
            <Wordmark />
            <p>Less waiting. More living.</p>
          </div>
          <nav aria-label="Footer navigation">
            <Link to="/#features">Product</Link>
            <Link to="/#faq">FAQ</Link>
            <Link to="/demo">
              Try the demo <ArrowUpRight size={15} aria-hidden="true" />
            </Link>
            <Link to="/login">Business login</Link>
            <Link to="/register">Create business account</Link>
            <Link to="/privacy">Privacy draft</Link>
            <Link to="/terms">Terms draft</Link>
            <Link to="#top">
              Back to top <ArrowDown className="back-arrow" size={15} aria-hidden="true" />
            </Link>
          </nav>
        </div>
      </footer>
    </>
  );
}
