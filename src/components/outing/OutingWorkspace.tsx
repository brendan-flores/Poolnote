"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, MoreHorizontal } from "lucide-react";
import { toast } from "@/lib/toast";
import { DropdownMenu } from "@/components/ui/Dropdown";
import { TicketMasthead, MastheadVariant } from "./TicketMasthead";
import { TripCostCard } from "./TripCostCard";
import { FundLocationsCard } from "./FundLocationsCard";
import { MemberStandingsTable } from "./MemberStandingsTable";
import { SettlementsTable } from "./SettlementsTable";
import { LedgerView } from "./LedgerView";
import { ContributionModal } from "./ContributionModal";
import { CoverageModal } from "./CoverageModal";
import { CoveragesView } from "./CoveragesView";
import { ExpenseModal } from "./ExpenseModal";
import { OutingSettingsModal, type SettingsTarget } from "./OutingSettingsModal";
import { ConfirmDialog } from "@/components/ui/FormModal";
import {
  addMember,
  deleteContribution,
  deleteContributionCoverage,
  deleteExpense,
  deleteMember,
  renameMember,
  toggleContributionCoverageRepaid,
} from "@/app/outings/[id]/actions";
import { getCurrencyPreset } from "@/lib/currency";
import { getOutingSettlementState } from "@/lib/outing-status";
import type {
  Contribution,
  ContributionCoverage,
  Expense,
  ExpenseSplit,
  Outing,
  OutingFundAccount,
  OutingLedger,
  OutingMember,
} from "@/types/database";
import { cn } from "@/lib/utils";
import { getNavPushOptions } from "@/lib/navigation-transitions";

type Tab = "overview" | "ledger" | "coverages";
type DesktopPanel = "ledger" | "coverages";

export function OutingWorkspace({
  outing,
  members,
  contributions,
  contributionCoverages = [],
  fundAccounts = [],
  expenses,
  splits,
  ledger,
  readOnly = false,
  organizerLabel = null,
}: {
  outing: Outing;
  members: OutingMember[];
  contributions: Contribution[];
  contributionCoverages?: ContributionCoverage[];
  fundAccounts?: OutingFundAccount[];
  expenses: Expense[];
  splits: ExpenseSplit[];
  ledger: OutingLedger;
  /** Authenticated member view: no CRUD, settings, or share-token controls. */
  readOnly?: boolean;
  /** e.g. "@carla_s" or "Carla Reyes" — shown as "Organized by …". */
  organizerLabel?: string | null;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("overview");
  const [memberFilter, setMemberFilter] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [contribOpen, setContribOpen] = useState(false);
  const [coverageOpen, setCoverageOpen] = useState(false);
  const [expenseOpen, setExpenseOpen] = useState(false);
  const [editingContribution, setEditingContribution] = useState<Contribution | null>(null);
  const [editingCoverage, setEditingCoverage] = useState<ContributionCoverage | null>(null);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const [repayingCoverageId, setRepayingCoverageId] = useState<string | null>(null);
  const [settingsTarget, setSettingsTarget] = useState<SettingsTarget>(null);
  const [deleteTarget, setDeleteTarget] = useState<{
    kind: "expense" | "contribution" | "coverage";
    id: string;
  } | null>(null);
  const [deletePending, setDeletePending] = useState(false);
  const [desktopPanel, setDesktopPanel] = useState<DesktopPanel>("ledger");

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

  function requestDeleteEntry(kind: "expense" | "contribution" | "coverage", id: string) {
    setDeleteTarget({ kind, id });
  }

  async function confirmDeleteEntry() {
    if (!deleteTarget) return;
    setDeletePending(true);
    const res =
      deleteTarget.kind === "expense"
        ? await deleteExpense(deleteTarget.id, outing.id)
        : deleteTarget.kind === "coverage"
          ? await deleteContributionCoverage(outing.id, deleteTarget.id)
          : await deleteContribution(deleteTarget.id, outing.id);
    setDeletePending(false);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success("Entry deleted.");
    setDeleteTarget(null);
  }

  async function handleToggleCoverageRepaid(coverage: ContributionCoverage) {
    if (repayingCoverageId) return;
    setRepayingCoverageId(coverage.id);
    const res = await toggleContributionCoverageRepaid(
      outing.id,
      coverage.id,
      coverage.repaid_at === null
    );
    setRepayingCoverageId(null);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success(coverage.repaid_at === null ? "Coverage marked repaid." : "Coverage marked unpaid.");
  }

  const mastheadVariant: MastheadVariant = tab === "overview" ? "overview" : "compact";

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
      onBack={() => router.push("/dashboard", getNavPushOptions("back"))}
      readOnly={readOnly}
      organizerLabel={organizerLabel}
      optionsMenu={
        readOnly ? undefined : (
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
        )
      }
    />
  );

  const ledgerEntriesCount =
    contributions.length + contributionCoverages.length + expenses.length;

  const canAddCoverage = members.length >= 2;
  const showMobileBottomBar =
    !readOnly && (tab === "overview" || (tab === "coverages" && canAddCoverage));

  const overviewActionButtons = !readOnly ? (
    <div className="grid w-full grid-cols-2 gap-sm">
      <button
        type="button"
        aria-label="Add contribution"
        onClick={() => { setEditingContribution(null); setContribOpen(true); }}
        className="h-11 px-sm rounded-md bg-surface border border-accent/45 text-accent flex items-center justify-center gap-xs transition-colors hover:bg-accent-container/60 active:bg-accent-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        <Plus className="w-4 h-4 shrink-0" />
        <span className="font-body text-body-sm font-semibold whitespace-nowrap">Contribution</span>
      </button>
      <button
        type="button"
        aria-label="Add expense"
        onClick={() => { setEditingExpense(null); setExpenseOpen(true); }}
        className="h-11 px-sm rounded-md bg-primary text-surface flex items-center justify-center gap-xs transition-opacity hover:opacity-95 active:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        <Plus className="w-4 h-4 shrink-0" />
        <span className="font-body text-body-sm font-semibold whitespace-nowrap">Expense</span>
      </button>
    </div>
  ) : null;

  const coverageActionButton = !readOnly && canAddCoverage ? (
    <button
      type="button"
      aria-label="Cover a member's share"
      onClick={() => { setEditingCoverage(null); setCoverageOpen(true); }}
      className="h-11 px-sm rounded-md bg-surface border border-outline text-on-surface flex items-center justify-center gap-xs transition-colors hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent w-full"
    >
      <Plus className="w-4 h-4 shrink-0" />
      <span className="font-body text-body-sm font-semibold whitespace-nowrap">Cover Share</span>
    </button>
  ) : null;

  const overviewPanel = (
    <div className={cn("panel-enter flex-col gap-md pt-md lg:pt-0 lg:py-0", tab === "overview" ? "flex" : "hidden lg:flex")}>
      <div className="hidden lg:block">{overviewActionButtons}</div>
      <TripCostCard ledger={ledger} currencyCode={outing.currency_code} />
      <FundLocationsCard
        contributions={contributions}
        coverages={contributionCoverages}
        currencyCode={outing.currency_code}
        outingId={readOnly ? undefined : outing.id}
        fundAccounts={fundAccounts}
        members={members}
        readOnly={readOnly}
      />
      <MemberStandingsTable
        standings={ledger.member_standings}
        currencyCode={outing.currency_code}
        outingId={outing.id}
        readOnly={readOnly}
        onMemberClick={readOnly ? setMemberFilter : undefined}
        onAddMember={
          readOnly
            ? undefined
            : (draft) =>
                addMember({
                  outingId: outing.id,
                  name: draft.name,
                  user_id: draft.user_id ?? null,
                })
        }
        onRenameMember={readOnly ? undefined : (memberId, name) => renameMember(memberId, outing.id, name)}
        onDeleteMember={readOnly ? undefined : (memberId) => deleteMember(memberId, outing.id)}
      />
      <SettlementsTable
        settlements={ledger.settlements}
        standings={ledger.member_standings}
        potCashRemainingCents={ledger.pot_cash_remaining_cents}
        currencyCode={outing.currency_code}
      />
    </div>
  );

  const rightColumn = (
    <div
      className={cn(
        "min-w-0 flex-col gap-md pt-md lg:pt-0 lg:py-0 lg:col-start-2 lg:row-start-1",
        tab === "overview" ? "hidden lg:flex" : "flex"
      )}
    >
      {/* Desktop panel switcher */}
      <div className="hidden lg:flex" role="tablist" aria-label="Workspace sections">
        <div className="grid w-full grid-cols-2 bg-surface-subtle rounded-xl p-xs">
          <button
            role="tab"
            aria-selected={desktopPanel === "ledger"}
            onClick={() => setDesktopPanel("ledger")}
            className={cn(
              "py-sm text-center rounded-md transition-all duration-state-change ease-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
              desktopPanel === "ledger"
                ? "bg-surface text-primary font-body text-body-sm font-semibold cool-pill-shadow"
                : "text-on-surface-muted hover:text-on-surface"
            )}
          >
            <span className="font-body text-body-sm">
              Ledger{" "}
              <span className="tabular-nums text-label-md text-on-surface-muted ml-xs">
                {ledgerEntriesCount}
              </span>
            </span>
          </button>
          <button
            role="tab"
            aria-selected={desktopPanel === "coverages"}
            onClick={() => setDesktopPanel("coverages")}
            className={cn(
              "py-sm text-center rounded-md transition-all duration-state-change ease-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
              desktopPanel === "coverages"
                ? "bg-surface text-primary font-body text-body-sm font-semibold cool-pill-shadow"
                : "text-on-surface-muted hover:text-on-surface"
            )}
          >
            <span className="font-body text-body-sm">
              Coverages{" "}
              {ledger.unpaid_coverage_count > 0 && (
                <span className="tabular-nums text-label-md text-accent ml-xs">
                  {ledger.unpaid_coverage_count}
                </span>
              )}
            </span>
          </button>
        </div>
      </div>

      <div
        className={cn(
          "panel-enter min-w-0 flex-col gap-md",
          tab === "ledger" ? "flex" : "hidden",
          desktopPanel === "ledger" ? "lg:flex" : "lg:hidden"
        )}
      >
        <h2 className="hidden font-headline text-headline-md text-on-surface lg:block">Ledger</h2>
        <LedgerView
          outingId={outing.id}
          members={members}
          contributions={contributions}
          contributionCoverages={contributionCoverages}
          fundAccounts={fundAccounts}
          expenses={expenses}
          splits={splits}
          currencyCode={outing.currency_code}
          readOnly={readOnly}
          memberFilter={memberFilter}
          onClearMemberFilter={() => setMemberFilter(null)}
          onEditExpense={(e) => { setEditingExpense(e); setExpenseOpen(true); }}
          onEditContribution={(c) => { setEditingContribution(c); setContribOpen(true); }}
          onEditCoverage={(c) => { setEditingCoverage(c); setCoverageOpen(true); }}
          onRequestDelete={requestDeleteEntry}
        />
      </div>

      <div
        className={cn(
          "panel-enter min-w-0 flex-col gap-md",
          tab === "coverages" ? "flex" : "hidden",
          desktopPanel === "coverages" ? "lg:flex" : "lg:hidden"
        )}
      >
        <CoveragesView
          coverages={contributionCoverages}
          coverageBalances={ledger.coverage_balances}
          unpaidCoverageTotalCents={ledger.unpaid_coverage_total_cents}
          unpaidCoverageCount={ledger.unpaid_coverage_count}
          members={members}
          currencyCode={outing.currency_code}
          readOnly={readOnly}
          repayingId={repayingCoverageId}
          onAddCoverage={() => { setEditingCoverage(null); setCoverageOpen(true); }}
          onEditCoverage={(c) => { setEditingCoverage(c); setCoverageOpen(true); }}
          onToggleRepaid={handleToggleCoverageRepaid}
          onDeleteCoverage={(c) => requestDeleteEntry("coverage", c.id)}
        />
      </div>
    </div>
  );

  return (
    <div className="min-h-dvh bg-canvas">
      <div className={cn("mx-auto flex w-full max-w-[1280px] flex-col px-md pt-md lg:grid lg:grid-cols-[420px_minmax(0,1fr)] lg:items-start lg:gap-lg lg:px-lg lg:py-lg lg:pb-lg", showMobileBottomBar ? "pb-28" : "pb-lg")}>
        {/* Left column: masthead + overview cards (sticky on desktop) */}
        <div className="contents lg:sticky lg:top-lg lg:col-start-1 lg:row-start-1 lg:flex lg:flex-col lg:gap-md">
          <div className="relative">{masthead}</div>

          {/* Mobile pill-docked tab switcher */}
          <div className="pt-4 lg:hidden">
            <div role="tablist" aria-label="Outing sections" className="grid grid-cols-3 bg-surface-subtle rounded-xl p-xs">
              <button
                role="tab"
                aria-selected={tab === "overview"}
                onClick={() => setTab("overview")}
                className={cn(
                  "py-sm text-center rounded-md transition-all duration-state-change ease-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
                  tab === "overview"
                    ? "bg-surface text-primary font-body text-body-sm font-semibold cool-pill-shadow"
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
                  "py-sm text-center rounded-md transition-all duration-state-change ease-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
                  tab === "ledger"
                    ? "bg-surface text-primary font-body text-body-sm font-semibold cool-pill-shadow"
                    : "text-on-surface-muted hover:text-on-surface"
                )}
              >
                <span className="font-body text-body-sm">
                  Ledger{" "}
                  <span className="tabular-nums text-label-md text-on-surface-muted ml-xs">
                    {ledgerEntriesCount}
                  </span>
                </span>
              </button>
              <button
                role="tab"
                aria-selected={tab === "coverages"}
                onClick={() => setTab("coverages")}
                className={cn(
                  "py-sm text-center rounded-md transition-all duration-state-change ease-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
                  tab === "coverages"
                    ? "bg-surface text-primary font-body text-body-sm font-semibold cool-pill-shadow"
                    : "text-on-surface-muted hover:text-on-surface"
                )}
              >
                <span className="font-body text-body-sm">
                  Coverages{" "}
                  {ledger.unpaid_coverage_count > 0 && (
                    <span className="tabular-nums text-label-md text-accent ml-xs">
                      {ledger.unpaid_coverage_count}
                    </span>
                  )}
                </span>
              </button>
            </div>
          </div>

          {overviewPanel}
        </div>

        {rightColumn}

        {/* Mobile sticky bottom action bar */}
        {showMobileBottomBar && (
          <div className="fixed inset-x-0 bottom-0 z-30 border-t border-outline bg-surface/95 px-md py-sm pb-[calc(env(safe-area-inset-bottom)+0.5rem)] backdrop-blur lg:hidden">
            <div className="flex items-center gap-sm">
              {tab === "coverages" ? coverageActionButton : overviewActionButtons}
            </div>
          </div>
        )}
      </div>

      {/* Modals (owner only — never reachable in read-only member view) */}
      {!readOnly && (
      <>
      <ContributionModal
        open={contribOpen}
        onOpenChange={(o) => { setContribOpen(o); if (!o) setEditingContribution(null); }}
        outingId={outing.id}
        currencyCode={outing.currency_code}
        members={members}
        standings={ledger.member_standings}
        potCashRemainingCents={ledger.pot_cash_remaining_cents}
        fundAccounts={fundAccounts}
        existing={editingContribution}
      />
      <CoverageModal
        open={coverageOpen}
        onOpenChange={(o) => { setCoverageOpen(o); if (!o) setEditingCoverage(null); }}
        outingId={outing.id}
        currencyCode={outing.currency_code}
        members={members}
        standings={ledger.member_standings}
        potCashRemainingCents={ledger.pot_cash_remaining_cents}
        existing={editingCoverage}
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
        title={
          deleteTarget?.kind === "expense"
            ? "Delete expense?"
            : deleteTarget?.kind === "coverage"
              ? "Delete coverage?"
              : "Delete contribution?"
        }
        confirmLabel="Delete"
        pending={deletePending}
        onConfirm={confirmDeleteEntry}
        body="This entry will be removed and standings will be recalculated."
      />
      </>
      )}
    </div>
  );
}
