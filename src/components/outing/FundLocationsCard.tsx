"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Trash2 } from "lucide-react";
import { formatMinor } from "@/lib/currency";
import { computeFundLocations } from "@/lib/fund-locations-chart";
import { deleteFundAccount, saveFundAccount } from "@/app/outings/[id]/actions";
import { toast } from "@/lib/toast";
import { HolderPicker, EMPTY_HOLDER, type HolderValue } from "./HolderPicker";
import type {
  Contribution,
  ContributionCoverage,
  CurrencyCode,
  OutingFundAccount,
  OutingMember,
} from "@/types/database";

export function FundLocationsCard({
  contributions,
  coverages = [],
  currencyCode,
  outingId,
  fundAccounts = [],
  members = [],
  readOnly = false,
}: {
  contributions: ReadonlyArray<
    Pick<
      Contribution,
      "amount_cents" | "destination" | "fund_account_id" | "holder_member_id" | "holder_name"
    >
  >;
  coverages?: ReadonlyArray<Pick<ContributionCoverage, "amount_cents">>;
  currencyCode: CurrencyCode;
  /** When set (authenticated owner view), enables "+ Add account" management. */
  outingId?: string;
  fundAccounts?: OutingFundAccount[];
  members?: OutingMember[];
  readOnly?: boolean;
}) {
  const router = useRouter();
  const [isRefreshing, startRefresh] = useTransition();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [accountLabel, setAccountLabel] = useState("");
  const [accountHolder, setAccountHolder] = useState<HolderValue>(EMPTY_HOLDER);
  const [pending, setPending] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);

  const chart = computeFundLocations(contributions, coverages, fundAccounts, members);
  const canManage = !readOnly && Boolean(outingId);

  const totalFormatted = formatMinor(chart.totalCents, currencyCode);
  const hasPositiveSlice = chart.slices.some((s) => s.amountCents > 0);
  const ariaLabel =
    chart.slices.length === 0
      ? "Fund locations donut chart: no pooled funds yet"
      : `Fund locations donut chart: ${chart.slices
          .map(
            (slice) =>
              `${slice.label} ${slice.percent}% (${formatMinor(slice.amountCents, currencyCode, { compactWhole: true })})`
          )
          .join(", ")}`;

  async function handleAddAccount(e: React.FormEvent) {
    e.preventDefault();
    const label = accountLabel.trim();
    if (!label || !outingId || pending) return;
    setPending(true);
    const res = await saveFundAccount({
      outing_id: outingId,
      account_label: label,
      holder_member_id: accountHolder.holder_member_id,
      holder_name: accountHolder.holder_name,
    });
    setPending(false);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success(`${res.account.account_label} account added.`);
    setAccountLabel("");
    setAccountHolder(EMPTY_HOLDER);
    setDrawerOpen(false);
    startRefresh(() => router.refresh());
  }

  async function handleRemoveAccount(accountId: string, label: string) {
    if (!outingId || removingId) return;
    setRemovingId(accountId);
    const res = await deleteFundAccount({ outing_id: outingId, fund_account_id: accountId });
    setRemovingId(null);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success(`${label} account removed.`);
    startRefresh(() => router.refresh());
  }

  return (
    <article
      className="bg-surface border border-outline rounded-xl p-md flex flex-col gap-sm cool-card-shadow"
      aria-busy={isRefreshing}
    >
      <div className="flex items-baseline justify-between gap-sm">
        <div className="flex min-w-0 flex-col">
          <h2 className="font-body text-body-sm text-on-surface-muted">Fund Locations</h2>
          <span className="font-label text-label-sm text-on-surface-muted">Total pooled</span>
        </div>
        <div className="flex items-center gap-sm">
          {isRefreshing && (
            <span className="inline-flex items-center gap-xs font-label text-label-sm text-on-surface-muted">
              <Loader2 className="w-3 h-3 animate-spin motion-reduce:animate-none" aria-hidden="true" />
              Updating…
            </span>
          )}
          <p className="font-body text-headline-md text-on-surface tabular-nums">{totalFormatted}</p>
        </div>
      </div>

      <div className="flex items-center gap-lg pt-xs w-full max-w-sm">
        <svg
          viewBox="0 0 100 100"
          className="w-20 h-20 shrink-0"
          role="img"
          aria-label={ariaLabel}
        >
          {!hasPositiveSlice && (
            <>
              <circle cx={50} cy={50} r={46} className="fill-surface-subtle" />
              <circle cx={50} cy={50} r={25} className="fill-surface" />
            </>
          )}
          {chart.slices.map(
            (slice) =>
              slice.path && (
                <path
                  key={slice.key}
                  d={slice.path}
                  fillRule="evenodd"
                  className={slice.fillClass}
                  stroke="#FFFFFF"
                  strokeWidth={2}
                  strokeLinejoin="round"
                />
              )
          )}
        </svg>

        {chart.slices.length === 0 ? (
          <div className="flex-1 min-w-0 flex items-center justify-center">
            <span className="font-body text-body-sm text-on-surface-muted">No pooled funds yet</span>
          </div>
        ) : (
          <div className="flex-1 min-w-0 flex flex-col gap-xs">
            {chart.slices.map((slice) => (
              <div key={slice.key} className="flex items-start justify-between gap-sm">
                <div className="flex items-center gap-xs min-w-0">
                  <span className={`w-2.5 h-2.5 rounded-full shrink-0 mt-1 ${slice.dotClass}`} aria-hidden="true" />
                  <span className="font-label text-label-md text-on-surface-muted whitespace-normal break-words [overflow-wrap:anywhere]">
                    {slice.label}
                  </span>
                </div>
                <div className="flex items-baseline gap-xs shrink-0 tabular-nums">
                  <span className="font-body text-body-sm font-semibold text-on-surface">
                    {formatMinor(slice.amountCents, currencyCode, { compactWhole: true })}
                  </span>
                  <span className="font-label text-label-sm text-on-surface-muted w-7 text-right">
                    {slice.percent}%
                  </span>
                  {canManage && slice.isTrackedEmpty && slice.accountId && (
                    <button
                      type="button"
                      aria-label={`Remove ${slice.label} account`}
                      aria-busy={removingId === slice.accountId}
                      disabled={removingId === slice.accountId}
                      onClick={() => handleRemoveAccount(slice.accountId as string, slice.label)}
                      className="ml-xs inline-flex items-center justify-center w-5 h-5 rounded text-on-surface-muted hover:text-destructive hover:bg-surface-subtle transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-50"
                    >
                      {removingId === slice.accountId ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin motion-reduce:animate-none" aria-hidden="true" />
                      ) : (
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {canManage && (
        <div className="pt-xs border-t border-table-divider flex items-center justify-between gap-sm">
          <span className="font-label text-label-sm text-on-surface-muted">
            Holder &amp; bank accounts tracked
          </span>
          <button
            type="button"
            onClick={() => setDrawerOpen((o) => !o)}
            aria-expanded={drawerOpen}
            className="font-label text-label-sm font-semibold text-accent hover:underline shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-sm"
          >
            + Add account
          </button>
        </div>
      )}

      {canManage && drawerOpen && (
        <form
          onSubmit={handleAddAccount}
          className="bg-table-row-alt border border-outline rounded-lg p-sm flex flex-col gap-sm animate-in fade-in-0 slide-in-from-top-1 duration-surface-enter ease-surface-enter motion-reduce:animate-none"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-sm">
            <input
              type="text"
              value={accountLabel}
              onChange={(e) => setAccountLabel(e.target.value)}
              placeholder="Bank / e-wallet (e.g., BDO)"
              maxLength={80}
              className="h-9 px-sm rounded-md bg-surface border border-input-border font-body text-body-sm text-on-surface placeholder:text-placeholder focus:border-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            />
            <HolderPicker
              members={members}
              value={accountHolder}
              onChange={setAccountHolder}
              placeholder="Holder (e.g., Carla)"
              ariaLabel="Account holder"
            />
          </div>
          <div className="flex items-center justify-end gap-sm">
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              className="h-8 px-sm rounded-md font-label text-label-md text-on-surface-muted hover:text-on-surface"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={pending || !accountLabel.trim()}
              className="h-8 px-md rounded-md bg-primary text-on-primary font-label text-label-md font-semibold disabled:opacity-60"
            >
              {pending ? "Saving…" : "Add account"}
            </button>
          </div>
        </form>
      )}
    </article>
  );
}
