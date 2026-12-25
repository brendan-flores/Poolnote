import { formatMinor } from "@/lib/currency";
import { computeTripCostPie } from "@/lib/trip-cost-chart";
import type { CurrencyCode, OutingLedger } from "@/types/database";

export function TripCostCard({
  ledger,
  currencyCode,
}: {
  ledger: OutingLedger;
  currencyCode: CurrencyCode;
}) {
  const pot = ledger.total_spent_from_pot_cents;
  const oop = ledger.total_out_of_pocket_cents;
  const total = ledger.total_trip_cost_cents;
  const pie = computeTripCostPie(pot, oop);
  const potFormatted = formatMinor(pot, currencyCode, { compactWhole: true });
  const oopFormatted = formatMinor(oop, currencyCode, { compactWhole: true });
  const ariaLabel =
    pie.mode === "empty"
      ? "Expense split pie chart: no expenses recorded yet"
      : `Expense split pie chart: ${pie.potPct}% From Fund (${potFormatted}) and ${pie.oopPct}% Out-of-Pocket (${oopFormatted})`;

  return (
    <article className="bg-surface border border-outline rounded-xl p-md flex flex-col gap-sm cool-card-shadow">
      <div className="flex items-baseline justify-between gap-sm whitespace-nowrap">
        <h2 className="font-body text-body-sm text-on-surface-muted">Total Trip Cost</h2>
        <p className="font-body text-headline-md text-on-surface tabular-nums">
          {formatMinor(total, currencyCode)}
        </p>
      </div>

      <div className="flex items-center gap-lg pt-xs w-full max-w-sm">
        <svg
          viewBox="0 0 100 100"
          className="w-20 h-20 shrink-0"
          role="img"
          aria-label={ariaLabel}
        >
          {pie.mode === "empty" && (
            <circle cx={50} cy={50} r={46} className="fill-surface-subtle" />
          )}
          {pie.mode === "pot-only" && (
            <circle cx={50} cy={50} r={46} className="fill-accent" />
          )}
          {pie.mode === "oop-only" && (
            <circle cx={50} cy={50} r={46} className="fill-warning" />
          )}
          {pie.mode === "split" && (
            <>
              <path
                d={pie.potPath}
                className="fill-accent stroke-surface"
                strokeWidth={2}
                strokeLinejoin="round"
              />
              <path
                d={pie.oopPath}
                className="fill-warning stroke-surface"
                strokeWidth={2}
                strokeLinejoin="round"
              />
            </>
          )}
        </svg>

        <div className="flex-1 min-w-0 flex flex-col gap-sm">
          <div className="flex items-center justify-between gap-sm whitespace-nowrap">
            <div className="flex items-center gap-xs min-w-0">
              <span className="w-2.5 h-2.5 rounded-full bg-accent shrink-0" aria-hidden="true" />
              <span className="font-label text-label-md text-on-surface-muted truncate">From Fund</span>
            </div>
            <div className="flex items-baseline gap-xs shrink-0 tabular-nums">
              <span className="font-body text-body-sm font-semibold text-on-surface">{potFormatted}</span>
              <span className="font-label text-label-sm text-on-surface-muted">{pie.potPct}%</span>
            </div>
          </div>

          <div className="flex items-center justify-between gap-sm whitespace-nowrap">
            <div className="flex items-center gap-xs min-w-0">
              <span className="w-2.5 h-2.5 rounded-full bg-warning shrink-0" aria-hidden="true" />
              <span className="font-label text-label-md text-on-surface-muted truncate">Out-of-Pocket</span>
            </div>
            <div className="flex items-baseline gap-xs shrink-0 tabular-nums">
              <span className="font-body text-body-sm font-semibold text-on-surface">{oopFormatted}</span>
              <span className="font-label text-label-sm text-on-surface-muted">{pie.oopPct}%</span>
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}
