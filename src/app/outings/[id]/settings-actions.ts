"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { isConfirmedUser } from "@/lib/auth/requireConfirmedUser";
import type { ActionResult } from "./actions";

async function requireUser() {
  if (!isSupabaseConfigured()) throw new Error("Supabase is not configured.");
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) throw new Error("You must be signed in.");
  if (!isConfirmedUser(data.user)) throw new Error("Please verify your email address.");
  return supabase;
}

export async function setOutingArchivedAction(id: string, archived: boolean): Promise<ActionResult> {
  try {
    const supabase = await requireUser();
    const { error } = await supabase.from("outings").update({ is_archived: archived }).eq("id", id);
    if (error) return { ok: false, error: error.message };
    revalidatePath("/dashboard");
    revalidatePath(`/outings/${id}`);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Failed to update outing." };
  }
}

export async function deleteOutingAction(id: string): Promise<ActionResult> {
  try {
    const supabase = await requireUser();
    const { error } = await supabase.rpc("delete_outing_safe", { p_outing_id: id });
    if (error) return { ok: false, error: error.message };
    revalidatePath("/dashboard");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Failed to delete outing." };
  }
}
