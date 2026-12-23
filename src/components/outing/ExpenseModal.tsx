"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Calendar, CheckCircle2, ChevronDown, AlertTriangle } from "lucide-react";
import { toast } from "sonner";
import { FormModal } from "@/components/ui/FormModal";
import { formatMinor, getCurrencyPreset, parseMajorToMinor } from "@/lib/currency";
import { currentLocalDateISO, isValidISODate } from "@/lib/dates";
import { calculateExpenseSplits } from "@/lib/ledger";
import { MemberAvatar } from "./MemberAvatar";
import { saveExpense } from "@/app/outings/[id]/actions";
import type {
  CurrencyCode,
  Expense,
  ExpenseCategory,
  ExpenseSplit,
  OutingMember,
  SplitType,
} from "@/types/database";
import { cn } from "@/lib/utils";

const CATEGORIES: ExpenseCategory[] = [
  "Food & Drinks", "Transport", "Accommodation", "Activities", "Supplies", "General", "Other",
];

function minorToInput(minor: number, decimals: number): string {
  if (decimals === 0) return String(minor);
  const int = Math.floor(minor / 100);
  const frac = String(minor % 100).padStart(2, "0");
  return `${int}.${frac}`;
}

export function ExpenseModal({
  open,
  onOpenChange,
  outingId,
  currencyCode,
  members,
  splits,
  existing,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  outingId: string;
  currencyCode: CurrencyCode;
  members: OutingMember[];
  splits: ExpenseSplit[];
  existing?: Expense | null;
}) {
  const router = useRouter();
  const preset = getCurrencyPreset(currencyCode);
  const isEdit = Boolean(existing);
  const sortedMembers = useMemo(
    () => [...members].sort((a, b) => a.sort_order - b.sort_order || a.id.localeCompare(b.id)),
    [members]
  );
  const memberIndex = useMemo(
    () => new Map(sortedMembers.map((m, i) => [m.id, i])),
    [sortedMembers]
  );

  const existingSplits = useMemo(
    () => (existing ? splits.filter((s) => s.expense_id === existing.id) : []),
    [existing, splits]
  );

  const [amount, setAmount] = useState("");
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<ExpenseCategory>("General");
  const [date, setDate] = useState(currentLocalDateISO());
  const [paidBy, setPaidBy] = useState<string>(""); // "" = pot, else member id
  const [splitType, setSplitType] = useState<SplitType>("equal");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [customInputs, setCustomInputs] = useState<Record<string, string>>({});
  const [note, setNote] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [prevOpen, setPrevOpen] = useState(open);
  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) {
      setAmount(existing ? minorToInput(existing.amount_cents, preset.decimals) : "");
      setTitle(existing?.title ?? "");
      setCategory(existing?.category ?? "General");
      setDate(existing?.spent_at ?? currentLocalDateISO());
      setPaidBy(existing?.paid_by_member_id ?? "");
      setSplitType(existing?.split_type ?? "equal");
      setSelectedIds(new Set(existingSplits.map((s) => s.member_id)));
      setCustomInputs(
        Object.fromEntries(
          existingSplits.map((s) => [s.member_id, minorToInput(s.share_cents, preset.decimals)])
        )
      );
      setNote(existing?.note ?? "");
      setError(null);
    }
  }

  const totalMinor = parseMajorToMinor(amount, currencyCode);

  // Equal preview
  const equalPreview = useMemo(() => {
    if (splitType !== "equal" || totalMinor === null || totalMinor <= 0 || sortedMembers.length === 0) return null;
    try {
      return calculateExpenseSplits({ totalMinor, splitType: "equal", members: sortedMembers });
    } catch {
      return null;
    }
  }, [splitType, totalMinor, sortedMembers]);

  // Selected preview
  const selectedPreview = useMemo(() => {
    if (splitType !== "selected" || totalMinor === null || totalMinor <= 0) return null;
    try {
      return calculateExpenseSplits({
        totalMinor,
        splitType: "selected",
        members: sortedMembers,
        selectedMemberIds: [...selectedIds],
      });
    } catch {
      return null;
    }
  }, [splitType, totalMinor, selectedIds, sortedMembers]);

  // Custom values
  const customParsed = useMemo(() => {
    const map: Record<string, number | null> = {};
    for (const m of sortedMembers) {
      const raw = customInputs[m.id];
      if (raw === undefined || raw.trim() === "") { map[m.id] = null; continue; }
      map[m.id] = parseMajorToMinor(raw, currencyCode);
    }
    return map;
  }, [customInputs, sortedMembers, currencyCode]);

  const customSum = useMemo(() => {
    let sum = 0;
    let hasInvalid = false;
    for (const m of sortedMembers) {
      const v = customParsed[m.id];
      if (v === null) continue;
      if (v === undefined) { hasInvalid = true; continue; }
      sum += v;
    }
    return { sum, hasInvalid };
  }, [customParsed, sortedMembers]);

  const customRemaining = totalMinor !== null ? totalMinor - customSum.sum : null;
  const customValid =
    totalMinor !== null &&
    totalMinor > 0 &&
    customRemaining === 0 &&
    Object.values(customParsed).every((v) => v === null || v === 0 || (v !== undefined && v >= 0));

  function splitEvenly() {
    if (totalMinor === null || totalMinor <= 0) return;
    const n = sortedMembers.length;
    const base = Math.floor(totalMinor / n);
    const rem = totalMinor - base * n;
    const next: Record<string, string> = {};
    sortedMembers.forEach((m, i) => {
      next[m.id] = minorToInput(base + (i < rem ? 1 : 0), preset.decimals);
    });
    setCustomInputs(next);
  }

  const canSave =
    members.length > 0 &&
    totalMinor !== null && totalMinor > 0 &&
    title.trim().length > 0 &&
    (splitType === "equal" ||
      (splitType === "selected" && selectedIds.size > 0) ||
      (splitType === "custom" && customValid));

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (members.length === 0) { setError("Add at least one friend before adding an expense."); return; }
    if (!canSave) {
      setError(
        splitType === "custom"
          ? "Custom split must exactly match the expense amount."
          : splitType === "selected"
            ? "Select at least one member."
            : "Check the form fields."
      );
      return;
    }
    if (!isValidISODate(date)) { setError("Pick a valid date."); return; }

    let splitsOut;
    try {
      if (splitType === "equal") {
        splitsOut = calculateExpenseSplits({ totalMinor: totalMinor!, splitType: "equal", members: sortedMembers });
      } else if (splitType === "selected") {
        splitsOut = calculateExpenseSplits({
          totalMinor: totalMinor!,
          splitType: "selected",
          members: sortedMembers,
          selectedMemberIds: [...selectedIds],
        });
      } else {
        const customShares: Record<string, number> = {};
        for (const m of sortedMembers) {
          const v = customParsed[m.id];
          if (v !== null && v !== undefined && v > 0) customShares[m.id] = v;
        }
        splitsOut = calculateExpenseSplits({
          totalMinor: totalMinor!,
          splitType: "custom",
          members: sortedMembers,
          customShares,
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Invalid split.");
      return;
    }

    setPending(true);
    const res = await saveExpense({
      outing_id: outingId,
      expense_id: existing?.id ?? null,
      title,
      category,
      amount_input: amount,
      currency_code: currencyCode,
      paid_by_member_id: paidBy || null,
      split_type: splitType,
      note: note || undefined,
      spent_at: date,
      splits: splitsOut,
    });
    setPending(false);
    if (!res.ok) { setError(res.error); return; }
    toast.success(isEdit ? "Expense updated." : "Expense added.");
    onOpenChange(false);
    router.refresh();
  }

  if (members.length === 0) {
    return (
      <FormModal open={open} onOpenChange={onOpenChange} title="Add Expense">
        <p className="font-body text-body-md text-on-surface-muted">
          Add at least one friend first — expenses need members to split with.
        </p>
      </FormModal>
    );
  }

  return (
    <FormModal
      open={open}
      onOpenChange={onOpenChange}
      title={isEdit ? "Edit Expense" : "Add Expense"}
      footer={
        <form onSubmit={handleSubmit} className="flex items-center gap-sm">
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="w-1/3 h-[44px] px-md rounded-md bg-surface border border-outline text-on-surface flex items-center justify-center transition-colors hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent shrink-0"
          >
            <span className="font-body text-body-sm font-semibold">Cancel</span>
          </button>
          <button
            type="submit"
            disabled={pending || !canSave}
            className="flex-1 h-[44px] px-md rounded-md bg-primary text-surface flex items-center justify-center transition-opacity hover:opacity-95 active:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-60"
          >
            <span className="font-body text-body-sm font-semibold">
              {pending ? "Saving…" : isEdit ? "Save Changes" : "Save Expense"}
            </span>
          </button>
        </form>
      }
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-lg">
        {/* Amount */}
        <div className="flex flex-col gap-xs">
          <label htmlFor="expense-amount" className="font-label text-label-md text-on-surface-muted">Amount</label>
          <div className="bg-surface border border-input-border rounded-md px-md py-sm flex items-center justify-between gap-sm focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/25">
            <span className="font-headline text-headline-md text-on-surface-muted select-none">{preset.symbol}</span>
            <input
              id="expense-amount"
              type="text"
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0.00"
              className="w-full text-right font-display text-display-lg text-on-surface tabular-nums bg-transparent border-0 p-0 focus:ring-0 focus:outline-none"
            />
          </div>
        </div>

        {/* Title */}
        <div className="flex flex-col gap-xs">
          <label htmlFor="expense-title" className="font-label text-label-md text-on-surface-muted">Title</label>
          <input
            id="expense-title"
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={80}
            required
            className="w-full h-11 px-md rounded-md bg-surface border border-input-border font-body text-body-md text-on-surface focus:border-accent focus:ring-1 focus:ring-accent focus:outline-none"
          />
        </div>

        {/* Category & Date */}
        <div className="grid grid-cols-2 gap-md">
          <div className="flex flex-col gap-xs">
            <label htmlFor="expense-category" className="font-label text-label-md text-on-surface-muted">Category</label>
            <div className="relative">
              <select
                id="expense-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
                className="w-full h-11 pl-md pr-xl rounded-md bg-surface border border-input-border font-body text-body-sm text-on-surface appearance-none focus:border-accent focus:ring-1 focus:ring-accent focus:outline-none"
              >
                {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
              <ChevronDown className="w-4 h-4 text-on-surface-muted pointer-events-none absolute right-md top-1/2 -translate-y-1/2" />
            </div>
          </div>
          <div className="flex flex-col gap-xs">
            <label htmlFor="expense-date" className="font-label text-label-md text-on-surface-muted">Date</label>
            <div className="relative">
              <input
                id="expense-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full h-11 pl-md pr-xl rounded-md bg-surface border border-input-border font-body text-body-sm text-on-surface tabular-nums focus:border-accent focus:ring-1 focus:ring-accent focus:outline-none"
              />
              <Calendar className="w-4 h-4 text-on-surface-muted pointer-events-none absolute right-md top-1/2 -translate-y-1/2" />
            </div>
          </div>
        </div>

        {/* Paid by */}
        <div className="flex flex-col gap-sm">
          <span className="font-label text-label-md text-on-surface-muted">Paid by</span>
          <div role="radiogroup" aria-label="Paid by source" className="bg-surface-subtle rounded-xl p-xs grid grid-cols-2 gap-xs">
            {(
              [
                { key: "", label: "Central Pot" },
                { key: "__oop__", label: "Out-of-Pocket" },
              ] as const
            ).map((opt) => {
              const active = opt.key === "" ? paidBy === "" : paidBy !== "";
              return (
                <button
                  key={opt.label}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setPaidBy(opt.key === "" ? "" : paidBy || sortedMembers[0]?.id || "")}
                  className={cn(
                    "h-9 px-sm rounded-md flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
                    active ? "bg-surface text-primary font-semibold cool-pill-shadow" : "text-on-surface-muted hover:text-on-surface"
                  )}
                >
                  <span className={cn("font-label text-label-md", active && "font-semibold")}>{opt.label}</span>
                </button>
              );
            })}
          </div>
          {paidBy !== "" && (
            <div className="flex flex-col gap-xs">
              <div className="relative">
                <select
                  value={paidBy}
                  onChange={(e) => setPaidBy(e.target.value)}
                  aria-label="Select member who paid"
                  className="w-full h-11 pl-md pr-xl rounded-md bg-surface border border-input-border font-body text-body-md text-on-surface appearance-none focus:border-accent focus:ring-1 focus:ring-accent focus:outline-none"
                >
                  {sortedMembers.map((m) => (
                    <option key={m.id} value={m.id}>{m.name}</option>
                  ))}
                </select>
                <ChevronDown className="w-4 h-4 text-on-surface-muted pointer-events-none absolute right-md top-1/2 -translate-y-1/2" />
              </div>
              <p className="font-label text-label-sm text-pot-accent-text flex items-center gap-xs px-xs">
                <span className="w-2 h-2 rounded-full bg-pot-accent shrink-0" />
                <span>{members.find((m) => m.id === paidBy)?.name ?? "Member"} will be credited for reimbursement.</span>
              </p>
            </div>
          )}
        </div>

        {/* Split rule */}
        <div className="flex flex-col gap-sm">
          <div className="flex items-center justify-between gap-sm">
            <span className="font-label text-label-md text-on-surface-muted">Split rule</span>
            {splitType === "custom" && (
              <button
                type="button"
                onClick={splitEvenly}
                className="text-accent hover:opacity-80 transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-sm px-xs"
              >
                <span className="font-label text-label-md font-semibold">Split evenly</span>
              </button>
            )}
          </div>

          <div role="radiogroup" aria-label="Split rule" className="bg-surface-subtle rounded-xl p-xs grid grid-cols-3 gap-xs">
            {(
              [
                { key: "equal", label: "Equal (All)" },
                { key: "selected", label: "Selected" },
                { key: "custom", label: "Custom" },
              ] as const
            ).map((opt) => {
              const active = splitType === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setSplitType(opt.key)}
                  className={cn(
                    "h-9 px-sm rounded-md flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
                    active ? "bg-surface text-primary font-semibold cool-pill-shadow" : "text-on-surface-muted hover:text-on-surface"
                  )}
                >
                  <span className={cn("font-label text-label-md", active && "font-semibold")}>{opt.label}</span>
                </button>
              );
            })}
          </div>

          {/* Equal preview */}
          {splitType === "equal" && equalPreview && (
            <div className="bg-surface border border-outline rounded-xl divide-y divide-table-divider overflow-hidden">
              {equalPreview.map((s, i) => {
                const m = sortedMembers.find((x) => x.id === s.member_id)!;
                return (
                  <div key={s.member_id} className={cn("px-md py-sm flex items-center justify-between gap-sm", i % 2 === 1 && "bg-table-row-alt")}>
                    <div className="flex items-center gap-sm min-w-0">
                      <MemberAvatar name={m.name} index={memberIndex.get(m.id) ?? 0} size="lg" className="w-7 h-7" />
                      <span className="font-body text-body-md text-on-surface truncate">{m.name}</span>
                    </div>
                    <span className="font-body text-body-sm text-on-surface tabular-nums">
                      {formatMinor(s.share_cents, currencyCode)}
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          {/* Selected checkboxes */}
          {splitType === "selected" && (
            <div className="flex flex-col gap-sm">
              <div className="flex items-center gap-lg">
                <button
                  type="button"
                  onClick={() => setSelectedIds(new Set(sortedMembers.map((m) => m.id)))}
                  className="font-label text-label-md font-semibold text-accent hover:opacity-80"
                >
                  Select all
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedIds(new Set())}
                  className="font-label text-label-md font-semibold text-accent hover:opacity-80"
                >
                  Clear
                </button>
              </div>
              <div className="bg-surface border border-outline rounded-xl divide-y divide-table-divider overflow-hidden">
                {sortedMembers.map((m, i) => {
                  const checked = selectedIds.has(m.id);
                  const share = selectedPreview?.find((s) => s.member_id === m.id)?.share_cents;
                  return (
                    <label key={m.id} className={cn("px-md py-sm flex items-center justify-between gap-sm cursor-pointer", i % 2 === 1 && "bg-table-row-alt")}>
                      <span className="flex items-center gap-sm min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setSelectedIds((prev) => {
                              const next = new Set(prev);
                              if (next.has(m.id)) next.delete(m.id); else next.add(m.id);
                              return next;
                            })
                          }
                          className="w-4 h-4 accent-[#1E5C8A]"
                        />
                        <MemberAvatar name={m.name} index={memberIndex.get(m.id) ?? 0} size="lg" className="w-7 h-7" />
                        <span className="font-body text-body-md text-on-surface truncate">{m.name}</span>
                      </span>
                      {checked && share !== undefined && totalMinor !== null && (
                        <span className="font-body text-body-sm text-on-surface-muted tabular-nums">
                          {formatMinor(share, currencyCode)}
                        </span>
                      )}
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          {/* Custom inputs */}
          {splitType === "custom" && (
            <div className="flex flex-col gap-sm">
              <div className="bg-surface border border-outline rounded-xl divide-y divide-table-divider overflow-hidden">
                {sortedMembers.map((m, i) => {
                  return (
                    <div key={m.id} className={cn("px-md py-sm flex items-center justify-between gap-sm", i % 2 === 1 && "bg-table-row-alt")}>
                      <div className="flex items-center gap-sm min-w-0">
                        <MemberAvatar name={m.name} index={memberIndex.get(m.id) ?? 0} size="lg" className="w-7 h-7" />
                        <span className="font-body text-body-md text-on-surface truncate">{m.name}</span>
                      </div>
                      <div className="w-28 h-9 px-sm rounded-md bg-table-row-alt border border-input-border flex items-center justify-between gap-xs shrink-0 focus-within:border-accent focus-within:ring-1 focus-within:ring-accent">
                        <span className="font-label text-label-md text-on-surface-muted select-none">{preset.symbol}</span>
                        <input
                          type="text"
                          inputMode="decimal"
                          aria-label={`${m.name} share amount`}
                          value={customInputs[m.id] ?? ""}
                          onChange={(e) =>
                            setCustomInputs((prev) => ({ ...prev, [m.id]: e.target.value }))
                          }
                          className="w-full text-right font-body text-body-sm text-on-surface tabular-nums bg-transparent border-0 p-0 focus:ring-0 focus:outline-none"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Validation bar */}
              {totalMinor !== null && totalMinor > 0 && customRemaining !== null && (
                <div
                  className={cn(
                    "rounded-md px-md py-sm flex items-center justify-between gap-sm",
                    customRemaining === 0 ? "bg-positive-container" : "bg-warning-container"
                  )}
                >
                  <span className="flex items-center gap-xs min-w-0">
                    {customRemaining === 0 ? (
                      <CheckCircle2 className="w-4 h-4 text-positive shrink-0" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 text-warning shrink-0" />
                    )}
                    <span className="font-label text-label-md text-on-surface tabular-nums">
                      Allocated {formatMinor(customSum.sum, currencyCode)} / {formatMinor(totalMinor, currencyCode)}
                    </span>
                  </span>
                  <span className={cn("font-label text-label-md font-semibold tabular-nums shrink-0", customRemaining === 0 ? "text-positive" : "text-warning")}>
                    {customRemaining === 0
                      ? `${formatMinor(0, currencyCode)} left`
                      : customRemaining > 0
                        ? `${formatMinor(customRemaining, currencyCode)} left`
                        : `Over by ${formatMinor(-customRemaining, currencyCode)}`}
                  </span>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Note */}
        <div className="flex flex-col gap-xs pb-sm">
          <label htmlFor="expense-note" className="font-label text-label-md text-on-surface-muted">Note (optional)</label>
          <input
            id="expense-note"
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={200}
            placeholder="Receipt ref, store, or remark…"
            className="w-full h-11 px-md rounded-md bg-surface border border-input-border font-body text-body-sm text-on-surface placeholder:text-placeholder focus:border-accent focus:ring-1 focus:ring-accent focus:outline-none"
          />
        </div>

        {error && (
          <p className="font-label text-label-sm text-destructive" role="alert">{error}</p>
        )}
      </form>
    </FormModal>
  );
}
