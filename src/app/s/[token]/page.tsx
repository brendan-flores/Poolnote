import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { createAnonClient } from "@/lib/supabase/anon";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { PublicOutingView } from "./PublicOutingView";
import type {
  Contribution,
  ContributionCoverage,
  Expense,
  ExpenseSplit,
  OutingFundAccount,
  OutingMember,
  Outing,
} from "@/types/database";

export const dynamic = "force-dynamic";

interface PublicPayload {
  outing: Outing;
  members: OutingMember[];
  contributions: Contribution[];
  contribution_coverages?: ContributionCoverage[];
  fund_accounts?: OutingFundAccount[];
  expenses: Expense[];
  expense_splits: ExpenseSplit[];
}

const fetchPublicOuting = cache(async (token: string): Promise<PublicPayload | null> => {
  if (!isSupabaseConfigured()) return null;
  const supabase = createAnonClient();
  const { data, error } = await supabase.rpc("get_public_outing_by_token", {
    p_share_token: token,
  });
  if (error || !data) return null;
  return data as PublicPayload;
});

export async function generateMetadata({
  params,
}: {
  params: Promise<{ token: string }>;
}): Promise<Metadata> {
  const { token } = await params;
  const payload = await fetchPublicOuting(token);
  const title = payload?.outing?.title ?? "Shared Outing";
  return {
    title: `${title} — Poolnote`,
    description: "View-only trip ledger shared via Poolnote.",
    openGraph: {
      title: `${title} — Poolnote`,
      description: "View-only trip ledger shared via Poolnote.",
    },
  };
}

export default async function PublicOutingPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const payload = await fetchPublicOuting(token);
  if (!payload) notFound();

  return (
    <PublicOutingView
      outing={payload.outing}
      members={payload.members}
      contributions={payload.contributions}
      contributionCoverages={payload.contribution_coverages ?? []}
      fundAccounts={payload.fund_accounts ?? []}
      expenses={payload.expenses}
      splits={payload.expense_splits}
    />
  );
}
