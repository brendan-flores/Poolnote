import Link from "next/link";
import type { ReactNode } from "react";
import { ChevronLeft, Copy, ExternalLink, Eye, Link2 } from "lucide-react";
import { formatMinor, getCurrencyPreset } from "@/lib/currency";
import { TicketMark } from "@/components/brand/TicketMark";
import type { CurrencyCode, OutingLedger } from "@/types/database";

export type MastheadVariant = "overview" | "compact";

function Perforation() {
  return (
    <div className="relative -mx-lg my-md flex items-center" aria-hidden="true">
      <span className="w-3 h-3 -ml-1.5 rounded-full bg-canvas shrink-0" />
      <div className="flex-1 border-t border-dashed border-masthead-divider/25" />
      <span className="w-3 h-3 -mr-1.5 rounded-full bg-canvas shrink-0" />
    </div>
  );
}

export function ShareStrip({
  shareToken,
  copied,
  onCopy,
}: {
  shareToken: string;
  copied: boolean;
  onCopy: () => void;
}) {
  const truncated = shareToken.length > 8 ? `s/${shareToken.slice(0, 4)}…${shareToken.slice(-4)}` : `s/${shareToken}`;
  return (
    <div className="bg-masthead-well/40 border border-white/15 rounded-xl px-md py-sm flex items-center justify-between gap-sm">
      <div className="flex items-center gap-sm min-w-0">
        <Link2 className="w-4 h-4 text-masthead-muted/70 shrink-0" />
        <div className="flex items-center gap-sm min-w-0">
          <span className="font-mono text-mono-sm text-on-primary truncate">{truncated}</span>
          <span className="font-label text-label-sm text-masthead-muted/70 whitespace-nowrap shrink-0">View-only</span>
        </div>
      </div>
      <div className="flex items-center gap-xs shrink-0">
        <button
          type="button"
          onClick={onCopy}
          className="inline-flex items-center justify-center gap-xs h-8 px-md rounded-md bg-surface text-primary font-label text-label-md font-semibold transition-opacity hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
        >
          <Copy className="w-3.5 h-3.5 text-primary" />
          <span className="font-label text-label-md font-semibold">{copied ? "Copied" : "Copy"}</span>
        </button>
        <Link
          href={`/s/${shareToken}`}
          target="_blank"
          aria-label="Preview public view"
          className="inline-flex items-center justify-center w-8 h-8 rounded-md bg-white/10 border border-white/15 text-on-primary hover:bg-white/15 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
        >
          <ExternalLink className="w-3.5 h-3.5" />
        </Link>
      </div>
    </div>
  );
}

export function TicketMasthead({
  variant,
  title,
  description,
  currencyCode,
  memberCount,
  isArchived,
  isSettled,
  ledger,
  shareToken,
  copied,
  onCopy,
  onBack,
  optionsMenu,
  readOnly = false,
  organizerLabel = null,
}: {
  variant: MastheadVariant;
  title: string;
  description?: string | null;
  currencyCode: CurrencyCode;
  currencySymbol: string;
  memberCount: number;
  isArchived: boolean;
  isSettled?: boolean;
  ledger: OutingLedger;
  shareToken: string;
  copied: boolean;
  onCopy: () => void;
  onBack: () => void;
  optionsMenu?: ReactNode;
  /** Member view: shows a View-only pill + organizer line, hides share strip. */
  readOnly?: boolean;
  organizerLabel?: string | null;
}) {
  const preset = getCurrencyPreset(currencyCode);
  const metaPill = `${currencyCode} · ${preset.symbol}`;

  return (
    <header className="relative bg-primary text-on-primary rounded-b-2xl px-lg pt-md pb-lg masthead-grid">
      {/* Row 1: utility nav */}
      <div className={`flex items-center justify-between gap-sm ${variant === "overview" ? "mb-lg" : "mb-md"}`}>
        <button
          type="button"
          aria-label="Back to Dashboard"
          onClick={onBack}
          className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-white/10 border border-white/15 text-on-primary hover:bg-white/15 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 shrink-0"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>

        <div className="inline-flex items-center gap-xs">
          <TicketMark className="w-4 h-3.5 text-masthead-muted/80 shrink-0" />
          <span className="font-headline text-label-md font-medium tracking-widest text-masthead-muted/80 uppercase">
            POOLNOTE
          </span>
        </div>

        {readOnly ? (
          <span className="inline-flex items-center gap-xs h-8 px-sm rounded-full bg-white/10 border border-white/15 text-masthead-muted shrink-0">
            <Eye className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="font-label text-label-sm">View-only</span>
          </span>
        ) : (
          optionsMenu ?? <span className="w-9 h-9 shrink-0" aria-hidden="true" />
        )}
      </div>

      {variant === "overview" ? (
        <>
          {/* Row 2: title & meta */}
          <div className="mb-lg">
            <h1 className="font-headline text-headline-lg text-on-primary mb-sm text-balance">{title}</h1>
            {description && (
              <p className="font-body text-body-sm text-masthead-muted/80 mb-sm">{description}</p>
            )}
            <div className="flex items-center gap-sm flex-wrap">
              <span className="inline-flex items-center px-sm py-xs rounded-md bg-white/10 border border-white/15 font-mono text-mono-sm text-masthead-muted">
                {metaPill}
              </span>
              <span className="inline-flex items-center px-sm py-xs rounded-md bg-white/10 border border-white/15 font-mono text-mono-sm text-masthead-muted tabular-nums">
                {memberCount} members
              </span>
              {isArchived && (
                <span className="inline-flex items-center px-sm py-xs rounded-md bg-white/10 border border-white/15 font-mono text-mono-sm text-masthead-muted">
                  Archived
                </span>
              )}
              {isSettled && (
                <span className="inline-flex items-center px-sm py-0.5 rounded-full bg-positive-container text-positive">
                  <span className="font-label text-label-sm font-semibold">Settled</span>
                </span>
              )}
            </div>
            {readOnly && organizerLabel && (
              <p className="font-label text-label-sm text-masthead-muted/80 mt-xs">
                Organized by{" "}
                {organizerLabel.startsWith("@") ? (
                  <span className="font-mono text-mono-sm text-masthead-muted">{organizerLabel}</span>
                ) : (
                  organizerLabel
                )}
              </p>
            )}
          </div>

          <Perforation />

          {/* Row 3: hero balance */}
          <div className="pt-xs mb-lg">
            <div className="flex items-center justify-between gap-sm mb-xs">
              <span className="font-label text-label-md text-masthead-muted/75">Fund Remaining</span>
              <span className="font-label text-label-sm text-masthead-muted/65">Cash in hand</span>
            </div>
            <p className="font-display text-display-lg text-white tabular-nums mb-md">
              {formatMinor(ledger.pot_cash_remaining_cents, currencyCode)}
            </p>
            <div className="grid grid-cols-2 divide-x divide-white/15">
              <div className="pr-md">
                <p className="font-label text-label-sm text-masthead-muted/70 mb-xs">Total Pooled</p>
                <p className="font-body text-body-md font-semibold text-on-primary tabular-nums">
                  {formatMinor(ledger.total_pooled_cents, currencyCode)}
                </p>
              </div>
              <div className="pl-md">
                <p className="font-label text-label-sm text-masthead-muted/70 mb-xs">Paid from Fund</p>
                <p className="font-body text-body-md font-semibold text-on-primary tabular-nums">
                  {formatMinor(ledger.total_spent_from_pot_cents, currencyCode)}
                </p>
              </div>
            </div>
          </div>

          {!readOnly && <ShareStrip shareToken={shareToken} copied={copied} onCopy={onCopy} />}
        </>
      ) : (
        <>
          {/* Compact variant */}
          <div className="flex items-center justify-between gap-sm mb-sm">
            <h1 className="font-headline text-xl font-bold tracking-tight text-on-primary whitespace-normal break-words [overflow-wrap:anywhere]">
              {title}
            </h1>
            <span className="inline-flex items-center px-sm py-xs rounded-md bg-white/10 border border-white/15 font-mono text-mono-sm text-masthead-muted whitespace-nowrap shrink-0 tabular-nums">
              {currencyCode} · {memberCount}
            </span>
          </div>

          <Perforation />

          <div className="flex items-center justify-between gap-sm py-xs mb-sm whitespace-nowrap">
            <div className="flex items-baseline gap-xs">
              <span className="font-label text-label-sm text-masthead-muted/75">Fund remaining</span>
              <span className="font-body text-body-sm font-bold text-white tabular-nums">
                {formatMinor(ledger.pot_cash_remaining_cents, currencyCode)}
              </span>
            </div>
            <span className="font-label text-label-sm text-masthead-muted/85 tabular-nums">
              Total cost {formatMinor(ledger.total_trip_cost_cents, currencyCode, { compactWhole: true })}
            </span>
          </div>

          {readOnly && organizerLabel && (
            <p className="font-label text-label-sm text-masthead-muted/80 py-xs">
              Organized by{" "}
              {organizerLabel.startsWith("@") ? (
                <span className="font-mono text-mono-sm text-masthead-muted">{organizerLabel}</span>
              ) : (
                organizerLabel
              )}
            </p>
          )}

          {!readOnly && <ShareStrip shareToken={shareToken} copied={copied} onCopy={onCopy} />}
        </>
      )}
    </header>
  );
}
