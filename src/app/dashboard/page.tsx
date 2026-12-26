import { ViewTransition } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { computeOutingLedger } from "@/lib/ledger";
import { isConfirmedUser } from "@/lib/auth/requireConfirmedUser";
import { isJoinedActivityCandidate } from "@/lib/joined-outings";
import { summarizeTopFundHolder } from "@/lib/validation";
import type {
  Contribution,
  ContributionCoverage,
  Expense,
  ExpenseSplit,
  JoinedOutingSummary,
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
  is_auto_settled: boolean;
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
  const user = userData.user;
  if (!user) redirect("/login");
  if (!isConfirmedUser(user)) redirect("/login?error=email_not_confirmed");

  // RLS now returns outings the user owns OR joined — scope explicitly.
  const { data: outings, error } = await supabase
    .from("outings")
    .select("id,title,description,currency_code,currency_symbol,share_token,is_archived,settled_at,created_at,updated_at")
    .eq("owner_id", user.id)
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
  const ownedIds = new Set(outingList.map((o) => o.id));

  // Joined Activities: outings where the user is a linked member but not the
  // owner. Archived joined outings are excluded; owned outings never appear.
  const { data: myMemberships } = await supabase
    .from("outing_members")
    .select("outing_id")
    .eq("user_id", user.id);
  const joinedCandidateIds = Array.from(
    new Set(
      ((myMemberships ?? []) as { outing_id: string }[])
        .map((m) => m.outing_id)
        .filter((oid) => !ownedIds.has(oid))
    )
  );

  let joinedRows: (Omit<Outing, "owner_id"> & { owner_id: string | null })[] = [];
  if (joinedCandidateIds.length > 0) {
    const { data: joinedOutingsData } = await supabase
      .from("outings")
      .select("id,owner_id,title,description,currency_code,currency_symbol,share_token,is_archived,settled_at,created_at,updated_at")
      .in("id", joinedCandidateIds)
      .eq("is_archived", false);
    joinedRows = ((joinedOutingsData ?? []) as (Omit<Outing, "owner_id"> & { owner_id: string | null })[])
      .filter((o) => isJoinedActivityCandidate(o, user.id));
  }

  const joinedIds = joinedRows.map((o) => o.id);
  const ids = [...ownedIds, ...joinedIds];

  let members: OutingMember[] = [];
  let contributions: Contribution[] = [];
  let contributionCoverages: ContributionCoverage[] = [];
  let expenses: Expense[] = [];
  let splits: ExpenseSplit[] = [];

  if (ids.length > 0) {
    const [m, c, cc, e, s] = await Promise.all([
      supabase.from("outing_members").select("id,outing_id,name,sort_order,created_at").in("outing_id", ids),
      supabase.from("contributions").select("id,outing_id,member_id,amount_cents,payment_method,destination,holder_member_id,holder_name,note,contributed_at,created_at").in("outing_id", ids),
      supabase.from("contribution_coverages").select("id,outing_id,covered_by_member_id,covered_for_member_id,amount_cents,payment_method,note,covered_at,repaid_at,created_at").in("outing_id", ids),
      supabase.from("expenses").select("id,outing_id,title,category,amount_cents,paid_by_member_id,split_type,note,spent_at,created_at").in("outing_id", ids),
      supabase.from("expense_splits").select("id,outing_id,expense_id,member_id,share_cents").in("outing_id", ids),
    ]);
    members = (m.data ?? []) as OutingMember[];
    contributions = (c.data ?? []) as Contribution[];
    contributionCoverages = (cc.data ?? []) as ContributionCoverage[];
    expenses = (e.data ?? []) as Expense[];
    splits = (s.data ?? []) as ExpenseSplit[];
  }

  const membersByOuting = new Map<string, OutingMember[]>();
  for (const m of members) {
    const arr = membersByOuting.get(m.outing_id) ?? [];
    arr.push(m);
    membersByOuting.set(m.outing_id, arr);
  }
  const contributionsByOuting = new Map<string, Contribution[]>();
  for (const c of contributions) {
    const arr = contributionsByOuting.get(c.outing_id) ?? [];
    arr.push(c);
    contributionsByOuting.set(c.outing_id, arr);
  }
  const coveragesByOuting = new Map<string, ContributionCoverage[]>();
  for (const c of contributionCoverages) {
    const arr = coveragesByOuting.get(c.outing_id) ?? [];
    arr.push(c);
    coveragesByOuting.set(c.outing_id, arr);
  }
  const expensesByOuting = new Map<string, Expense[]>();
  for (const e of expenses) {
    const arr = expensesByOuting.get(e.outing_id) ?? [];
    arr.push(e);
    expensesByOuting.set(e.outing_id, arr);
  }
  const splitsByOuting = new Map<string, ExpenseSplit[]>();
  for (const s of splits) {
    const arr = splitsByOuting.get(s.outing_id) ?? [];
    arr.push(s);
    splitsByOuting.set(s.outing_id, arr);
  }

  const dashboardOutings: DashboardOuting[] = outingList.map((outing) => {
    const ledger = computeOutingLedger({
      members: membersByOuting.get(outing.id) ?? [],
      contributions: contributionsByOuting.get(outing.id) ?? [],
      contributionCoverages: coveragesByOuting.get(outing.id) ?? [],
      expenses: expensesByOuting.get(outing.id) ?? [],
      expenseSplits: splitsByOuting.get(outing.id) ?? [],
    });
    return {
      outing,
      member_count: ledger.member_standings.length,
      pot_remaining_cents: ledger.pot_cash_remaining_cents,
      total_trip_cost_cents: ledger.total_trip_cost_cents,
      is_auto_settled: ledger.is_settled,
      is_settled: Boolean(outing.settled_at) || ledger.is_settled,
    };
  });

  // Organizer profiles for joined outings (batched single query).
  const organizerIds = Array.from(
    new Set(joinedRows.map((o) => o.owner_id).filter((v): v is string => Boolean(v)))
  );
  const organizerById = new Map<string, { username: string | null; full_name: string | null }>();
  if (organizerIds.length > 0) {
    const { data: organizerProfiles } = await supabase
      .from("profiles")
      .select("id,username,full_name")
      .in("id", organizerIds);
    for (const p of (organizerProfiles ?? []) as {
      id: string;
      username: string | null;
      full_name: string | null;
    }[]) {
      organizerById.set(p.id, { username: p.username, full_name: p.full_name });
    }
  }

  const joinedOutings: JoinedOutingSummary[] = joinedRows.map((row) => {
    const { owner_id, ...outing } = row;
    const ledger = computeOutingLedger({
      members: membersByOuting.get(row.id) ?? [],
      contributions: contributionsByOuting.get(row.id) ?? [],
      contributionCoverages: coveragesByOuting.get(row.id) ?? [],
      expenses: expensesByOuting.get(row.id) ?? [],
      expenseSplits: splitsByOuting.get(row.id) ?? [],
    });
    const organizer = owner_id ? organizerById.get(owner_id) : undefined;
    const outingMembers = membersByOuting.get(row.id) ?? [];
    return {
      outing,
      member_count: ledger.member_standings.length,
      organizer_username: organizer?.username ?? null,
      organizer_name: organizer?.full_name ?? null,
      is_auto_settled: ledger.is_settled,
      is_settled: Boolean(row.settled_at) || ledger.is_settled,
      holder_summary: summarizeTopFundHolder(
        contributionsByOuting.get(row.id) ?? [],
        outingMembers
      ),
    };
  });

  const displayName =
    (user?.user_metadata?.full_name as string | undefined) ??
    user?.email?.split("@")[0] ??
    "Account";

  // Profiles may not exist yet (pre-migration DBs or edge cases) — fall back
  // to auth metadata / nulls rather than failing the dashboard.
  const { data: profile } = await supabase
    .from("profiles")
    .select("username,full_name")
    .eq("id", user.id)
    .maybeSingle();
  const profileRow = profile as { username: string | null; full_name: string | null } | null;

  return (
    <ViewTransition
      enter={{
        "nav-forward": "nav-forward",
        "nav-back": "nav-back",
        default: "none",
      }}
      exit={{
        "nav-forward": "nav-forward",
        "nav-back": "nav-back",
        default: "none",
      }}
      default="none"
    >
      <DashboardClient
        outings={dashboardOutings}
        joinedOutings={joinedOutings}
        userName={displayName}
        userEmail={user?.email ?? ""}
        userInitials={displayName.slice(0, 2).toUpperCase()}
        userUsername={profileRow?.username ?? null}
        userFullName={profileRow?.full_name ?? null}
      />
    </ViewTransition>
  );
}
