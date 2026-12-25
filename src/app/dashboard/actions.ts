"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { isConfirmedUser } from "@/lib/auth/requireConfirmedUser";
import { getCurrencyPreset } from "@/lib/currency";
import {
  validateCurrencyCode,
  validateDescription,
  validateOutingTitle,
} from "@/lib/validation";
import type { CurrencyCode } from "@/types/database";

async function requireUser() {
  if (!isSupabaseConfigured()) throw new Error("Supabase is not configured.");
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) throw new Error("You must be signed in.");
  if (!isConfirmedUser(data.user)) throw new Error("Please verify your email address.");
  return supabase;
}

export type ActionResult = { ok: true; id?: string } | { ok: false; error: string };

export async function createOuting(input: {
  title: string;
  description?: string;
  currency_code: string;
  member_names?: string[];
}): Promise<ActionResult> {
  const titleError = validateOutingTitle(input.title);
  if (titleError) return { ok: false, error: titleError };
  const descError = validateDescription(input.description);
  if (descError) return { ok: false, error: descError };
  if (!validateCurrencyCode(input.currency_code)) return { ok: false, error: "Invalid currency." };

  const members = (input.member_names ?? [])
    .map((n) => n.trim())
    .filter((n) => n.length > 0 && n.length <= 50)
    .slice(0, 50);

  try {
    const supabase = await requireUser();
    const preset = getCurrencyPreset(input.currency_code as CurrencyCode);
    const { data, error } = await supabase.rpc("create_outing_with_members", {
      p_title: input.title.trim(),
      p_description: input.description?.trim() || null,
      p_currency_code: preset.code,
      p_currency_symbol: preset.symbol,
      p_member_names: members.length > 0 ? members : null,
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
    const supabase = await requireUser();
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
    const supabase = await requireUser();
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
    const supabase = await requireUser();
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
    const supabase = await requireUser();
    const { error } = await supabase.rpc("delete_outing_safe", { p_outing_id: id });
    if (error) return { ok: false, error: error.message };
    revalidatePath("/dashboard");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Failed to delete outing." };
  }
}

export async function signOut(): Promise<void> {
  if (!isSupabaseConfigured()) redirect("/login");
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

