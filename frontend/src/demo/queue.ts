export type DemoQueue = {
  name: string;
  waiting: number[];
  active: { token: number; stage: "called" | "serving" } | null;
  ticket: number | null;
  completed: number[];
};

export type QueueAction = { type: "join" | "advance" | "reset" } | { type: "rename"; name: string };

export const initialQueue: DemoQueue = {
  name: "Sample café",
  waiting: [22, 23],
  active: { token: 21, stage: "serving" },
  ticket: null,
  completed: [],
};

const customerToken = 24;

export function queueReducer(queue: DemoQueue, action: QueueAction): DemoQueue {
  switch (action.type) {
    case "join":
      return queue.ticket === null
        ? { ...queue, ticket: customerToken, waiting: [...queue.waiting, customerToken] }
        : queue;
    case "advance": {
      const [next, ...waiting] = queue.waiting;
      if (queue.active?.stage === "called") {
        return { ...queue, active: { ...queue.active, stage: "serving" } };
      }
      if (!queue.active && next === undefined) return queue;
      return {
        ...queue,
        active: next === undefined ? null : { token: next, stage: "called" },
        waiting,
        completed: queue.active ? [...queue.completed, queue.active.token] : queue.completed,
      };
    }
    case "rename":
      return action.name.trim() ? { ...queue, name: action.name.trim() } : queue;
    case "reset":
      return initialQueue;
  }
}

export function getTicketStatus(queue: DemoQueue) {
  if (queue.ticket === null) return "preview";
  if (queue.active?.token === queue.ticket) return queue.active.stage;
  return queue.completed.includes(queue.ticket) ? "complete" : "waiting";
}

export function peopleAhead(queue: DemoQueue) {
  const ahead = queue.ticket === null ? queue.waiting.length : queue.waiting.indexOf(queue.ticket);
  return ahead < 0 ? 0 : ahead + Number(queue.active !== null);
}

export function formatToken(token: number) {
  return `B-${String(token).padStart(3, "0")}`;
}
