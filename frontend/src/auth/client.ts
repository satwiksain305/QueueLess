import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL?.trim();
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim();

// The SDK owns refresh/session handling while the app is open. Tokens remain in
// memory only; no password, access token or refresh token is written to storage.
export const supabase =
  url && publishableKey
    ? createClient(url, publishableKey, {
        auth: {
          autoRefreshToken: true,
          persistSession: false,
          detectSessionInUrl: true,
        },
      })
    : null;
