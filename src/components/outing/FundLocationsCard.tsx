import { formatMinor } from "@/lib/currency";
import { computeFundLocations } from "@/lib/fund-locations-chart";
import type { Contribution, ContributionCoverage, CurrencyCode } from "@/types/database";

export function FundLocationsCard({
  contributions,
  coverages = [],
  currencyCode,
}: {
  contributions: ReadonlyArray<Pick<Contribution, "amount_cents" | "destination">>;
  coverages?: ReadonlyArray<Pick<ContributionCoverage, "amount_cents">>;
  currencyCode: CurrencyCode;
}) {
  const chart = computeFundLocations(contributions, coverages);
  const totalFormatted = formatMinor(chart.totalCents, currencyCode);
  const ariaLabel =
    chart.mode === "empty"
      ? "Fund locations donut chart: no pooled funds yet"
      : `Fund locations donut chart: ${chart.slices
          .map(
            (slice) =>
              `${slice.label} ${slice.percent}% (${formatMinor(slice.amountCents, currencyCode, { compactWhole: true })})`
          )
          .join(", ")}`;

  return (
    <article className="bg-surface border border-outline rounded-xl p-md flex flex-col gap-sm cool-card-shadow">
      <div className="flex items-baseline justify-between gap-sm">
        <div className="flex min-w-0 flex-col">
          <h2 className="font-body text-body-sm text-on-surface-muted">Fund Locations</h2>
          <span className="font-label text-label-sm text-on-surface-muted">Total pooled</span>
        </div>
        <p className="font-body text-headline-md text-on-surface tabular-nums">{totalFormatted}</p>
      </div>

      <div className="flex items-center gap-lg pt-xs w-full max-w-sm">
        <svg
          viewBox="0 0 100 100"
          className="w-20 h-20 shrink-0"
          role="img"
          aria-label={ariaLabel}
        >
          {chart.mode === "empty" && (
            <>
              <circle cx={50} cy={50} r={46} className="fill-surface-subtle" />
              <circle cx={50} cy={50} r={25} className="fill-surface" />
            </>
          )}
          {chart.slices.map((slice) => (
            <path
              key={slice.key}
              d={slice.path}
              fillRule="evenodd"
              className={slice.fillClass}
              stroke="#FFFFFF"
              strokeWidth={2}
              strokeLinejoin="round"
            />
          ))}
        </svg>

        {chart.mode === "empty" ? (
          <div className="flex-1 min-w-0 flex items-center justify-center">
            <span className="font-body text-body-sm text-on-surface-muted">No pooled funds yet</span>
          </div>
        ) : (
          <div className="flex-1 min-w-0 flex flex-col gap-xs">
            {chart.slices.map((slice) => (
              <div key={slice.key} className="flex items-center justify-between gap-sm whitespace-nowrap">
                <div className="flex items-center gap-xs min-w-0">
                  <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${slice.dotClass}`} aria-hidden="true" />
                  <span className="font-label text-label-md text-on-surface-muted truncate">{slice.label}</span>
                </div>
                <div className="flex items-baseline gap-xs shrink-0 tabular-nums">
                  <span className="font-body text-body-sm font-semibold text-on-surface">
                    {formatMinor(slice.amountCents, currencyCode, { compactWhole: true })}
                  </span>
                  <span className="font-label text-label-sm text-on-surface-muted w-7 text-right">
                    {slice.percent}%
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </article>
  );
}
