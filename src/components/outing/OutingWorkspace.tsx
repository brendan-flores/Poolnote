"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Receipt, Wallet, MoreHorizontal } from "lucide-react";
import { toast } from "@/lib/toast";
import { DropdownMenu } from "@/components/ui/Dropdown";
import { TicketMasthead, MastheadVariant } from "./TicketMasthead";
import { TripCostCard } from "./TripCostCard";
import { MemberStandingsTable } from "./MemberStandingsTable";
import { SettlementsTable } from "./SettlementsTable";
import { LedgerView } from "./LedgerView";
import { ContributionModal } from "./ContributionModal";
import { ExpenseModal } from "./ExpenseModal";
import { OutingSettingsModal, type SettingsTarget } from "./OutingSettingsModal";
import { ConfirmDialog } from "@/components/ui/FormModal";
import {
  addMember,
  deleteContribution,
  deleteExpense,
  deleteMember,
  renameMember,
} from "@/app/outings/[id]/actions";
import { getCurrencyPreset } from "@/lib/currency";
import { getOutingSettlementState } from "@/lib/outing-status";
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
  const [deleteTarget, setDeleteTarget] = useState<{
    kind: "expense" | "contribution";
    id: string;
  } | null>(null);
  const [deletePending, setDeletePending] = useState(false);

  const preset = getCurrencyPreset(outing.currency_code);
  const shareToken = outing.share_token;
  const settlement = getOutingSettlementState(outing.settled_at, ledger.is_settled);

  async function copyLink() {
    const url = `${window.location.origin}/s/${shareToken}`;
    let ok = false;
    try {
      await navigator.clipboard.writeText(url);
      ok = true;
    } catch {
      try {
        const ta = document.createElement("textarea");
        ta.value = url;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        document.body.removeChild(ta);
        ok = true;
      } catch {
        ok = false;
      }
    }
    if (!ok) {
      toast.error("Couldn't copy share link.");
      return;
    }
    setCopied(true);
    toast.success("Share link copied");
    setTimeout(() => setCopied(false), 2000);
  }

  function requestDeleteEntry(kind: "expense" | "contribution", id: string) {
    setDeleteTarget({ kind, id });
  }

  async function confirmDeleteEntry() {
    if (!deleteTarget) return;
    setDeletePending(true);
    const res =
      deleteTarget.kind === "expense"
        ? await deleteExpense(deleteTarget.id, outing.id)
        : await deleteContribution(deleteTarget.id, outing.id);
    setDeletePending(false);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success("Entry deleted.");
    setDeleteTarget(null);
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
      isSettled={settlement.isSettled}
      ledger={ledger}
      shareToken={shareToken}
      copied={copied}
      onCopy={copyLink}
      onBack={() => router.push("/dashboard")}
      optionsMenu={
        <DropdownMenu
          align="end"
          menuLabel="Outing options"
          menuClassName="w-56"
          trigger={(state) => (
            <button
              type="button"
              aria-label="Outing options"
              aria-expanded={state.open}
              aria-haspopup="menu"
              className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-white/10 border border-white/15 text-on-primary hover:bg-white/15 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
            >
              <MoreHorizontal className="w-5 h-5" />
            </button>
          )}
          items={(
            [
              { key: "edit", label: "Edit Outing" },
              { key: "regenerate", label: "Regenerate Share Link" },
              ...(settlement.action === "mark_settled"
                ? ([{ key: "settle", label: "Mark as Settled" }] as const)
                : settlement.action === "undo_settlement"
                  ? ([{ key: "unsettle", label: "Undo Settlement" }] as const)
                  : []),
              { key: "archive", label: outing.is_archived ? "Unarchive Outing" : "Archive Outing" },
              { key: "delete", label: "Delete Outing", variant: "destructive" as const },
            ] as const
          ).map((item) => ({
            key: item.key,
            label: item.label,
            variant: "variant" in item ? item.variant : undefined,
            separatorBefore: item.key === "delete",
            onSelect: () => setSettingsTarget(item.key as SettingsTarget),
          }))}
        />
      }
    />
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
    <div className={cn("flex-col gap-md pt-md lg:pt-0 lg:py-0", tab === "overview" ? "flex" : "hidden lg:flex")}>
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
    <div className={cn("min-w-0 flex-col gap-md pt-md lg:pt-0 lg:py-0 lg:col-start-2 lg:row-start-1", tab === "ledger" ? "flex" : "hidden lg:flex")}>
      <div className="hidden items-center justify-between gap-sm lg:flex">
        <h2 className="font-headline text-headline-md text-on-surface">Ledger</h2>
        <div className="flex items-center gap-sm">{actionButtons}</div>
      </div>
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
        onRequestDelete={requestDeleteEntry}
      />
    </div>
  );

  return (
    <div className="min-h-dvh bg-canvas">
      <div className="mx-auto flex w-full max-w-[1280px] flex-col px-md pb-28 pt-md lg:grid lg:grid-cols-[420px_minmax(0,1fr)] lg:items-start lg:gap-lg lg:px-lg lg:py-lg lg:pb-lg">
        {/* Left column: masthead + overview cards (sticky on desktop) */}
        <div className="contents lg:sticky lg:top-lg lg:col-start-1 lg:row-start-1 lg:flex lg:flex-col lg:gap-md">
          <div className="relative">{masthead}</div>

          {/* Mobile tab bar */}
          <div className="sticky top-0 z-20 -mx-md border-b border-outline bg-canvas/95 backdrop-blur lg:hidden">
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

          {overviewPanel}
        </div>

        {ledgerPanel}

        {/* Mobile sticky bottom action bar */}
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-outline bg-surface/95 px-md py-sm pb-[calc(env(safe-area-inset-bottom)+0.5rem)] backdrop-blur lg:hidden">
          <div className="flex items-center gap-sm">{actionButtons}</div>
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
          settled_at: outing.settled_at,
          pot_remaining_cents: ledger.pot_cash_remaining_cents,
        }}
      />
      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        title={deleteTarget?.kind === "expense" ? "Delete expense?" : "Delete contribution?"}
        confirmLabel="Delete"
        pending={deletePending}
        onConfirm={confirmDeleteEntry}
        body="This entry will be removed and standings will be recalculated."
      />
    </div>
  );
}
