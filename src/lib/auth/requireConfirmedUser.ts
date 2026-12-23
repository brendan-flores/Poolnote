import type { SupabaseClient, User } from "@supabase/supabase-js";

/**
 * Defense-in-depth: Supabase sessions can exist for users whose email was
 * never confirmed (e.g. signUp via the public anon key, or legacy rows).
 * Protected routes/actions must require email_confirmed_at.
 */
export function isConfirmedUser(
  user: Pick<User, "email_confirmed_at"> | null | undefined
): boolean {
  return Boolean(user && user.email_confirmed_at);
}

export async function getConfirmedUser(supabase: SupabaseClient): Promise<User | null> {
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user || !isConfirmedUser(data.user)) return null;
  return data.user;
}
