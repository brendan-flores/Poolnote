"use client";

import { useState } from "react";
import { ArrowRightLeft, CheckCircle2, Calendar } from "lucide-react";
import { DropdownSelect } from "@/components/ui/Dropdown";
import { toast } from "@/lib/toast";
import { FormModal } from "@/components/ui/FormModal";
import { formatMinor, getCurrencyPreset, parseMajorToMinor } from "@/lib/currency";
import { currentLocalDateISO, isValidISODate } from "@/lib/dates";
import { saveContributionCoverage } from "@/app/outings/[id]/actions";
import type {
  ContributionCoverage,
  CurrencyCode,
  MemberStanding,
  OutingMember,
  CoveragePaymentMethod,
} from "@/types/database";
import { cn } from "@/lib/utils";

const METHODS: CoveragePaymentMethod[] = ["GCash", "Maya", "Cash", "Bank Transfer", "Other"];
const METHOD_LABEL: Record<CoveragePaymentMethod, string> = {
  GCash: "GCash",
  Maya: "Maya",
  Cash: "Cash",
  "Bank Transfer": "Bank Transfer",
  Other: "Other",
};

export function CoverageModal({
  open,
  onOpenChange,
  outingId,
  currencyCode,
  members,
  standings,
  potCashRemainingCents,
  existing,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  outingId: string;
  currencyCode: CurrencyCode;
  members: OutingMember[];
  standings: MemberStanding[];
  potCashRemainingCents: number;
  existing?: ContributionCoverage | null;
}) {
  const preset = getCurrencyPreset(currencyCode);
  const isEdit = Boolean(existing);
  const canCover = members.length >= 2;

  const sortedMembers = [...members].sort(
    (a, b) => a.sort_order - b.sort_order || a.id.localeCompare(b.id)
  );
  const memberOptions = sortedMembers.map((m) => ({ value: m.id, label: m.name }));
  const methodOptions = METHODS.map((m) => ({ value: m, label: METHOD_LABEL[m] }));

  const [coveredById, setCoveredById] = useState(existing?.covered_by_member_id ?? members[0]?.id ?? "");
  const [coveredForId, setCoveredForId] = useState(
    existing?.covered_for_member_id ?? members[1]?.id ?? members[0]?.id ?? ""
  );
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<CoveragePaymentMethod>(existing?.payment_method ?? "GCash");
  const [date, setDate] = useState(existing?.covered_at ?? currentLocalDateISO());
  const [note, setNote] = useState(existing?.note ?? "");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [prevOpen, setPrevOpen] = useState(open);
  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) {
      setCoveredById(existing?.covered_by_member_id ?? members[0]?.id ?? "");
      setCoveredForId(
        existing?.covered_for_member_id ?? members[1]?.id ?? members[0]?.id ?? ""
      );
      setAmount(existing ? String(existing.amount_cents / preset.scale) : "");
      setMethod(existing?.payment_method ?? "GCash");
      setDate(existing?.covered_at ?? currentLocalDateISO());
      setNote(existing?.note ?? "");
      setError(null);
    }
  }

  const coveredBy = members.find((m) => m.id === coveredById);
  const coveredFor = members.find((m) => m.id === coveredForId);
  const coveredForStanding = standings.find((s) => s.member.id === coveredForId);

  const parsed = parseMajorToMinor(amount, currencyCode);
  const amountMinor = parsed ?? 0;
  const sameMember = coveredById !== "" && coveredById === coveredForId;

  // Edit mode: baseline subtracts the previous coverage amount from the pot
  // and from the previous covered_for member's standing.
  const baselinePot = potCashRemainingCents - (existing?.amount_cents ?? 0);
  const potAfter = baselinePot + amountMinor;

  const standingAfter =
    coveredForStanding && parsed !== null
      ? coveredForStanding.net_balance_cents +
        (existing && existing.covered_for_member_id === coveredForId
          ? -existing.amount_cents
          : 0) +
        amountMinor
      : null;

  const owesAmount =
    coveredForStanding && coveredForStanding.net_balance_cents < 0
      ? -coveredForStanding.net_balance_cents
      : 0;

  function handleCoveredByChange(id: string) {
    setCoveredById(id);
    if (id === coveredForId) {
      const other = sortedMembers.find((m) => m.id !== id);
      if (other) setCoveredForId(other.id);
    }
  }

  function handleCoveredForChange(id: string) {
    setCoveredForId(id);
    if (id === coveredById) {
      const other = sortedMembers.find((m) => m.id !== id);
      if (other) setCoveredById(other.id);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!canCover) { setError("Add at least two members before covering a share."); return; }
    if (!coveredById || !coveredForId) { setError("Select both members."); return; }
    if (coveredById === coveredForId) { setError("A member cannot cover their own share."); return; }
    if (parsed === null || parsed <= 0) { setError("Enter a valid amount greater than zero."); return; }
    if (!isValidISODate(date)) { setError("Pick a valid date."); return; }

    setPending(true);
    const res = await saveContributionCoverage({
      outing_id: outingId,
      coverage_id: existing?.id ?? null,
      covered_by_member_id: coveredById,
      covered_for_member_id: coveredForId,
      amount_input: amount,
      currency_code: currencyCode,
      payment_method: method,
      note: note || undefined,
      covered_at: date,
    });
    setPending(false);
    if (!res.ok) { setError(res.error); return; }
    toast.success(isEdit ? "Coverage updated." : "Coverage added.");
    onOpenChange(false);
  }

  return (
    <FormModal
      open={open}
      onOpenChange={onOpenChange}
      title={isEdit ? "Edit Covered Share" : "Cover a Member's Share"}
      description="Record when one member covers another member's pot contribution."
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
            disabled={pending || !canCover}
            className="flex-1 h-[44px] px-md rounded-md bg-primary text-surface flex items-center justify-center transition-opacity hover:opacity-95 active:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-60"
          >
            <span className="font-body text-body-sm font-semibold">
              {pending ? "Saving…" : isEdit ? "Save Changes" : "Save Coverage"}
            </span>
          </button>
        </form>
      }
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-lg">
        {!canCover && (
          <p className="font-label text-label-sm text-on-surface-muted bg-table-row-alt border border-outline rounded-md px-md py-sm">
            At least two members are required to cover a share. Add another member first.
          </p>
        )}

        {/* Covered by */}
        <div className="flex flex-col gap-xs">
          <label id="coverage-by-label" htmlFor="coverage-by" className="font-label text-label-md text-on-surface-muted">
            Covered by
          </label>
          <DropdownSelect
            id="coverage-by"
            value={coveredById}
            onChange={handleCoveredByChange}
            options={memberOptions}
            ariaLabelledBy="coverage-by-label"
            size="md"
          />
        </div>

        {/* Covered for */}
        <div className="flex flex-col gap-xs">
          <label id="coverage-for-label" htmlFor="coverage-for" className="font-label text-label-md text-on-surface-muted">
            Covered for
          </label>
          <DropdownSelect
            id="coverage-for"
            value={coveredForId}
            onChange={handleCoveredForChange}
            options={memberOptions}
            ariaLabelledBy="coverage-for-label"
            size="md"
          />
          {coveredForStanding && (
            <p className="font-label text-label-sm text-on-surface-muted tabular-nums">
              In {formatMinor(coveredForStanding.contributed_cents, currencyCode)} · Share{" "}
              {formatMinor(coveredForStanding.total_share_cents, currencyCode)} ·{" "}
              <span
                className={cn(
                  "font-semibold",
                  coveredForStanding.net_balance_cents === 0
                    ? "text-positive"
                    : coveredForStanding.net_balance_cents > 0
                      ? "text-positive"
                      : "text-warning"
                )}
              >
                {coveredForStanding.net_balance_cents === 0
                  ? "Settled"
                  : coveredForStanding.net_balance_cents > 0
                    ? `Refund ${formatMinor(coveredForStanding.net_balance_cents, currencyCode)}`
                    : `Owes ${formatMinor(-coveredForStanding.net_balance_cents, currencyCode)}`}
              </span>
            </p>
          )}
        </div>

        {/* Amount */}
        <div className="flex flex-col gap-xs">
          <div className="flex items-center justify-between gap-sm">
            <label htmlFor="coverage-amount" className="font-label text-label-md text-on-surface-muted">
              Amount
            </label>
            {owesAmount > 0 && (
              <button
                type="button"
                onClick={() => setAmount((owesAmount / preset.scale).toString())}
                className="text-accent hover:opacity-80 transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-sm px-xs"
              >
                <span className="font-label text-label-md font-semibold tabular-nums">
                  Fill owed ({formatMinor(owesAmount, currencyCode)})
                </span>
              </button>
            )}
          </div>
          <div className="bg-surface border border-input-border rounded-md px-md py-sm flex items-center justify-between gap-sm focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/25">
            <span className="font-headline text-headline-md text-on-surface-muted select-none">{preset.symbol}</span>
            <input
              id="coverage-amount"
              type="text"
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0.00"
              className="w-full text-right font-display text-display-lg text-on-surface tabular-nums bg-transparent border-0 p-0 focus:ring-0 focus:outline-none"
            />
          </div>
        </div>

        {/* Payment method */}
        <div className="flex flex-col gap-xs">
          <label id="coverage-method-label" htmlFor="coverage-method" className="font-label text-label-md text-on-surface-muted">
            Payment method
          </label>
          <DropdownSelect
            id="coverage-method"
            value={method}
            onChange={setMethod}
            options={methodOptions}
            ariaLabelledBy="coverage-method-label"
            size="md"
          />
        </div>

        {/* Date */}
        <div className="flex flex-col gap-xs">
          <label htmlFor="coverage-date" className="font-label text-label-md text-on-surface-muted">Date</label>
          <div className="relative">
            <input
              id="coverage-date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full h-11 pl-md pr-xl rounded-md bg-surface border border-input-border font-body text-body-sm text-on-surface tabular-nums focus:border-accent focus:ring-1 focus:ring-accent focus:outline-none"
            />
            <Calendar className="w-4 h-4 text-on-surface-muted pointer-events-none absolute right-md top-1/2 -translate-y-1/2" />
          </div>
        </div>

        {/* Note */}
        <div className="flex flex-col gap-xs">
          <label htmlFor="coverage-note" className="font-label text-label-md text-on-surface-muted">
            Note (optional)
          </label>
          <input
            id="coverage-note"
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={200}
            placeholder="e.g., Covered remaining pot share"
            className="w-full h-11 px-md rounded-md bg-surface border border-input-border font-body text-body-sm text-on-surface placeholder:text-placeholder focus:border-accent focus:ring-1 focus:ring-accent focus:outline-none"
          />
        </div>

        {/* Live preview */}
        {parsed !== null && parsed > 0 && !sameMember && (
          <div className="bg-table-row-alt border border-outline rounded-xl px-md py-sm flex flex-col gap-xs">
            <div className="flex items-center gap-xs">
              <ArrowRightLeft className="w-3.5 h-3.5 text-accent shrink-0" aria-hidden="true" />
              <span className="font-label text-label-md font-semibold text-accent tabular-nums">
                {coveredFor?.name ?? "Member"} will owe {coveredBy?.name ?? "Member"}{" "}
                {formatMinor(amountMinor, currencyCode)}
              </span>
            </div>
            {existing?.repaid_at && (
              <p className="font-label text-label-sm text-on-surface-muted">
                This coverage is currently marked repaid.
              </p>
            )}
            <div className="pt-xs border-t border-table-divider flex items-center justify-between gap-sm">
              <span className="font-label text-label-sm text-on-surface-muted">Pot cash after save</span>
              <span className="font-label text-label-md font-semibold text-on-surface tabular-nums">
                {formatMinor(baselinePot, currencyCode)} → {formatMinor(potAfter, currencyCode)}
              </span>
            </div>
            {standingAfter !== null && (
              <div className="flex items-center gap-xs">
                <CheckCircle2
                  className={cn(
                    "w-3.5 h-3.5 shrink-0",
                    standingAfter === 0
                      ? "text-positive"
                      : standingAfter > 0
                        ? "text-positive"
                        : "text-warning"
                  )}
                />
                <span
                  className={cn(
                    "font-label text-label-md font-semibold tabular-nums",
                    standingAfter === 0
                      ? "text-positive"
                      : standingAfter > 0
                        ? "text-positive"
                        : "text-warning"
                  )}
                >
                  {coveredFor?.name ?? "Member"} standing:{" "}
                  {standingAfter === 0
                    ? `Settled (${formatMinor(0, currencyCode)})`
                    : standingAfter > 0
                      ? `Refund ${formatMinor(standingAfter, currencyCode)}`
                      : `Owes ${formatMinor(-standingAfter, currencyCode)}`}
                </span>
              </div>
            )}
          </div>
        )}

        {sameMember && (
          <p className="font-label text-label-sm text-warning" role="alert">
            Covered by and covered for must be different members.
          </p>
        )}
        {error && (
          <p className="font-label text-label-sm text-destructive" role="alert">{error}</p>
        )}
      </form>
    </FormModal>
  );
}
