import { afterEach, expect, test, vi } from "vitest";
import { checkBackendHealth } from "./health";

afterEach(() => {
  vi.unstubAllGlobals();
});

test("checks the relative API path with the supplied cancellation signal", async () => {
  const fetch = vi.fn().mockResolvedValue(Response.json({ status: "ok" }));
  vi.stubGlobal("fetch", fetch);
  const { signal } = new AbortController();

  await expect(checkBackendHealth(signal)).resolves.toBeUndefined();
  expect(fetch).toHaveBeenCalledWith("/api/health", {
    headers: { Accept: "application/json" },
    signal,
  });
});

test("rejects unsuccessful HTTP responses", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, { status: 503 })));
  await expect(checkBackendHealth(new AbortController().signal)).rejects.toThrow("HTTP 503");
});

test("rejects an unexpected successful response", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ status: "unavailable" })));
  await expect(checkBackendHealth(new AbortController().signal)).rejects.toThrow("Unexpected");
});
