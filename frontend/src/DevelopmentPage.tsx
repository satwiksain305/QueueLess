import { useEffect, useState } from "react";
import { checkBackendHealth } from "./api/health";

const statusMessages = {
  checking: "Checking backend connection…",
  connected: "Backend connected",
  unavailable: "Backend unavailable. Start FastAPI and try again.",
};

type Status = keyof typeof statusMessages;

export function DevelopmentPage() {
  const [status, setStatus] = useState<Status>("checking");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => {
      controller.abort();
      setStatus("unavailable");
    }, 5000);

    async function checkConnection() {
      try {
        await checkBackendHealth(controller.signal);
        if (!controller.signal.aborted) setStatus("connected");
      } catch {
        if (!controller.signal.aborted) setStatus("unavailable");
      } finally {
        window.clearTimeout(timeout);
      }
    }

    void checkConnection();

    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [attempt]);

  return (
    <main className="mx-auto flex min-h-dvh max-w-xl items-center px-4 py-12 sm:px-6">
      <title>Development status | queueless.</title>
      <section className="w-full rounded-[20px] border border-line bg-surface p-6 sm:p-10">
        <p className="mb-3 text-lg font-bold tracking-tight">queueless.</p>
        <h1 className="text-3xl font-bold tracking-tight">Development status</h1>
        <p className="mt-3 text-muted">
          Check whether this page can reach the local FastAPI server.
        </p>
        <p role="status" className="mt-6 rounded-xl bg-panel px-4 py-3 font-medium">
          {statusMessages[status]}
        </p>
        <button
          type="button"
          disabled={status === "checking"}
          onClick={() => {
            setStatus("checking");
            setAttempt((previous) => previous + 1);
          }}
          className="mt-6 min-h-11 rounded-xl bg-accent px-4 py-2 font-semibold text-on-accent outline-offset-4 focus-visible:outline-2 focus-visible:outline-ink disabled:opacity-60"
        >
          Check again
        </button>
      </section>
    </main>
  );
}
