import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { getOwnerSession, type OwnerSession } from "../api/owner";
import { useLocation } from "react-router";

type SessionContextValue = {
  configured: boolean;
  ready: boolean;
  session: Session | null;
  owner: OwnerSession | null;
  ownerError: string;
  loadOwner: (session: Session, signal?: AbortSignal) => Promise<OwnerSession>;
  signOut: () => Promise<void>;
};

const SessionContext = createContext<SessionContextValue | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [owner, setOwner] = useState<OwnerSession | null>(null);
  const [ownerError, setOwnerError] = useState("");
  const { pathname } = useLocation();
  const requiresAuth = /^\/(login|register|app)(\/|$)/.test(pathname);
  const [started, setStarted] = useState(requiresAuth);
  const [ready, setReady] = useState(false);
  const [client, setClient] = useState<typeof import("./client").supabase>(null);

  useEffect(() => {
    if (requiresAuth) setStarted(true);
  }, [requiresAuth]);

  useEffect(() => {
    if (!started) return;
    let mounted = true;
    let unsubscribe: (() => void) | undefined;
    void import("./client")
      .then(async ({ supabase }) => {
        if (!mounted) return;
        setClient(supabase);
        if (!supabase) return;
        const { data } = supabase.auth.onAuthStateChange((_event, nextSession) => {
          setSession(nextSession);
          if (!nextSession) setOwner(null);
          setOwnerError("");
          setReady(true);
        });
        unsubscribe = () => data.subscription.unsubscribe();
        const result = await supabase.auth.getSession();
        if (mounted) setSession(result.data.session);
      })
      .catch(() => undefined)
      .finally(() => {
        if (mounted) setReady(true);
      });
    return () => {
      mounted = false;
      unsubscribe?.();
    };
  }, [started]);
  const loadOwner = useCallback(async (nextSession: Session, signal?: AbortSignal) => {
    const result = await getOwnerSession(nextSession, signal);
    if (signal?.aborted) return result;
    setOwner(result);
    setOwnerError("");
    return result;
  }, []);

  async function signOut() {
    try {
      if (client) await client.auth.signOut({ scope: "local" });
    } finally {
      setSession(null);
      setOwner(null);
    }
  }

  const value = useMemo(
    () => ({
      configured: Boolean(client),
      ready,
      session,
      owner,
      ownerError,
      loadOwner,
      signOut,
    }),
    [client, ready, session, owner, ownerError, loadOwner],
  );
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession() {
  const value = useContext(SessionContext);
  if (!value) throw new Error("useSession must be used inside SessionProvider.");
  return value;
}
