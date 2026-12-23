"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Receipt, Wallet } from "lucide-react";
import { TicketMasthead, MastheadVariant } from "./TicketMasthead";
import { TripCostCard } from "./TripCostCard";
import { MemberStandingsTable } from "./MemberStandingsTable";
import { SettlementsTable } from "./SettlementsTable";
import { LedgerView } from "./LedgerView";
import { ContributionModal } from "./ContributionModal";
import { ExpenseModal } from "./ExpenseModal";
import { OutingSettingsModal, type SettingsTarget } from "./OutingSettingsModal";
import {
  addMember,
  deleteContribution,
  deleteExpense,
  deleteMember,
  renameMember,
} from "@/app/outings/[id]/actions";
import { getCurrencyPreset } from "@/lib/currency";
import type {
  Contribution,
  Expense,
  ExpenseSplit,
  Outing,
  OutingLedger,
  OutingMember,
} from "@/types/database";
import { cn } from "@/lib/utils";

type Tab = "overview" | "ledger";

export function OutingWorkspace({
  outing,
  members,
  contributions,
  expenses,
  splits,
  ledger,
}: {
  outing: Outing;
  members: OutingMember[];
  contributions: Contribution[];
  expenses: Expense[];
  splits: ExpenseSplit[];
  ledger: OutingLedger;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("overview");
  const [memberFilter, setMemberFilter] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [contribOpen, setContribOpen] = useState(false);
  const [expenseOpen, setExpenseOpen] = useState(false);
  const [editingContribution, setEditingContribution] = useState<Contribution | null>(null);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const [settingsTarget, setSettingsTarget] = useState<SettingsTarget>(null);
  const [menuOpen, setMenuOpen] = useState(false);

  const preset = getCurrencyPreset(outing.currency_code);
  const shareToken = outing.share_token;

  async function copyLink() {
    const url = `${window.location.origin}/s/${shareToken}`;
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      // clipboard unavailable — still show feedback
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  const mastheadVariant: MastheadVariant = tab === "ledger" ? "compact" : "overview";

  const masthead = (
    <TicketMasthead
      variant={mastheadVariant}
      title={outing.title}
      description={outing.description}
      currencyCode={outing.currency_code}
      currencySymbol={preset.symbol}
      memberCount={members.length}
      isArchived={outing.is_archived}
      ledger={ledger}
      shareToken={shareToken}
      copied={copied}
      onCopy={copyLink}
      onBack={() => router.push("/dashboard")}
      onOpenMenu={() => setMenuOpen((v) => !v)}
    />
  );

  const settingsMenu = menuOpen && (
    <div
      role="menu"
      className="absolute right-lg top-16 z-40 w-56 bg-surface border border-outline rounded-xl cool-card-shadow overflow-hidden"
    >
      {(
        [
          { key: "edit", label: "Edit Outing" },
          { key: "regenerate", label: "Regenerate Share Link" },
          { key: "archive", label: outing.is_archived ? "Unarchive Outing" : "Archive Outing" },
          { key: "delete", label: "Delete Outing", danger: true },
        ] as const
      ).map((item) => (
        <button
          key={item.key}
          role="menuitem"
          onClick={() => { setMenuOpen(false); setSettingsTarget(item.key); }}
          className={cn(
            "w-full text-left px-md py-sm font-body text-body-sm transition-colors hover:bg-surface-subtle focus-visible:outline-none focus-visible:bg-surface-subtle",
            "danger" in item && item.danger ? "text-destructive" : "text-on-surface"
          )}
        >
          {item.label}
        </button>
      ))}
    </div>
  );

  const actionButtons = (
    <>
      <button
        type="button"
        onClick={() => { setEditingContribution(null); setContribOpen(true); }}
        className="flex-1 h-11 px-md rounded-full bg-surface border border-outline text-on-surface flex items-center justify-center gap-xs transition-colors hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        <Wallet className="w-4 h-4" />
        <span className="font-body text-body-sm font-semibold">+ Contribution</span>
      </button>
      <button
        type="button"
        onClick={() => { setEditingExpense(null); setExpenseOpen(true); }}
        className="flex-1 h-11 px-md rounded-full bg-primary text-surface flex items-center justify-center gap-xs transition-colors hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        <Receipt className="w-4 h-4" />
        <span className="font-body text-body-sm font-semibold">+ Expense</span>
      </button>
    </>
  );

  const overviewPanel = (
    <div className="flex flex-col gap-md">
      <TripCostCard ledger={ledger} currencyCode={outing.currency_code} />
      <MemberStandingsTable
        standings={ledger.member_standings}
        currencyCode={outing.currency_code}
        outingId={outing.id}
        onAddMember={(name) => addMember(outing.id, name)}
        onRenameMember={(memberId, name) => renameMember(memberId, outing.id, name)}
        onDeleteMember={(memberId) => deleteMember(memberId, outing.id)}
      />
      <SettlementsTable
        settlements={ledger.settlements}
        standings={ledger.member_standings}
        potCashRemainingCents={ledger.pot_cash_remaining_cents}
        currencyCode={outing.currency_code}
      />
    </div>
  );

  const ledgerPanel = (
    <LedgerView
      outingId={outing.id}
      members={members}
      contributions={contributions}
      expenses={expenses}
      splits={splits}
      currencyCode={outing.currency_code}
      memberFilter={memberFilter}
      onClearMemberFilter={() => setMemberFilter(null)}
      onEditExpense={(e) => { setEditingExpense(e); setExpenseOpen(true); }}
      onEditContribution={(c) => { setEditingContribution(c); setContribOpen(true); }}
      onDeleteEntry={async (kind, id) =>
        kind === "expense"
          ? deleteExpense(id, outing.id)
          : deleteContribution(id, outing.id)
      }
    />
  );

  return (
    <div className="min-h-dvh bg-canvas">
      {/* Mobile: masthead + tab bar */}
      <div className="lg:hidden">
        <div className="relative px-md pt-md">{masthead}{settingsMenu}</div>
        <div className="sticky top-0 z-20 bg-canvas/95 backdrop-blur border-b border-outline">
          <div className="flex px-md" role="tablist">
            {(
              [
                { key: "overview", label: "Overview" },
                { key: "ledger", label: "Ledger" },
              ] as const
            ).map((t) => (
              <button
                key={t.key}
                role="tab"
                aria-selected={tab === t.key}
                onClick={() => setTab(t.key)}
                className={cn(
                  "flex-1 h-11 font-body text-body-sm font-semibold border-b-2 -mb-px transition-colors",
                  tab === t.key
                    ? "border-accent text-primary"
                    : "border-transparent text-on-surface-muted hover:text-on-surface"
                )}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>
        <main className="px-md py-md pb-28">
          {tab === "overview" ? overviewPanel : ledgerPanel}
        </main>
        {/* Sticky bottom action bar */}
        <div className="fixed bottom-0 inset-x-0 z-30 bg-surface/95 backdrop-blur border-t border-outline px-md py-sm pb-[calc(env(safe-area-inset-bottom)+0.5rem)]">
          <div className="flex items-center gap-sm">{actionButtons}</div>
        </div>
      </div>

      {/* Desktop: unified 2-column workspace */}
      <div className="hidden lg:block max-w-[1280px] mx-auto px-lg py-lg">
        <div className="grid grid-cols-[420px_minmax(0,1fr)] gap-lg items-start">
          <div className="flex flex-col gap-md sticky top-lg">
            <div className="relative">{masthead}{settingsMenu}</div>
            <TripCostCard ledger={ledger} currencyCode={outing.currency_code} />
            <MemberStandingsTable
              standings={ledger.member_standings}
              currencyCode={outing.currency_code}
              outingId={outing.id}
              onAddMember={(name) => addMember(outing.id, name)}
              onRenameMember={(memberId, name) => renameMember(memberId, outing.id, name)}
              onDeleteMember={(memberId) => deleteMember(memberId, outing.id)}
            />
            <SettlementsTable
              settlements={ledger.settlements}
              standings={ledger.member_standings}
              potCashRemainingCents={ledger.pot_cash_remaining_cents}
              currencyCode={outing.currency_code}
            />
          </div>
          <div className="flex flex-col gap-md min-w-0">
            <div className="flex items-center justify-between gap-sm">
              <h2 className="font-headline text-headline-md text-on-surface">Ledger</h2>
              <div className="flex items-center gap-sm">{actionButtons}</div>
            </div>
            {ledgerPanel}
          </div>
        </div>
      </div>

      {/* Modals */}
      <ContributionModal
        open={contribOpen}
        onOpenChange={(o) => { setContribOpen(o); if (!o) setEditingContribution(null); }}
        outingId={outing.id}
        currencyCode={outing.currency_code}
        members={members}
        standings={ledger.member_standings}
        potCashRemainingCents={ledger.pot_cash_remaining_cents}
        existing={editingContribution}
      />
      <ExpenseModal
        open={expenseOpen}
        onOpenChange={(o) => { setExpenseOpen(o); if (!o) setEditingExpense(null); }}
        outingId={outing.id}
        currencyCode={outing.currency_code}
        members={members}
        splits={splits}
        existing={editingExpense}
      />
      <OutingSettingsModal
        target={settingsTarget}
        onClose={() => setSettingsTarget(null)}
        outing={{
          id: outing.id,
          title: outing.title,
          description: outing.description,
          currency_code: outing.currency_code,
          is_archived: outing.is_archived,
        }}
      />
    </div>
  );
}
