import "../portal.css";
import { useEffect, useState } from "react";
import { Navigate, Outlet, useLocation } from "react-router";
import { APIError } from "../api/client";
import { Button } from "../ui";
import { useSession } from "./SessionContext";

export function RequireOwner() {
  const { configured, ready, session, owner, loadOwner, signOut } = useSession();
  const location = useLocation();
  const [failure, setFailure] = useState<{ message: string; expired: boolean }>();
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!session || owner?.owner.id === session.user.id) return;
    const controller = new AbortController();
    setFailure(undefined);
    void loadOwner(session, controller.signal).catch((error: unknown) => {
      if (!controller.signal.aborted)
        setFailure({
          message: error instanceof Error ? error.message : "Could not load your workspace.",
          expired: error instanceof APIError && error.status === 401,
        });
    });
    return () => controller.abort();
  }, [session, owner, loadOwner, attempt]);
  if (ready && !configured) {
    return (
      <main className="portal-page" id="main-content">
        <section className="portal-wrap card settings-card">
          <h1>Business accounts need Supabase setup.</h1>
          <p>
            Add the public Supabase URL and publishable key to <code>frontend/.env</code>, and
            configure the matching backend environment.
          </p>
        </section>
      </main>
    );
  }
  if (ready && !session) return <Navigate to="/login" replace />;
  if (!ready || !session || owner?.owner.id !== session.user.id) {
    return (
      <main className="portal-page" id="main-content">
        {failure ? (
          <section className="portal-wrap card settings-card">
            <p role="alert">{failure.message}</p>
            <Button
              onClick={() => (failure.expired ? void signOut() : setAttempt((value) => value + 1))}
            >
              {failure.expired ? "Return to sign in" : "Retry"}
            </Button>
          </section>
        ) : (
          <p role="status">Loading your workspace…</p>
        )}
      </main>
    );
  }
  const onboarding = location.pathname === "/app/onboarding";
  if (!owner.business && !onboarding) return <Navigate to="/app/onboarding" replace />;
  if (owner.business && onboarding) return <Navigate to="/app" replace />;
  return <Outlet />;
}
