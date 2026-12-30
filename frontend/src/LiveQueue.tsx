import "./portal.css";
import {
  Activity,
  ArrowDownToLine,
  Clock3,
  Maximize,
  Minimize,
  Monitor,
  Store,
  Volume2,
  VolumeX,
} from "lucide-react";
import { lazy, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { SnapshotFeedback } from "./SnapshotFeedback";
import { Button, Card, Dialog, Status } from "./ui";
import { ThemeControl } from "./theme";
import { APIError, request } from "./api/client";
import { useSnapshot } from "./api/useSnapshot";

const PrototypeCustomerJoin = lazy(() =>
  import("./SamplePages").then((m) => ({ default: m.PrototypeCustomerJoin })),
);
const PrototypeQueueCast = lazy(() =>
  import("./SamplePages").then((m) => ({ default: m.PrototypeQueueCast })),
);
const liveCode = /^[A-Za-z0-9_-]{16}$/;

export function CustomerJoinPage() {
  const { joinCode = "" } = useParams();
  return liveCode.test(joinCode) ? <LiveJoin key={joinCode} /> : <PrototypeCustomerJoin />;
}

export function QueueCastPage() {
  const { castCode = "" } = useParams();
  return liveCode.test(castCode) ? <LiveCast key={castCode} /> : <PrototypeQueueCast />;
}

type Intake = { queue_name: string; business_name: string; intake_status: string };
type Ticket = {
  token: string;
  server_time: string;
  status: string;
  queue_name: string;
  join_path: string;
  people_ahead: number | null;
  pulse: string;
  flexturn_enabled: boolean;
  flexturn: { status: string } | null;
  smart_arrival: {
    mode: string;
    window_start: string | null;
    window_end: string | null;
    estimated_wait_seconds: number | null;
  };
};
type Cast = {
  queue_name: string;
  intake_status: string;
  current_token: string | null;
  upcoming_tokens: string[];
  stage: "idle" | "called" | "in_service";
};
const intakeLabels: Record<string, string> = {
  open: "Open for new tickets",
  paused: "New tickets paused",
  closed: "Closed to new tickets",
};
const credentialKey = "queueless.customer";
const labels: Record<string, string> = {
  moving_quickly: "Moving quickly",
  moving_steadily: "Moving steadily",
  delayed: "Taking longer than usual",
  insufficient_data: "Too early to tell",
  called: "It’s your turn",
  waiting: "Waiting",
  in_service: "In service",
  completed: "Service complete",
  cancelled: "Ticket cancelled",
  missed: "Turn missed",
};

function Frame({ children }: { children: React.ReactNode }) {
  return (
    <main id="main-content" className="portal-page">
      <div className="portal-wrap">
        <div className="guest-header">
          <Link className="portal-back" to="/">
            queueless<span>.</span>
          </Link>
          <ThemeControl />
        </div>
        <Card className="customer-card">{children}</Card>
      </div>
    </main>
  );
}

export function LiveJoin() {
  const { joinCode = "" } = useParams();
  const path = "/public/queues/" + encodeURIComponent(joinCode);
  const { data, error, refresh } = useSnapshot<Intake>(path);
  const [failure, setFailure] = useState("");
  const [busy, setBusy] = useState(false);
  const key = useRef("");
  const navigate = useNavigate();
  async function join() {
    setBusy(true);
    setFailure("");
    try {
      let credential = sessionStorage.getItem(credentialKey);
      if (!credential) {
        credential = (
          await request<{ credential: string }>("/public/customer-session", { post: true })
        ).credential;
        sessionStorage.setItem(credentialKey, credential);
      }
      key.current ||= crypto.randomUUID();
      const ticket = await request<{ ticket_id: string }>(path + "/join", {
        credential,
        key: key.current,
        post: true,
      });
      navigate("/ticket/" + ticket.ticket_id);
    } catch (cause) {
      if (cause instanceof APIError && cause.status === 401)
        sessionStorage.removeItem(credentialKey);
      setFailure(cause instanceof Error ? cause.message : "Could not join.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Frame>
      <h1>{data?.queue_name ?? "Join the line"}</h1>
      {data && (
        <div className="customer-brand">
          <Store size={18} aria-hidden="true" /> {data.business_name}
          <Status tone={data.intake_status === "open" ? "active" : "warm"}>
            {intakeLabels[data.intake_status]}
          </Status>
        </div>
      )}
      <SnapshotFeedback
        error={error}
        failure={failure}
        hasData={Boolean(data)}
        refresh={refresh}
        loading="Loading queue…"
      />
      {data && (data.intake_status === "open" || sessionStorage.getItem(credentialKey)) && (
        <Button disabled={busy || Boolean(error)} onClick={() => void join()}>
          {busy
            ? "Connecting…"
            : data.intake_status === "open"
              ? "Join or resume ticket"
              : "Resume existing ticket"}
        </Button>
      )}
      {data && data.intake_status !== "open" && (
        <p role="status">
          {data.intake_status === "paused"
            ? "This queue is paused. You can still follow a ticket you already have."
            : "This queue is closed. Check back when it reopens."}
        </p>
      )}
    </Frame>
  );
}

const arrivalTime = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" });

const ticketInterval = (ticket: Ticket) =>
  ticket.status === "waiting" && (ticket.people_ahead ?? 99) <= 1
    ? 2500
    : ["waiting", "called", "in_service", "missed"].includes(ticket.status)
      ? 4000
      : 0;

export function LiveTicket() {
  const { ticketId = "" } = useParams();
  const path = "/tickets/" + encodeURIComponent(ticketId);
  const credential = sessionStorage.getItem(credentialKey) ?? undefined;
  const { data, error, refresh } = useSnapshot<Ticket>(path, credential, ticketInterval);
  const keys = useRef<Record<string, string>>({});
  const [failure, setFailure] = useState("");
  const [busy, setBusy] = useState(false);
  async function act(action: string) {
    setBusy(true);
    setFailure("");
    try {
      keys.current[action] ||= crypto.randomUUID();
      await request(path + "/" + action, { post: true, credential, key: keys.current[action] });
      refresh();
    } catch (cause) {
      setFailure(cause instanceof Error ? cause.message : "Could not update ticket.");
    } finally {
      setBusy(false);
    }
  }
  const [sound, setSound] = useState(false);
  const audio = useRef<AudioContext | null>(null);
  const wasCalled = useRef(false);
  useEffect(() => {
    if (!data?.status || error) return;
    const called = data.status === "called";
    if (called && !wasCalled.current && sound && audio.current?.state === "running") {
      const context = audio.current;
      const tone = context.createOscillator();
      const gain = context.createGain();
      gain.gain.value = 0.07;
      tone.frequency.value = 660;
      tone.connect(gain).connect(context.destination);
      tone.start();
      tone.stop(context.currentTime + 0.25);
    }
    wasCalled.current = called;
  }, [data?.status, error, sound]);
  useEffect(
    () => () => {
      void audio.current?.close();
      audio.current = null;
    },
    [],
  );
  async function toggleSound() {
    if (sound) {
      setSound(false);
      return;
    }
    try {
      audio.current ??= new AudioContext();
      await audio.current.resume();
      setSound(audio.current.state === "running");
    } catch {
      setFailure("Sound is unavailable in this browser. In-page alerts remain enabled.");
    }
  }
  const [confirm, setConfirm] = useState<"flexturn" | "cancel" | null>(null);
  const smart = data?.smart_arrival;
  const waiting = data?.status === "waiting";
  const called = data?.status === "called";
  const terminal = data?.status === "completed" || data?.status === "cancelled";
  return (
    <Frame>
      <h1>{data?.queue_name ?? "Your ticket"}</h1>
      <SnapshotFeedback
        error={error}
        failure={failure}
        hasData={Boolean(data)}
        refresh={refresh}
        loading="Loading ticket…"
      />
      {data && (
        <>
          <div className="ticket-stub">
            <p className="live-token">Token {data.token}</p>
            <div role="status">
              <Status
                tone={
                  data.status === "completed" || called
                    ? "active"
                    : data.status === "missed" || data.status === "cancelled"
                      ? "warm"
                      : "neutral"
                }
              >
                {labels[data.status]}
              </Status>
            </div>
          </div>
          <div role="alert" className={called && !error ? "live-turn-alert" : undefined}>
            {called && !error && "Please head to the counter."}
          </div>
          {waiting && !error && data.people_ahead !== null && (
            <>
              <div className="ticket-facts">
                <div>
                  <span>People ahead</span>
                  <strong>{data.people_ahead}</strong>
                </div>
                <div>
                  <span>Estimated wait</span>
                  <strong>
                    {smart?.estimated_wait_seconds == null
                      ? "—"
                      : smart.estimated_wait_seconds === 0
                        ? "Next up"
                        : Math.ceil(smart.estimated_wait_seconds / 60) + " min"}
                  </strong>
                </div>
              </div>
              <div className="arrival-live">
                <Clock3 size={22} aria-hidden="true" />
                <div>
                  <small>Smart Arrival</small>
                  <strong>
                    {smart?.mode === "head_over_now"
                      ? "Head over now"
                      : smart?.window_start && smart.window_end
                        ? arrivalTime.format(new Date(smart.window_start)) +
                          " – " +
                          arrivalTime.format(new Date(smart.window_end))
                        : "Arrival estimate unavailable"}
                  </strong>
                  {data.server_time && (
                    <small>Updated {arrivalTime.format(new Date(data.server_time))}</small>
                  )}
                </div>
              </div>
              <div className="pulse-live">
                <Activity size={18} aria-hidden="true" />
                <span>Queue Pulse</span>
                <strong>{labels[data.pulse]}</strong>
              </div>
            </>
          )}
          {data.status === "missed" && (
            <p>Ask the business to recall your ticket. Keep this page open for updates.</p>
          )}
          {data.status === "completed" && <p>Thanks for visiting. Your ticket is complete.</p>}
          {data.status === "cancelled" && <p>Your place in the queue has been released.</p>}
          {data.flexturn && (
            <p role="status" className="flex-result">
              FlexTurn · {data.flexturn.status}
            </p>
          )}
          {waiting && data.flexturn_enabled && !data.flexturn && (
            <Button disabled={busy || Boolean(error)} onClick={() => setConfirm("flexturn")}>
              <ArrowDownToLine size={17} aria-hidden="true" /> Request a later turn
            </Button>
          )}
          {(waiting || called) && (
            <Button
              variant="plain"
              disabled={busy || Boolean(error)}
              onClick={() => setConfirm("cancel")}
            >
              Cancel ticket
            </Button>
          )}
          {!terminal && (
            <div className="ticket-notifications">
              <p>Keep this page open for turn alerts. Updates arrive every few seconds.</p>
              {(waiting || data.status === "missed") && (
                <Button variant="secondary" aria-pressed={sound} onClick={() => void toggleSound()}>
                  {sound ? (
                    <Volume2 size={16} aria-hidden="true" />
                  ) : (
                    <VolumeX size={16} aria-hidden="true" />
                  )}
                  {sound ? "Disable turn sound" : "Enable turn sound"}
                </Button>
              )}
            </div>
          )}
          {data.join_path && (terminal || data.status === "missed") && (
            <Link className="button button--secondary" to={data.join_path}>
              Back to the queue
            </Link>
          )}
          <Dialog
            open={confirm !== null}
            onClose={() => setConfirm(null)}
            title={confirm === "flexturn" ? "Request a later turn?" : "Cancel this ticket?"}
          >
            <p>
              {confirm === "flexturn"
                ? "If approved, you’ll move behind everyone waiting and keep your token. If you’re alone, you may still be next. You can ask once and may be called before approval."
                : "You’ll lose your place in the queue. To return, you’ll need a new ticket."}
            </p>
            <div className="dialog-actions">
              <Button variant="secondary" onClick={() => setConfirm(null)}>
                Keep my place
              </Button>
              <Button
                disabled={
                  busy ||
                  Boolean(error) ||
                  !confirm ||
                  (confirm === "flexturn"
                    ? !waiting || Boolean(data.flexturn)
                    : !waiting && !called)
                }
                onClick={() => {
                  if (confirm) void act(confirm);
                  setConfirm(null);
                }}
              >
                {confirm === "flexturn" ? "Send request" : "Confirm cancellation"}
              </Button>
            </div>
          </Dialog>
        </>
      )}
    </Frame>
  );
}

export function LiveCast() {
  const { castCode = "" } = useParams();
  const [displayError, setDisplayError] = useState("");
  const [full, setFull] = useState(Boolean(document.fullscreenElement));
  useEffect(() => {
    const update = () => setFull(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", update);
    return () => document.removeEventListener("fullscreenchange", update);
  }, []);
  const { data, error, refresh } = useSnapshot<Cast>(
    "/public/cast/" + encodeURIComponent(castCode),
    undefined,
    3000,
  );
  return (
    <main id="main-content" className="cast-screen live-cast">
      <header>
        <div>
          <p className="cast-name">
            <Monitor size={18} aria-hidden="true" /> QueueCast
          </p>
          <h1>{data?.queue_name ?? "QueueCast"}</h1>
        </div>
        {document.fullscreenEnabled && (
          <Button
            variant="secondary"
            onClick={() => {
              const action = document.fullscreenElement
                ? document.exitFullscreen()
                : document.documentElement.requestFullscreen();
              void action
                .then(() => setDisplayError(""))
                .catch(() => setDisplayError("Full screen is unavailable."));
            }}
          >
            {full ? (
              <Minimize size={17} aria-hidden="true" />
            ) : (
              <Maximize size={17} aria-hidden="true" />
            )}
            {full ? "Exit full screen" : "Full screen"}
          </Button>
        )}
      </header>
      {displayError && <p role="status">{displayError}</p>}
      <SnapshotFeedback
        error={error}
        hasData={Boolean(data)}
        refresh={refresh}
        loading="Loading display…"
      />
      {data && (
        <div className="cast-content">
          <section>
            <Status tone={data.intake_status === "open" ? "active" : "warm"}>
              {intakeLabels[data.intake_status]}
            </Status>
            <h2 aria-live="polite" aria-atomic="true">
              {data.current_token ? (
                <>
                  Now serving <span>{data.current_token}</span>
                </>
              ) : (
                "Waiting for the next call"
              )}
            </h2>
            {data.current_token && (
              <p className="cast-stage">
                {data.stage === "called" ? "Please come to the counter" : "In service"}
              </p>
            )}
          </section>
          <Card className="cast-upcoming">
            <h2>Upcoming</h2>
            <div className="upcoming-tokens">
              {data.upcoming_tokens.length ? (
                data.upcoming_tokens.map((token) => <span key={token}>{token}</span>)
              ) : (
                <p>No tickets waiting</p>
              )}
            </div>
          </Card>
        </div>
      )}
    </main>
  );
}
