import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { computeOutingLedger } from "@/lib/ledger";
import { isConfirmedUser } from "@/lib/auth/requireConfirmedUser";
import { OutingWorkspace } from "@/components/outing/OutingWorkspace";
import type {
  Contribution,
  ContributionCoverage,
  Expense,
  ExpenseSplit,
  Outing,
  OutingMember,
} from "@/types/database";

export const dynamic = "force-dynamic";

export default async function OutingPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  if (!isSupabaseConfigured()) {
    return (
      <div className="min-h-screen bg-canvas flex items-center justify-center px-lg">
        <div className="bg-surface border border-outline rounded-xl p-lg max-w-md cool-card-shadow text-center">
          <h1 className="font-headline text-headline-md text-on-surface">Supabase not configured</h1>
          <p className="font-body text-body-md text-on-surface-muted mt-sm">
            Add <code className="font-mono text-mono-sm">NEXT_PUBLIC_SUPABASE_URL</code> and{" "}
            <code className="font-mono text-mono-sm">NEXT_PUBLIC_SUPABASE_ANON_KEY</code> to{" "}
            <code className="font-mono text-mono-sm">.env.local</code>, then restart the dev server.
          </p>
        </div>
      </div>
    );
  }

  const { id } = await params;
  const supabase = await createClient();
  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) redirect("/login");
  if (!isConfirmedUser(userData.user)) redirect("/login?error=email_not_confirmed");

  const { data: outing, error: outingError } = await supabase
    .from("outings")
    .select("id,title,description,currency_code,currency_symbol,share_token,is_archived,settled_at,created_at,updated_at")
    .eq("id", id)
    .maybeSingle();

  if (outingError) {
    return (
      <div className="min-h-screen bg-canvas flex items-center justify-center px-lg">
        <div className="bg-surface border border-outline rounded-xl p-lg max-w-md cool-card-shadow text-center">
          <h1 className="font-headline text-headline-md text-on-surface">Couldn&apos;t load outing</h1>
          <p className="font-body text-body-md text-on-surface-muted mt-sm">{outingError.message}</p>
        </div>
      </div>
    );
  }
  if (!outing) notFound();

  const [membersRes, contributionsRes, coveragesRes, expensesRes, splitsRes] = await Promise.all([
    supabase.from("outing_members").select("id,outing_id,name,sort_order,created_at").eq("outing_id", id).order("sort_order"),
    supabase.from("contributions").select("id,outing_id,member_id,amount_cents,payment_method,destination,note,contributed_at,created_at").eq("outing_id", id),
    supabase.from("contribution_coverages").select("id,outing_id,covered_by_member_id,covered_for_member_id,amount_cents,payment_method,note,covered_at,repaid_at,created_at").eq("outing_id", id).order("covered_at", { ascending: false }).order("created_at", { ascending: false }),
    supabase.from("expenses").select("id,outing_id,title,category,amount_cents,paid_by_member_id,split_type,note,spent_at,created_at").eq("outing_id", id),
    supabase.from("expense_splits").select("id,outing_id,expense_id,member_id,share_cents").eq("outing_id", id),
  ]);

  const members = (membersRes.data ?? []) as OutingMember[];
  const contributions = (contributionsRes.data ?? []) as Contribution[];
  const contributionCoverages = (coveragesRes.data ?? []) as ContributionCoverage[];
  const expenses = (expensesRes.data ?? []) as Expense[];
  const splits = (splitsRes.data ?? []) as ExpenseSplit[];

  const ledger = computeOutingLedger({ members, contributions, contributionCoverages, expenses, expenseSplits: splits });

  return (
    <OutingWorkspace
      outing={outing as Outing}
      members={members}
      contributions={contributions}
      contributionCoverages={contributionCoverages}
      expenses={expenses}
      splits={splits}
      ledger={ledger}
    />
  );
}
