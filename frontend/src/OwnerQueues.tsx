import "./portal.css";
import { useEffect, useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { APIError, request } from "./api/client";
import type {
  Analytics,
  QueueSettings,
  QueueSnapshot,
  QueueSummary,
  ServiceTicket,
} from "./api/owner";
import { useSnapshot } from "./api/useSnapshot";
import { useSession } from "./auth/SessionContext";
import { ActionLink, Button, Card } from "./ui";

function useCredential() {
  return useSession().session?.access_token;
}

function Feedback({ error, hasData }: { error: string; hasData: boolean }) {
  if (error)
    return (
      <p role="alert">
        {hasData ? "Updates may be stale. " : ""}
        {error}
      </p>
    );
  return hasData ? null : <p role="status">Loading…</p>;
}

function Heading({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <header className="portal-page-heading">
      <h1>{title}</h1>
      {children}
    </header>
  );
}

function useCommand() {
  const credential = useCredential();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const active = useRef<AbortController | null>(null);
  const retry = useRef<{ fingerprint: string; key: string } | undefined>(undefined);
  useEffect(() => {
    setBusy(false);
    return () => {
      active.current?.abort();
      active.current = null;
    };
  }, [credential]);
  async function run<T>(path: string, body?: unknown, method: "POST" | "PATCH" = "POST") {
    if (active.current || !credential) return;
    const controller = new AbortController();
    active.current = controller;
    setBusy(true);
    setError("");
    const fingerprint = JSON.stringify([path, method, body]);
    if (retry.current?.fingerprint !== fingerprint) {
      retry.current = { fingerprint, key: crypto.randomUUID() };
    }
    try {
      const result = await request<T>(path, {
        method,
        body,
        credential,
        key: retry.current.key,
        signal: controller.signal,
      });
      retry.current = undefined;
      return result;
    } catch (cause) {
      if (!controller.signal.aborted) {
        if (cause instanceof APIError && cause.status >= 400 && cause.status < 500)
          retry.current = undefined;
        setError(cause instanceof Error ? cause.message : "Could not save the change.");
      }
    } finally {
      if (active.current === controller) {
        active.current = null;
        setBusy(false);
      }
    }
  }
  return { busy, error, run };
}

export function QueueListPage({ overview = false }: { overview?: boolean }) {
  const credential = useCredential();
  const { data, error, refresh } = useSnapshot<QueueSummary[]>("/queues", credential, 30000);
  return (
    <>
      <Heading title={overview ? "Business overview" : "Queues"} />
      <div className="portal-actions">
        <ActionLink to="/app/queues/new">Create queue</ActionLink>{" "}
        <Button variant="secondary" onClick={refresh}>
          Refresh
        </Button>
      </div>
      <Feedback error={error} hasData={Boolean(data)} />
      {data?.length === 0 && (
        <Card className="settings-card">
          <h2>No queues yet</h2>
          <p>Create a queue to start receiving customers.</p>
        </Card>
      )}
      <div className="queue-grid">
        {data?.map((queue) => (
          <Card className="settings-card" key={queue.queue_id}>
            <h2>
              <Link to={"/app/queues/" + queue.queue_id}>{queue.name}</Link>
            </h2>
            <p>
              Intake {queue.intake_status} · {queue.default_service_minutes} min per turn
            </p>
            <ActionLink variant="secondary" to={"/app/queues/" + queue.queue_id}>
              Manage queue
            </ActionLink>
          </Card>
        ))}
      </div>
    </>
  );
}

const defaults: QueueSettings = {
  name: "",
  default_service_minutes: 5,
  arrival_buffer_minutes: 5,
  flexturn_enabled: false,
};

function QueueForm({
  initial,
  path,
  action,
  onSaved,
}: {
  initial: QueueSettings;
  path: string;
  action: "POST" | "PATCH";
  onSaved: (result: { queue_id: string }) => void;
}) {
  const [settings, setSettings] = useState(initial);
  const command = useCommand();
  async function submit(event: FormEvent) {
    event.preventDefault();
    const result = await command.run<{ queue_id: string }>(
      path,
      { ...settings, name: settings.name.trim() },
      action,
    );
    if (result) onSaved(result);
  }
  return (
    <Card className="settings-card">
      <form className="stack-form" onSubmit={(event) => void submit(event)}>
        <label>
          Queue name
          <input
            required
            maxLength={80}
            value={settings.name}
            onChange={(event) => setSettings({ ...settings, name: event.target.value })}
          />
        </label>
        <label>
          Typical service time (minutes)
          <input
            type="number"
            required
            min={1}
            max={120}
            value={settings.default_service_minutes}
            onChange={(event) =>
              setSettings({ ...settings, default_service_minutes: Number(event.target.value) })
            }
          />
        </label>
        <label>
          Early arrival buffer (minutes)
          <input
            type="number"
            required
            min={0}
            max={60}
            value={settings.arrival_buffer_minutes}
            onChange={(event) =>
              setSettings({ ...settings, arrival_buffer_minutes: Number(event.target.value) })
            }
          />
        </label>
        <label>
          <input
            type="checkbox"
            checked={settings.flexturn_enabled}
            onChange={(event) =>
              setSettings({ ...settings, flexturn_enabled: event.target.checked })
            }
          />{" "}
          Allow FlexTurn requests
        </label>
        {command.error && <p role="alert">{command.error}</p>}
        <Button type="submit" disabled={command.busy || !settings.name.trim()}>
          {action === "POST" ? "Create queue" : "Save queue settings"}
        </Button>
      </form>
    </Card>
  );
}

export function QueueCreatePage() {
  const navigate = useNavigate();
  return (
    <>
      <Heading title="Create queue" />
      <QueueForm
        initial={defaults}
        path="/queues"
        action="POST"
        onSaved={({ queue_id }) => navigate("/app/queues/" + queue_id)}
      />
    </>
  );
}

export function QueueConfigPage() {
  const { queueId = "" } = useParams();
  const credential = useCredential();
  const navigate = useNavigate();
  const path = "/queues/" + encodeURIComponent(queueId);
  const { data, error, refresh } = useSnapshot<QueueSnapshot>(path, credential, 0);
  return (
    <>
      <Heading title="Queue settings" />
      <Feedback error={error} hasData={Boolean(data)} />
      {error && <Button onClick={refresh}>Retry</Button>}
      {data && (
        <QueueForm
          key={queueId}
          initial={data.settings}
          path={path}
          action="PATCH"
          onSaved={() => navigate("/app" + path)}
        />
      )}
    </>
  );
}

function QueueShare({ links }: { links: QueueSnapshot["links"] }) {
  const url = new URL(links.join_path, window.location.origin).href;
  const [qr, setQr] = useState("");
  const [status, setStatus] = useState("");
  useEffect(() => {
    let current = true;
    void import("qrcode")
      .then((module) => module.toDataURL(url, { width: 232, margin: 4 }))
      .then((image) => {
        if (current) setQr(image);
      })
      .catch(() => {
        if (current) setStatus("QR unavailable. Use the join link.");
      });
    return () => {
      current = false;
    };
  }, [url]);
  return (
    <Card className="settings-card">
      <h2>Share this queue</h2>
      {qr && <img src={qr} alt="QR code for the public queue join link" width={232} height={232} />}
      <p>
        <a href={url} target="_blank" rel="noreferrer">
          Open customer join page
        </a>
      </p>
      <Button
        variant="secondary"
        onClick={() =>
          void navigator.clipboard
            .writeText(url)
            .then(() => setStatus("Join link copied."))
            .catch(() => setStatus("Copy the address from the customer join page."))
        }
      >
        Copy join link
      </Button>
      <p role="status">{status}</p>
      {["localhost", "127.0.0.1"].includes(location.hostname) && (
        <p>A phone needs a deployed address or a reachable network address to open this link.</p>
      )}
      <a href={links.cast_path} target="_blank" rel="noreferrer">
        Open QueueCast
      </a>
    </Card>
  );
}

export function QueueManagePage() {
  const { queueId = "" } = useParams();
  const credential = useCredential();
  const path = "/queues/" + encodeURIComponent(queueId);
  const [offset, setOffset] = useState(0);
  const { data, error, refresh } = useSnapshot<QueueSnapshot>(
    path + "?offset=" + offset,
    credential,
    4000,
  );
  const command = useCommand();
  const disabled = command.busy || Boolean(error);
  async function act(suffix: string, body?: unknown) {
    if (await command.run(path + suffix, body)) refresh();
    else if (!command.busy) refresh();
  }
  const transition = (ticket: ServiceTicket, action: string) =>
    void act("/tickets/" + ticket.ticket_id + "/transition", { action });
  const active = data?.active_ticket;
  return (
    <>
      <Heading title={data?.name ?? "Manage queue"} />
      <Feedback error={error} hasData={Boolean(data)} />
      {command.error && <p role="alert">{command.error}</p>}
      <Button variant="secondary" onClick={refresh}>
        Refresh
      </Button>
      {data && (
        <>
          <p>
            Intake {data.intake_status} · {data.waiting_count} waiting
          </p>
          <div className="portal-actions">
            <Button
              disabled={disabled}
              onClick={() =>
                void act("/intake", {
                  action:
                    data.intake_status === "closed"
                      ? "open"
                      : data.intake_status === "paused"
                        ? "resume"
                        : "pause",
                })
              }
            >
              {data.intake_status === "closed"
                ? "Open queue"
                : data.intake_status === "paused"
                  ? "Resume queue"
                  : "Pause queue"}
            </Button>{" "}
            {data.intake_status !== "closed" && (
              <Button
                variant="secondary"
                disabled={disabled || Boolean(active) || data.waiting_count > 0}
                onClick={() => void act("/intake", { action: "close" })}
              >
                Close queue
              </Button>
            )}{" "}
            <ActionLink variant="secondary" to={"/app" + path + "/settings"}>
              Queue settings
            </ActionLink>
          </div>
          <Card className="settings-card">
            <h2>Service counter</h2>
            {active ? (
              <>
                <p>
                  Token {active.token} · {active.status === "called" ? "Called" : "In service"}
                </p>
                <Button
                  disabled={disabled}
                  onClick={() =>
                    transition(active, active.status === "called" ? "start_service" : "complete")
                  }
                >
                  {active.status === "called" ? "Start service" : "Complete service"}
                </Button>{" "}
                {active.status === "called" && (
                  <Button
                    variant="secondary"
                    disabled={disabled}
                    onClick={() => transition(active, "mark_missed")}
                  >
                    Mark missed
                  </Button>
                )}
              </>
            ) : (
              <Button
                disabled={disabled || data.waiting_count === 0}
                onClick={() => void act("/call-next")}
              >
                Call next
              </Button>
            )}
          </Card>
          <Card className="settings-card">
            <h2>Waiting tickets</h2>
            {!data.waiting_count && <p>No customers waiting.</p>}
            <ul>
              {data.waiting_tickets.items.map((ticket) => (
                <li key={ticket.ticket_id}>
                  <strong>Token {ticket.token}</strong>{" "}
                  {ticket.flexturn?.status === "pending" && (
                    <>
                      <span>FlexTurn requested</span>{" "}
                      {(["approve", "decline"] as const).map((decision) => (
                        <Button
                          key={decision}
                          variant="secondary"
                          disabled={disabled}
                          onClick={() =>
                            void act("/flexturn/" + ticket.flexturn?.request_id + "/decision", {
                              decision,
                            })
                          }
                        >
                          {decision === "approve" ? "Approve FlexTurn" : "Decline FlexTurn"}
                        </Button>
                      ))}
                    </>
                  )}
                  <Button
                    variant="plain"
                    disabled={disabled}
                    onClick={() => transition(ticket, "cancel")}
                  >
                    Cancel {ticket.token}
                  </Button>
                </li>
              ))}
            </ul>
            {offset > 0 && (
              <Button variant="secondary" onClick={() => setOffset(Math.max(0, offset - 50))}>
                Previous
              </Button>
            )}
            {data.waiting_tickets.next_cursor !== null && (
              <Button
                variant="secondary"
                onClick={() => setOffset(data.waiting_tickets.next_cursor ?? 0)}
              >
                Next
              </Button>
            )}
          </Card>
          {data.missed_tickets?.length > 0 && (
            <Card className="settings-card">
              <h2>Recently missed</h2>
              <ul>
                {data.missed_tickets.map((ticket) => (
                  <li key={ticket.ticket_id}>
                    Token {ticket.token}{" "}
                    <Button
                      variant="secondary"
                      disabled={disabled || data.intake_status === "closed"}
                      onClick={() => transition(ticket, "recall")}
                    >
                      Recall {ticket.token}
                    </Button>
                  </li>
                ))}
              </ul>
            </Card>
          )}
          <QueueShare links={data.links} />
        </>
      )}
    </>
  );
}

function dateInZone(date: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  return ["year", "month", "day"]
    .map((type) => parts.find((part) => part.type === type)?.value)
    .join("-");
}

export function AnalyticsPage() {
  const { owner } = useSession();
  const tz = owner?.business?.timezone ?? "Asia/Kolkata";
  const [filters, setFilters] = useState(() => ({
    from: dateInZone(new Date(Date.now() - 6 * 86400000), tz),
    to: dateInZone(new Date(), tz),
  }));
  const [applied, setApplied] = useState(filters);
  const credential = useCredential();
  const { data, error, refresh } = useSnapshot<Analytics>(
    "/analytics?" + new URLSearchParams(applied),
    credential,
    0,
  );
  const duration = (value: number | string | null) =>
    value == null ? "—" : (Number(value) / 60).toFixed(1) + " min";
  return (
    <>
      <Heading title="Analytics">
        <p>Results use ticket join dates in {tz}.</p>
      </Heading>
      <Card className="settings-card">
        <form
          className="stack-form"
          onSubmit={(event) => {
            event.preventDefault();
            if (filters.from === applied.from && filters.to === applied.to) refresh();
            else setApplied({ ...filters });
          }}
        >
          <label>
            From
            <input
              type="date"
              required
              value={filters.from}
              max={filters.to}
              onChange={(event) => setFilters({ ...filters, from: event.target.value })}
            />
          </label>
          <label>
            To
            <input
              type="date"
              required
              value={filters.to}
              min={filters.from}
              onChange={(event) => setFilters({ ...filters, to: event.target.value })}
            />
          </label>
          <Button type="submit">Apply dates</Button>
        </form>
      </Card>
      <Feedback error={error} hasData={Boolean(data)} />
      {data && (
        <Card className="settings-card">
          <dl>
            <dt>Tickets issued</dt>
            <dd>{data.issued_count}</dd>
            <dt>Customers served</dt>
            <dd>{data.customers_served}</dd>
            <dt>Average wait to first call</dt>
            <dd>{duration(data.average_wait_to_call_seconds)}</dd>
            <dt>Average service time</dt>
            <dd>{duration(data.average_service_seconds)}</dd>
            <dt>Completion rate</dt>
            <dd>
              {data.completion_rate == null ? "—" : Math.round(data.completion_rate * 100) + "%"}
            </dd>
          </dl>
        </Card>
      )}
    </>
  );
}
