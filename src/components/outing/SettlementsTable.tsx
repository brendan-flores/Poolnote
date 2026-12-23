"use client";

import { useState } from "react";
import { ArrowRight, ChevronDown, ChevronUp } from "lucide-react";
import { formatMinor } from "@/lib/currency";
import type { CurrencyCode, MemberStanding, Settlement } from "@/types/database";
import { cn } from "@/lib/utils";

function memberName(map: Map<string, string>, id: string | null): string {
  if (id === null) return "Pot";
  return map.get(id) ?? "Member";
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
  const nameMap = new Map(standings.map((s) => [s.member.id, s.member.name]));

  const direct = settlements.filter((s) => s.type === "direct");
  const potMoves = settlements.filter((s) => s.type !== "direct");
  const potTotal = potMoves.reduce((sum, s) => sum + s.amount_cents, 0);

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
        <h2 className="font-title text-title-sm text-on-surface">Suggested Settlements</h2>
        {open ? (
          <ChevronUp className="w-4 h-4 text-on-surface-muted shrink-0" />
        ) : (
          <ChevronDown className="w-4 h-4 text-on-surface-muted shrink-0" />
        )}
      </button>

      {open && (
        <div className="border-t border-table-divider">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse min-w-[300px]">
              <thead>
                <tr className="bg-table-header border-b border-table-divider h-8">
                  <th scope="col" className="pl-lg pr-sm text-left font-label text-label-md font-semibold text-on-surface-muted whitespace-nowrap">
                    TRANSFER
                  </th>
                  <th scope="col" className="px-sm text-left font-label text-label-md font-semibold text-on-surface-muted whitespace-nowrap">
                    TYPE
                  </th>
                  <th scope="col" className="pl-sm pr-lg text-right font-label text-label-md font-semibold text-on-surface-muted whitespace-nowrap">
                    AMOUNT
                  </th>
                </tr>
              </thead>
              <tbody>
                {direct.map((s, i) => (
                  <SettlementRow
                    key={`d-${i}`}
                    settlement={s}
                    nameMap={nameMap}
                    currencyCode={currencyCode}
                    alt={i % 2 === 1}
                    last={i === direct.length - 1 && potMoves.length === 0}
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
                    nameMap={nameMap}
                    currencyCode={currencyCode}
                    alt={i % 2 === 1}
                    last={i === potMoves.length - 1}
                  />
                ))}
              </tbody>
            </table>
          </div>
          {potMoves.length > 0 && (
            <div className="bg-table-header border-t border-table-divider px-lg py-sm flex items-center justify-between gap-sm whitespace-nowrap">
              <span className="font-label text-label-sm text-on-surface-muted">
                {potCashRemainingCents >= 0 ? "Pot refunds total" : "Pot repayments total"}
              </span>
              <span className="font-label text-label-md font-semibold text-on-surface tabular-nums">
                {formatMinor(Math.abs(potTotal), currencyCode)}
              </span>
            </div>
          )}
        </div>
      )}
    </article>
  );
}

function SettlementRow({
  settlement: s,
  nameMap,
  currencyCode,
  alt,
  last,
}: {
  settlement: Settlement;
  nameMap: Map<string, string>;
  currencyCode: CurrencyCode;
  alt: boolean;
  last: boolean;
}) {
  const isDirect = s.type === "direct";
  const isRepay = s.type === "repay_pot";
  const from = isRepay ? memberName(nameMap, s.from_member_id) : memberName(nameMap, s.from_member_id);
  const to = isRepay ? "Pot" : memberName(nameMap, s.to_member_id);
  const typeLabel = isDirect ? "Direct" : isRepay ? "Repay Pot" : "Refund";
  const typeClass = isDirect
    ? "bg-warning-container text-warning"
    : "bg-positive-container text-positive";
  const amountClass = isDirect ? "text-warning" : "text-on-surface";

  return (
    <tr className={cn("h-11", alt ? "bg-table-row-alt" : "bg-surface", !last && "border-b border-table-divider")}>
      <td className="pl-lg pr-sm font-body text-body-sm text-on-surface whitespace-nowrap">
        <span className="inline-flex items-center gap-xs">
          <span className="truncate max-w-[120px]">{from}</span>
          <ArrowRight className="w-3.5 h-3.5 text-on-surface-muted shrink-0" />
          <span className="sr-only">to</span>
          <span className="truncate max-w-[120px]">{to}</span>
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
