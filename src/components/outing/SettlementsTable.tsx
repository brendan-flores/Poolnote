"use client";

import { useState } from "react";
import { ArrowRight, ChevronDown, ChevronUp } from "lucide-react";
import { formatMinor } from "@/lib/currency";
import { formatMemberDisplayName } from "@/lib/validation";
import type { CurrencyCode, MemberStanding, OutingMember, Settlement } from "@/types/database";
import { cn } from "@/lib/utils";

type TransferSide = { display: string; full: string; isFund: boolean };

function fundSide(): TransferSide {
  return { display: "Fund", full: "Fund", isFund: true };
}

function memberSide(member: OutingMember | undefined): TransferSide {
  return {
    display: member ? formatMemberDisplayName(member) : "Member",
    full: member?.name ?? "Member",
    isFund: false,
  };
}

export function SettlementsTable({
  settlements,
  standings,
  potCashRemainingCents,
  currencyCode,
}: {
  settlements: Settlement[];
  standings: MemberStanding[];
  potCashRemainingCents: number;
  currencyCode: CurrencyCode;
}) {
  const [open, setOpen] = useState(true);
  const memberMap = new Map(standings.map((s) => [s.member.id, s.member]));

  const direct = settlements.filter((s) => s.type === "direct");
  const potMoves = settlements.filter((s) => s.type !== "direct");
  const refundTotal = potMoves
    .filter((s) => s.type === "refund")
    .reduce((sum, s) => sum + s.amount_cents, 0);
  const repayTotal = potMoves
    .filter((s) => s.type === "repay_pot")
    .reduce((sum, s) => sum + s.amount_cents, 0);

  if (settlements.length === 0) {
    return (
      <article className="bg-surface border border-outline rounded-xl overflow-hidden cool-card-shadow">
        <div className="px-lg py-md">
          <h2 className="font-title text-title-sm text-on-surface">Suggested Settlements</h2>
          <p className="font-label text-label-sm text-on-surface-muted mt-xs">
            Everyone is settled — no transfers needed.
          </p>
        </div>
      </article>
    );
  }

  return (
    <article className="bg-surface border border-outline rounded-xl overflow-hidden cool-card-shadow">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="w-full px-lg py-md flex items-center justify-between gap-sm text-left hover:bg-surface-subtle/50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent"
      >
        <div>
          <h2 className="font-title text-title-sm text-on-surface">Suggested Settlements</h2>
          <p className="font-label text-label-sm text-on-surface-muted mt-0.5 tabular-nums">
            If the outing ended now
            {potCashRemainingCents > 0
              ? ` · ${formatMinor(potCashRemainingCents, currencyCode)} left in fund`
              : ""}
          </p>
        </div>
        {open ? (
          <ChevronUp className="w-4 h-4 text-on-surface-muted shrink-0" />
        ) : (
          <ChevronDown className="w-4 h-4 text-on-surface-muted shrink-0" />
        )}
      </button>

      {open && (
        <div className="border-t border-table-divider">
          <table className="w-full border-collapse table-fixed">
              <thead>
                <tr className="bg-table-header border-b border-table-divider h-8">
                  <th scope="col" className="pl-lg pr-sm text-left font-label text-[12px] tracking-tight font-semibold text-on-surface-muted whitespace-nowrap w-[44%]">
                    TRANSFER
                  </th>
                  <th scope="col" className="px-sm text-left font-label text-[12px] tracking-tight font-semibold text-on-surface-muted whitespace-nowrap w-[26%]">
                    TYPE
                  </th>
                  <th scope="col" className="pl-sm pr-lg text-right font-label text-[12px] tracking-tight font-semibold text-on-surface-muted whitespace-nowrap w-[30%]">
                    AMOUNT
                  </th>
                </tr>
              </thead>
              <tbody>
                {direct.map((s, i) => (
                  <SettlementRow
                    key={`d-${i}`}
                    settlement={s}
                    memberMap={memberMap}
                    currencyCode={currencyCode}
                    alt={i % 2 === 1}
                    last={i === direct.length - 1}
                  />
                ))}
                {direct.length > 0 && potMoves.length > 0 && (
                  <tr>
                    <td colSpan={3} className="p-0">
                      <div className="border-t border-dashed border-divider" />
                    </td>
                  </tr>
                )}
                {potMoves.map((s, i) => (
                  <SettlementRow
                    key={`p-${i}`}
                    settlement={s}
                    memberMap={memberMap}
                    currencyCode={currencyCode}
                    alt={i % 2 === 1}
                    last={i === potMoves.length - 1}
                  />
                ))}
              </tbody>
            </table>
          {(refundTotal > 0 || repayTotal > 0) && (
            <div className="bg-table-header border-t border-table-divider px-lg py-sm flex flex-col gap-xs whitespace-nowrap">
              {refundTotal > 0 && (
                <div className="flex items-center justify-between gap-sm">
                  <span className="font-label text-label-sm text-on-surface-muted">Total from fund</span>
                  <span className="font-label text-label-md font-semibold text-on-surface tabular-nums">
                    {formatMinor(refundTotal, currencyCode)}
                  </span>
                </div>
              )}
              {repayTotal > 0 && (
                <div className="flex items-center justify-between gap-sm">
                  <span className="font-label text-label-sm text-on-surface-muted">Total to fund</span>
                  <span className="font-label text-label-md font-semibold text-on-surface tabular-nums">
                    {formatMinor(repayTotal, currencyCode)}
                  </span>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </article>
  );
}

function SettlementRow({
  settlement: s,
  memberMap,
  currencyCode,
  alt,
  last,
}: {
  settlement: Settlement;
  memberMap: Map<string, OutingMember>;
  currencyCode: CurrencyCode;
  alt: boolean;
  last: boolean;
}) {
  const isDirect = s.type === "direct";
  const isRepay = s.type === "repay_pot";
  const isFromFund = s.from_member_id === null;
  const isToFund = isRepay || s.to_member_id === null;
  const from = isFromFund ? fundSide() : memberSide(memberMap.get(s.from_member_id ?? ""));
  const to = isToFund ? fundSide() : memberSide(memberMap.get(s.to_member_id ?? ""));
  const typeLabel = isDirect ? "Direct" : isRepay ? "To fund" : "From fund";
  const typeClass = isDirect
    ? "bg-warning-container text-warning"
    : "bg-positive-container text-positive";
  const amountClass = isDirect ? "text-warning" : "text-on-surface";

  return (
    <tr className={cn("h-11", alt ? "bg-table-row-alt" : "bg-surface", !last && "border-b border-table-divider")}>
      <td className="pl-lg pr-sm font-body text-body-sm text-on-surface">
        <span className="flex min-w-0 w-full flex-nowrap items-center gap-xs" title={`${from.full} → ${to.full}`}>
          <span className={from.isFund ? "shrink-0 whitespace-nowrap" : "min-w-0 truncate"}>{from.display}</span>
          <ArrowRight className="w-3.5 h-3.5 text-on-surface-muted shrink-0" />
          <span className="sr-only">to</span>
          <span className={to.isFund ? "shrink-0 whitespace-nowrap" : "min-w-0 truncate"}>{to.display}</span>
        </span>
      </td>
      <td className="px-sm whitespace-nowrap">
        <span className={cn("inline-flex items-center px-sm py-xs rounded-md font-label text-label-md font-medium", typeClass)}>
          {typeLabel}
        </span>
      </td>
      <td className={cn("pl-sm pr-lg text-right font-body text-body-sm font-semibold tabular-nums whitespace-nowrap", amountClass)}>
        {formatMinor(s.amount_cents, currencyCode)}
      </td>
    </tr>
  );
}
