export type Intake = "open" | "paused" | "closed";
export type TicketStatus =
  "waiting" | "called" | "in_service" | "completed" | "cancelled" | "missed";
export type FlexStatus = "pending" | "approved" | "declined";
export type DemoTicket = {
  id: string;
  token: string;
  customer: string;
  status: TicketStatus;
  joined: string;
  flex?: FlexStatus;
};
export type DemoQueue = {
  id: string;
  name: string;
  category: string;
  intake: Intake;
  estimateMinutes: number;
  bufferMinutes: number;
  flexEnabled: boolean;
  tickets: DemoTicket[];
  version: number;
};
export type PrototypeData = {
  business: string;
  timezone: string;
  queues: DemoQueue[];
  authEmail: string;
};
export type ServiceResult<T> = { data: T; error: null } | { data: null; error: string };

const seed: PrototypeData = {
  business: "Sunday Coffee House",
  timezone: "Asia/Kolkata",
  authEmail: "",
  queues: [
    {
      id: "coffee",
      name: "Table wait",
      category: "Dining",
      intake: "open",
      estimateMinutes: 5,
      bufferMinutes: 5,
      flexEnabled: true,
      version: 6,
      tickets: [
        { id: "t1", token: "B-021", customer: "Aarav", status: "in_service", joined: "12:04" },
        { id: "t2", token: "B-022", customer: "Mira", status: "waiting", joined: "12:08" },
        { id: "t3", token: "B-023", customer: "Isha", status: "waiting", joined: "12:10" },
        {
          id: "t4",
          token: "B-024",
          customer: "Dev",
          status: "waiting",
          joined: "12:12",
          flex: "pending",
        },
      ],
    },
    {
      id: "takeaway",
      name: "Takeaway counter",
      category: "Pickup",
      intake: "paused",
      estimateMinutes: 4,
      bufferMinutes: 5,
      flexEnabled: false,
      version: 2,
      tickets: [
        { id: "t5", token: "T-008", customer: "Nisha", status: "waiting", joined: "12:11" },
      ],
    },
  ],
};

const copy = (data: PrototypeData): PrototypeData => structuredClone(data);
const listeners = new Set<() => void>();
let data = copy(seed);
let simulateFailure = false;

function publish() {
  listeners.forEach((listener) => listener());
}
function result<T>(value: T): ServiceResult<T> {
  if (simulateFailure) {
    simulateFailure = false;
    return { data: null, error: "The demo service is unavailable. Try again." };
  }
  return { data: value, error: null };
}
export const prototypeService = {
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  snapshot() {
    return data;
  },
  async delay() {
    await new Promise((resolve) => setTimeout(resolve, 160));
  },
  failNextRequest() {
    simulateFailure = true;
  },
  async authenticate(email: string) {
    await this.delay();
    if (simulateFailure) {
      simulateFailure = false;
      return { data: null, error: "The demo service is unavailable. Try again." } as const;
    }
    data.authEmail = email;
    publish();
    return result({ email });
  },
  async logout() {
    data.authEmail = "";
    publish();
    return result(true);
  },
  async onboarding(name: string, timezone: string) {
    await this.delay();
    if (simulateFailure) {
      simulateFailure = false;
      return { data: null, error: "The demo service is unavailable. Try again." } as const;
    }
    data.business = name.trim();
    data.timezone = timezone;
    publish();
    return result(true);
  },
  async createQueue(
    name: string,
    category: string,
    estimateMinutes: number,
    bufferMinutes: number,
    flexEnabled: boolean,
  ) {
    await this.delay();
    if (simulateFailure) {
      simulateFailure = false;
      return { data: null, error: "The demo service is unavailable. Try again." } as const;
    }
    const id = `queue-${Date.now()}`;
    data.queues.unshift({
      id,
      name: name.trim(),
      category,
      intake: "closed",
      estimateMinutes,
      bufferMinutes,
      flexEnabled,
      version: 0,
      tickets: [],
    });
    publish();
    return result(id);
  },
  async updateQueue(
    id: string,
    update: Partial<
      Pick<DemoQueue, "name" | "intake" | "estimateMinutes" | "bufferMinutes" | "flexEnabled">
    >,
  ) {
    await this.delay();
    if (simulateFailure) {
      simulateFailure = false;
      return { data: null, error: "The demo service is unavailable. Try again." } as const;
    }
    const queue = data.queues.find((item) => item.id === id);
    if (!queue) return { data: null, error: "Queue not found." } as const;
    if (
      update.intake === "closed" &&
      queue.tickets.some((ticket) => ticket.status === "called" || ticket.status === "in_service")
    ) {
      return { data: null, error: "Finish the active turn before closing this queue." } as const;
    }
    Object.assign(queue, update);
    queue.version += 1;
    publish();
    return result(true);
  },
  async advance(id: string) {
    await this.delay();
    if (simulateFailure) {
      simulateFailure = false;
      return { data: null, error: "The demo service is unavailable. Try again." } as const;
    }
    const queue = data.queues.find((item) => item.id === id);
    if (!queue) return { data: null, error: "Queue not found." } as const;
    if (
      queue.tickets.some((ticket) => ticket.status === "called" || ticket.status === "in_service")
    ) {
      const active = queue.tickets.find(
        (ticket) => ticket.status === "called" || ticket.status === "in_service",
      )!;
      active.status = active.status === "called" ? "in_service" : "completed";
    } else {
      const next = queue.tickets.find((ticket) => ticket.status === "waiting");
      if (!next) return result(false);
      next.status = "called";
      next.flex = undefined;
    }
    queue.version += 1;
    publish();
    return result(true);
  },
  async join(id: string) {
    await this.delay();
    if (simulateFailure) {
      simulateFailure = false;
      return { data: null, error: "The demo service is unavailable. Try again." } as const;
    }
    const queue = data.queues.find((item) => item.id === id);
    if (!queue) return { data: null, error: "Queue not found." } as const;
    if (queue.intake !== "open")
      return { data: null, error: `This queue is ${queue.intake}.` } as const;
    const existing = queue.tickets.find(
      (ticket) =>
        ticket.customer === "You · demo" &&
        ["waiting", "called", "in_service"].includes(ticket.status),
    );
    if (existing) return result(existing.id);
    const count = queue.tickets.length + 1;
    const ticket = {
      id: `ticket-${Date.now()}`,
      token: `Q-${String(count).padStart(3, "0")}`,
      customer: "You · demo",
      status: "waiting" as const,
      joined: new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }),
    };
    queue.tickets.push(ticket);
    queue.version += 1;
    publish();
    return result(ticket.id);
  },
  async ticketAction(queueId: string, ticketId: string, action: "cancel" | "flex") {
    await this.delay();
    if (simulateFailure) {
      simulateFailure = false;
      return { data: null, error: "The demo service is unavailable. Try again." } as const;
    }
    const queue = data.queues.find((item) => item.id === queueId);
    const ticket = queue?.tickets.find((item) => item.id === ticketId);
    if (!queue || !ticket) return { data: null, error: "Ticket not found." } as const;
    if (ticket.status !== "waiting")
      return { data: null, error: "Only a waiting ticket can change this request." } as const;
    if (action === "cancel") ticket.status = "cancelled";
    else if (!queue.flexEnabled)
      return { data: null, error: "FlexTurn is disabled for this queue." } as const;
    else ticket.flex = "pending";
    queue.version += 1;
    publish();
    return result(true);
  },
  async decideFlex(queueId: string, ticketId: string, status: "approved" | "declined") {
    await this.delay();
    if (simulateFailure) {
      simulateFailure = false;
      return { data: null, error: "The demo service is unavailable. Try again." } as const;
    }
    const queue = data.queues.find((item) => item.id === queueId);
    const ticket = queue?.tickets.find((item) => item.id === ticketId);
    if (!queue || !ticket) return { data: null, error: "Ticket not found." } as const;
    ticket.flex = status;
    if (status === "approved") {
      queue.tickets = [...queue.tickets.filter((item) => item.id !== ticket.id), ticket];
    }
    queue.version += 1;
    publish();
    return result(true);
  },
};

export function resetPrototype() {
  data = copy(seed);
  simulateFailure = false;
  publish();
}
