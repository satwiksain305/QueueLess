import "./portal.css";
import {
  ArrowRight,
  ChartNoAxesCombined,
  Copy,
  ExternalLink,
  Monitor,
  Pause,
  Plus,
  RefreshCw,
  Settings2,
  Store,
  Users,
} from "lucide-react";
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
import { SnapshotFeedback as Feedback } from "./SnapshotFeedback";
import { ActionLink, Button, Card, Dialog, Status } from "./ui";

function useCredential() {
  return useSession().session?.access_token;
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
  const open = data?.filter((queue) => queue.intake_status === "open").length;
  return (
    <>
      <Heading title={overview ? "Business overview" : "Queues"} />
      <div className="portal-actions">
        <ActionLink to="/app/queues/new">
          <Plus size={17} aria-hidden="true" /> Create queue
        </ActionLink>{" "}
        <Button variant="secondary" onClick={refresh}>
          Refresh
        </Button>
      </div>
      <Feedback error={error} hasData={Boolean(data)} />
      {overview && data && data.length > 0 && (
        <div className="overview-grid">
          <Card className="overview-stat">
            <Store size={20} aria-hidden="true" />
            <span>Open queues</span>
            <strong>
              {open} <small>of {data.length}</small>
            </strong>
          </Card>
          <Card className="overview-stat">
            <Pause size={20} aria-hidden="true" />
            <span>Paused queues</span>
            <strong>{data.filter((q) => q.intake_status === "paused").length}</strong>
          </Card>
          <Card className="overview-stat">
            <ChartNoAxesCombined size={20} aria-hidden="true" />
            <span>Service activity</span>
            <Link to="/app/analytics">
              View analytics <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </Card>
        </div>
      )}
      {data?.length === 0 && (
        <Card className="empty-card">
          <h2>Start your first queue</h2>
          <p>Choose a service time, then share a QR code so customers can join.</p>
        </Card>
      )}
      <div className="queue-grid">
        {data?.map((queue) => (
          <Card className="queue-summary" key={queue.queue_id}>
            <Status
              tone={
                queue.intake_status === "open"
                  ? "active"
                  : queue.intake_status === "paused"
                    ? "warm"
                    : "neutral"
              }
            >
              {queue.intake_status}
            </Status>
            <h2>
              <Link to={"/app/queues/" + queue.queue_id}>{queue.name}</Link>
            </h2>
            <p>
              {queue.default_service_minutes} min per turn · FlexTurn{" "}
              {queue.flexturn_enabled ? "on" : "off"}
            </p>
            <ActionLink variant="secondary" to={"/app/queues/" + queue.queue_id}>
              Manage queue <ArrowRight size={16} aria-hidden="true" />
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
      <Feedback error={error} hasData={Boolean(data)} refresh={refresh} />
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
    <Card className="share-panel">
      <h2>Share this queue</h2>
      <p>Customers can scan to join without an account.</p>
      <div className="share-code">
        {qr && (
          <img src={qr} alt="QR code for the public queue join link" width={232} height={232} />
        )}
      </div>
      <Button
        variant="secondary"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(url);
            setStatus("Join link copied.");
          } catch {
            setStatus("Open the customer page to copy its address.");
          }
        }}
      >
        <Copy size={17} aria-hidden="true" /> Copy join link
      </Button>
      <p role="status">{status}</p>
      <a href={url} target="_blank" rel="noreferrer">
        Open customer join page <ExternalLink size={15} aria-hidden="true" />
      </a>
      {["localhost", "127.0.0.1"].includes(location.hostname) && (
        <p>Use the HTTPS staging address to scan from a phone.</p>
      )}
      <a className="cast-link" href={links.cast_path} target="_blank" rel="noreferrer">
        <Monitor size={18} aria-hidden="true" /> Open QueueCast{" "}
        <ExternalLink size={15} aria-hidden="true" />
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
    await command.run(path + suffix, body);
    refresh();
  }
  const transition = (ticket: ServiceTicket, action: string) =>
    void act("/tickets/" + ticket.ticket_id + "/transition", { action });
  const active = data?.active_ticket;
  const [confirm, setConfirm] = useState<"close" | ServiceTicket | null>(null);
  const canClose = !active && data?.waiting_count === 0;
  return (
    <>
      <Heading title={data?.name ?? "Manage queue"}>
        <Button variant="secondary" onClick={refresh}>
          <RefreshCw size={16} aria-hidden="true" /> Refresh
        </Button>
      </Heading>
      <Feedback error={error} hasData={Boolean(data)} />
      {command.error && <p role="alert">{command.error}</p>}
      {data && (
        <>
          <div className="intake-strip">
            <div>
              <Status
                tone={
                  data.intake_status === "open"
                    ? "active"
                    : data.intake_status === "paused"
                      ? "warm"
                      : "neutral"
                }
              >
                Intake {data.intake_status} · {data.waiting_count} waiting
              </Status>
              {data.intake_status === "paused" && (
                <p>New joins are paused. You can still serve waiting customers.</p>
              )}
              {data.intake_status === "closed" && <p>Open the queue to accept tickets.</p>}
            </div>
            <div className="portal-actions">
              <Button
                variant={data.intake_status === "open" ? "secondary" : "primary"}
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
                  disabled={disabled || !canClose}
                  onClick={() => setConfirm("close")}
                >
                  Close queue
                </Button>
              )}{" "}
              <ActionLink variant="secondary" to={"/app" + path + "/settings"}>
                <Settings2 size={16} aria-hidden="true" /> Queue settings
              </ActionLink>
            </div>
          </div>
          <div className="manage-layout">
            <div className="manage-main">
              <Card className="now-serving-card">
                <div>
                  <h2>Service counter</h2>
                  {active ? (
                    <div className="counter-token">
                      <strong>Token {active.token}</strong>
                      <Status tone="active">
                        {active.status === "called" ? "Called" : "In service"}
                      </Status>
                    </div>
                  ) : (
                    <p>
                      {data.waiting_count ? "Ready for the next customer" : "Counter available"}
                    </p>
                  )}
                </div>
                <div className="serve-actions">
                  {active ? (
                    <>
                      <Button
                        disabled={disabled}
                        onClick={() =>
                          transition(
                            active,
                            active.status === "called" ? "start_service" : "complete",
                          )
                        }
                      >
                        {active.status === "called" ? "Start service" : "Complete service"}
                      </Button>{" "}
                      {active.status === "called" && (
                        <Button
                          variant="secondary"
                          disabled={disabled}
                          onClick={() => setConfirm(active)}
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
                      Call next <ArrowRight size={16} aria-hidden="true" />
                    </Button>
                  )}
                </div>
              </Card>
              <Card className="waitlist-card">
                <h2>
                  Waiting tickets <span>{data.waiting_count}</span>
                </h2>
                {!data.waiting_count && (
                  <div className="waiting-empty">
                    <Users size={25} aria-hidden="true" />
                    <p>No customers waiting.</p>
                  </div>
                )}
                <ul>
                  {data.waiting_tickets.items.map((ticket) => (
                    <li key={ticket.ticket_id}>
                      <strong>Token {ticket.token}</strong>{" "}
                      {ticket.flexturn?.status === "pending" && (
                        <div className="flex-decision">
                          <span>FlexTurn requested. Approval moves this ticket to the back.</span>
                          {(["approve", "decline"] as const).map((decision) => (
                            <Button
                              key={decision}
                              variant={decision === "approve" ? "primary" : "secondary"}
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
                        </div>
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
                <Card className="waitlist-card">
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
            </div>
            <QueueShare links={data.links} />
          </div>
          <Dialog
            open={confirm !== null}
            onClose={() => setConfirm(null)}
            title={confirm === "close" ? "Close this queue?" : "Mark this turn missed?"}
          >
            <p>
              {confirm === "close"
                ? "Customers can join again when you reopen the queue."
                : "The counter will be free. You can recall this ticket to the back of the line."}
            </p>
            <div className="dialog-actions">
              <Button variant="secondary" onClick={() => setConfirm(null)}>
                Go back
              </Button>
              <Button
                disabled={
                  disabled ||
                  (confirm === "close"
                    ? !canClose
                    : !confirm ||
                      active?.ticket_id !== confirm.ticket_id ||
                      active.status !== "called")
                }
                onClick={() => {
                  if (confirm === "close") void act("/intake", { action: "close" });
                  else if (confirm) transition(confirm, "mark_missed");
                  setConfirm(null);
                }}
              >
                {confirm === "close" ? "Confirm close" : "Confirm missed turn"}
              </Button>
            </div>
          </Dialog>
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
        <Card className="settings-card analytics-summary">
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
