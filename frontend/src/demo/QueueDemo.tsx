import { ArrowRight, Bell, Check, Clock3, RotateCcw, Store, Ticket, UserRound } from "lucide-react";
import { useReducer, useState } from "react";
import type { FormEvent } from "react";
import { Button, Card, Dialog, Feedback, Field, Status } from "../ui";
import { formatToken, getTicketStatus, initialQueue, peopleAhead, queueReducer } from "./queue";
import type { DemoQueue } from "./queue";

const ticketLabels = {
  preview: "Example ticket",
  waiting: "Waiting",
  called: "It’s your turn!",
  serving: "In service",
  complete: "Visit complete",
};

function CustomerTicket({ queue }: { queue: DemoQueue }) {
  const status = getTicketStatus(queue);
  const ahead = peopleAhead(queue);
  const waiting = status === "preview" || status === "waiting";
  const StatusIcon = status === "complete" ? Check : status === "called" ? Bell : Clock3;
  const arrival = !waiting
    ? status === "called"
      ? "Please approach the counter"
      : status === "serving"
        ? "You’re being served"
        : "Thanks for stopping by"
    : ahead === 0
      ? "Head over now"
      : `About ${ahead * 4} min`;

  return (
    <Card className="demo-ticket">
      <div className="ticket-main">
        <div className="ticket-top">
          <span>
            <Ticket size={16} aria-hidden="true" />{" "}
            {status === "preview" ? "Example ticket" : "Your ticket"}
          </span>
          <Status tone={status === "called" || status === "complete" ? "active" : "warm"}>
            {status === "preview" ? "Preview" : ticketLabels[status]}
          </Status>
        </div>
        <div className="ticket-number">{formatToken(queue.ticket ?? 24)}</div>
        <p className={waiting ? "ticket-position" : undefined}>
          {waiting ? `${ahead} ${ahead === 1 ? "person" : "people"} ahead of you` : queue.name}
        </p>
      </div>
      <div className={waiting ? "ticket-arrival ticket-arrival--estimate" : "ticket-arrival"}>
        <span className="arrival-icon">
          <StatusIcon size={19} aria-hidden="true" />
        </span>
        <div>
          <span>{waiting ? "Smart Arrival" : "Queue Pulse"}</span>
          <strong>{arrival}</strong>
        </div>
      </div>
    </Card>
  );
}

function BusinessQueue({
  queue,
  onRename,
}: {
  queue: DemoQueue;
  onRename: (name: string) => void;
}) {
  const [name, setName] = useState(queue.name);
  const [error, setError] = useState("");

  function saveName(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!name.trim()) {
      setError("Enter a queue name.");
      return;
    }
    onRename(name);
    setName(name.trim());
    setError("");
  }

  return (
    <Card className="business-card">
      <div className="business-summary">
        <div>
          <span>Now at the counter</span>
          <strong>{queue.active ? formatToken(queue.active.token) : "—"}</strong>
        </div>
        <Status tone={queue.active ? "active" : "neutral"}>
          {queue.active?.stage === "called" ? "Called" : queue.active ? "In service" : "Idle"}
        </Status>
      </div>
      <div className="business-waiting">
        <span>Waiting</span>
        {queue.waiting.length ? (
          <ol aria-label="Waiting tokens">
            {queue.waiting.map((token) => (
              <li key={token}>
                {formatToken(token)}
                {token === queue.ticket ? <small> You</small> : null}
              </li>
            ))}
          </ol>
        ) : (
          <p>All caught up.</p>
        )}
      </div>
      <form className="queue-name-form" onSubmit={saveName}>
        <Field
          label="Demo queue name"
          value={name}
          maxLength={30}
          error={error}
          onChange={(event) => {
            setName(event.target.value);
            setError("");
          }}
        />
        <Button type="submit" variant="secondary" disabled={name === queue.name}>
          Save
        </Button>
      </form>
    </Card>
  );
}

export function QueueDemo() {
  const [queue, dispatch] = useReducer(queueReducer, initialQueue);
  const [view, setView] = useState<"customer" | "business">("customer");
  const [confirmReset, setConfirmReset] = useState(false);
  const [notice, setNotice] = useState("");
  const status = getTicketStatus(queue);
  const ahead = peopleAhead(queue);
  const busy = queue.active !== null || queue.waiting.length > 0;
  const announcement =
    status === "waiting"
      ? `${ahead} ${ahead === 1 ? "person" : "people"} ahead of you.`
      : status === "complete"
        ? "Your simulated visit is complete."
        : status === "serving"
          ? "Your ticket is in service."
          : "";

  return (
    <section id="demo" className="demo-board" aria-label="Interactive queue demo" tabIndex={-1}>
      <div className="demo-board-top">
        <span className="demo-name">
          <Store size={18} aria-hidden="true" /> {queue.name}
        </span>
        <Status tone="warm">Simulation</Status>
      </div>
      <div className="demo-tabs" role="group" aria-label="Demo view">
        <Button
          variant="plain"
          aria-pressed={view === "customer"}
          onClick={() => setView("customer")}
        >
          <UserRound size={16} aria-hidden="true" /> Customer
        </Button>
        <Button
          variant="plain"
          aria-pressed={view === "business"}
          onClick={() => setView("business")}
        >
          <Store size={16} aria-hidden="true" /> Business
        </Button>
      </div>

      {view === "customer" ? (
        <CustomerTicket queue={queue} />
      ) : (
        <BusinessQueue
          queue={queue}
          onRename={(name) => {
            dispatch({ type: "rename", name });
            setNotice(`Queue renamed to ${name}.`);
          }}
        />
      )}

      <div className="demo-actions">
        {view === "customer" && status === "preview" ? (
          <Button
            onClick={() => {
              dispatch({ type: "join" });
              setNotice("");
            }}
          >
            Join queue <ArrowRight size={17} aria-hidden="true" />
          </Button>
        ) : (
          <Button
            disabled={!busy}
            onClick={() => {
              dispatch({ type: "advance" });
              setNotice("");
            }}
          >
            Advance queue <ArrowRight size={17} aria-hidden="true" />
          </Button>
        )}
        <Button variant="plain" className="reset-button" onClick={() => setConfirmReset(true)}>
          <RotateCcw size={16} aria-hidden="true" /> Reset
        </Button>
      </div>
      <Feedback>{notice || announcement}</Feedback>
      <Feedback urgent>
        {status === "called" ? `It’s your turn. Token ${formatToken(queue.ticket ?? 24)}.` : ""}
      </Feedback>

      <Dialog
        open={confirmReset}
        onClose={() => setConfirmReset(false)}
        title="Reset the demo queue?"
      >
        <p>This clears your simulated ticket and restores the sample queue.</p>
        <div className="dialog-actions">
          <Button variant="secondary" onClick={() => setConfirmReset(false)}>
            Keep playing
          </Button>
          <Button
            onClick={() => {
              dispatch({ type: "reset" });
              setView("customer");
              setNotice("Sample queue reset.");
              setConfirmReset(false);
            }}
          >
            Reset queue
          </Button>
        </div>
      </Dialog>
    </section>
  );
}
