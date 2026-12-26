"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { isConfirmedUser } from "@/lib/auth/requireConfirmedUser";
import { assertOutingOwner } from "@/lib/auth/assertOutingOwner";
import type { ActionResult } from "./actions";

async function requireUser() {
  if (!isSupabaseConfigured()) throw new Error("Supabase is not configured.");
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) throw new Error("You must be signed in.");
  if (!isConfirmedUser(data.user)) throw new Error("Please verify your email address.");
  return { supabase, user: data.user };
}

export async function setOutingArchivedAction(id: string, archived: boolean): Promise<ActionResult> {
  try {
    const { supabase, user } = await requireUser();
    const owner = await assertOutingOwner(supabase, id, user.id);
    if (!owner.ok) return owner;
    const { error } = await supabase.from("outings").update({ is_archived: archived }).eq("id", id);
    if (error) return { ok: false, error: error.message };
    revalidatePath("/dashboard");
    revalidatePath(`/outings/${id}`);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Failed to update outing." };
  }
}

export async function setOutingSettledAction(outingId: string, settled: boolean): Promise<ActionResult> {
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
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Failed to update settlement." };
  }
}

export async function deleteOutingAction(id: string): Promise<ActionResult> {
  try {
    const { supabase, user } = await requireUser();
    const owner = await assertOutingOwner(supabase, id, user.id);
    if (!owner.ok) return owner;
    const { error } = await supabase.rpc("delete_outing_safe", { p_outing_id: id });
    if (error) return { ok: false, error: error.message };
    revalidatePath("/dashboard");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Failed to delete outing." };
  }
}
