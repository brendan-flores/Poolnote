"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { isConfirmedUser } from "@/lib/auth/requireConfirmedUser";
import { assertOutingOwner } from "@/lib/auth/assertOutingOwner";
import { getCurrencyPreset } from "@/lib/currency";
import {
  validateCurrencyCode,
  validateDescription,
  validateMemberDrafts,
  validateOutingTitle,
  validateUsername,
} from "@/lib/validation";
import type { CurrencyCode, MemberDraft } from "@/types/database";

async function requireUser() {
  if (!isSupabaseConfigured()) throw new Error("Supabase is not configured.");
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) throw new Error("You must be signed in.");
  if (!isConfirmedUser(data.user)) throw new Error("Please verify your email address.");
  return { supabase, user: data.user };
}

export type ActionResult = { ok: true; id?: string } | { ok: false; error: string };

export async function createOuting(input: {
  title: string;
  description?: string;
  currency_code: string;
  member_names?: string[];
  members?: MemberDraft[];
}): Promise<ActionResult> {
  const titleError = validateOutingTitle(input.title);
  if (titleError) return { ok: false, error: titleError };
  const descError = validateDescription(input.description);
  if (descError) return { ok: false, error: descError };
  if (!validateCurrencyCode(input.currency_code)) return { ok: false, error: "Invalid currency." };

  // Back-compat: legacy callers pass plain member_names (all guests).
  const drafts = validateMemberDrafts(
    input.members ?? (input.member_names ?? []).map((name) => ({ name, user_id: null }))
  );
  if (!drafts.ok) return { ok: false, error: drafts.error };

  try {
    const { supabase } = await requireUser();
    const preset = getCurrencyPreset(input.currency_code as CurrencyCode);
    const { data, error } = await supabase.rpc("create_outing_with_member_entries", {
      p_title: input.title.trim(),
      p_description: input.description?.trim() || null,
      p_currency_code: preset.code,
      p_currency_symbol: preset.symbol,
      p_members: drafts.value.map((m) => ({ name: m.name, user_id: m.user_id ?? null })),
    });
    if (error) return { ok: false, error: error.message };
    revalidatePath("/dashboard");
    return { ok: true, id: data as string };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Failed to create outing." };
  }
}

export async function updateOuting(input: {
  id: string;
  title: string;
  description?: string;
  currency_code: string;
}): Promise<ActionResult> {
  const titleError = validateOutingTitle(input.title);
  if (titleError) return { ok: false, error: titleError };
  const descError = validateDescription(input.description);
  if (descError) return { ok: false, error: descError };
  if (!validateCurrencyCode(input.currency_code)) return { ok: false, error: "Invalid currency." };

  try {
    const { supabase, user } = await requireUser();
    const owner = await assertOutingOwner(supabase, input.id, user.id);
    if (!owner.ok) return owner;
    const preset = getCurrencyPreset(input.currency_code as CurrencyCode);
    const { error } = await supabase
      .from("outings")
      .update({
        title: input.title.trim(),
        description: input.description?.trim() || null,
        currency_code: preset.code,
        currency_symbol: preset.symbol,
      })
      .eq("id", input.id);
    if (error) return { ok: false, error: error.message };
    revalidatePath("/dashboard");
    revalidatePath(`/outings/${input.id}`);
    return { ok: true, id: input.id };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Failed to update outing." };
  }
}

export async function setOutingArchived(id: string, archived: boolean): Promise<ActionResult> {
  try {
    const { supabase, user } = await requireUser();
    const owner = await assertOutingOwner(supabase, id, user.id);
    if (!owner.ok) return owner;
    const { error } = await supabase.from("outings").update({ is_archived: archived }).eq("id", id);
    if (error) return { ok: false, error: error.message };
    revalidatePath("/dashboard");
    revalidatePath(`/outings/${id}`);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Failed to update outing." };
  }
}

export async function setOutingSettled(outingId: string, settled: boolean): Promise<ActionResult> {
  if (!outingId || typeof outingId !== "string") {
    return { ok: false, error: "Invalid outing." };
  }
  try {
    const { supabase, user } = await requireUser();
    const owner = await assertOutingOwner(supabase, outingId, user.id);
    if (!owner.ok) return owner;
    const { error } = await supabase
      .from("outings")
      .update({ settled_at: settled ? new Date().toISOString() : null })
      .eq("id", outingId);
    if (error) return { ok: false, error: error.message };
    revalidatePath("/dashboard");
    revalidatePath(`/outings/${outingId}`);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Failed to update settlement." };
  }
}

export async function deleteOuting(id: string): Promise<ActionResult> {
  try {
    const { supabase, user } = await requireUser();
    const owner = await assertOutingOwner(supabase, id, user.id);
    if (!owner.ok) return owner;
    const { error } = await supabase.rpc("delete_outing_safe", { p_outing_id: id });
    if (error) return { ok: false, error: error.message };
    revalidatePath("/dashboard");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Failed to delete outing." };
  }
}

export async function updateAccountProfile(input: {
  full_name?: string | null;
  username?: string | null;
}): Promise<ActionResult> {
  const fullName = input.full_name?.trim() ?? "";
  if (fullName.length > 100) {
    return { ok: false, error: "Full name must be 100 characters or fewer." };
  }

  const rawUsername = input.username ?? "";
  let username: string | null = null;
  if (rawUsername.trim().length > 0) {
    const result = validateUsername(rawUsername);
    if (!result.ok) return { ok: false, error: result.error };
    username = result.value;
  }

  try {
    const { supabase, user } = await requireUser();

    const { error: profileError } = await supabase.from("profiles").upsert(
      {
        id: user.id,
        full_name: fullName.length > 0 ? fullName : null,
        username,
      },
      { onConflict: "id" }
    );
    if (profileError) {
      if (profileError.code === "23505") {
        return { ok: false, error: "That username is already taken." };
      }
      return { ok: false, error: profileError.message };
    }

    // Keep auth metadata in sync so the signup trigger/backfill stays accurate.
    const { error: metaError } = await supabase.auth.updateUser({
      data: {
        ...(user.user_metadata ?? {}),
        full_name: fullName.length > 0 ? fullName : null,
        username,
      },
    });
    if (metaError) {
      console.error("updateAccountProfile: auth metadata sync failed", metaError);
    }

    revalidatePath("/dashboard");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Failed to update profile." };
  }
}

export interface PoolnoteUserResult {
  id: string;
  username: string | null;
  full_name: string | null;
}

export async function searchPoolnoteUsers(
  query: string
): Promise<{ ok: true; users: PoolnoteUserResult[] } | { ok: false; error: string }> {
  try {
    const { supabase } = await requireUser();
    const { data, error } = await supabase.rpc("search_poolnote_users", {
      p_query: query,
      p_limit: 8,
    });
    if (error) return { ok: false, error: error.message };
    return { ok: true, users: (data ?? []) as PoolnoteUserResult[] };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Search failed." };
  }
}

export async function signOut(): Promise<void> {
  if (!isSupabaseConfigured()) redirect("/login");
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

