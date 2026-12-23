import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { computeOutingLedger } from "@/lib/ledger";
import { isConfirmedUser } from "@/lib/auth/requireConfirmedUser";
import type {
  Contribution,
  Expense,
  ExpenseSplit,
  Outing,
  OutingMember,
} from "@/types/database";
import { DashboardClient } from "@/components/dashboard/DashboardClient";

export const dynamic = "force-dynamic";

export interface DashboardOuting {
  outing: Omit<Outing, "owner_id">;
  member_count: number;
  pot_remaining_cents: number;
  total_trip_cost_cents: number;
  is_settled: boolean;
}

export default async function DashboardPage() {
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

  const supabase = await createClient();
  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) redirect("/login");
  if (!isConfirmedUser(userData.user)) redirect("/login?error=email_not_confirmed");

  const { data: outings, error } = await supabase
    .from("outings")
    .select("id,title,description,currency_code,currency_symbol,share_token,is_archived,created_at,updated_at")
    .order("updated_at", { ascending: false });

  if (error) {
    return (
      <div className="min-h-screen bg-canvas flex items-center justify-center px-lg">
        <div className="bg-surface border border-outline rounded-xl p-lg max-w-md cool-card-shadow text-center">
          <h1 className="font-headline text-headline-md text-on-surface">Couldn&apos;t load outings</h1>
          <p className="font-body text-body-md text-on-surface-muted mt-sm">{error.message}</p>
        </div>
      </div>
    );
  }

  const outingList = (outings ?? []) as Omit<Outing, "owner_id">[];
  const ids = outingList.map((o) => o.id);

  let members: OutingMember[] = [];
  let contributions: Contribution[] = [];
  let expenses: Expense[] = [];
  let splits: ExpenseSplit[] = [];

  if (ids.length > 0) {
    const [m, c, e, s] = await Promise.all([
      supabase.from("outing_members").select("*").in("outing_id", ids),
      supabase.from("contributions").select("*").in("outing_id", ids),
      supabase.from("expenses").select("*").in("outing_id", ids),
      supabase.from("expense_splits").select("*").in("outing_id", ids),
    ]);
    members = (m.data ?? []) as OutingMember[];
    contributions = (c.data ?? []) as Contribution[];
    expenses = (e.data ?? []) as Expense[];
    splits = (s.data ?? []) as ExpenseSplit[];
  }

  const dashboardOutings: DashboardOuting[] = outingList.map((outing) => {
    const ledger = computeOutingLedger({
      members: members.filter((m) => m.outing_id === outing.id),
      contributions: contributions.filter((c) => c.outing_id === outing.id),
      expenses: expenses.filter((e) => e.outing_id === outing.id),
      expenseSplits: splits.filter((s) => s.outing_id === outing.id),
    });
    return {
      outing,
      member_count: ledger.member_standings.length,
      pot_remaining_cents: ledger.pot_cash_remaining_cents,
      total_trip_cost_cents: ledger.total_trip_cost_cents,
      is_settled: ledger.is_settled,
    };
  });

  const { data: authData } = await supabase.auth.getUser();
  const user = authData.user;
  const displayName =
    (user?.user_metadata?.full_name as string | undefined) ??
    user?.email?.split("@")[0] ??
    "Account";

  return (
    <DashboardClient
      outings={dashboardOutings}
      userName={displayName}
      userEmail={user?.email ?? ""}
      userInitials={displayName.slice(0, 2).toUpperCase()}
    />
  );
}
