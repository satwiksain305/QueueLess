import { apiUrl } from "./url";

const messages: Record<number, string> = {
  401: "Your session expired. Sign in or reopen the queue link.",
  403: "You do not have access to this operation.",
  404: "This queue or ticket could not be found.",
  409: "The queue changed. Refresh and try again.",
  422: "Check the information you entered.",
  429: "Too many requests. Try again shortly.",
};
const conflicts: Record<string, string> = {
  queue_full: "This queue is currently full. Try again later.",
  queue_paused: "This queue is paused. New customers cannot join right now.",
  queue_closed: "This queue is closed.",
  queue_has_active_tickets: "Finish or cancel the remaining tickets before closing.",
  slot_occupied: "Finish the current turn before calling another ticket.",
  no_waiting_ticket: "There are no waiting tickets.",
  flexturn_already_requested: "A FlexTurn request already exists for this ticket.",
};

export class APIError extends Error {
  constructor(
    readonly status: number,
    detail?: string,
    readonly retryAfter = 0,
  ) {
    super(
      (detail && conflicts[detail]) || messages[status] || "QueueLess is temporarily unavailable.",
    );
  }
}

export async function request<T>(
  path: string,
  options: {
    credential?: string;
    key?: string;
    post?: boolean;
    method?: "POST" | "PATCH";
    body?: unknown;
    signal?: AbortSignal;
  } = {},
): Promise<T> {
  const timeout = AbortSignal.timeout(12000);
  const signal = options.signal ? AbortSignal.any([options.signal, timeout]) : timeout;
  try {
    const response = await fetch(apiUrl("/api/v1" + path), {
      method: options.method ?? (options.post ? "POST" : "GET"),
      signal,
      cache: "no-store",
      credentials: "omit",
      redirect: "error",
      headers: {
        ...(options.credential ? { Authorization: "Bearer " + options.credential } : {}),
        ...(options.key ? { "Idempotency-Key": options.key } : {}),
        ...(options.body !== undefined ? { "Content-Type": "application/json" } : {}),
      },
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
    if (!response.ok) {
      const error = await response.json().catch(() => null);
      throw new APIError(
        response.status,
        error?.detail,
        Number(response.headers.get("Retry-After")) || 0,
      );
    }
    return (await response.json()) as T;
  } catch (error) {
    if (options.signal?.aborted || error instanceof APIError) throw error;
    throw new APIError(0);
  }
}
