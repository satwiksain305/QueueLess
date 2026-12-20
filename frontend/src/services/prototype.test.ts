import { afterEach, describe, expect, it } from "vitest";
import { prototypeService, resetPrototype } from "./prototype";

afterEach(() => resetPrototype());

describe("prototype queue service", () => {
  it("creates an in-memory ticket on an open queue", async () => {
    const joined = await prototypeService.join("coffee");
    expect(joined.error).toBeNull();
    expect(joined.data).toBeTruthy();
    expect(prototypeService.snapshot().queues[0].tickets.at(-1)?.customer).toBe("You · demo");
    expect(prototypeService.snapshot().queues[0].tickets).toHaveLength(5);
  });

  it("does not allow joining a paused queue", async () => {
    const joined = await prototypeService.join("takeaway");
    expect(joined.data).toBeNull();
    expect(joined.error).toContain("paused");
  });

  it("does not close a queue while a customer has an active turn", async () => {
    const response = await prototypeService.updateQueue("coffee", { intake: "closed" });
    expect(response.error).toContain("Finish the active turn");
    expect(prototypeService.snapshot().queues[0].intake).toBe("open");
  });

  it("moves the current ticket through called, in service, and completed", async () => {
    await prototypeService.advance("coffee");
    expect(prototypeService.snapshot().queues[0].tickets[0].status).toBe("completed");
    await prototypeService.advance("coffee");
    expect(prototypeService.snapshot().queues[0].tickets[1].status).toBe("called");
    await prototypeService.advance("coffee");
    expect(prototypeService.snapshot().queues[0].tickets[1].status).toBe("in_service");
  });

  it("returns recoverable errors and can reset sample data", async () => {
    prototypeService.failNextRequest();
    expect((await prototypeService.join("coffee")).error).toContain("unavailable");
    resetPrototype();
    expect(prototypeService.snapshot().queues[0].tickets).toHaveLength(4);
  });
});
