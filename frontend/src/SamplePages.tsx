import {
  Activity,
  ArrowLeft,
  ArrowRight,
  Bell,
  Building2,
  Clock3,
  Monitor,
  QrCode,
  X,
} from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { prototypeService } from "./services/prototype";
import { Button, Card, Status } from "./ui";
import { PortalFrame as Frame } from "./PortalFrame";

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

export function PrototypeCustomerJoin() {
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

export function PrototypeQueueCast() {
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
