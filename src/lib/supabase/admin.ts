import { createClient as createSupabaseClient, type SupabaseClient } from "@supabase/supabase-js";

// No generated Database types exist in this repo; the admin client is used
// only for the pending-signups/auth-admin surface, so it is intentionally
// loosely typed (Database = any) to keep rpc()/from() calls ergonomic.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AdminClient = SupabaseClient<any, any, any>;

let adminClient: AdminClient | null = null;

/**
 * Service-role Supabase client. SERVER ONLY — bypasses RLS.
 * Never import from client components or src/proxy.ts.
 */
export function createAdminClient(): AdminClient {
  if (typeof window !== "undefined") {
    throw new Error("createAdminClient is server-only.");
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceRoleKey) {
    throw new Error("Supabase admin client is not configured.");
  }
  adminClient ??= createSupabaseClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  }) as AdminClient;
  return adminClient;
}
