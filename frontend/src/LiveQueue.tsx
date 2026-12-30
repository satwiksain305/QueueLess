import "./portal.css";
import { lazy, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { SnapshotFeedback } from "./SnapshotFeedback";
import { Button, Card } from "./ui";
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
        <Link className="portal-back" to="/">
          queueless.
        </Link>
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
        <p>
          {data.business_name} · {intakeLabels[data.intake_status]}
        </p>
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
  const smart = data?.smart_arrival;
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
          <p className="live-token">Token {data.token}</p>
          <p
            className={data.status === "called" && !error ? "live-turn-alert" : undefined}
            role="status"
            aria-live="polite"
          >
            {labels[data.status]}
          </p>
          {["waiting", "called", "in_service", "missed"].includes(data.status) && (
            <p>
              Keep this ticket page open for turn alerts. The page checks for updates every few
              seconds.
            </p>
          )}
          {["waiting", "missed"].includes(data.status) && (
            <Button variant="secondary" aria-pressed={sound} onClick={() => void toggleSound()}>
              {sound ? "Disable turn sound" : "Enable turn sound"}
            </Button>
          )}
          {data.join_path && ["completed", "cancelled", "missed"].includes(data.status) && (
            <Link to={data.join_path}>Back to the queue</Link>
          )}
          {!error && data.people_ahead !== null && (
            <>
              <p>
                {data.people_ahead} ahead · {labels[data.pulse]}
              </p>
              {smart?.estimated_wait_seconds != null && (
                <p>Estimated wait {Math.ceil(smart.estimated_wait_seconds / 60)} min</p>
              )}
              {smart?.mode === "head_over_now" && <p>Smart Arrival · Head over now</p>}
              {smart?.window_start && smart.window_end && (
                <p>
                  Smart Arrival · {arrivalTime.format(new Date(smart.window_start))} –{" "}
                  {arrivalTime.format(new Date(smart.window_end))}
                </p>
              )}
              {smart?.mode === "unavailable" && <p>Arrival estimate unavailable</p>}
            </>
          )}
          {data.flexturn && <p>FlexTurn · {data.flexturn.status}</p>}
          {data.status === "waiting" && data.flexturn_enabled && !data.flexturn && (
            <Button disabled={busy || Boolean(error)} onClick={() => void act("flexturn")}>
              Request a later turn
            </Button>
          )}
          {["waiting", "called"].includes(data.status) && (
            <Button
              variant="secondary"
              disabled={busy || Boolean(error)}
              onClick={() => void act("cancel")}
            >
              Cancel ticket
            </Button>
          )}
        </>
      )}
    </Frame>
  );
}

export function LiveCast() {
  const { castCode = "" } = useParams();
  const [displayError, setDisplayError] = useState("");
  const { data, error, refresh } = useSnapshot<Cast>(
    "/public/cast/" + encodeURIComponent(castCode),
    undefined,
    3000,
  );
  return (
    <main id="main-content" className="cast-screen live-cast">
      <header>
        <h1>{data?.queue_name ?? "QueueCast"}</h1>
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
            Toggle full screen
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
            <p>{intakeLabels[data.intake_status]}</p>
            <h2 aria-live="polite">
              Now serving · <span>{data.current_token ?? "—"}</span>
            </h2>
            <p>
              {data.stage === "called"
                ? "Please come to the counter"
                : data.stage === "in_service"
                  ? "In service"
                  : "Waiting for the next call"}
            </p>
          </section>
          <Card className="cast-upcoming">
            <h2>Upcoming</h2>
            {data.upcoming_tokens.length ? (
              data.upcoming_tokens.map((token) => <span key={token}>{token}</span>)
            ) : (
              <p>No tickets waiting</p>
            )}
          </Card>
        </div>
      )}
    </main>
  );
}
