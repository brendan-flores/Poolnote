"use client";

import { useCallback, useMemo, useState } from "react";
import { ChevronDown, ChevronUp, Landmark, Search } from "lucide-react";
import { DropdownSelect } from "@/components/ui/Dropdown";
import { formatMinor } from "@/lib/currency";
import { formatUpperDate, formatShortDate } from "@/lib/dates";
import { paymentMethodLabel } from "@/lib/payment-methods";
import { resolveHolderDisplay } from "@/lib/validation";
import type {
  Contribution,
  ContributionCoverage,
  CurrencyCode,
  Expense,
  ExpenseSplit,
  OutingFundAccount,
  OutingMember,
} from "@/types/database";
import { cn } from "@/lib/utils";

type Entry =
  | { kind: "expense"; date: string; created: string; expense: Expense }
  | { kind: "contribution"; date: string; created: string; contribution: Contribution }
  | { kind: "coverage"; date: string; created: string; coverage: ContributionCoverage };

const MOBILE_COLS = 4;
const DESKTOP_COLS = 7;

export function LedgerView({
  members,
  contributions,
  contributionCoverages = [],
  fundAccounts = [],
  expenses,
  splits,
  currencyCode,
  readOnly = false,
  memberFilter,
  onClearMemberFilter,
  onEditExpense,
  onEditContribution,
  onEditCoverage,
  onRequestDelete,
}: {
  outingId: string;
  members: OutingMember[];
  contributions: Contribution[];
  contributionCoverages?: ContributionCoverage[];
  fundAccounts?: OutingFundAccount[];
  expenses: Expense[];
  splits: ExpenseSplit[];
  currencyCode: CurrencyCode;
  readOnly?: boolean;
  memberFilter: string | null;
  onClearMemberFilter: () => void;
  onEditExpense?: (expense: Expense) => void;
  onEditContribution?: (contribution: Contribution) => void;
  onEditCoverage?: (coverage: ContributionCoverage) => void;
  onRequestDelete?: (kind: "expense" | "contribution" | "coverage", id: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [memberId, setMemberId] = useState<string>(memberFilter ?? "all");
  const [typeFilter, setTypeFilter] = useState<"all" | "expenses" | "in" | "covered">("all");
  const [expanded, setExpanded] = useState<string | null>(null);

  const memberName = useMemo(() => {
    const m = new Map(members.map((x) => [x.id, x.name]));
    return (id: string | null) => (id ? m.get(id) ?? "Member" : "Fund");
  }, [members]);

  const membersById = useMemo(() => new Map(members.map((m) => [m.id, m])), [members]);
  const accountsById = useMemo(() => new Map(fundAccounts.map((a) => [a.id, a])), [fundAccounts]);

  /** Holder label for a contribution: own holder fields, else linked account's. */
  const contributionHolder = useCallback(
    (c: Contribution): string | null => {
      const direct = resolveHolderDisplay(c, membersById)?.label ?? null;
      if (direct) return direct;
      const account = c.fund_account_id ? accountsById.get(c.fund_account_id) : undefined;
      return account ? resolveHolderDisplay(account, membersById)?.label ?? null : null;
    },
    [accountsById, membersById]
  );

  /** Location label: linked account label wins over free-text destination. */
  const contributionLocation = useCallback(
    (c: Contribution): string => {
      const account = c.fund_account_id ? accountsById.get(c.fund_account_id) : undefined;
      return account?.account_label ?? c.destination?.trim() ?? "";
    },
    [accountsById]
  );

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
    for (const c of contributionCoverages) {
      list.push({ kind: "coverage", date: c.covered_at, created: c.created_at, coverage: c });
    }
    return list.sort((a, b) => (a.date === b.date ? b.created.localeCompare(a.created) : b.date.localeCompare(a.date)));
  }, [contributions, contributionCoverages, expenses]);

  const memberMatches = useCallback(
    (entry: Entry, mid: string) => {
      if (mid === "all") return true;
      if (entry.kind === "contribution") return entry.contribution.member_id === mid;
      if (entry.kind === "coverage") {
        return (
          entry.coverage.covered_by_member_id === mid ||
          entry.coverage.covered_for_member_id === mid
        );
      }
      const e = entry.expense;
      if (e.paid_by_member_id === mid) return true;
      return (splitsByExpense.get(e.id) ?? []).some((s) => s.member_id === mid);
    },
    [splitsByExpense]
  );

  const q = query.trim().toLowerCase();
  const filtered = useMemo(
    () =>
      entries.filter((entry) => {
        if (!memberMatches(entry, memberId)) return false;
        if (typeFilter === "expenses" && entry.kind !== "expense") return false;
        if (typeFilter === "in" && entry.kind !== "contribution") return false;
        if (typeFilter === "covered" && entry.kind !== "coverage") return false;
        if (q) {
          const hay =
            entry.kind === "expense"
              ? [
                  entry.expense.title,
                  entry.expense.category,
                  entry.expense.note ?? "",
                  entry.expense.paid_by_member_id === null ? "fund" : memberName(entry.expense.paid_by_member_id),
                ]
              : entry.kind === "coverage"
                ? [
                    memberName(entry.coverage.covered_by_member_id),
                    memberName(entry.coverage.covered_for_member_id),
                    paymentMethodLabel(entry.coverage.payment_method),
                    entry.coverage.payment_method,
                    entry.coverage.note ?? "",
                  ]
                : [
                    memberName(entry.contribution.member_id),
                    paymentMethodLabel(entry.contribution.payment_method),
                    entry.contribution.payment_method,
                    contributionHolder(entry.contribution) ?? "",
                    contributionLocation(entry.contribution),
                    entry.contribution.destination ?? "",
                    entry.contribution.note ?? "",
                  ];
          if (!hay.some((h) => h.toLowerCase().includes(q))) return false;
        }
        return true;
      }),
    [entries, memberMatches, memberId, typeFilter, q, memberName, contributionHolder, contributionLocation]
  );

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

  const counts = useMemo(
    () => ({
      all: entries.length,
      expenses: entries.reduce((n, e) => n + (e.kind === "expense" ? 1 : 0), 0),
      in: entries.reduce((n, e) => n + (e.kind === "contribution" ? 1 : 0), 0),
      covered: entries.reduce((n, e) => n + (e.kind === "coverage" ? 1 : 0), 0),
    }),
    [entries]
  );

  function requestDelete(entry: Entry) {
    onRequestDelete?.(
      entry.kind,
      entry.kind === "expense"
        ? entry.expense.id
        : entry.kind === "coverage"
          ? entry.coverage.id
          : entry.contribution.id
    );
  }

  function entryTitle(entry: Entry) {
    if (entry.kind === "expense") return entry.expense.title;
    if (entry.kind === "coverage") {
      return `${memberName(entry.coverage.covered_by_member_id)} for ${memberName(entry.coverage.covered_for_member_id)}`;
    }
    return memberName(entry.contribution.member_id);
  }

  function entryAmount(entry: Entry) {
    if (entry.kind === "expense") return -entry.expense.amount_cents;
    if (entry.kind === "coverage") return entry.coverage.amount_cents;
    return entry.contribution.amount_cents;
  }

  function entryAmountClass(entry: Entry) {
    return entry.kind === "expense" ? "text-on-surface" : "text-positive";
  }

  function sourceLabel(entry: Entry) {
    if (entry.kind === "coverage") return paymentMethodLabel(entry.coverage.payment_method);
    if (entry.kind === "contribution") return paymentMethodLabel(entry.contribution.payment_method);
    const e = entry.expense;
    return e.paid_by_member_id === null ? "Fund" : memberName(e.paid_by_member_id);
  }

  function typeLabel(entry: Entry) {
    if (entry.kind === "expense") {
      return entry.expense.paid_by_member_id === null ? "Fund" : "Out-of-Pocket";
    }
    if (entry.kind === "coverage") return "Coverage";
    return "Contribution";
  }

  function splitLabel(entry: Entry) {
    if (entry.kind === "coverage") {
      const c = entry.coverage;
      const status = c.repaid_at === null ? "Unpaid" : "Repaid";
      return `${status} · ${paymentMethodLabel(c.payment_method)}${c.note ? ` · ${c.note}` : ""}`;
    }
    if (entry.kind !== "expense") return "";
    const e = entry.expense;
    const n = (splitsByExpense.get(e.id) ?? []).length || members.length;
    const label = e.split_type === "equal" ? "Equal" : e.split_type === "selected" ? "Selected" : "Custom";
    return `${e.category} · ${label} (${n})`;
  }

  const entryKey = (entry: Entry) =>
    entry.kind === "expense"
      ? `e-${entry.expense.id}`
      : entry.kind === "coverage"
        ? `cv-${entry.coverage.id}`
        : `c-${entry.contribution.id}`;

  const ctx: RowCtx = {
    expanded,
    setExpanded,
    entryKey,
    entryTitle,
    entryAmount,
    entryAmountClass,
    sourceLabel,
    typeLabel,
    splitLabel,
    memberName,
    members,
    membersById,
    accountsById,
    contributionHolder,
    contributionLocation,
    memberIndex,
    splitsByExpense,
    currencyCode,
    readOnly,
    onDelete: requestDelete,
    onEditExpense,
    onEditContribution,
    onEditCoverage,
  };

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
              placeholder="Search entries, holders, banks..."
              className="w-full h-10 pl-9 pr-md rounded-lg bg-surface border border-input-border font-body text-body-sm text-on-surface placeholder:text-placeholder focus:border-accent focus:ring-1 focus:ring-accent focus:outline-none"
            />
          </label>
          <DropdownSelect
            value={memberId}
            onChange={setMemberId}
            options={[
              { value: "all", label: "All members" },
              ...members.map((m) => ({ value: m.id, label: m.name })),
            ]}
            ariaLabel="Filter by member"
            size="sm"
            align="end"
            matchTriggerWidth={false}
            minMenuWidth={180}
            className="w-36 sm:w-44"
            menuClassName="w-56"
          />
        </div>

        <div className="flex items-center gap-1.5">
          {(
            [
              { key: "all", label: `All (${counts.all})` },
              { key: "expenses", label: `Expenses (${counts.expenses})` },
              { key: "in", label: `In (${counts.in})` },
              { key: "covered", label: `Covered (${counts.covered})` },
            ] as const
          ).map((p) => (
            <button
              key={p.key}
              type="button"
              aria-pressed={typeFilter === p.key}
              onClick={() => setTypeFilter(p.key)}
              className={cn(
                "inline-flex items-center h-8 px-2.5 rounded-full font-body text-[12px] font-medium shrink-0 whitespace-nowrap tabular-nums transition-colors",
                typeFilter === p.key
                  ? "bg-accent-container text-accent"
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
              className="inline-flex items-center h-8 px-2.5 rounded-full bg-surface border border-outline text-on-surface-muted hover:text-on-surface font-body text-[12px] font-medium shrink-0"
            >
              Clear member filter
            </button>
          )}
        </div>

      </section>

      {/* Mobile ledger table */}
      <div className="xl:hidden bg-surface border border-outline rounded-xl overflow-hidden cool-card-shadow">
        <div className="max-h-[492px] overflow-y-auto overflow-x-hidden ledger-scroll">
          <table className="w-full border-collapse table-fixed">
            <thead>
              <tr className="h-9 bg-table-header">
                <th scope="col" className="sticky top-0 z-10 bg-table-header ledger-sticky-th pl-3 pr-1.5 text-left font-body text-[11px] font-medium uppercase tracking-wide text-on-surface-muted whitespace-nowrap w-[26%]">ENTRY</th>
                <th scope="col" className="sticky top-0 z-10 bg-table-header ledger-sticky-th px-1.5 text-left font-body text-[11px] font-medium uppercase tracking-wide text-on-surface-muted whitespace-nowrap w-[21%]">SOURCE</th>
                <th scope="col" className="sticky top-0 z-10 bg-table-header ledger-sticky-th px-1.5 text-left font-body text-[11px] font-medium uppercase tracking-wide text-on-surface-muted whitespace-nowrap w-[25%]">TYPE</th>
                <th scope="col" className="sticky top-0 z-10 bg-table-header ledger-sticky-th pl-1.5 pr-3 text-right font-body text-[11px] font-medium uppercase tracking-wide text-on-surface-muted whitespace-nowrap w-[28%]">AMOUNT</th>
              </tr>
            </thead>
            <tbody>
              {groups.map(([date, list]) => (
                <DateGroupRows
                  key={date}
                  date={date}
                  entries={list}
                  colSpan={MOBILE_COLS}
                  cellPad="px-3"
                  {...ctx}
                />
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={MOBILE_COLS} className="px-3 py-lg text-center">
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
      </div>

      {/* Desktop ledger table */}
      <div className="hidden xl:block bg-surface border border-outline rounded-xl overflow-hidden cool-card-shadow">
        <div className="max-h-[560px] overflow-y-auto overflow-x-hidden ledger-scroll">
          <table className="w-full border-collapse table-fixed">
            <thead>
              <tr className="h-9 bg-table-header">
                <th scope="col" className="sticky top-0 z-10 bg-table-header ledger-sticky-th pl-lg pr-sm text-left font-body text-[11px] font-medium uppercase tracking-wide text-on-surface-muted whitespace-nowrap w-[10%]">DATE</th>
                <th scope="col" className="sticky top-0 z-10 bg-table-header ledger-sticky-th px-sm text-left font-body text-[11px] font-medium uppercase tracking-wide text-on-surface-muted whitespace-nowrap w-[20%]">ENTRY</th>
                <th scope="col" className="sticky top-0 z-10 bg-table-header ledger-sticky-th px-sm text-left font-body text-[11px] font-medium uppercase tracking-wide text-on-surface-muted whitespace-nowrap w-[14%]">SOURCE</th>
                <th scope="col" className="sticky top-0 z-10 bg-table-header ledger-sticky-th px-sm text-left font-body text-[11px] font-medium uppercase tracking-wide text-on-surface-muted whitespace-nowrap w-[12%]">TYPE</th>
                <th scope="col" className="sticky top-0 z-10 bg-table-header ledger-sticky-th px-sm text-left font-body text-[11px] font-medium uppercase tracking-wide text-on-surface-muted whitespace-nowrap w-[20%]">SPLIT</th>
                <th scope="col" className="sticky top-0 z-10 bg-table-header ledger-sticky-th px-sm text-right font-body text-[11px] font-medium uppercase tracking-wide text-on-surface-muted whitespace-nowrap w-[12%]">AMOUNT</th>
                <th scope="col" className="sticky top-0 z-10 bg-table-header ledger-sticky-th pl-sm pr-lg text-right font-body text-[11px] font-medium uppercase tracking-wide text-on-surface-muted whitespace-nowrap w-[12%]">ACTIONS</th>
              </tr>
            </thead>
            <tbody>
              {groups.map(([date, list]) => (
                <DateGroupRows
                  key={date}
                  date={date}
                  entries={list}
                  colSpan={DESKTOP_COLS}
                  cellPad="px-lg"
                  desktop
                  {...ctx}
                />
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={DESKTOP_COLS} className="px-lg py-lg text-center">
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
      </div>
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
  typeLabel: (e: Entry) => string;
  splitLabel: (e: Entry) => string;
  memberName: (id: string | null) => string;
  members: OutingMember[];
  membersById: Map<string, OutingMember>;
  accountsById: Map<string, OutingFundAccount>;
  contributionHolder: (c: Contribution) => string | null;
  contributionLocation: (c: Contribution) => string;
  memberIndex: Map<string, number>;
  splitsByExpense: Map<string, ExpenseSplit[]>;
  currencyCode: CurrencyCode;
  readOnly: boolean;
  onDelete: (e: Entry) => void;
  onEditExpense?: (e: Expense) => void;
  onEditContribution?: (c: Contribution) => void;
  onEditCoverage?: (c: ContributionCoverage) => void;
};

function DateGroupRows({
  date,
  entries,
  colSpan,
  cellPad,
  desktop = false,
  ...ctx
}: { date: string; entries: Entry[]; colSpan: number; cellPad: string; desktop?: boolean } & RowCtx) {
  return (
    <>
      <tr className="bg-canvas border-b border-table-divider h-7">
        <th
          colSpan={colSpan}
          scope="colgroup"
          className={cn(cellPad, "text-left font-mono text-mono-sm text-on-surface-muted uppercase whitespace-nowrap")}
        >
          {formatUpperDate(date)}
        </th>
      </tr>
      {entries.map((entry, i) =>
        desktop ? (
          <DesktopEntryRows key={ctx.entryKey(entry)} entry={entry} alt={i % 2 === 1} {...ctx} />
        ) : (
          <MobileEntryRows key={ctx.entryKey(entry)} entry={entry} alt={i % 2 === 1} {...ctx} />
        )
      )}
    </>
  );
}

function ExpandButton({
  expanded,
  onClick,
  title,
  controls,
}: {
  expanded: boolean;
  onClick: () => void;
  title: string;
  controls?: string;
}) {
  return (
    <button
      type="button"
      aria-expanded={expanded}
      aria-controls={controls}
      aria-label={`${expanded ? "Collapse" : "Expand"} ${title} details`}
      onClick={(e) => { e.stopPropagation(); onClick(); }}
      className="inline-flex items-center justify-center w-4 h-4 rounded-sm text-on-surface-muted hover:bg-surface-subtle hover:text-on-surface shrink-0"
    >
      {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
    </button>
  );
}

function EntryAmount({ entry, ctx }: { entry: Entry; ctx: RowCtx }) {
  const amount = ctx.entryAmount(entry);
  return (
    <span className={cn("font-body text-[13px] font-medium tabular-nums", ctx.entryAmountClass(entry))}>
      {amount < 0 ? "−" : amount > 0 ? "+" : ""}
      {formatMinor(Math.abs(amount), ctx.currencyCode)}
    </span>
  );
}

function SourceCell({ entry, ctx }: { entry: Entry; ctx: RowCtx }) {
  if (entry.kind === "contribution") {
    const holder = ctx.contributionHolder(entry.contribution);
    const location = ctx.contributionLocation(entry.contribution);
    const sub = [holder, location].filter(Boolean).join(" · ");
    return (
      <div className="flex min-w-0 flex-col leading-snug">
        <span className="font-body text-[11px] font-medium text-on-surface whitespace-normal break-words [overflow-wrap:anywhere]">
          {paymentMethodLabel(entry.contribution.payment_method)}
        </span>
        {sub ? (
          <span className="font-body text-[11px] font-normal text-on-surface-muted whitespace-normal break-words [overflow-wrap:anywhere]">
            → {sub}
          </span>
        ) : null}
      </div>
    );
  }
  return (
    <span className="font-body text-[11px] font-normal text-on-surface-muted whitespace-normal break-words [overflow-wrap:anywhere] leading-snug">
      {ctx.sourceLabel(entry)}
    </span>
  );
}

function ContributionDetailCard({
  contribution,
  ctx,
}: {
  contribution: Contribution;
  ctx: RowCtx;
}) {
  const destination = ctx.contributionLocation(contribution) || contribution.destination?.trim() || "";
  const holder = ctx.contributionHolder(contribution);
  const note = contribution.note?.trim();
  const rows = [
    {
      key: "method",
      label: "Payment method",
      hint: "How it was sent",
      value: paymentMethodLabel(contribution.payment_method),
      muted: false,
      icon: false,
    },
    {
      key: "holder",
      label: "Money holder",
      hint: "Received by",
      value: holder || "Unspecified",
      muted: !holder,
      icon: false,
    },
    {
      key: "destination",
      label: "Destination",
      hint: "Stored in",
      value: destination || "Unspecified",
      muted: !destination,
      icon: true,
    },
    {
      key: "date",
      label: "Date",
      hint: undefined,
      value: formatShortDate(contribution.contributed_at),
      muted: false,
      icon: false,
    },
    {
      key: "note",
      label: "Note",
      hint: undefined,
      value: note || "No note",
      muted: !note,
      icon: false,
    },
  ];

  return (
    <div className="rounded-lg bg-surface border border-table-divider overflow-hidden divide-y divide-table-divider">
      {rows.map((row) => (
        <div key={row.key} className="min-h-9 py-2 px-3 flex items-start justify-between gap-2">
          <span className="font-body text-[12px] text-on-surface-muted whitespace-normal break-words">
            {row.label}
            {row.hint ? <span className="text-[11px]"> ({row.hint})</span> : null}
          </span>
          <span
            className={cn(
              "font-body text-[13px] font-semibold text-on-surface text-right whitespace-normal break-words [overflow-wrap:anywhere]",
              row.muted && "font-normal text-on-surface-muted"
            )}
          >
            {row.icon ? (
              <span className="inline-flex items-center justify-end gap-1">
                <Landmark className="h-3.5 w-3.5 text-on-surface-muted shrink-0" aria-hidden="true" />
                <span>{row.value}</span>
              </span>
            ) : (
              row.value
            )}
          </span>
        </div>
      ))}
    </div>
  );
}

function DetailDrawer({ entry, ctx }: { entry: Entry; ctx: RowCtx }) {
  const isExpense = entry.kind === "expense";
  const isCoverage = entry.kind === "coverage";
  const expenseSplits = isExpense ? (ctx.splitsByExpense.get(entry.expense.id) ?? []) : [];
  const splitRows = isExpense
    ? expenseSplits
        .map((s) => ({ id: s.member_id, name: ctx.memberName(s.member_id), share: s.share_cents }))
        .sort((a, b) => (ctx.memberIndex.get(a.id) ?? 0) - (ctx.memberIndex.get(b.id) ?? 0))
    : [];
  const splitSum = splitRows.reduce((s, r) => s + r.share, 0);
  const contributionFlow =
    entry.kind === "contribution"
      ? (() => {
          const holder = ctx.contributionHolder(entry.contribution);
          const location = ctx.contributionLocation(entry.contribution);
          const held =
            holder && location
              ? `Held by ${holder} in ${location}`
              : holder
                ? `Held by ${holder}`
                : location
                  ? `Held in ${location}`
                  : "";
          return `Via ${paymentMethodLabel(entry.contribution.payment_method)}${held ? ` → ${held}` : ""}`;
        })()
      : "";
  const drawerId = `ledger-drawer-mobile-${ctx.entryKey(entry)}`;

  return (
    <tr id={drawerId} className="bg-table-row-alt border-b border-table-divider">
      <td colSpan={MOBILE_COLS} className="p-3">
        <div className="flex flex-col gap-2.5">
          {isExpense ? (
            <>
              <p className="font-body text-[12px] font-normal text-on-surface-muted whitespace-normal break-words [overflow-wrap:anywhere] leading-snug">
                {entry.expense.category} · {entry.expense.paid_by_member_id === null ? "Fund" : "Out-of-Pocket"} ·{" "}
                {entry.expense.split_type === "equal" ? "Equal" : entry.expense.split_type === "selected" ? "Selected" : "Custom"} (
                {splitRows.length || ctx.members.length})
                {entry.expense.note ? ` · ${entry.expense.note}` : ""}
              </p>
              {splitRows.length > 0 && (
                <div className="rounded-lg bg-surface border border-table-divider overflow-hidden">
                  <table className="w-full border-collapse">
                    <thead>
                      <tr className="bg-table-header border-b border-table-divider h-8">
                        <th scope="col" className="px-3 text-left font-body text-[11px] font-medium uppercase tracking-wide text-on-surface-muted whitespace-nowrap">MEMBER</th>
                        <th scope="col" className="px-3 text-right font-body text-[11px] font-medium uppercase tracking-wide text-on-surface-muted whitespace-nowrap">SHARE</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-table-divider">
                      {splitRows.map((r, i) => (
                        <tr key={r.id} className={cn("h-9", i % 2 === 1 && "bg-table-row-alt")}>
                          <td className="px-3 font-body text-[13px] text-on-surface whitespace-normal break-words [overflow-wrap:anywhere] leading-snug">{r.name}</td>
                          <td className="px-3 text-right font-body text-[13px] text-on-surface tabular-nums whitespace-nowrap">
                            {formatMinor(r.share, ctx.currencyCode)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          ) : isCoverage ? (
            <p className="font-body text-[12px] font-normal text-on-surface-muted whitespace-normal break-words [overflow-wrap:anywhere] leading-snug">
              Covered by {ctx.memberName(entry.coverage.covered_by_member_id)} for{" "}
              {ctx.memberName(entry.coverage.covered_for_member_id)} ·{" "}
              {paymentMethodLabel(entry.coverage.payment_method)} ·{" "}
              {formatShortDate(entry.coverage.covered_at)}
              {entry.coverage.note ? ` · ${entry.coverage.note}` : ""} ·{" "}
              {entry.coverage.repaid_at === null ? "Unpaid" : "Repaid"}
            </p>
          ) : (
            <ContributionDetailCard contribution={entry.contribution} ctx={ctx} />
          )}

          <div className="border-t border-dashed border-divider pt-2.5 flex items-center justify-between gap-2 whitespace-normal">
            {isExpense ? (
              <span className="font-body text-[12px] text-on-surface-muted tabular-nums">
                Split sum: {formatMinor(splitSum, ctx.currencyCode)}
              </span>
            ) : isCoverage ? (
              <span className="font-body text-[12px] text-on-surface-muted">
                {entry.coverage.repaid_at === null ? "Coverage · Unpaid" : "Coverage · Repaid"}
              </span>
            ) : (
              <span className="font-body text-[12px] text-on-surface-muted min-w-0 whitespace-normal break-words [overflow-wrap:anywhere]">
                {contributionFlow}
              </span>
            )}
            {!ctx.readOnly && (
              <div className="flex items-center gap-4 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    if (isExpense) ctx.onEditExpense?.(entry.expense);
                    else if (isCoverage) ctx.onEditCoverage?.(entry.coverage);
                    else ctx.onEditContribution?.(entry.contribution);
                  }}
                  className="font-body text-[12px] font-semibold text-accent hover:opacity-80"
                >
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => ctx.onDelete(entry)}
                  className="font-body text-[12px] font-semibold text-destructive hover:opacity-80"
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

function MobileEntryRows({ entry, alt, ...ctx }: { entry: Entry; alt: boolean } & RowCtx) {
  const key = ctx.entryKey(entry);
  const drawerId = `ledger-drawer-mobile-${key}`;
  const isOpen = ctx.expanded === key;
  const title = ctx.entryTitle(entry);

  return (
    <>
      <tr
        className={cn(
          "min-h-11 transition-colors cursor-pointer",
          isOpen ? "bg-surface" : alt ? "bg-table-row-alt" : "bg-surface",
          "border-b border-table-divider"
        )}
        onClick={() => ctx.setExpanded(isOpen ? null : key)}
      >
        <td className="pl-3 pr-1.5 py-2.5 align-middle font-body text-[13px] font-medium text-on-surface whitespace-normal break-words [overflow-wrap:anywhere] leading-snug">
          {title}
        </td>
        <td className="px-1.5 py-2.5 align-middle font-body text-[11px] font-normal text-on-surface-muted whitespace-normal break-words [overflow-wrap:anywhere] leading-snug">
          <SourceCell entry={entry} ctx={ctx} />
        </td>
        <td className="px-1.5 py-2.5 align-middle font-body text-[11px] font-normal text-on-surface-muted whitespace-normal break-words [overflow-wrap:anywhere] leading-snug">
          {ctx.typeLabel(entry)}
        </td>
        <td className="pl-1.5 pr-3 py-2.5 align-middle text-right whitespace-nowrap">
          <div className="inline-flex items-center justify-end gap-0.5">
            <EntryAmount entry={entry} ctx={ctx} />
            <ExpandButton expanded={isOpen} onClick={() => ctx.setExpanded(isOpen ? null : key)} title={title} controls={drawerId} />
          </div>
        </td>
      </tr>
      {isOpen && <DetailDrawer entry={entry} ctx={ctx} />}
    </>
  );
}

function DesktopEntryRows({ entry, alt, ...ctx }: { entry: Entry; alt: boolean } & RowCtx) {
  const key = ctx.entryKey(entry);
  const drawerId = `ledger-drawer-desktop-${key}`;
  const isOpen = ctx.expanded === key;
  const title = ctx.entryTitle(entry);

  return (
    <>
      <tr
        className={cn("min-h-11 transition-colors cursor-pointer", isOpen ? "bg-surface" : alt ? "bg-table-row-alt" : "bg-surface", "border-b border-table-divider")}
        onClick={() => ctx.setExpanded(isOpen ? null : key)}
      >
        <td className="pl-lg pr-sm py-2.5 align-middle font-mono text-mono-sm text-on-surface-muted whitespace-nowrap">
          {formatShortDate(entry.date)}
        </td>
        <td className="px-sm py-2.5 align-middle font-body text-[13px] font-medium text-on-surface whitespace-normal break-words [overflow-wrap:anywhere] leading-snug">
          {title}
        </td>
        <td className="px-sm py-2.5 align-middle font-body text-[11px] font-normal text-on-surface-muted whitespace-normal break-words [overflow-wrap:anywhere] leading-snug">
          <SourceCell entry={entry} ctx={ctx} />
        </td>
        <td className="px-sm py-2.5 align-middle font-body text-[11px] font-normal text-on-surface-muted whitespace-normal break-words [overflow-wrap:anywhere] leading-snug">
          {ctx.typeLabel(entry)}
        </td>
        <td className="px-sm py-2.5 align-middle font-body text-[12px] font-normal text-on-surface-muted whitespace-normal break-words [overflow-wrap:anywhere] leading-snug">
          {ctx.splitLabel(entry) || "—"}
        </td>
        <td className="px-sm py-2.5 align-middle text-right whitespace-nowrap">
          <EntryAmount entry={entry} ctx={ctx} />
        </td>
        <td className="pl-sm pr-lg py-2.5 align-middle text-right whitespace-nowrap">
          <div className="inline-flex items-center justify-end gap-sm">
            {!ctx.readOnly && (
              <>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (entry.kind === "expense") ctx.onEditExpense?.(entry.expense);
                    else if (entry.kind === "coverage") ctx.onEditCoverage?.(entry.coverage);
                    else ctx.onEditContribution?.(entry.contribution);
                  }}
                  className="font-body text-[12px] font-semibold text-accent hover:opacity-80"
                >
                  Edit
                </button>
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); ctx.onDelete(entry); }}
                  className="font-body text-[12px] font-semibold text-destructive hover:opacity-80"
                >
                  Delete
                </button>
              </>
            )}
            <ExpandButton expanded={isOpen} onClick={() => ctx.setExpanded(isOpen ? null : key)} title={title} controls={drawerId} />
          </div>
        </td>
      </tr>
      {isOpen && <DetailDrawerDesktop entry={entry} ctx={ctx} />}
    </>
  );
}

function DetailDrawerDesktop({ entry, ctx }: { entry: Entry; ctx: RowCtx }) {
  const isExpense = entry.kind === "expense";
  const isCoverage = entry.kind === "coverage";
  const expenseSplits = isExpense ? (ctx.splitsByExpense.get(entry.expense.id) ?? []) : [];
  const splitRows = isExpense
    ? expenseSplits
        .map((s) => ({ id: s.member_id, name: ctx.memberName(s.member_id), share: s.share_cents }))
        .sort((a, b) => (ctx.memberIndex.get(a.id) ?? 0) - (ctx.memberIndex.get(b.id) ?? 0))
    : [];
  const splitSum = splitRows.reduce((s, r) => s + r.share, 0);
  const contributionFlow =
    entry.kind === "contribution"
      ? (() => {
          const holder = ctx.contributionHolder(entry.contribution);
          const location = ctx.contributionLocation(entry.contribution);
          const held =
            holder && location
              ? `Held by ${holder} in ${location}`
              : holder
                ? `Held by ${holder}`
                : location
                  ? `Held in ${location}`
                  : "";
          return `Via ${paymentMethodLabel(entry.contribution.payment_method)}${held ? ` → ${held}` : ""}`;
        })()
      : "";
  const drawerId = `ledger-drawer-desktop-${ctx.entryKey(entry)}`;

  return (
    <tr id={drawerId} className="bg-table-row-alt border-b border-outline">
      <td colSpan={DESKTOP_COLS} className="px-lg py-md">
        <div className="flex flex-col gap-2.5 max-w-2xl">
          {isExpense ? (
            <>
              <p className="font-body text-[12px] font-normal text-on-surface-muted whitespace-normal break-words [overflow-wrap:anywhere] leading-snug">
                {entry.expense.category} · {entry.expense.paid_by_member_id === null ? "Fund" : "Out-of-Pocket"} ·{" "}
                {entry.expense.split_type === "equal" ? "Equal" : entry.expense.split_type === "selected" ? "Selected" : "Custom"} (
                {splitRows.length || ctx.members.length})
                {entry.expense.note ? ` · ${entry.expense.note}` : ""}
              </p>
              {splitRows.length > 0 && (
                <div className="rounded-lg bg-surface border border-table-divider overflow-hidden">
                  <table className="w-full border-collapse">
                    <thead>
                      <tr className="bg-table-header border-b border-table-divider h-8">
                        <th scope="col" className="px-3 text-left font-body text-[11px] font-medium uppercase tracking-wide text-on-surface-muted whitespace-nowrap">MEMBER</th>
                        <th scope="col" className="px-3 text-right font-body text-[11px] font-medium uppercase tracking-wide text-on-surface-muted whitespace-nowrap">SHARE</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-table-divider">
                      {splitRows.map((r, i) => (
                        <tr key={r.id} className={cn("h-9", i % 2 === 1 && "bg-table-row-alt")}>
                          <td className="px-3 font-body text-[13px] text-on-surface whitespace-normal break-words [overflow-wrap:anywhere] leading-snug">{r.name}</td>
                          <td className="px-3 text-right font-body text-[13px] text-on-surface tabular-nums whitespace-nowrap">
                            {formatMinor(r.share, ctx.currencyCode)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          ) : isCoverage ? (
            <p className="font-body text-[12px] font-normal text-on-surface-muted whitespace-normal break-words [overflow-wrap:anywhere] leading-snug">
              Covered by {ctx.memberName(entry.coverage.covered_by_member_id)} for{" "}
              {ctx.memberName(entry.coverage.covered_for_member_id)} ·{" "}
              {paymentMethodLabel(entry.coverage.payment_method)} ·{" "}
              {formatShortDate(entry.coverage.covered_at)}
              {entry.coverage.note ? ` · ${entry.coverage.note}` : ""} ·{" "}
              {entry.coverage.repaid_at === null ? "Unpaid" : "Repaid"}
            </p>
          ) : (
            <ContributionDetailCard contribution={entry.contribution} ctx={ctx} />
          )}
          <div className="border-t border-dashed border-divider pt-2.5 flex items-center justify-between gap-2 whitespace-normal">
            {isExpense ? (
              <span className="font-body text-[12px] text-on-surface-muted tabular-nums">
                Split sum: {formatMinor(splitSum, ctx.currencyCode)}
              </span>
            ) : isCoverage ? (
              <span className="font-body text-[12px] text-on-surface-muted">
                {entry.coverage.repaid_at === null ? "Coverage · Unpaid" : "Coverage · Repaid"}
              </span>
            ) : (
              <span className="font-body text-[12px] text-on-surface-muted min-w-0 whitespace-normal break-words [overflow-wrap:anywhere]">
                {contributionFlow}
              </span>
            )}
          </div>
        </div>
      </td>
    </tr>
  );
}
