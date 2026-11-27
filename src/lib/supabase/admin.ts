import "server-only";
import { createClient } from "@supabase/supabase-js";
import { serverEnv } from "@/env";

// Service-role client: bypasses RLS. Only for webhooks and server code that has already
// checked who the caller is. Never import from client components ("server-only" enforces it).
export function adminClient() {
  const env = serverEnv();
  return createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
