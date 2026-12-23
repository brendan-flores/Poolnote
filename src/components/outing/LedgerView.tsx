"use client";

import { useMemo, useState } from "react";
import { ChevronDown, ChevronUp, Search } from "lucide-react";
import { formatMinor } from "@/lib/currency";
import { formatUpperDate, formatShortDate } from "@/lib/dates";
import type {
  Contribution,
  CurrencyCode,
  Expense,
  ExpenseSplit,
  OutingMember,
} from "@/types/database";
import { ConfirmDialog } from "@/components/ui/FormModal";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

type Entry =
  | { kind: "expense"; date: string; created: string; expense: Expense }
  | { kind: "contribution"; date: string; created: string; contribution: Contribution };

const DOT_COLORS: Record<string, string> = {
  pot: "bg-accent",
  oop: "bg-pot-accent",
  contribution: "bg-positive",
};

export function LedgerView({
  members,
  contributions,
  expenses,
  splits,
  currencyCode,
  readOnly = false,
  memberFilter,
  onClearMemberFilter,
  onEditExpense,
  onEditContribution,
  onDeleteEntry,
}: {
  outingId: string;
  members: OutingMember[];
  contributions: Contribution[];
  expenses: Expense[];
  splits: ExpenseSplit[];
  currencyCode: CurrencyCode;
  readOnly?: boolean;
  memberFilter: string | null;
  onClearMemberFilter: () => void;
  onEditExpense?: (expense: Expense) => void;
  onEditContribution?: (contribution: Contribution) => void;
  onDeleteEntry?: (
    kind: "expense" | "contribution",
    id: string
  ) => Promise<{ ok: true } | { ok: false; error: string }>;
}) {
  const [query, setQuery] = useState("");
  const [memberId, setMemberId] = useState<string>(memberFilter ?? "all");
  const [typeFilter, setTypeFilter] = useState<"all" | "expenses" | "in">("all");
  const [expanded, setExpanded] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Entry | null>(null);
  const [deletePending, setDeletePending] = useState(false);

  const memberName = useMemo(() => {
    const m = new Map(members.map((x) => [x.id, x.name]));
    return (id: string | null) => (id ? m.get(id) ?? "Member" : "Pot");
  }, [members]);

  const memberIndex = useMemo(() => {
    const sorted = [...members].sort((a, b) => a.sort_order - b.sort_order || a.id.localeCompare(b.id));
    return new Map(sorted.map((m, i) => [m.id, i]));
  }, [members]);

  const splitsByExpense = useMemo(() => {
    const m = new Map<string, ExpenseSplit[]>();
    for (const s of splits) {
      const arr = m.get(s.expense_id) ?? [];
      arr.push(s);
      m.set(s.expense_id, arr);
    }
    return m;
  }, [splits]);

  // Sync external member filter (tap on standings row)
  const [prevFilter, setPrevFilter] = useState(memberFilter);
  if (memberFilter !== prevFilter) {
    setPrevFilter(memberFilter);
    setMemberId(memberFilter ?? "all");
  }

  const entries = useMemo<Entry[]>(() => {
    const list: Entry[] = [];
    for (const c of contributions) {
      list.push({ kind: "contribution", date: c.contributed_at, created: c.created_at, contribution: c });
    }
    for (const e of expenses) {
      list.push({ kind: "expense", date: e.spent_at, created: e.created_at, expense: e });
    }
    return list.sort((a, b) => (a.date === b.date ? b.created.localeCompare(a.created) : b.date.localeCompare(a.date)));
  }, [contributions, expenses]);

  const memberMatches = (entry: Entry, mid: string) => {
    if (mid === "all") return true;
    if (entry.kind === "contribution") return entry.contribution.member_id === mid;
    const e = entry.expense;
    if (e.paid_by_member_id === mid) return true;
    return (splitsByExpense.get(e.id) ?? []).some((s) => s.member_id === mid);
  };

  const q = query.trim().toLowerCase();
  const filtered = entries.filter((entry) => {
    if (!memberMatches(entry, memberId)) return false;
    if (typeFilter === "expenses" && entry.kind !== "expense") return false;
    if (typeFilter === "in" && entry.kind !== "contribution") return false;
    if (q) {
      const hay =
        entry.kind === "expense"
          ? [entry.expense.title, entry.expense.category, entry.expense.note ?? "", memberName(entry.expense.paid_by_member_id)]
          : [memberName(entry.contribution.member_id), entry.contribution.payment_method, entry.contribution.note ?? ""];
      if (!hay.some((h) => h.toLowerCase().includes(q))) return false;
    }
    return true;
  });

  // group by date
  const groups = useMemo(() => {
    const map = new Map<string, Entry[]>();
    for (const e of filtered) {
      const arr = map.get(e.date) ?? [];
      arr.push(e);
      map.set(e.date, arr);
    }
    return [...map.entries()].sort((a, b) => b[0].localeCompare(a[0]));
  }, [filtered]);

  const filteredIn = filtered
    .filter((e) => e.kind === "contribution")
    .reduce((s, e) => s + (e.kind === "contribution" ? e.contribution.amount_cents : 0), 0);
  const filteredSpent = filtered
    .filter((e) => e.kind === "expense")
    .reduce((s, e) => s + (e.kind === "expense" ? e.expense.amount_cents : 0), 0);

  const counts = {
    all: entries.length,
    expenses: entries.filter((e) => e.kind === "expense").length,
    in: entries.filter((e) => e.kind === "contribution").length,
  };

  async function handleDelete() {
    if (!deleteTarget || !onDeleteEntry) return;
    setDeletePending(true);
    const res =
      deleteTarget.kind === "expense"
        ? await onDeleteEntry("expense", deleteTarget.expense.id)
        : await onDeleteEntry("contribution", deleteTarget.contribution.id);
    setDeletePending(false);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success("Entry deleted.");
    setDeleteTarget(null);
    setExpanded(null);
  }

  function entryTitle(entry: Entry) {
    return entry.kind === "expense" ? entry.expense.title : memberName(entry.contribution.member_id);
  }

  function entryAmount(entry: Entry) {
    return entry.kind === "expense" ? -entry.expense.amount_cents : entry.contribution.amount_cents;
  }

  function entryAmountClass(entry: Entry) {
    return entry.kind === "expense"
      ? "font-semibold text-on-surface"
      : "font-bold text-positive";
  }

  function sourceLabel(entry: Entry) {
    if (entry.kind === "contribution") return entry.contribution.payment_method;
    const e = entry.expense;
    return e.paid_by_member_id === null ? "Pot" : memberName(e.paid_by_member_id);
  }

  function sourceDot(entry: Entry) {
    if (entry.kind === "contribution") return DOT_COLORS.contribution;
    return entry.expense.paid_by_member_id === null ? DOT_COLORS.pot : DOT_COLORS.oop;
  }

  function splitLabel(entry: Entry) {
    if (entry.kind !== "expense") return "";
    const e = entry.expense;
    const n = (splitsByExpense.get(e.id) ?? []).length || members.length;
    const label = e.split_type === "equal" ? "Equal" : e.split_type === "selected" ? "Selected" : "Custom";
    return `${e.category} · ${e.paid_by_member_id === null ? "Pot" : "Out-of-Pocket"} · ${label} (${n})`;
  }

  const entryKey = (entry: Entry) =>
    entry.kind === "expense" ? `e-${entry.expense.id}` : `c-${entry.contribution.id}`;

  return (
    <div className="flex flex-col gap-md">
      {/* Toolbar */}
      <section className="flex flex-col gap-sm" aria-label="Search and filter ledger entries">
        <div className="flex items-center gap-sm">
          <label className="relative flex-1 min-w-0 block">
            <span className="sr-only">Search entries</span>
            <span className="pointer-events-none absolute inset-y-0 left-md flex items-center text-on-surface-muted">
              <Search className="w-4 h-4" />
            </span>
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search entries…"
              className="w-full h-10 pl-9 pr-md rounded-md bg-surface border border-input-border font-body text-body-sm text-on-surface placeholder:text-placeholder focus:border-accent focus:ring-1 focus:ring-accent focus:outline-none"
            />
          </label>
          <div className="relative shrink-0">
            <select
              value={memberId}
              onChange={(e) => setMemberId(e.target.value)}
              aria-label="Filter by member"
              className="h-10 pl-md pr-xl rounded-md bg-surface border border-input-border font-body text-body-sm text-on-surface appearance-none focus:border-accent focus:ring-1 focus:ring-accent focus:outline-none"
            >
              <option value="all">All members</option>
              {members.map((m) => (
                <option key={m.id} value={m.id}>{m.name}</option>
              ))}
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-on-surface-muted pointer-events-none absolute right-md top-1/2 -translate-y-1/2" />
          </div>
        </div>

        <div className="flex items-center gap-sm">
          {(
            [
              { key: "all", label: `All (${counts.all})` },
              { key: "expenses", label: `Expenses (${counts.expenses})` },
              { key: "in", label: `In (${counts.in})` },
            ] as const
          ).map((p) => (
            <button
              key={p.key}
              type="button"
              aria-pressed={typeFilter === p.key}
              onClick={() => setTypeFilter(p.key)}
              className={cn(
                "inline-flex items-center h-8 px-md rounded-full font-label text-label-md shrink-0 whitespace-nowrap tabular-nums transition-colors",
                typeFilter === p.key
                  ? "bg-accent-container border border-accent/25 text-accent font-semibold"
                  : "bg-surface border border-outline text-on-surface-muted hover:text-on-surface"
              )}
            >
              {p.label}
            </button>
          ))}
          {memberId !== "all" && (
            <button
              type="button"
              onClick={() => { setMemberId("all"); onClearMemberFilter(); }}
              className="inline-flex items-center h-8 px-md rounded-full bg-surface border border-outline text-on-surface-muted hover:text-on-surface font-label text-label-md shrink-0"
            >
              Clear member filter
            </button>
          )}
        </div>

        <p className="font-label text-label-sm text-on-surface-muted tabular-nums whitespace-nowrap truncate">
          {filtered.length} {filtered.length === 1 ? "entry" : "entries"} ·{" "}
          {formatMinor(filteredIn, currencyCode, { compactWhole: true })} in ·{" "}
          {formatMinor(filteredSpent, currencyCode, { compactWhole: true })} spent
        </p>
      </section>

      {/* Mobile ledger table */}
      <div className="lg:hidden bg-surface border border-outline rounded-xl overflow-hidden cool-card-shadow">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse table-fixed min-w-[320px]">
            <thead>
              <tr className="bg-table-header border-b border-outline h-9">
                <th scope="col" className="pl-md pr-xs text-left font-label text-label-md font-semibold text-on-surface-muted whitespace-nowrap w-[41%]">ENTRY</th>
                <th scope="col" className="px-xs text-left font-label text-label-md font-semibold text-on-surface-muted whitespace-nowrap w-[22%]">SOURCE</th>
                <th scope="col" className="pl-xs pr-md text-right font-label text-label-md font-semibold text-on-surface-muted whitespace-nowrap w-[37%]">AMOUNT</th>
              </tr>
            </thead>
            <tbody>
              {groups.map(([date, list]) => (
                <DateGroupRows
                  key={date}
                  date={date}
                  entries={list}
                  expanded={expanded}
                  setExpanded={setExpanded}
                  entryKey={entryKey}
                  entryTitle={entryTitle}
                  entryAmount={entryAmount}
                  entryAmountClass={entryAmountClass}
                  sourceLabel={sourceLabel}
                  sourceDot={sourceDot}
                  splitLabel={splitLabel}
                  memberName={memberName}
                  members={members}
                  memberIndex={memberIndex}
                  splitsByExpense={splitsByExpense}
                  currencyCode={currencyCode}
                  readOnly={readOnly}
                  onDelete={setDeleteTarget}
                  onEditExpense={onEditExpense}
                  onEditContribution={onEditContribution}
                />
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={3} className="px-md py-lg text-center">
                    <p className="font-body text-body-md text-on-surface-muted">No matching entries</p>
                    <button
                      type="button"
                      onClick={() => { setQuery(""); setMemberId("all"); onClearMemberFilter(); setTypeFilter("all"); }}
                      className="mt-sm font-label text-label-md font-semibold text-accent"
                    >
                      Clear filters
                    </button>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <LedgerLegend />
      </div>

      {/* Desktop ledger table */}
      <div className="hidden lg:block bg-surface border border-outline rounded-xl overflow-hidden cool-card-shadow">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse min-w-[720px]">
            <thead>
              <tr className="bg-table-header border-b border-outline h-9">
                <th scope="col" className="pl-lg pr-sm text-left font-label text-label-md font-semibold text-on-surface-muted whitespace-nowrap w-[16%]">DATE</th>
                <th scope="col" className="px-sm text-left font-label text-label-md font-semibold text-on-surface-muted whitespace-nowrap w-[24%]">ENTRY</th>
                <th scope="col" className="px-sm text-left font-label text-label-md font-semibold text-on-surface-muted whitespace-nowrap w-[18%]">SOURCE / METHOD</th>
                <th scope="col" className="px-sm text-left font-label text-label-md font-semibold text-on-surface-muted whitespace-nowrap w-[22%]">SPLIT</th>
                <th scope="col" className="px-sm text-right font-label text-label-md font-semibold text-on-surface-muted whitespace-nowrap w-[12%]">AMOUNT</th>
                <th scope="col" className="pl-sm pr-lg text-right font-label text-label-md font-semibold text-on-surface-muted whitespace-nowrap w-[8%]">ACTIONS</th>
              </tr>
            </thead>
            <tbody>
              {groups.map(([date, list]) => (
                <DesktopGroupRows
                  key={date}
                  date={date}
                  entries={list}
                  expanded={expanded}
                  setExpanded={setExpanded}
                  entryKey={entryKey}
                  entryTitle={entryTitle}
                  entryAmount={entryAmount}
                  entryAmountClass={entryAmountClass}
                  sourceLabel={sourceLabel}
                  sourceDot={sourceDot}
                  splitLabel={splitLabel}
                  memberName={memberName}
                  members={members}
                  memberIndex={memberIndex}
                  splitsByExpense={splitsByExpense}
                  currencyCode={currencyCode}
                  readOnly={readOnly}
                  onDelete={setDeleteTarget}
                  onEditExpense={onEditExpense}
                  onEditContribution={onEditContribution}
                />
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-lg py-lg text-center">
                    <p className="font-body text-body-md text-on-surface-muted">No matching entries</p>
                    <button
                      type="button"
                      onClick={() => { setQuery(""); setMemberId("all"); onClearMemberFilter(); setTypeFilter("all"); }}
                      className="mt-sm font-label text-label-md font-semibold text-accent"
                    >
                      Clear filters
                    </button>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <LedgerLegend />
      </div>

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        title={deleteTarget?.kind === "expense" ? "Delete expense?" : "Delete contribution?"}
        confirmLabel="Delete"
        pending={deletePending}
        onConfirm={handleDelete}
        body="This entry will be removed and standings will be recalculated."
      />
    </div>
  );
}

function LedgerLegend() {
  return (
    <div className="bg-table-header border-t border-table-divider px-md py-sm flex items-center gap-lg whitespace-nowrap">
      <span className="inline-flex items-center gap-xs font-label text-label-sm text-on-surface-muted">
        <span className="w-2 h-2 rounded-full bg-accent shrink-0" /> Pot
      </span>
      <span className="inline-flex items-center gap-xs font-label text-label-sm text-on-surface-muted">
        <span className="w-2 h-2 rounded-full bg-pot-accent shrink-0" /> Out-of-Pocket
      </span>
      <span className="inline-flex items-center gap-xs font-label text-label-sm text-on-surface-muted">
        <span className="w-2 h-2 rounded-full bg-positive shrink-0" /> Contribution
      </span>
    </div>
  );
}

type RowCtx = {
  expanded: string | null;
  setExpanded: (k: string | null) => void;
  entryKey: (e: Entry) => string;
  entryTitle: (e: Entry) => string;
  entryAmount: (e: Entry) => number;
  entryAmountClass: (e: Entry) => string;
  sourceLabel: (e: Entry) => string;
  sourceDot: (e: Entry) => string;
  splitLabel: (e: Entry) => string;
  memberName: (id: string | null) => string;
  members: OutingMember[];
  memberIndex: Map<string, number>;
  splitsByExpense: Map<string, ExpenseSplit[]>;
  currencyCode: CurrencyCode;
  readOnly: boolean;
  onDelete: (e: Entry) => void;
  onEditExpense?: (e: Expense) => void;
  onEditContribution?: (c: Contribution) => void;
};

function DateGroupRows({ date, entries, ...ctx }: { date: string; entries: Entry[] } & RowCtx) {
  return (
    <>
      <tr className="bg-canvas border-b border-table-divider h-7">
        <th colSpan={3} scope="colgroup" className="px-md text-left font-mono text-mono-sm text-on-surface-muted uppercase whitespace-nowrap">
          {formatUpperDate(date)}
        </th>
      </tr>
      {entries.map((entry, i) => (
        <MobileEntryRows key={ctx.entryKey(entry)} entry={entry} alt={i % 2 === 1} last={i === entries.length - 1} {...ctx} />
      ))}
    </>
  );
}

function DesktopGroupRows({ date, entries, ...ctx }: { date: string; entries: Entry[] } & RowCtx) {
  return (
    <>
      <tr className="bg-canvas border-b border-table-divider h-7">
        <th colSpan={6} scope="colgroup" className="px-lg text-left font-mono text-mono-sm text-on-surface-muted uppercase whitespace-nowrap">
          {formatUpperDate(date)}
        </th>
      </tr>
      {entries.map((entry, i) => (
        <DesktopEntryRows key={ctx.entryKey(entry)} entry={entry} alt={i % 2 === 1} {...ctx} />
      ))}
    </>
  );
}

function ExpandButton({ expanded, onClick, label }: { expanded: boolean; onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      aria-expanded={expanded}
      aria-label={label}
      onClick={(e) => { e.stopPropagation(); onClick(); }}
      className="inline-flex items-center justify-center w-5 h-5 rounded-sm text-on-surface-muted hover:bg-surface-subtle hover:text-on-surface shrink-0"
    >
      {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
    </button>
  );
}

function DetailDrawer({ entry, ctx }: { entry: Entry; ctx: RowCtx }) {
  const isExpense = entry.kind === "expense";
  const expenseSplits = isExpense ? (ctx.splitsByExpense.get(entry.expense.id) ?? []) : [];
  const splitRows = isExpense
    ? expenseSplits
        .map((s) => ({ id: s.member_id, name: ctx.memberName(s.member_id), share: s.share_cents }))
        .sort((a, b) => (ctx.memberIndex.get(a.id) ?? 0) - (ctx.memberIndex.get(b.id) ?? 0))
    : [];
  const splitSum = splitRows.reduce((s, r) => s + r.share, 0);

  return (
    <tr className="bg-table-row-alt border-b border-outline">
      <td colSpan={isExpense && splitRows.length > 0 ? 3 : 3} className="px-md py-md">
        <div className="flex flex-col gap-sm">
          {isExpense ? (
            <>
              <p className="font-label text-label-sm text-on-surface-muted whitespace-nowrap truncate">
                {entry.expense.category} · {entry.expense.paid_by_member_id === null ? "Pot" : "Out-of-Pocket"} ·{" "}
                {entry.expense.split_type === "equal" ? "Equal" : entry.expense.split_type === "selected" ? "Selected" : "Custom"} (
                {splitRows.length || ctx.members.length})
                {entry.expense.note ? ` · ${entry.expense.note}` : ""}
              </p>
              {splitRows.length > 0 && (
                <div className="rounded-md bg-surface border border-table-divider overflow-hidden">
                  <table className="w-full border-collapse">
                    <thead>
                      <tr className="bg-table-header border-b border-table-divider h-8">
                        <th scope="col" className="px-md text-left font-label text-label-md font-semibold text-on-surface-muted whitespace-nowrap">MEMBER</th>
                        <th scope="col" className="px-md text-right font-label text-label-md font-semibold text-on-surface-muted whitespace-nowrap">SHARE</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-table-divider">
                      {splitRows.map((r, i) => (
                        <tr key={r.id} className={cn("h-9", i % 2 === 1 && "bg-table-row-alt")}>
                          <td className="px-md font-body text-body-sm text-on-surface whitespace-nowrap">{r.name}</td>
                          <td className="px-md text-right font-body text-body-sm text-on-surface tabular-nums whitespace-nowrap">
                            {formatMinor(r.share, ctx.currencyCode)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          ) : (
            <p className="font-label text-label-sm text-on-surface-muted whitespace-nowrap truncate">
              {entry.contribution.payment_method} · {formatShortDate(entry.contribution.contributed_at)}
              {entry.contribution.note ? ` · ${entry.contribution.note}` : ""}
            </p>
          )}

          <div className="border-t border-dashed border-divider pt-sm flex items-center justify-between gap-sm whitespace-nowrap">
            {isExpense ? (
              <span className="font-label text-label-sm text-on-surface-muted tabular-nums">
                Split sum: {formatMinor(splitSum, ctx.currencyCode)}
              </span>
            ) : (
              <span className="font-label text-label-sm text-on-surface-muted">Contribution</span>
            )}
            {!ctx.readOnly && (
              <div className="flex items-center gap-lg shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    if (isExpense) ctx.onEditExpense?.(entry.expense);
                    else ctx.onEditContribution?.(entry.contribution);
                  }}
                  className="font-label text-label-md font-semibold text-accent hover:opacity-80"
                >
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => ctx.onDelete(entry)}
                  className="font-label text-label-md font-semibold text-destructive hover:opacity-80"
                >
                  Delete
                </button>
              </div>
            )}
          </div>
        </div>
      </td>
    </tr>
  );
}

function MobileEntryRows({ entry, alt, last, ...ctx }: { entry: Entry; alt: boolean; last: boolean } & RowCtx) {
  const key = ctx.entryKey(entry);
  const isOpen = ctx.expanded === key;
  const amount = ctx.entryAmount(entry);
  const amtClass = ctx.entryAmountClass(entry);
  const src = ctx.sourceLabel(entry);

  return (
    <>
      <tr
        className={cn(
          "h-11 transition-colors cursor-pointer",
          isOpen ? "bg-surface" : alt ? "bg-table-row-alt" : "bg-surface",
          !last && "border-b border-table-divider"
        )}
        onClick={() => ctx.setExpanded(isOpen ? null : key)}
      >
        <td className="pl-md pr-xs font-body text-body-sm font-medium text-on-surface whitespace-nowrap truncate">
          {ctx.entryTitle(entry)}
        </td>
        <td className="px-xs whitespace-nowrap">
          <span className="inline-flex items-center gap-xs font-label text-label-md text-on-surface">
            <span className={cn("w-2 h-2 rounded-full shrink-0", ctx.sourceDot(entry))} aria-hidden="true" />
            <span className="truncate max-w-[90px]">{src}</span>
          </span>
        </td>
        <td className="pl-xs pr-md text-right whitespace-nowrap">
          <div className="inline-flex items-center justify-end gap-xs">
            <span className={cn("font-body text-body-sm tabular-nums", amtClass)}>
              {amount < 0 ? "−" : amount > 0 ? "+" : ""}
              {formatMinor(Math.abs(amount), ctx.currencyCode)}
            </span>
            <ExpandButton expanded={isOpen} onClick={() => ctx.setExpanded(isOpen ? null : key)} label={`Toggle ${ctx.entryTitle(entry)} details`} />
          </div>
        </td>
      </tr>
      {isOpen && <DetailDrawer entry={entry} ctx={ctx} />}
    </>
  );
}

function DesktopEntryRows({ entry, alt, ...ctx }: { entry: Entry; alt: boolean } & RowCtx) {
  const key = ctx.entryKey(entry);
  const isOpen = ctx.expanded === key;
  const amount = ctx.entryAmount(entry);
  const amtClass = ctx.entryAmountClass(entry);
  const src = ctx.sourceLabel(entry);
  const dateLabel = entry.date;

  return (
    <>
      <tr
        className={cn("h-11 transition-colors cursor-pointer", isOpen ? "bg-surface" : alt ? "bg-table-row-alt" : "bg-surface", "border-b border-table-divider")}
        onClick={() => ctx.setExpanded(isOpen ? null : key)}
      >
        <td className="pl-lg pr-sm font-mono text-mono-sm text-on-surface-muted whitespace-nowrap">
          {formatShortDate(dateLabel)}
        </td>
        <td className="px-sm font-body text-body-sm font-medium text-on-surface whitespace-nowrap truncate">
          {ctx.entryTitle(entry)}
        </td>
        <td className="px-sm whitespace-nowrap">
          <span className="inline-flex items-center gap-xs font-label text-label-md text-on-surface">
            <span className={cn("w-2 h-2 rounded-full shrink-0", ctx.sourceDot(entry))} aria-hidden="true" />
            <span className="truncate max-w-[110px]">{src}</span>
          </span>
        </td>
        <td className="px-sm font-label text-label-sm text-on-surface-muted whitespace-nowrap truncate">
          {ctx.splitLabel(entry) || "—"}
        </td>
        <td className="px-sm text-right whitespace-nowrap">
          <span className={cn("font-body text-body-sm tabular-nums", amtClass)}>
            {amount < 0 ? "−" : amount > 0 ? "+" : ""}
            {formatMinor(Math.abs(amount), ctx.currencyCode)}
          </span>
        </td>
        <td className="pl-sm pr-lg text-right whitespace-nowrap">
          <div className="inline-flex items-center justify-end gap-sm">
            {!ctx.readOnly && (
              <>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (entry.kind === "expense") ctx.onEditExpense?.(entry.expense);
                    else ctx.onEditContribution?.(entry.contribution);
                  }}
                  className="font-label text-label-md font-semibold text-accent hover:opacity-80"
                >
                  Edit
                </button>
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); ctx.onDelete(entry); }}
                  className="font-label text-label-md font-semibold text-destructive hover:opacity-80"
                >
                  Delete
                </button>
              </>
            )}
            <ExpandButton expanded={isOpen} onClick={() => ctx.setExpanded(isOpen ? null : key)} label={`Toggle ${ctx.entryTitle(entry)} details`} />
          </div>
        </td>
      </tr>
      {isOpen && <DetailDrawerDesktop entry={entry} ctx={ctx} />}
    </>
  );
}

function DetailDrawerDesktop({ entry, ctx }: { entry: Entry; ctx: RowCtx }) {
  // Reuse the same drawer but colspan 6
  const isExpense = entry.kind === "expense";
  const expenseSplits = isExpense ? (ctx.splitsByExpense.get(entry.expense.id) ?? []) : [];
  const splitRows = isExpense
    ? expenseSplits
        .map((s) => ({ id: s.member_id, name: ctx.memberName(s.member_id), share: s.share_cents }))
        .sort((a, b) => (ctx.memberIndex.get(a.id) ?? 0) - (ctx.memberIndex.get(b.id) ?? 0))
    : [];
  const splitSum = splitRows.reduce((s, r) => s + r.share, 0);

  return (
    <tr className="bg-table-row-alt border-b border-outline">
      <td colSpan={6} className="px-lg py-md">
        <div className="flex flex-col gap-sm max-w-2xl">
          {isExpense ? (
            <>
              <p className="font-label text-label-sm text-on-surface-muted whitespace-nowrap truncate">
                {entry.expense.category} · {entry.expense.paid_by_member_id === null ? "Pot" : "Out-of-Pocket"} ·{" "}
                {entry.expense.split_type === "equal" ? "Equal" : entry.expense.split_type === "selected" ? "Selected" : "Custom"} (
                {splitRows.length || ctx.members.length})
                {entry.expense.note ? ` · ${entry.expense.note}` : ""}
              </p>
              {splitRows.length > 0 && (
                <div className="rounded-md bg-surface border border-table-divider overflow-hidden">
                  <table className="w-full border-collapse">
                    <thead>
                      <tr className="bg-table-header border-b border-table-divider h-8">
                        <th scope="col" className="px-md text-left font-label text-label-md font-semibold text-on-surface-muted whitespace-nowrap">MEMBER</th>
                        <th scope="col" className="px-md text-right font-label text-label-md font-semibold text-on-surface-muted whitespace-nowrap">SHARE</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-table-divider">
                      {splitRows.map((r, i) => (
                        <tr key={r.id} className={cn("h-9", i % 2 === 1 && "bg-table-row-alt")}>
                          <td className="px-md font-body text-body-sm text-on-surface whitespace-nowrap">{r.name}</td>
                          <td className="px-md text-right font-body text-body-sm text-on-surface tabular-nums whitespace-nowrap">
                            {formatMinor(r.share, ctx.currencyCode)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          ) : (
            <p className="font-label text-label-sm text-on-surface-muted whitespace-nowrap truncate">
              {entry.contribution.payment_method} · {formatShortDate(entry.contribution.contributed_at)}
              {entry.contribution.note ? ` · ${entry.contribution.note}` : ""}
            </p>
          )}
          <div className="border-t border-dashed border-divider pt-sm flex items-center justify-between gap-sm whitespace-nowrap">
            {isExpense ? (
              <span className="font-label text-label-sm text-on-surface-muted tabular-nums">
                Split sum: {formatMinor(splitSum, ctx.currencyCode)}
              </span>
            ) : (
              <span className="font-label text-label-sm text-on-surface-muted">Contribution</span>
            )}
          </div>
        </div>
      </td>
    </tr>
  );
}
