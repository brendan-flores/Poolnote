"use client";

import { useMemo, useState } from "react";
import { MoreHorizontal, Plus } from "lucide-react";
import { DropdownMenu } from "@/components/ui/Dropdown";
import { formatMinor } from "@/lib/currency";
import { formatShortDate } from "@/lib/dates";
import { paymentMethodLabel } from "@/lib/payment-methods";
import { MemberAvatar } from "./MemberAvatar";
import type {
  ContributionCoverage,
  CoverageBalance,
  CurrencyCode,
  OutingMember,
} from "@/types/database";
import { cn } from "@/lib/utils";

type Filter = "all" | "unpaid" | "repaid";

export function CoveragesView({
  coverages,
  coverageBalances,
  unpaidCoverageTotalCents,
  unpaidCoverageCount,
  members,
  currencyCode,
  readOnly = false,
  repayingId,
  onAddCoverage,
  onEditCoverage,
  onToggleRepaid,
  onDeleteCoverage,
}: {
  coverages: ContributionCoverage[];
  coverageBalances: CoverageBalance[];
  unpaidCoverageTotalCents: number;
  unpaidCoverageCount: number;
  members: OutingMember[];
  currencyCode: CurrencyCode;
  readOnly?: boolean;
  repayingId?: string | null;
  onAddCoverage?: () => void;
  onEditCoverage?: (coverage: ContributionCoverage) => void;
  onToggleRepaid?: (coverage: ContributionCoverage) => void;
  onDeleteCoverage?: (coverage: ContributionCoverage) => void;
}) {
  const [filter, setFilter] = useState<Filter>("all");

  const sortedMembers = useMemo(
    () => [...members].sort((a, b) => a.sort_order - b.sort_order || a.id.localeCompare(b.id)),
    [members]
  );
  const memberIndex = useMemo(
    () => new Map(sortedMembers.map((m, i) => [m.id, i])),
    [sortedMembers]
  );
  const memberById = useMemo(() => new Map(members.map((m) => [m.id, m])), [members]);

  const filtered = useMemo(
    () =>
      coverages.filter((c) =>
        filter === "all" ? true : filter === "unpaid" ? c.repaid_at === null : c.repaid_at !== null
      ),
    [coverages, filter]
  );

  const canAdd = !readOnly && onAddCoverage && sortedMembers.length >= 2;

  return (
    <div className="flex flex-col gap-lg">
      {/* Section header */}
      <div className="flex items-start justify-between gap-sm">
        <div className="min-w-0">
          <h2 className="font-headline text-headline-md text-on-surface">Contribution Coverages</h2>
          <p className="font-label text-label-md text-on-surface-muted mt-xs">
            Member-to-member balances for covered pot contributions.
          </p>
        </div>
        {canAdd && (
          <button
            type="button"
            onClick={onAddCoverage}
            className="hidden lg:inline-flex items-center justify-center gap-xs h-9 px-md rounded-md bg-surface border border-outline text-on-surface font-label text-label-md font-semibold transition-colors hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent shrink-0"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Cover Share</span>
          </button>
        )}
      </div>
      {!readOnly && sortedMembers.length < 2 && (
        <p className="font-label text-label-sm text-on-surface-muted">
          Add at least two members before recording a coverage.
        </p>
      )}

      {/* Summary strip */}
      <section
        aria-label="Coverage totals"
        className="bg-surface border border-outline rounded-xl px-md py-md grid grid-cols-2 divide-x divide-table-divider cool-card-shadow"
      >
        <div className="pr-md">
          <p className="font-label text-label-sm text-on-surface-muted">Total Unpaid</p>
          <p className="font-body text-headline-md font-bold text-on-surface tabular-nums mt-0.5">
            {formatMinor(unpaidCoverageTotalCents, currencyCode)}
          </p>
        </div>
        <div className="pl-md">
          <p className="font-label text-label-sm text-on-surface-muted">Unpaid Entries</p>
          <p
            className={cn(
              "font-body text-title-md font-semibold tabular-nums mt-0.5",
              unpaidCoverageCount > 0 ? "text-warning" : "text-positive"
            )}
          >
            {unpaidCoverageCount} pending
          </p>
        </div>
      </section>

      {/* Who Owes Whom */}
      <section className="flex flex-col gap-sm" aria-labelledby="who-owes-heading">
        <div className="flex items-center justify-between gap-sm">
          <h2 id="who-owes-heading" className="font-title text-title-sm text-on-surface">
            Who Owes Whom
          </h2>
          <span className="font-label text-label-sm text-on-surface-muted">Net unpaid</span>
        </div>

        <div className="bg-surface border border-outline rounded-xl overflow-hidden cool-card-shadow">
          {coverageBalances.length > 0 ? (
            <div className="divide-y divide-table-divider">
              {coverageBalances.map((b, i) => (
                <div
                  key={`${b.from_member_id}-${b.to_member_id}`}
                  className={cn(
                    "min-h-[48px] px-md py-sm flex items-center justify-between gap-sm",
                    i % 2 === 1 && "bg-table-row-alt"
                  )}
                >
                  <div className="flex items-center gap-xs min-w-0">
                    <MemberAvatar
                      name={b.from_member_name}
                      index={memberIndex.get(b.from_member_id) ?? 0}
                      size="sm"
                    />
                    <span className="font-body text-body-sm font-medium text-on-surface whitespace-normal break-words [overflow-wrap:anywhere]">
                      {b.from_member_name}
                    </span>
                    <span className="font-label text-label-md text-on-surface-muted px-xs shrink-0">
                      owes
                    </span>
                    <MemberAvatar
                      name={b.to_member_name}
                      index={memberIndex.get(b.to_member_id) ?? 0}
                      size="sm"
                    />
                    <span className="font-body text-body-sm font-medium text-on-surface whitespace-normal break-words [overflow-wrap:anywhere]">
                      {b.to_member_name}
                    </span>
                  </div>
                  <span className="font-body text-body-sm font-bold text-on-surface tabular-nums shrink-0">
                    {formatMinor(b.amount_cents, currencyCode)}
                  </span>
                </div>
              ))}
            </div>
          ) : coverages.length > 0 ? (
            <p className="px-md py-md font-body text-body-sm text-on-surface-muted">
              {unpaidCoverageCount > 0
                ? "Mutual unpaid coverages net to zero. Mark entries as repaid below once settled."
                : "All covered contributions repaid."}
            </p>
          ) : (
            <div className="px-md py-md flex flex-col gap-sm">
              <p className="font-body text-body-sm text-on-surface-muted">
                When one member covers another member&apos;s pot share, the amount is credited to
                the pot and the covered member owes the covering member until repaid.
              </p>
              {canAdd && (
                <button
                  type="button"
                  onClick={onAddCoverage}
                  className="self-start inline-flex items-center gap-xs h-9 px-md rounded-md bg-primary text-surface font-label text-label-md font-semibold transition-opacity hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Cover Share</span>
                </button>
              )}
            </div>
          )}
          <div className="bg-table-header border-t border-table-divider px-md py-sm">
            <p className="font-label text-label-sm text-on-surface-muted">
              Covered amounts are already credited to the Central Pot and separate from
              Out-of-Pocket expenses.
            </p>
          </div>
        </div>
      </section>

      {/* Coverage History */}
      <section className="flex flex-col gap-sm" aria-labelledby="coverage-history-heading">
        <h2 id="coverage-history-heading" className="font-title text-title-sm text-on-surface">
          Coverage History
        </h2>

        {coverages.length > 0 && (
          <div className="flex items-center gap-sm" role="group" aria-label="Filter coverage entries">
            {(
              [
                { key: "all", label: `All (${coverages.length})` },
                { key: "unpaid", label: `Unpaid (${coverages.filter((c) => c.repaid_at === null).length})` },
                { key: "repaid", label: `Repaid (${coverages.filter((c) => c.repaid_at !== null).length})` },
              ] as const
            ).map((p) => (
              <button
                key={p.key}
                type="button"
                aria-pressed={filter === p.key}
                onClick={() => setFilter(p.key)}
                className={cn(
                  "inline-flex items-center h-8 px-md rounded-full font-label text-label-md shrink-0 whitespace-nowrap tabular-nums transition-colors",
                  filter === p.key
                    ? "bg-accent-container border border-accent/25 text-accent font-semibold"
                    : "bg-surface border border-outline text-on-surface-muted hover:text-on-surface"
                )}
              >
                {p.label}
              </button>
            ))}
          </div>
        )}

        <div className="bg-surface border border-outline rounded-xl overflow-hidden cool-card-shadow divide-y divide-table-divider">
          {filtered.length === 0 ? (
            <p className="px-md py-md font-body text-body-sm text-on-surface-muted">
              {coverages.length === 0
                ? "No coverages recorded yet."
                : "No entries match this filter."}
            </p>
          ) : (
            filtered.map((c, i) => {
              const by = memberById.get(c.covered_by_member_id);
              const forMember = memberById.get(c.covered_for_member_id);
              const unpaid = c.repaid_at === null;
              const busy = repayingId === c.id;
              const meta = [
                paymentMethodLabel(c.payment_method),
                formatShortDate(c.covered_at),
                c.note?.trim() || null,
              ]
                .filter(Boolean)
                .join(" · ");
              return (
                <article
                  key={c.id}
                  className={cn("p-md flex flex-col gap-sm", i % 2 === 1 && "bg-table-row-alt")}
                >
                  <div className="flex items-start justify-between gap-sm">
                    <div className="flex items-center gap-sm min-w-0">
                      <div className="flex items-center gap-xs shrink-0" aria-hidden="true">
                        <MemberAvatar
                          name={by?.name ?? "?"}
                          index={memberIndex.get(c.covered_by_member_id) ?? 0}
                          size="sm"
                          className="ring-2 ring-surface"
                        />
                        <MemberAvatar
                          name={forMember?.name ?? "?"}
                          index={memberIndex.get(c.covered_for_member_id) ?? 0}
                          size="sm"
                          className="ring-2 ring-surface"
                        />
                      </div>
                      <div className="min-w-0">
                        <h3 className="font-body text-body-sm font-semibold text-on-surface whitespace-normal break-words [overflow-wrap:anywhere]">
                          {by?.name ?? "Member"} covered for {forMember?.name ?? "Member"}
                        </h3>
                        <p className="font-label text-label-sm text-on-surface-muted whitespace-normal break-words [overflow-wrap:anywhere]">
                          {meta}
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-col items-end gap-xs shrink-0">
                      <span
                        className={cn(
                          "font-body text-body-sm tabular-nums",
                          unpaid ? "font-bold text-on-surface" : "font-semibold text-on-surface-muted"
                        )}
                      >
                        {formatMinor(c.amount_cents, currencyCode)}
                      </span>
                      <span
                        className={cn(
                          "inline-flex items-center px-sm py-0.5 rounded-full font-label text-label-sm font-medium",
                          unpaid
                            ? "bg-warning-container text-warning"
                            : "bg-positive-container text-positive"
                        )}
                      >
                        {unpaid ? "Unpaid" : "Repaid"}
                      </span>
                    </div>
                  </div>

                  {!readOnly && (onToggleRepaid || onEditCoverage || onDeleteCoverage) && (
                    <div className="flex items-center justify-end gap-sm pt-xs border-t border-dashed border-table-divider">
                      {onToggleRepaid && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => onToggleRepaid(c)}
                          className={cn(
                            "inline-flex items-center justify-center h-8 rounded-md font-label text-label-md transition-colors disabled:opacity-60",
                            unpaid
                              ? "px-md bg-accent-container text-accent font-semibold hover:bg-accent hover:text-white"
                              : "px-sm text-on-surface-muted hover:bg-surface-subtle hover:text-on-surface font-medium"
                          )}
                        >
                          {busy ? "Saving…" : unpaid ? "Mark Repaid" : "Undo"}
                        </button>
                      )}
                      {(onEditCoverage || onDeleteCoverage) && (
                        <DropdownMenu
                          align="end"
                          menuLabel={`Options for ${by?.name ?? "member"} covered for ${forMember?.name ?? "member"}`}
                          menuClassName="w-40"
                          trigger={(state) => (
                            <button
                              type="button"
                              aria-label="More options"
                              aria-expanded={state.open}
                              aria-haspopup="menu"
                              className="inline-flex items-center justify-center w-8 h-8 rounded-md text-on-surface-muted hover:bg-surface-subtle hover:text-on-surface transition-colors"
                            >
                              <MoreHorizontal className="w-4 h-4" />
                            </button>
                          )}
                          items={[
                            ...(onEditCoverage
                              ? [{ key: "edit", label: "Edit", onSelect: () => onEditCoverage(c) }]
                              : []),
                            ...(onDeleteCoverage
                              ? [
                                  {
                                    key: "delete",
                                    label: "Delete",
                                    variant: "destructive" as const,
                                    onSelect: () => onDeleteCoverage(c),
                                  },
                                ]
                              : []),
                          ]}
                        />
                      )}
                    </div>
                  )}
                </article>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
}
