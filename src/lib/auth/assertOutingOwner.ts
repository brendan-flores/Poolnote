import type { SupabaseClient } from "@supabase/supabase-js";

export const OUTING_OWNER_ERROR = "Only the outing organizer can modify this outing.";

/**
 * Explicit owner check for server actions. RLS already blocks writes, but a
 * non-owner UPDATE/DELETE can silently match 0 rows — this turns that into a
 * clear error before the mutation runs.
 */
export async function assertOutingOwner(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: SupabaseClient<any, any, any>,
  outingId: string,
  userId: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  const { data, error } = await supabase
    .from("outings")
    .select("owner_id")
    .eq("id", outingId)
    .maybeSingle();
  if (error) return { ok: false, error: error.message };
  const ownerId = (data as { owner_id?: string | null } | null)?.owner_id ?? null;
  if (ownerId !== userId) {
    return { ok: false, error: OUTING_OWNER_ERROR };
  }
  return { ok: true };
}
