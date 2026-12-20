import { expect, test } from "vitest";
import { getTicketStatus, initialQueue, peopleAhead, queueReducer } from "./queue";

test("a customer joins once at the back of the sample queue", () => {
  const joined = queueReducer(initialQueue, { type: "join" });
  expect(joined.waiting).toEqual([22, 23, 24]);
  expect(getTicketStatus(joined)).toBe("waiting");
  expect(peopleAhead(joined)).toBe(3);
  expect(queueReducer(joined, { type: "join" })).toBe(joined);
  expect(initialQueue.waiting).toEqual([22, 23]);
});

test("advancing follows queue order and takes the customer through their turn", () => {
  let state = queueReducer(initialQueue, { type: "join" });
  const stages = ["waiting", "waiting", "waiting", "waiting", "called", "serving", "complete"];
  for (const stage of stages) {
    state = queueReducer(state, { type: "advance" });
    expect(getTicketStatus(state)).toBe(stage);
  }
  expect(state.completed).toEqual([21, 22, 23, 24]);
  expect(state.active).toBeNull();
  expect(queueReducer(state, { type: "advance" })).toBe(state);
});

test("joining an idle queue has nobody ahead and reset restores the sample", () => {
  let state = initialQueue;
  for (let index = 0; index < 5; index += 1) {
    state = queueReducer(state, { type: "advance" });
  }
  state = queueReducer(state, { type: "join" });
  expect(peopleAhead(state)).toBe(0);
  expect(getTicketStatus(queueReducer(state, { type: "advance" }))).toBe("called");
  state = queueReducer(state, { type: "rename", name: "  Coffee counter  " });
  expect(state.name).toBe("Coffee counter");
  expect(queueReducer(state, { type: "reset" })).toEqual(initialQueue);
});
