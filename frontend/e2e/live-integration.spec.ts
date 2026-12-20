import { expect, test } from "@playwright/test";
import type { BrowserContext, Route } from "@playwright/test";

test("owner, two customers and QueueCast share a queue through the API contract", async ({
  browser,
  baseURL,
}) => {
  test.setTimeout(90000);
  const joinCode = "joincode12345678";
  const castCode = "castcode12345678";
  const queueId = "queue-1";
  const settings = {
    name: "Integration café",
    default_service_minutes: 5,
    arrival_buffer_minutes: 5,
    flexturn_enabled: true,
  };
  const links = { join_path: "/q/" + joinCode, cast_path: "/cast/" + castCode };
  const tickets: {
    ticket_id: string;
    token: string;
    status: string;
    credential: string;
    flexturn: { request_id: string; status: string } | null;
  }[] = [];
  let intake = "closed";
  let customerSequence = 0;
  let created = false;
  let ownerOnline = true;
  const waiting = () => tickets.filter((ticket) => ticket.status === "waiting");
  const active = () => tickets.find((ticket) => ["called", "in_service"].includes(ticket.status));
  const ownerCredential = "fixture-owner-token";

  async function api(route: Route) {
    const path = new URL(route.request().url()).pathname.replace("/api/v1", "");
    const method = route.request().method();
    const supplied = route.request().headers().authorization?.replace("Bearer ", "");
    const reply = (json: unknown, status = 200) => route.fulfill({ json, status });
    if (path === "/public/customer-session")
      return reply({ credential: "guest-" + ++customerSequence }, 201);
    if (path.startsWith("/public/cast/")) {
      expect(supplied).toBeUndefined();
      return reply({
        queue_name: settings.name,
        intake_status: intake,
        current_token: active()?.token ?? null,
        upcoming_tokens: waiting().map((ticket) => ticket.token),
      });
    }
    if (path.startsWith("/public/queues/")) {
      if (method === "GET")
        return reply({ queue_name: settings.name, business_name: "Café", intake_status: intake });
      const existing = tickets.find((ticket) => ticket.credential === supplied);
      if (existing) return reply({ ticket_id: existing.ticket_id });
      if (intake !== "open") return reply({ detail: "queue_paused" }, 409);
      const ticket = {
        ticket_id: "ticket-" + (tickets.length + 1),
        token: String(tickets.length + 1).padStart(3, "0"),
        status: "waiting",
        credential: supplied ?? "",
        flexturn: null,
      };
      tickets.push(ticket);
      return reply({ ticket_id: ticket.ticket_id }, 201);
    }
    if (path.startsWith("/tickets/")) {
      const ticket = tickets.find(
        (item) => item.ticket_id === path.split("/")[2] && item.credential === supplied,
      );
      if (!ticket) return reply({}, 404);
      if (method === "POST") ticket.flexturn = { request_id: "request-1", status: "pending" };
      return reply({
        token: ticket.token,
        status: ticket.status,
        queue_name: settings.name,
        flexturn: ticket.flexturn,
        flexturn_enabled: true,
        people_ahead: Math.max(0, waiting().indexOf(ticket)),
        pulse: "moving_steadily",
        smart_arrival: { mode: "head_over_now", estimated_wait_seconds: 240 },
      });
    }
    if (supplied !== ownerCredential) return reply({}, 401);
    if (!ownerOnline) return route.abort("internetdisconnected");
    if (path === "/auth/session")
      return reply({
        owner: { id: "owner-1", email: "test@example.test" },
        business: { id: "business-1", name: "Café", timezone: "Asia/Kolkata" },
      });
    if (path === "/analytics")
      return reply({
        issued_count: tickets.length,
        customers_served: 1,
        average_wait_to_call_seconds: "60",
        average_service_seconds: "120",
        completion_rate: 0.5,
      });
    if (path === "/queues") {
      if (method === "POST") {
        created = true;
        return reply({ queue_id: queueId }, 201);
      }
      return reply(created ? [{ ...settings, queue_id: queueId, intake_status: intake }] : []);
    }
    if (method === "GET")
      return reply({
        ...settings,
        queue_id: queueId,
        settings,
        links,
        intake_status: intake,
        active_ticket: active(),
        waiting_count: waiting().length,
        missed_tickets: [],
        waiting_tickets: { items: waiting(), next_cursor: null },
      });
    expect(route.request().headers()["idempotency-key"]).toBeTruthy();
    if (path.endsWith("/intake"))
      intake = { open: "open", resume: "open", pause: "paused" }[
        route.request().postDataJSON().action as "open" | "resume" | "pause"
      ];
    if (path.endsWith("/call-next")) waiting()[0].status = "called";
    if (path.endsWith("/decision")) {
      const index = tickets.findIndex((ticket) => ticket.flexturn?.status === "pending");
      const [ticket] = tickets.splice(index, 1);
      ticket.flexturn!.status = "approved";
      tickets.push(ticket);
    }
    if (path.endsWith("/transition"))
      active()!.status =
        route.request().postDataJSON().action === "complete" ? "completed" : "in_service";
    return reply({ queue_id: queueId });
  }

  const contexts: BrowserContext[] = [];
  async function newSession() {
    const context = await browser.newContext({ baseURL });
    contexts.push(context);
    await context.route("**/api/v1/**", api);
    return context;
  }
  try {
    const ownerContext = await newSession();
    await ownerContext.route("**/src/auth/client.ts*", (route) =>
      route.fulfill({
        contentType: "text/javascript",
        body: `const session = {access_token: "${ownerCredential}", user: {id:"owner-1"}};
        export const supabase = {auth:{getSession:async()=>({data:{session}}),
        onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})}};`,
      }),
    );
    const owner = await ownerContext.newPage();
    await owner.goto("/app");
    await owner.getByRole("link", { name: "Create queue" }).click();
    await owner.getByLabel("Queue name").fill(settings.name);
    await owner.getByLabel("Allow FlexTurn requests").check();
    await owner.getByRole("button", { name: "Create queue" }).click();
    await owner.getByRole("button", { name: "Open queue" }).click();
    await expect(owner.getByAltText("QR code for the public queue join link")).toHaveAttribute(
      "src",
      /^data:image\/png;base64,/,
    );
    await expect(owner.getByRole("link", { name: "Open customer join page" })).toHaveAttribute(
      "href",
      baseURL + links.join_path,
    );

    const customerOne = await (await newSession()).newPage();
    await customerOne.goto(links.join_path);
    await customerOne.getByRole("button", { name: "Join or resume ticket" }).click();
    await expect(customerOne.getByText("Token 001")).toBeVisible();
    await customerOne.getByRole("button", { name: "Request a later turn" }).click();
    await expect(owner.getByRole("button", { name: "Approve FlexTurn" })).toBeVisible({
      timeout: 12000,
    });
    await owner.getByRole("button", { name: "Pause queue" }).click();
    const customerTwo = await (await newSession()).newPage();
    await customerTwo.goto(links.join_path);
    await customerTwo.getByRole("button", { name: "Resume existing ticket" }).click();
    await expect(customerTwo.getByRole("alert")).toContainText("This queue is paused");
    await owner.getByRole("button", { name: "Resume queue" }).click();
    await customerTwo
      .getByRole("button", { name: "Join or resume ticket" })
      .click({ timeout: 12000 });
    await expect(customerTwo.getByText("Token 002")).toBeVisible();
    await owner.getByRole("button", { name: "Approve FlexTurn" }).click();
    await expect(customerOne.getByText("FlexTurn · approved")).toBeVisible({ timeout: 12000 });

    const display = await (await newSession()).newPage();
    await display.goto(links.cast_path);
    await owner.getByRole("button", { name: "Call next" }).click();
    await expect(display.getByRole("heading", { name: "Now serving · 002" })).toBeVisible({
      timeout: 12000,
    });
    await expect(customerTwo.getByText("It’s your turn")).toBeVisible({ timeout: 12000 });
    ownerOnline = false;
    await owner.getByRole("button", { name: "Refresh" }).click();
    await expect(owner.getByRole("alert")).toContainText("Updates may be stale");
    ownerOnline = true;
    await owner.evaluate(() => window.dispatchEvent(new Event("online")));
    await owner.getByRole("button", { name: "Start service" }).click();
    await owner.getByRole("button", { name: "Complete service" }).click();
    await expect(customerTwo.getByText("Service complete")).toBeVisible({ timeout: 12000 });
    await expect(display.getByRole("heading", { name: "Now serving · —" })).toBeVisible({
      timeout: 12000,
    });
    await owner.getByRole("link", { name: "Analytics" }).click();
    await expect(owner.getByText("Customers served")).toBeVisible();
  } finally {
    await Promise.all(contexts.map((context) => context.close()));
  }
});

test("registration asks for email confirmation and sign-in routes a new owner to onboarding", async ({
  page,
}) => {
  await page.route("**/src/auth/client.ts*", (route) =>
    route.fulfill({
      contentType: "text/javascript",
      body: `let callback;
      const session = { access_token: "fixture-token", user: { id: "fixture-owner" } };
      export const supabase = { auth: {
        getSession: async () => ({ data: { session: null } }),
        onAuthStateChange: (listener) => {
          callback = listener;
          return { data: { subscription: { unsubscribe() {} } } };
        },
        signUp: async () => ({ data: { session: null }, error: null }),
        signInWithPassword: async () => {
          callback?.("SIGNED_IN", session);
          return { data: { session }, error: null };
        }
      }};`,
    }),
  );
  await page.route("**/api/v1/auth/session", (route) => {
    expect(route.request().headers().authorization).toBe("Bearer fixture-token");
    return route.fulfill({
      json: { owner: { id: "fixture-owner", email: "owner@example.test" }, business: null },
    });
  });
  await page.goto("/register");
  await page.getByLabel("Work email").fill("owner@example.test");
  await page.getByLabel("Password").fill("fixture-password-only");
  await page.getByRole("button", { name: "Create business account" }).click();
  await expect(page.getByText(/check your email/i)).toBeVisible();
  await page.goto("/login");
  await page.getByLabel("Work email").fill("owner@example.test");
  await page.getByLabel("Password").fill("fixture-password-only");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/app\/onboarding$/);
});
