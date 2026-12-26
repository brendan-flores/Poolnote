"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { isConfirmedUser } from "@/lib/auth/requireConfirmedUser";
import { parseMajorToMinor } from "@/lib/currency";
import {
  reconcileFundAccountLink,
  validateDestination,
  validateHolderName,
  validateMemberName,
  validateNote,
  validatePaymentMethod,
} from "@/lib/validation";
import type {
  CoveragePaymentMethod,
  CurrencyCode,
  ExpenseCategory,
  ExpenseSplitInput,
  OutingFundAccount,
  SplitType,
} from "@/types/database";
import { isValidISODate } from "@/lib/dates";
import { assertOutingOwner } from "@/lib/auth/assertOutingOwner";
import { validateMemberDrafts } from "@/lib/validation";

export type ActionResult = { ok: true; id?: string } | { ok: false; error: string };

const COVERAGE_PAYMENT_METHODS: CoveragePaymentMethod[] = ["GCash", "Maya", "Cash", "Bank Transfer", "Other"];
const CATEGORIES: ExpenseCategory[] = [
  "Food & Drinks", "Transport", "Accommodation", "Activities", "Supplies", "General", "Other",
];

async function requireUser() {
  if (!isSupabaseConfigured()) throw new Error("Supabase is not configured.");
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) throw new Error("You must be signed in.");
  if (!isConfirmedUser(data.user)) throw new Error("Please verify your email address.");
  return { supabase, user: data.user };
}

function revalidateOuting(outingId: string) {
  revalidatePath("/dashboard");
  revalidatePath(`/outings/${outingId}`);
}

// ---------------------------------------------------------------------------
// Members
// ---------------------------------------------------------------------------

export async function addMember(input: {
  outingId: string;
  name: string;
  user_id?: string | null;
}): Promise<ActionResult> {
  const drafts = validateMemberDrafts([
    { name: input.name, user_id: input.user_id ?? null },
  ]);
  if (!drafts.ok) return { ok: false, error: drafts.error };
  const draft = drafts.value[0];
  try {
    const { supabase, user } = await requireUser();
    const owner = await assertOutingOwner(supabase, input.outingId, user.id);
    if (!owner.ok) return owner;

    const { data: last } = await supabase
      .from("outing_members")
      .select("sort_order")
      .eq("outing_id", input.outingId)
      .order("sort_order", { ascending: false })
      .limit(1)
      .maybeSingle();
    const { error } = await supabase.from("outing_members").insert({
      outing_id: input.outingId,
      name: draft.name,
      user_id: draft.user_id ?? null,
      sort_order: (last?.sort_order ?? -1) + 1,
    });
    if (error) {
      if (error.code === "23505") {
        return { ok: false, error: "This user is already a member of this outing." };
      }
      return { ok: false, error: error.message };
    }
    revalidateOuting(input.outingId);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Failed to add member." };
  }
}

export async function renameMember(memberId: string, outingId: string, name: string): Promise<ActionResult> {
  const err = validateMemberName(name);
  if (err) return { ok: false, error: err };
  try {
    const { supabase, user } = await requireUser();
    const owner = await assertOutingOwner(supabase, outingId, user.id);
    if (!owner.ok) return owner;
    const { error } = await supabase
      .from("outing_members")
      .update({ name: name.trim() })
      .eq("id", memberId)
      .eq("outing_id", outingId);
    if (error) return { ok: false, error: error.message };
    revalidateOuting(outingId);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Failed to rename member." };
  }
}

export async function deleteMember(memberId: string, outingId: string): Promise<ActionResult> {
  try {
    const { supabase, user } = await requireUser();
    const owner = await assertOutingOwner(supabase, outingId, user.id);
    if (!owner.ok) return owner;

    const [contribs, paidExpenses, splits, coverages, heldContribs, heldAccounts] = await Promise.all([
      supabase.from("contributions").select("id", { count: "exact", head: true }).eq("member_id", memberId),
      supabase.from("expenses").select("id", { count: "exact", head: true }).eq("paid_by_member_id", memberId),
      supabase.from("expense_splits").select("id", { count: "exact", head: true }).eq("member_id", memberId),
      supabase
        .from("contribution_coverages")
        .select("id", { count: "exact", head: true })
        .eq("outing_id", outingId)
        .or(`covered_by_member_id.eq.${memberId},covered_for_member_id.eq.${memberId}`),
      supabase
        .from("contributions")
        .select("id", { count: "exact", head: true })
        .eq("outing_id", outingId)
        .eq("holder_member_id", memberId),
      supabase
        .from("outing_fund_accounts")
        .select("id", { count: "exact", head: true })
        .eq("outing_id", outingId)
        .eq("holder_member_id", memberId),
    ]);

    const linked =
      (contribs.count ?? 0) +
      (paidExpenses.count ?? 0) +
      (splits.count ?? 0) +
      (coverages.count ?? 0) +
      (heldContribs.count ?? 0) +
      (heldAccounts.count ?? 0);
    if (linked > 0) {
      return {
        ok: false,
        error: `This member has ${linked} linked record${linked === 1 ? "" : "s"} (contributions, coverages, expenses, fund accounts, or money-holder links). Edit or remove those first.`,
      };
    }

    const { error } = await supabase
      .from("outing_members")
      .delete()
      .eq("id", memberId)
      .eq("outing_id", outingId);
    if (error) return { ok: false, error: error.message };
    revalidateOuting(outingId);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Failed to remove member." };
  }
}

// ---------------------------------------------------------------------------
// Contributions
// ---------------------------------------------------------------------------

export async function saveContribution(input: {
  outing_id: string;
  contribution_id?: string | null;
  member_id: string;
  amount_input: string;
  currency_code: CurrencyCode;
  payment_method: string;
  destination?: string | null;
  fund_account_id?: string | null;
  holder_member_id?: string | null;
  holder_name?: string | null;
  note?: string;
  contributed_at: string;
}): Promise<ActionResult> {
  const amount = parseMajorToMinor(input.amount_input, input.currency_code);
  if (amount === null || amount <= 0) return { ok: false, error: "Enter a valid amount greater than zero." };
  const methodResult = validatePaymentMethod(input.payment_method);
  if (!methodResult.ok) return { ok: false, error: methodResult.error };
  const holderNameResult = validateHolderName(input.holder_name);
  if (!holderNameResult.ok) return { ok: false, error: holderNameResult.error };
  // A linked member holder always wins; free-text is cleared.
  const holderMemberId = input.holder_member_id ?? null;
  const holderName = holderMemberId ? null : holderNameResult.value;
  let fundAccountId = input.fund_account_id ?? null;
  if (!isValidISODate(input.contributed_at)) return { ok: false, error: "Invalid date." };
  const noteErr = validateNote(input.note);
  if (noteErr) return { ok: false, error: noteErr };

  try {
    const { supabase, user } = await requireUser();
    const owner = await assertOutingOwner(supabase, input.outing_id, user.id);
    if (!owner.ok) return owner;

    // Resolve the destination: explicit value wins, else derive from the
    // selected fund account's label.
    let destination = input.destination?.trim() ?? "";
    if (fundAccountId) {
      const { data: account } = await supabase
        .from("outing_fund_accounts")
        .select("id,account_label")
        .eq("id", fundAccountId)
        .eq("outing_id", input.outing_id)
        .maybeSingle();
      if (!account) return { ok: false, error: "Selected account not found for this outing." };
      const reconciled = reconcileFundAccountLink({
        fundAccountId,
        destination,
        accountLabel: account.account_label,
      });
      fundAccountId = reconciled.fundAccountId;
      destination = reconciled.destination;
    }
    if (!destination) return { ok: false, error: "Select a destination." };
    const destinationResult = validateDestination(destination);
    if (!destinationResult.ok || destinationResult.value === null) {
      return { ok: false, error: destinationResult.ok ? "Destination is required." : destinationResult.error };
    }
    const finalDestination = destinationResult.value;

    if (holderMemberId) {
      const { data: holderMember } = await supabase
        .from("outing_members")
        .select("id")
        .eq("id", holderMemberId)
        .eq("outing_id", input.outing_id)
        .maybeSingle();
      if (!holderMember) return { ok: false, error: "Selected holder is not a member of this outing." };
    }

    const row = {
      outing_id: input.outing_id,
      member_id: input.member_id,
      amount_cents: amount,
      payment_method: methodResult.value,
      destination: finalDestination,
      fund_account_id: fundAccountId,
      holder_member_id: holderMemberId,
      holder_name: holderName,
      note: input.note?.trim() || null,
      contributed_at: input.contributed_at,
    };
    const { error } = input.contribution_id
      ? await supabase.from("contributions").update(row).eq("id", input.contribution_id).eq("outing_id", input.outing_id)
      : await supabase.from("contributions").insert(row);
    if (error) return { ok: false, error: error.message };
    revalidateOuting(input.outing_id);
    revalidatePath(`/s/${input.outing_id}`); // harmless; public path revalidates by token elsewhere
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Failed to save contribution." };
  }
}

export async function deleteContribution(contributionId: string, outingId: string): Promise<ActionResult> {
  try {
    const { supabase, user } = await requireUser();
    const owner = await assertOutingOwner(supabase, outingId, user.id);
    if (!owner.ok) return owner;
    const { error } = await supabase
      .from("contributions")
      .delete()
      .eq("id", contributionId)
      .eq("outing_id", outingId);
    if (error) return { ok: false, error: error.message };
    revalidateOuting(outingId);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Failed to delete contribution." };
  }
}

// ---------------------------------------------------------------------------
// Fund accounts (per-outing bank / e-wallet accounts)
// ---------------------------------------------------------------------------

export async function saveFundAccount(input: {
  outing_id: string;
  account_label: string;
  holder_member_id?: string | null;
  holder_name?: string | null;
}): Promise<
  { ok: true; account: OutingFundAccount } | { ok: false; error: string }
> {
  const accountLabel = input.account_label.trim();
  if (accountLabel.length < 1 || accountLabel.length > 80) {
    return { ok: false, error: "Account label must be 1–80 characters." };
  }
  const holderMemberId = input.holder_member_id ?? null;
  const holderNameResult = validateHolderName(input.holder_name);
  if (!holderNameResult.ok) return { ok: false, error: holderNameResult.error };
  const holderName = holderMemberId ? null : holderNameResult.value;

  try {
    const { supabase, user } = await requireUser();
    const owner = await assertOutingOwner(supabase, input.outing_id, user.id);
    if (!owner.ok) return owner;

    if (holderMemberId) {
      const { data: holderMember } = await supabase
        .from("outing_members")
        .select("id")
        .eq("id", holderMemberId)
        .eq("outing_id", input.outing_id)
        .maybeSingle();
      if (!holderMember) {
        return { ok: false, error: "Selected holder is not a member of this outing." };
      }
    }

    const { data, error } = await supabase
      .from("outing_fund_accounts")
      .insert({
        outing_id: input.outing_id,
        account_label: accountLabel,
        holder_member_id: holderMemberId,
        holder_name: holderName,
      })
      .select("id,outing_id,account_label,holder_member_id,holder_name,created_at")
      .single();
    if (error) {
      if (error.code === "23505") {
        return {
          ok: false,
          error: "That account and holder pair is already tracked for this outing.",
        };
      }
      return { ok: false, error: error.message };
    }
    revalidateOuting(input.outing_id);
    return { ok: true, account: data as OutingFundAccount };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Failed to save account." };
  }
}

export async function deleteFundAccount(input: {
  outing_id: string;
  fund_account_id: string;
}): Promise<ActionResult> {
  try {
    const { supabase, user } = await requireUser();
    const owner = await assertOutingOwner(supabase, input.outing_id, user.id);
    if (!owner.ok) return owner;

    const { count } = await supabase
      .from("contributions")
      .select("id", { count: "exact", head: true })
      .eq("outing_id", input.outing_id)
      .eq("fund_account_id", input.fund_account_id);
    if ((count ?? 0) > 0) {
      return {
        ok: false,
        error: `This account is referenced by ${count} contribution${count === 1 ? "" : "s"}. Edit or remove those first.`,
      };
    }

    const { error } = await supabase
      .from("outing_fund_accounts")
      .delete()
      .eq("id", input.fund_account_id)
      .eq("outing_id", input.outing_id);
    if (error) return { ok: false, error: error.message };
    revalidateOuting(input.outing_id);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Failed to delete account." };
  }
}

// ---------------------------------------------------------------------------
// Contribution coverages
// ---------------------------------------------------------------------------

export async function saveContributionCoverage(input: {
  outing_id: string;
  coverage_id?: string | null;
  covered_by_member_id: string;
  covered_for_member_id: string;
  amount_input: string;
  currency_code: CurrencyCode;
  payment_method: CoveragePaymentMethod;
  note?: string;
  covered_at: string;
}): Promise<ActionResult> {
  if (!input.covered_by_member_id || !input.covered_for_member_id) {
    return { ok: false, error: "Select both members." };
  }
  if (input.covered_by_member_id === input.covered_for_member_id) {
    return { ok: false, error: "A member cannot cover their own share." };
  }
  const amount = parseMajorToMinor(input.amount_input, input.currency_code);
  if (amount === null || amount <= 0) return { ok: false, error: "Enter a valid amount greater than zero." };
  if (!COVERAGE_PAYMENT_METHODS.includes(input.payment_method)) return { ok: false, error: "Invalid payment method." };
  if (!isValidISODate(input.covered_at)) return { ok: false, error: "Invalid date." };
  const noteErr = validateNote(input.note);
  if (noteErr) return { ok: false, error: noteErr };

  try {
    const { supabase, user } = await requireUser();
    const owner = await assertOutingOwner(supabase, input.outing_id, user.id);
    if (!owner.ok) return owner;
    const row = {
      outing_id: input.outing_id,
      covered_by_member_id: input.covered_by_member_id,
      covered_for_member_id: input.covered_for_member_id,
      amount_cents: amount,
      payment_method: input.payment_method,
      note: input.note?.trim() || null,
      covered_at: input.covered_at,
    };
    const { data, error } = input.coverage_id
      ? await supabase
          .from("contribution_coverages")
          .update(row)
          .eq("id", input.coverage_id)
          .eq("outing_id", input.outing_id)
          .select("id")
          .single()
      : await supabase
          .from("contribution_coverages")
          .insert(row)
          .select("id")
          .single();
    if (error) return { ok: false, error: error.message };
    revalidateOuting(input.outing_id);
    return { ok: true, id: data?.id as string | undefined };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Failed to save coverage." };
  }
}

export async function toggleContributionCoverageRepaid(
  outingId: string,
  coverageId: string,
  repaid: boolean
): Promise<ActionResult> {
  try {
    const { supabase, user } = await requireUser();
    const owner = await assertOutingOwner(supabase, outingId, user.id);
    if (!owner.ok) return owner;
    const { error } = await supabase
      .from("contribution_coverages")
      .update({ repaid_at: repaid ? new Date().toISOString() : null })
      .eq("id", coverageId)
      .eq("outing_id", outingId);
    if (error) return { ok: false, error: error.message };
    revalidateOuting(outingId);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Failed to update coverage." };
  }
}

export async function deleteContributionCoverage(
  outingId: string,
  coverageId: string
): Promise<ActionResult> {
  try {
    const { supabase, user } = await requireUser();
    const owner = await assertOutingOwner(supabase, outingId, user.id);
    if (!owner.ok) return owner;
    const { error } = await supabase
      .from("contribution_coverages")
      .delete()
      .eq("id", coverageId)
      .eq("outing_id", outingId);
    if (error) return { ok: false, error: error.message };
    revalidateOuting(outingId);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Failed to delete coverage." };
  }
}

// ---------------------------------------------------------------------------
// Expenses
// ---------------------------------------------------------------------------

export async function saveExpense(input: {
  outing_id: string;
  expense_id?: string | null;
  title: string;
  category: ExpenseCategory;
  amount_input: string;
  currency_code: CurrencyCode;
  paid_by_member_id: string | null;
  split_type: SplitType;
  note?: string;
  spent_at: string;
  splits: ExpenseSplitInput[];
}): Promise<ActionResult> {
  const title = input.title.trim();
  if (title.length < 1 || title.length > 80) return { ok: false, error: "Title must be 1–80 characters." };
  if (!CATEGORIES.includes(input.category)) return { ok: false, error: "Invalid category." };
  const amount = parseMajorToMinor(input.amount_input, input.currency_code);
  if (amount === null || amount <= 0) return { ok: false, error: "Enter a valid amount greater than zero." };
  if (!isValidISODate(input.spent_at)) return { ok: false, error: "Invalid date." };
  const noteErr = validateNote(input.note);
  if (noteErr) return { ok: false, error: noteErr };
  if (!["equal", "selected", "custom"].includes(input.split_type)) return { ok: false, error: "Invalid split type." };

  try {
    const { supabase, user } = await requireUser();
    const owner = await assertOutingOwner(supabase, input.outing_id, user.id);
    if (!owner.ok) return owner;
    const { data, error } = await supabase.rpc("save_expense_with_splits", {
      p_outing_id: input.outing_id,
      p_expense_id: input.expense_id ?? null,
      p_title: title,
      p_category: input.category,
      p_amount_cents: amount,
      p_paid_by_member_id: input.paid_by_member_id,
      p_split_type: input.split_type,
      p_note: input.note?.trim() || null,
      p_spent_at: input.spent_at,
      p_splits: input.splits,
    });
    if (error) return { ok: false, error: error.message };
    revalidateOuting(input.outing_id);
    return { ok: true, id: data as string };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Failed to save expense." };
  }
}

export async function deleteExpense(expenseId: string, outingId: string): Promise<ActionResult> {
  try {
    const { supabase, user } = await requireUser();
    const owner = await assertOutingOwner(supabase, outingId, user.id);
    if (!owner.ok) return owner;
    const { error } = await supabase
      .from("expenses")
      .delete()
      .eq("id", expenseId)
      .eq("outing_id", outingId);
    if (error) return { ok: false, error: error.message };
    revalidateOuting(outingId);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Failed to delete expense." };
  }
}

// ---------------------------------------------------------------------------
// Share token
// ---------------------------------------------------------------------------

export async function regenerateShareToken(outingId: string): Promise<ActionResult> {
  try {
    const { supabase, user } = await requireUser();
    const owner = await assertOutingOwner(supabase, outingId, user.id);
    if (!owner.ok) return owner;
    const { data, error } = await supabase.rpc("regenerate_outing_share_token", {
      p_outing_id: outingId,
    });
    if (error) return { ok: false, error: error.message };
    revalidateOuting(outingId);
    return { ok: true, id: data as string };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Failed to regenerate link." };
  }
}
