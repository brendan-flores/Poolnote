import { createClient as createSupabaseClient } from "@supabase/supabase-js";

/**
 * Stateless anonymous client used ONLY for the public read-only RPC
 * `get_public_outing_by_token`. Never used for mutations.
 */
export function createAnonClient() {
  return createSupabaseClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } }
  );
}
