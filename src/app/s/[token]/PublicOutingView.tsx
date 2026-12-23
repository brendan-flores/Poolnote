"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, RefreshCw } from "lucide-react";
import { formatMinor, getCurrencyPreset } from "@/lib/currency";
import { TicketMark } from "@/components/brand/PoolnoteLogo";
import { TripCostCard } from "@/components/outing/TripCostCard";
import { MemberStandingsTable } from "@/components/outing/MemberStandingsTable";
import { SettlementsTable } from "@/components/outing/SettlementsTable";
import { LedgerView } from "@/components/outing/LedgerView";
import { computeOutingLedger } from "@/lib/ledger";
import type {
  Contribution,
  Expense,
  ExpenseSplit,
  Outing,
  OutingMember,
} from "@/types/database";
import { cn } from "@/lib/utils";

function PublicMasthead({
  title,
  currencyCode,
  memberCount,
  updatedAt,
  ledger,
}: {
  title: string;
  currencyCode: Outing["currency_code"];
  memberCount: number;
  updatedAt: string;
  ledger: ReturnType<typeof computeOutingLedger>;
}) {
  const preset = getCurrencyPreset(currencyCode);
  const router = useRouter();
  const [refreshing, setRefreshing] = useState(false);

  function refresh() {
    setRefreshing(true);
    router.refresh();
    setTimeout(() => setRefreshing(false), 1500);
  }

  const updatedLabel = new Date(updatedAt).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });

  return (
    <header className="relative bg-primary text-on-primary rounded-b-2xl px-lg pt-md pb-lg masthead-grid">
      <div className="flex items-center justify-between gap-sm mb-lg">
        <span className="inline-flex items-center gap-xs h-8 px-sm rounded-full bg-white/10 border border-white/15 text-masthead-muted shrink-0">
          <Eye className="w-3.5 h-3.5" aria-hidden="true" />
          <span className="font-label text-label-sm">View-only</span>
        </span>
        <div className="inline-flex items-center gap-xs">
          <TicketMark className="w-4 h-3.5 text-masthead-muted/80 shrink-0" />
          <span className="font-headline text-label-md font-medium tracking-widest text-masthead-muted/80 uppercase">
            POOLNOTE
          </span>
        </div>
        <button
          type="button"
          onClick={refresh}
          className="inline-flex items-center justify-center gap-xs h-8 px-sm rounded-full bg-white/10 border border-white/15 text-on-primary hover:bg-white/15 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 shrink-0"
        >
          <RefreshCw className={cn("w-3.5 h-3.5", refreshing && "animate-spin")} aria-hidden="true" />
          <span className="font-label text-label-sm font-medium">{refreshing ? "Updated" : "Refresh"}</span>
        </button>
      </div>

      <div className="mb-lg">
        <h1 className="font-headline text-headline-lg text-on-primary mb-sm">{title}</h1>
        <div className="flex items-center flex-wrap gap-sm">
          <span className="inline-flex items-center px-sm py-xs rounded-md bg-white/10 border border-white/15 font-mono text-mono-sm text-masthead-muted">
            {currencyCode} · {preset.symbol}
          </span>
          <span className="inline-flex items-center px-sm py-xs rounded-md bg-white/10 border border-white/15 font-mono text-mono-sm text-masthead-muted tabular-nums">
            {memberCount} members
          </span>
          <span className="inline-flex items-center px-sm py-xs rounded-md bg-white/10 border border-white/15 font-mono text-mono-sm text-masthead-muted tabular-nums">
            Updated {updatedLabel}
          </span>
        </div>
      </div>

      <div className="relative -mx-lg my-md flex items-center" aria-hidden="true">
        <span className="w-3 h-3 -ml-1.5 rounded-full bg-canvas shrink-0" />
        <div className="flex-1 border-t border-dashed border-masthead-divider/25" />
        <span className="w-3 h-3 -mr-1.5 rounded-full bg-canvas shrink-0" />
      </div>

      <div className="pt-xs">
        <div className="flex items-center justify-between gap-sm mb-xs">
          <span className="font-label text-label-md text-masthead-muted/75">Pot Cash Remaining</span>
          <span className="font-label text-label-sm text-masthead-muted/65">Cash in hand</span>
        </div>
        <p className="font-display text-display-lg text-white tabular-nums mb-md">
          {formatMinor(ledger.pot_cash_remaining_cents, currencyCode)}
        </p>
        <div className="grid grid-cols-2 divide-x divide-white/15">
          <div className="pr-md">
            <p className="font-label text-label-sm text-masthead-muted/70 mb-xs">Total Pooled</p>
            <p className="font-body text-body-md font-semibold text-on-primary tabular-nums">
              {formatMinor(ledger.total_pooled_cents, currencyCode)}
            </p>
          </div>
          <div className="pl-md">
            <p className="font-label text-label-sm text-masthead-muted/70 mb-xs">Spent from Pot</p>
            <p className="font-body text-body-md font-semibold text-on-primary tabular-nums">
              {formatMinor(ledger.total_spent_from_pot_cents, currencyCode)}
            </p>
          </div>
        </div>
      </div>
    </header>
  );
}

export function PublicOutingView({
  outing,
  members,
  contributions,
  expenses,
  splits,
}: {
  outing: Outing;
  members: OutingMember[];
  contributions: Contribution[];
  expenses: Expense[];
  splits: ExpenseSplit[];
}) {
  const [tab, setTab] = useState<"overview" | "ledger">("overview");
  const [memberFilter, setMemberFilter] = useState<string | null>(null);

  const ledger = computeOutingLedger({ members, contributions, expenses, expenseSplits: splits });
  const transactionCount = contributions.length + expenses.length;

  return (
    <div className="min-h-dvh bg-canvas flex flex-col">
      <div className="max-w-[1280px] w-full mx-auto">
        {/* Mobile layout */}
        <div className="lg:hidden">
          <div className="px-md pt-md">
            <PublicMasthead
              title={outing.title}
              currencyCode={outing.currency_code}
              memberCount={members.length}
              updatedAt={outing.updated_at}
              ledger={ledger}
            />
          </div>

          {/* Pill-docked tabs */}
          <div className="px-md pt-lg">
          <div role="tablist" aria-label="Outing sections" className="grid grid-cols-2 bg-surface-subtle rounded-xl p-xs max-w-md">
            <button
              role="tab"
              aria-selected={tab === "overview"}
              onClick={() => setTab("overview")}
              className={cn(
                "py-sm text-center rounded-md transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
                tab === "overview"
                  ? "bg-surface text-primary font-semibold cool-pill-shadow"
                  : "text-on-surface-muted hover:text-on-surface"
              )}
            >
              <span className="font-body text-body-sm font-semibold">Overview</span>
            </button>
            <button
              role="tab"
              aria-selected={tab === "ledger"}
              onClick={() => setTab("ledger")}
              className={cn(
                "py-sm text-center rounded-md transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
                tab === "ledger"
                  ? "bg-surface text-primary font-semibold cool-pill-shadow"
                  : "text-on-surface-muted hover:text-on-surface"
              )}
            >
              <span className="font-body text-body-sm">
                Ledger{" "}
                <span className="tabular-nums text-label-md text-on-surface-muted ml-xs">
                  {transactionCount}
                </span>
              </span>
            </button>
          </div>
        </div>

          <main className="px-md py-lg pb-xl flex flex-col gap-lg">
            {tab === "overview" ? (
              <div className="flex flex-col gap-lg">
                <TripCostCard ledger={ledger} currencyCode={outing.currency_code} />
                <MemberStandingsTable
                  standings={ledger.member_standings}
                  currencyCode={outing.currency_code}
                  outingId={outing.id}
                  readOnly
                  onMemberClick={setMemberFilter}
                />
                <SettlementsTable
                  settlements={ledger.settlements}
                  standings={ledger.member_standings}
                  potCashRemainingCents={ledger.pot_cash_remaining_cents}
                  currencyCode={outing.currency_code}
                />
              </div>
            ) : (
              <LedgerView
                outingId={outing.id}
                members={members}
                contributions={contributions}
                expenses={expenses}
                splits={splits}
                currencyCode={outing.currency_code}
                readOnly
                memberFilter={memberFilter}
                onClearMemberFilter={() => setMemberFilter(null)}
              />
            )}
          </main>
        </div>
      </div>

      {/* Desktop: masthead sidebar + content */}
      <div className="hidden lg:block max-w-[1280px] w-full mx-auto px-lg py-lg">
        <div className="grid grid-cols-[420px_minmax(0,1fr)] gap-lg items-start">
          <div className="sticky top-lg">
            <PublicMasthead
              title={outing.title}
              currencyCode={outing.currency_code}
              memberCount={members.length}
              updatedAt={outing.updated_at}
              ledger={ledger}
            />
          </div>
          <div className="min-w-0">
            <div className="px-md lg:px-0 pt-lg">
              <div role="tablist" aria-label="Outing sections" className="grid grid-cols-2 bg-surface-subtle rounded-xl p-xs max-w-md">
                <button
                  role="tab"
                  aria-selected={tab === "overview"}
                  onClick={() => setTab("overview")}
                  className={cn(
                    "py-sm text-center rounded-md transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
                    tab === "overview"
                      ? "bg-surface text-primary font-semibold cool-pill-shadow"
                      : "text-on-surface-muted hover:text-on-surface"
                  )}
                >
                  <span className="font-body text-body-sm font-semibold">Overview</span>
                </button>
                <button
                  role="tab"
                  aria-selected={tab === "ledger"}
                  onClick={() => setTab("ledger")}
                  className={cn(
                    "py-sm text-center rounded-md transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
                    tab === "ledger"
                      ? "bg-surface text-primary font-semibold cool-pill-shadow"
                      : "text-on-surface-muted hover:text-on-surface"
                  )}
                >
                  <span className="font-body text-body-sm">
                    Ledger{" "}
                    <span className="tabular-nums text-label-md text-on-surface-muted ml-xs">
                      {transactionCount}
                    </span>
                  </span>
                </button>
              </div>
            </div>
            <main className="px-md lg:px-0 py-lg pb-xl flex flex-col gap-lg">
              {tab === "overview" ? (
                <div className="flex flex-col gap-lg">
                  <TripCostCard ledger={ledger} currencyCode={outing.currency_code} />
                  <MemberStandingsTable
                    standings={ledger.member_standings}
                    currencyCode={outing.currency_code}
                    outingId={outing.id}
                    readOnly
                    onMemberClick={setMemberFilter}
                  />
                  <SettlementsTable
                    settlements={ledger.settlements}
                    standings={ledger.member_standings}
                    potCashRemainingCents={ledger.pot_cash_remaining_cents}
                    currencyCode={outing.currency_code}
                  />
                </div>
              ) : (
                <LedgerView
                  outingId={outing.id}
                  members={members}
                  contributions={contributions}
                  expenses={expenses}
                  splits={splits}
                  currencyCode={outing.currency_code}
                  readOnly
                  memberFilter={memberFilter}
                  onClearMemberFilter={() => setMemberFilter(null)}
                />
              )}
            </main>
          </div>
        </div>
      </div>

      <footer className="mt-lg border-t border-outline px-lg py-xl text-center flex flex-col items-center gap-xs">
        <p className="font-label text-label-sm text-on-surface-muted">Tracked with Poolnote</p>
        <Link href="/signup" className="text-accent hover:opacity-80 transition-opacity">
          <span className="font-label text-label-md font-semibold">Create your own free tracker →</span>
        </Link>
      </footer>
    </div>
  );
}
