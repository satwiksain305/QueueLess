import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { APIError, request } from "./client";

type Interval<T> = number | ((data: T) => number);

export function useSnapshot<T>(path: string, credential?: string, interval: Interval<T> = 4000) {
  // An opaque scope prevents a previous session's data from appearing at the same URL.
  const scope = useMemo(() => ({}), [path, credential]);
  const [snapshot, setSnapshot] = useState<{ scope: object; data?: T; error: string }>({
    scope,
    error: "",
  });
  const update = useRef(() => {});
  const refresh = useCallback(() => update.current(), []);
  useEffect(() => {
    const controller = new AbortController();
    let timer: number | undefined;
    let busy = false;
    let pending = false;
    let blocked = false;
    let failures = 0;
    let minimumDelayUntil = 0;

    async function poll() {
      window.clearTimeout(timer);
      if (!path || blocked || controller.signal.aborted || document.hidden || !navigator.onLine)
        return;
      if (busy) {
        pending = true;
        return;
      }
      if (Date.now() < minimumDelayUntil) {
        timer = window.setTimeout(poll, minimumDelayUntil - Date.now());
        return;
      }
      busy = true;
      let delay = 4000;
      try {
        const data = await request<T>(path, { credential, signal: controller.signal });
        if (controller.signal.aborted) return;
        setSnapshot({ scope, data, error: "" });
        failures = 0;
        delay = typeof interval === "function" ? interval(data) : interval;
      } catch (error) {
        if (controller.signal.aborted) return;
        blocked = error instanceof APIError && [401, 403, 404, 422].includes(error.status);
        setSnapshot((previous) => ({
          scope,
          data: !blocked && previous.scope === scope ? previous.data : undefined,
          error: error instanceof Error ? error.message : "Connection interrupted.",
        }));
        delay = Math.min(60000, 4000 * 2 ** ++failures);
        if (error instanceof APIError && error.retryAfter) {
          delay = Math.max(delay, error.retryAfter * 1000);
          minimumDelayUntil = Date.now() + delay;
        }
      } finally {
        busy = false;
        if (!controller.signal.aborted && !blocked && navigator.onLine && !document.hidden) {
          const immediate = pending && failures === 0;
          if (immediate || delay > 0) timer = window.setTimeout(poll, immediate ? 0 : delay);
        }
        pending = false;
      }
    }

    function offline() {
      window.clearTimeout(timer);
      setSnapshot((previous) => ({
        scope,
        data: previous.scope === scope ? previous.data : undefined,
        error: "Offline. Showing the last update.",
      }));
    }
    function wake() {
      if (document.hidden) window.clearTimeout(timer);
      else void poll();
    }
    update.current = () => {
      blocked = false;
      void poll();
    };
    window.addEventListener("online", wake);
    window.addEventListener("offline", offline);
    document.addEventListener("visibilitychange", wake);
    if (navigator.onLine) void poll();
    else offline();
    return () => {
      controller.abort();
      window.clearTimeout(timer);
      window.removeEventListener("online", wake);
      window.removeEventListener("offline", offline);
      document.removeEventListener("visibilitychange", wake);
      update.current = () => {};
    };
  }, [scope, path, credential, interval]);

  return snapshot.scope === scope
    ? { data: snapshot.data, error: snapshot.error, refresh }
    : { data: undefined, error: "", refresh };
}
