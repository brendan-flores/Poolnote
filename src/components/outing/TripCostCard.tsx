import { formatMinor } from "@/lib/currency";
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
  const potPct = total > 0 ? Math.round((pot / total) * 100) : 0;
  const oopPct = total > 0 ? 100 - potPct : 0;

  return (
    <article className="bg-surface border border-outline rounded-xl p-md flex flex-col gap-sm cool-card-shadow">
      <div className="flex items-baseline justify-between gap-sm whitespace-nowrap">
        <h2 className="font-body text-body-sm text-on-surface-muted">Total Trip Cost</h2>
        <p className="font-body text-headline-md text-on-surface tabular-nums">
          {formatMinor(total, currencyCode)}
        </p>
      </div>

      <div
        className="w-full h-2 rounded-full overflow-hidden flex bg-surface-subtle gap-0.5"
        role="img"
        aria-label={`${potPct}% from pot, ${oopPct}% out of pocket`}
      >
        {potPct > 0 && <div className="bg-accent h-full rounded-l-full" style={{ width: `${potPct}%` }} />}
        {oopPct > 0 && <div className={`bg-pot-accent h-full ${potPct > 0 ? "rounded-r-full" : "rounded-full"}`} style={{ width: `${oopPct}%` }} />}
      </div>

      <div className="flex items-center justify-between gap-sm whitespace-nowrap">
        <div className="flex items-center gap-xs">
          <span className="w-2 h-2 rounded-full bg-accent shrink-0" aria-hidden="true" />
          <span className="font-label text-label-sm text-on-surface-muted tabular-nums">
            Pot {formatMinor(pot, currencyCode, { compactWhole: true })}
          </span>
        </div>
        <div className="flex items-center gap-xs">
          <span className="w-2 h-2 rounded-full bg-pot-accent shrink-0" aria-hidden="true" />
          <span className="font-label text-label-sm text-pot-accent-text tabular-nums">
            Out-of-Pocket {formatMinor(oop, currencyCode, { compactWhole: true })}
          </span>
        </div>
      </div>
    </article>
  );
}
