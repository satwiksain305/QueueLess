import "./portal.css";
import { LiveCast, LiveJoin } from "./LiveQueue";
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  Bell,
  Building2,
  Check,
  ChevronRight,
  Clock3,
  Copy,
  ExternalLink,
  LayoutDashboard,
  LogOut,
  Monitor,
  Plus,
  QrCode,
  Settings,
  ShieldCheck,
  Ticket,
  Users,
  X,
} from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate, useParams } from "react-router";
import { prototypeService } from "./services/prototype";
import type { DemoQueue, DemoTicket, Intake } from "./services/prototype";
import { createBusiness, updateBusiness } from "./api/owner";
import { supabase } from "./auth/client";
import { useSession } from "./auth/SessionContext";
import { Button, Card, Field, Status } from "./ui";

function usePrototype() {
  return useSyncExternalStore(
    prototypeService.subscribe,
    prototypeService.snapshot,
    prototypeService.snapshot,
  );
}
function useNetworkStatus() {
  const [online, setOnline] = useState(() => typeof navigator === "undefined" || navigator.onLine);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);
  return online;
}
function Frame({
  children,
  title,
  back = "/",
}: {
  children: React.ReactNode;
  title: string;
  back?: string;
}) {
  return (
    <main id="main-content" className="portal-page" tabIndex={-1}>
      <div className="portal-wrap">
        <Link className="portal-back" to={back}>
          <ArrowLeft size={16} /> queueless.
        </Link>
        <p className="eyebrow">{title}</p>
        {children}
      </div>
    </main>
  );
}
function Notice({ children, onClose }: { children: string; onClose: () => void }) {
  return (
    <div className="notice" role="alert">
      <span>{children}</span>
      <button aria-label="Dismiss message" onClick={onClose}>
        <X size={16} />
      </button>
    </div>
  );
}

export function AuthPage({ register = false }: { register?: boolean }) {
  const navigate = useNavigate();
  const auth = useSession();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    setMessage("");
    if (!supabase) {
      setError(
        "Business authentication is not configured. Add the public Supabase settings to frontend/.env.",
      );
      return;
    }
    if (!email.includes("@") || password.length < 8) {
      setError("Enter a valid email and a password of at least 8 characters.");
      return;
    }
    setLoading(true);
    try {
      const response = register
        ? await supabase.auth.signUp({
            email,
            password,
            options: { emailRedirectTo: `${window.location.origin}/login` },
          })
        : await supabase.auth.signInWithPassword({ email, password });
      if (response.error) {
        setError(
          "Supabase could not complete sign-in. Check the email/password and project Auth settings.",
        );
      } else if (register && !response.data.session) {
        setMessage("Check your email to confirm the account, then return here to sign in.");
      } else if (response.data.session) {
        const owner = await auth.loadOwner(response.data.session);
        navigate(owner.business ? "/app" : "/app/onboarding");
      }
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Business sign-in is temporarily unavailable.",
      );
    } finally {
      setPassword("");
      setLoading(false);
    }
  }

  return (
    <Frame title="Business account">
      <Card className="auth-card">
        <Building2 className="auth-icon" />
        <h1>{register ? "Set up your space." : "Welcome back."}</h1>
        <p className="portal-muted">
          {register
            ? "Create a business account with Supabase Auth."
            : "Sign in to your QueueLess business workspace."}
        </p>
        <Status tone="warm">Supabase-managed sign-in · QueueLess never stores your password</Status>
        {!auth.configured && (
          <p className="form-error" role="status">
            Authentication setup is missing. See frontend/.env.example.
          </p>
        )}
        <form onSubmit={submit} className="stack-form">
          <Field
            label="Work email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
          <Field
            label="Password"
            type="password"
            autoComplete={register ? "new-password" : "current-password"}
            minLength={8}
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          {message && <p role="status">{message}</p>}
          <Button type="submit" disabled={loading || !auth.configured}>
            {loading ? "Contacting Supabase…" : register ? "Create business account" : "Sign in"}
            <ArrowRight size={17} />
          </Button>
        </form>
        <p className="legal-line">
          {register ? (
            <>
              By continuing, you agree to the <Link to="/terms">Terms</Link> and{" "}
              <Link to="/privacy">Privacy draft</Link>.
            </>
          ) : (
            <>
              Read the <Link to="/privacy">Privacy draft</Link>
            </>
          )}
        </p>
        <p className="auth-switch">
          {register ? "Already have an account?" : "New to QueueLess?"}{" "}
          <Link to={register ? "/login" : "/register"}>
            {register ? "Sign in" : "Create an account"}
          </Link>
        </p>
      </Card>
    </Frame>
  );
}
export function PortalShell() {
  const auth = useSession();
  const location = useLocation();
  const navigate = useNavigate();
  const [menu, setMenu] = useState(false);
  useEffect(() => setMenu(false), [location]);
  const businessName = auth.owner?.business?.name ?? "Business workspace";
  const nav = [
    ["Overview", "/app", LayoutDashboard],
    ["Queues", "/app/queues", Ticket],
    ["Analytics", "/app/analytics", Activity],
    ["Settings", "/app/settings", Settings],
  ] as const;
  return (
    <div className="portal-shell">
      <aside className={`portal-sidebar ${menu ? "portal-sidebar--open" : ""}`}>
        <Link to="/app" className="wordmark">
          queueless<span>.</span>
        </Link>
        <div className="business-switch">
          <span className="business-avatar">{businessName.slice(0, 1)}</span>
          <span>
            <strong>{businessName}</strong>
          </span>
        </div>
        <nav aria-label="Business navigation">
          {nav.map(([label, to, Icon]) => (
            <NavLink key={to} to={to} end={to === "/app"}>
              <Icon size={18} />
              {label}
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <button
            className="sidebar-logout"
            onClick={async () => {
              await auth.signOut();
              navigate("/login");
            }}
          >
            <LogOut size={17} /> Sign out
          </button>
        </div>
      </aside>
      <div className="portal-main">
        <header className="portal-topbar">
          <Button
            variant="secondary"
            className="portal-menu-toggle"
            aria-label={menu ? "Close navigation" : "Open navigation"}
            aria-expanded={menu}
            onClick={() => setMenu(!menu)}
          >
            {menu ? <X size={19} /> : <LayoutDashboard size={19} />}
          </Button>
          <span>{businessName}</span>
          <span className="topbar-user">{businessName.slice(0, 1)}</span>
        </header>
        <div className="portal-content">
          <Outlet />
        </div>
      </div>
      {menu && (
        <button
          className="sidebar-scrim"
          aria-label="Close navigation"
          onClick={() => setMenu(false)}
        />
      )}
    </div>
  );
}
function PageHeading({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow: string;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="page-heading">
      <div>
        <p className="eyebrow">{eyebrow}</p>
        <h1>{title}</h1>
        <p className="portal-muted">{description}</p>
      </div>
      {action}
    </div>
  );
}
export function OnboardingPage() {
  const auth = useSession();
  const nav = useNavigate();
  const [name, setName] = useState(auth.owner?.business?.name ?? "");
  const [timezone, setTimezone] = useState(auth.owner?.business?.timezone ?? "Asia/Kolkata");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <Frame title="A quick hello">
      <Card className="onboarding-card">
        <Status tone="warm">Step 1 of 1</Status>
        <h1>First, what’s your place called?</h1>
        <p className="portal-muted">We’ll save this business profile to your QueueLess account.</p>
        <form
          className="stack-form"
          onSubmit={async (event) => {
            event.preventDefault();
            setBusy(true);
            setError("");
            try {
              if (!auth.session) throw new Error("Your sign-in expired. Please sign in again.");
              await createBusiness(auth.session, { name, timezone });
              await auth.loadOwner(auth.session);
              nav("/app");
            } catch (cause) {
              setError(
                cause instanceof Error ? cause.message : "Business setup could not be saved.",
              );
            } finally {
              setBusy(false);
            }
          }}
        >
          <Field
            label="Business name"
            required
            maxLength={80}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
          <label className="select-label">
            Business time zone
            <select value={timezone} onChange={(event) => setTimezone(event.target.value)}>
              <option value="Asia/Kolkata">India Standard Time · Kolkata</option>
              <option value="Asia/Dubai">Gulf Standard Time · Dubai</option>
              <option value="Europe/London">United Kingdom · London</option>
              <option value="America/New_York">Eastern Time · New York</option>
            </select>
          </label>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <Button type="submit" disabled={!name.trim() || busy}>
            {busy ? "Saving business…" : "Open my workspace"} <ArrowRight size={17} />
          </Button>
        </form>
        <p className="demo-disclosure">
          <ShieldCheck size={16} /> Business profile is saved through the authenticated QueueLess
          API.
        </p>
      </Card>
    </Frame>
  );
}
export function CustomerJoinPage() {
  const { joinCode = "" } = useParams();
  return /^[A-Za-z0-9_-]{16}$/.test(joinCode) ? (
    <LiveJoin key={joinCode} />
  ) : (
    <PrototypeCustomerJoin />
  );
}

function PrototypeCustomerJoin() {
  const { joinCode = "" } = useParams();
  const data = usePrototype();
  const nav = useNavigate();
  const queue = data.queues.find((q) => q.id === joinCode);
  const [error, setError] = useState("");
  const [joining, setJoining] = useState(false);
  return (
    <Frame title="Join the line">
      <Card className="customer-card">
        {queue ? (
          <>
            <div className="customer-brand">
              <Building2 size={20} />
              <span>{data.business}</span>
            </div>
            <h1>{queue.name}</h1>
            <p className="portal-muted">Join from your browser. No app or account needed.</p>
            <div className="customer-facts">
              <div>
                <Clock3 size={19} />
                <span>About {queue.estimateMinutes} min per turn</span>
              </div>
              <div>
                <Activity size={19} />
                <span>
                  {queue.tickets.filter((t) => t.status === "waiting").length} people waiting
                </span>
              </div>
            </div>
            <Status tone={queue.intake === "open" ? "active" : "warm"}>
              {queue.intake === "open" ? "Taking new tickets" : `Queue ${queue.intake}`}
            </Status>
            {error && <Notice onClose={() => setError("")}>{error}</Notice>}
            <Button
              disabled={queue.intake !== "open" || joining}
              onClick={async () => {
                setJoining(true);
                const response = await prototypeService.join(queue.id);
                if (response.error) {
                  setError(response.error);
                  setJoining(false);
                } else
                  nav(
                    `/t/${encodeURIComponent(queue.id)}/${encodeURIComponent(response.data ?? "")}`,
                  );
              }}
            >
              {joining ? "Joining…" : "Get a ticket"} <ArrowRight size={18} />
            </Button>
            <p className="demo-disclosure">A browser-only simulation. No real queue is changed.</p>
          </>
        ) : (
          <>
            <h1>That queue isn’t here.</h1>
            <p className="portal-muted">This demo link may be out of date.</p>
            <Link className="button button--secondary" to="/">
              Back to QueueLess
            </Link>
          </>
        )}
      </Card>
    </Frame>
  );
}

export function CustomerTicketPage() {
  const { queueId = "", ticketId = "" } = useParams();
  const data = usePrototype();
  const nav = useNavigate();
  const queue = data.queues.find((q) => q.id === queueId);
  const ticket = queue?.tickets.find((t) => t.id === ticketId);
  const [error, setError] = useState("");
  const [showCancel, setShowCancel] = useState(false);
  const online = useNetworkStatus();
  const index =
    queue?.tickets.filter((t) => t.status === "waiting").findIndex((t) => t.id === ticketId) ?? -1;
  const ahead =
    Math.max(0, index) +
    Number(Boolean(queue?.tickets.some((t) => t.status === "called" || t.status === "in_service")));
  if (!queue || !ticket)
    return (
      <Frame title="Your ticket">
        <Card className="customer-card">
          <h1>Ticket unavailable.</h1>
          <p className="portal-muted">This simulated ticket may have been reset.</p>
          <Link className="button button--secondary" to="/">
            Return home
          </Link>
        </Card>
      </Frame>
    );
  const terminal = ["cancelled", "completed", "missed"].includes(ticket.status);
  return (
    <Frame title="Your digital ticket">
      <Card className={`live-ticket ${ticket.status === "called" ? "live-ticket--called" : ""}`}>
        <div className="customer-brand">
          <Building2 size={19} />
          {data.business}
          <Status tone="warm">Demo</Status>
        </div>
        <Status
          tone={
            ticket.status === "waiting"
              ? "active"
              : ticket.status === "cancelled" || ticket.status === "missed"
                ? "warm"
                : "neutral"
          }
        >
          {ticket.status.replace("_", " ")}
        </Status>
        <h1>{ticket.token}</h1>
        <div
          className="ticket-position"
          aria-live={ticket.status === "called" ? "assertive" : "polite"}
        >
          {ticket.status === "waiting"
            ? `${ahead} ${ahead === 1 ? "person" : "people"} ahead of you`
            : ticket.status === "called"
              ? "It’s your turn. Please head to the counter."
              : ticket.status === "in_service"
                ? "Your service is in progress."
                : ticket.status === "completed"
                  ? "You’re all set. Thank you!"
                  : ticket.status === "cancelled"
                    ? "Your ticket was cancelled."
                    : "This ticket was marked missed."}
        </div>
        <div className="arrival-live">
          <Clock3 size={21} />
          <div>
            <small>Smart Arrival · estimate</small>
            <strong>
              {terminal
                ? "—"
                : ahead === 0
                  ? "Head over now"
                  : `${Math.max(2, ahead * queue.estimateMinutes - queue.bufferMinutes)}–${ahead * queue.estimateMinutes} min`}
            </strong>
          </div>
        </div>
        <div className="pulse-live">
          <span className="pulse-dot" />
          <span>Queue Pulse</span>
          <strong aria-live="polite">
            {online ? "Sample updates · same browser" : "Disconnected · waiting to reconnect"}
          </strong>
        </div>
        {ticket.flex && <Status tone="warm">FlexTurn {ticket.flex}</Status>}
        {error && <Notice onClose={() => setError("")}>{error}</Notice>}
        {!terminal && (
          <div className="customer-actions">
            <Button
              variant="secondary"
              disabled={!queue.flexEnabled || Boolean(ticket.flex) || ticket.status !== "waiting"}
              onClick={() =>
                prototypeService
                  .ticketAction(queue.id, ticket.id, "flex")
                  .then((r) => r.error && setError(r.error))
              }
            >
              <ArrowLeft size={16} />
              {ticket.flex ? "Request received" : "Ask to move back"}
            </Button>
            {ticket.status === "waiting" && (
              <Button variant="plain" onClick={() => setShowCancel(!showCancel)}>
                {showCancel ? "Keep ticket" : "Cancel ticket"}
              </Button>
            )}
          </div>
        )}
        {showCancel && (
          <div className="cancel-confirm">
            <span>Cancel this ticket?</span>
            <Button
              onClick={async () => {
                const response = await prototypeService.ticketAction(queue.id, ticket.id, "cancel");
                setShowCancel(false);
                if (response.error) setError(response.error);
              }}
            >
              Confirm cancellation
            </Button>
          </div>
        )}
        <p className="demo-disclosure">
          <Bell size={15} /> This page updates when you return to it. Keep it open for the prototype
          turn alert.
        </p>
      </Card>
    </Frame>
  );
}

export function SettingsPage() {
  const auth = useSession();
  const [name, setName] = useState(auth.owner?.business?.name ?? "");
  const [timezone, setTimezone] = useState(auth.owner?.business?.timezone ?? "Asia/Kolkata");
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  return (
    <>
      <PageHeading
        eyebrow="The details"
        title="Your space, your settings."
        description="Keep the details your customers see up to date."
      />
      <Card className="settings-card">
        <div className="settings-section">
          <p className="eyebrow">Business profile</p>
          <Field
            label="Business name"
            value={name}
            maxLength={80}
            onChange={(event) => {
              setName(event.target.value);
              setSaved(false);
            }}
          />
          <label className="select-label">
            Business time zone
            <select
              value={timezone}
              onChange={(event) => {
                setTimezone(event.target.value);
                setSaved(false);
              }}
            >
              <option value="Asia/Kolkata">Asia/Kolkata · India</option>
              <option value="Asia/Dubai">Asia/Dubai · Gulf</option>
              <option value="Europe/London">Europe/London</option>
              <option value="America/New_York">America/New_York</option>
            </select>
          </label>
        </div>
        <div className="settings-section">
          <p className="eyebrow">Customer experience</p>
          <div className="settings-row">
            <span>
              <strong>Theme</strong>
              <small>Use the switch in the header to change light and dark mode.</small>
            </span>
            <Status tone="active">Available</Status>
          </div>
          <div className="settings-row">
            <span>
              <strong>Business account</strong>
              <small>{auth.owner?.owner.email ?? "Signed-in owner"}</small>
            </span>
            <Status tone="active">Supabase Auth</Status>
          </div>
        </div>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <Button
          disabled={!name.trim() || saving || !auth.session}
          onClick={async () => {
            if (!auth.session) return;
            setSaving(true);
            setError("");
            try {
              await updateBusiness(auth.session, { name, timezone });
              await auth.loadOwner(auth.session);
              setSaved(true);
            } catch (cause) {
              setError(
                cause instanceof Error ? cause.message : "Business settings could not be saved.",
              );
            } finally {
              setSaving(false);
            }
          }}
        >
          {saving ? "Saving…" : saved ? "Settings saved" : "Save business settings"}
          <Check size={16} />
        </Button>
      </Card>
    </>
  );
}
export function LegalPage({ kind }: { kind: "privacy" | "terms" }) {
  const privacy = kind === "privacy";
  return (
    <main id="main-content" className="legal-page container" tabIndex={-1}>
      <Link className="portal-back" to="/">
        {" "}
        <ArrowLeft size={16} /> queueless.
      </Link>
      <p className="eyebrow">Draft · Prototype</p>
      <h1>{privacy ? "Privacy, in plain language." : "Terms for the prototype."}</h1>
      <p className="legal-lead">
        {privacy
          ? "This prototype keeps its queue examples in page memory and does not connect your demo actions to a live business queue."
          : "This prototype is for exploring QueueLess flows. It is not a live queue service or a business account."}
      </p>
      <div className="legal-content">
        {(privacy
          ? [
              [
                "What this prototype stores",
                "The public queue demo runs in browser memory. When configured, business email and password are sent directly to Supabase Auth, while business profile data is sent to the authenticated QueueLess API. The theme preference may be saved in local browser storage. Demo queue actions do not write customer ticket records.",
              ],
              [
                "Prototype sign in",
                "Business sign-in uses Supabase Auth when this project is configured. QueueLess does not store passwords, and auth tokens stay in browser memory. This prototype does not yet provide a production privacy policy, recovery support or approved data-retention process.",
              ],
              [
                "Draft status",
                "This page is a product prototype, not an approved privacy notice. Production data collection, retention, contact information, and deletion procedures will be documented before launch.",
              ],
            ]
          : [
              [
                "Prototype use",
                "The business account and onboarding use managed authentication and API records when configured. Queue screens, ticket operations, arrival guidance and business metrics remain sample data in this prototype.",
              ],
              [
                "No live service",
                "Do not use prototype pages as a real appointment, reservation, medical, financial, or customer queue service. Actions do not create a production queue or bind the business to service delivery.",
              ],
              [
                "Draft status",
                "These are draft product terms, not approved terms for a live service. Final terms and operating policies must be approved before launch.",
              ],
            ]
        ).map(([title, body]) => (
          <section key={title}>
            <h2>{title}</h2>
            <p>{body}</p>
          </section>
        ))}
      </div>
      <p className="legal-updated">Draft for prototype review · no effective date</p>
    </main>
  );
}

export function QueueCastPage() {
  const { castCode = "" } = useParams();
  return /^[A-Za-z0-9_-]{16}$/.test(castCode) ? (
    <LiveCast key={castCode} />
  ) : (
    <PrototypeQueueCast />
  );
}

function PrototypeQueueCast() {
  const { castCode = "" } = useParams();
  const data = usePrototype();
  const queue = data.queues.find((q) => q.id === castCode) || data.queues[0];
  const active = queue.tickets.find((t) => t.status === "called" || t.status === "in_service");
  const upcoming = queue.tickets.filter((t) => t.status === "waiting").slice(0, 3);
  const [full, setFull] = useState(false);
  const online = useNetworkStatus();
  return (
    <main className={`cast-screen ${full ? "cast-full" : ""}`}>
      <header>
        <Link className="wordmark" to="/">
          queueless<span>.</span>
        </Link>
        <Status tone={queue.intake === "open" ? "active" : "warm"}>{queue.intake}</Status>
        <Button
          variant="secondary"
          onClick={async () => {
            try {
              if (document.fullscreenElement) await document.exitFullscreen();
              else await document.documentElement.requestFullscreen();
              setFull(!full);
            } catch {
              setFull(!full);
            }
          }}
        >
          <Monitor size={16} />
          {full ? "Exit full screen" : "Full screen"}
        </Button>
      </header>
      <section className="cast-content">
        <div>
          <p className="eyebrow">Now serving</p>
          <h1>{active?.token ?? "—"}</h1>
          <p className="cast-queue-name">
            {queue.name} · {data.business}
          </p>
        </div>
        <Card className="cast-upcoming">
          <p className="eyebrow">Coming up</p>
          {upcoming.length ? (
            upcoming.map((ticket) => <span key={ticket.id}>{ticket.token}</span>)
          ) : (
            <p>Next up: whenever you’re ready.</p>
          )}
        </Card>
      </section>
      <footer>
        <div>
          <QrCode size={22} />
          <span>
            Join this queue
            <br />
            <small>
              {window.location.host}/q/{queue.id}
            </small>
          </span>
        </div>
        <Status tone={online ? "active" : "warm"}>
          <span className="pulse-dot" />
          {online ? "Screen display · demo data" : "Disconnected · demo display paused"}
        </Status>
      </footer>
    </main>
  );
}
