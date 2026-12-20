import { apiUrl } from "./url";

export async function checkBackendHealth(signal: AbortSignal): Promise<void> {
  const response = await fetch(apiUrl("/api/health"), {
    headers: { Accept: "application/json" },
    signal,
  });

  if (!response.ok) {
    throw new Error(`Health check returned HTTP ${response.status}.`);
  }

  const data: unknown = await response.json();
  if (typeof data !== "object" || data === null || !("status" in data) || data.status !== "ok") {
    throw new Error("Unexpected health check response.");
  }
}
