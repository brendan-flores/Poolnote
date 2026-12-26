import Link from "next/link";
import { ChevronRight, Users } from "lucide-react";
import { formatShortDate } from "@/lib/dates";
import { getNavTransitionTypes } from "@/lib/navigation-transitions";
import type { JoinedOutingSummary } from "@/types/database";

/**
 * Card for an outing the signed-in user joined as a member (not owner).
 * Opens /outings/[id] in authenticated view-only mode.
 */
export function JoinedActivityCard({ data }: { data: JoinedOutingSummary }) {
  const { outing } = data;
  const organizerLabel = data.organizer_username
    ? `@${data.organizer_username}`
    : data.organizer_name ?? "Organizer";
  const updated = formatShortDate(outing.updated_at.slice(0, 10));

  return (
    <Link
      href={`/outings/${outing.id}`}
      transitionTypes={getNavTransitionTypes("forward")}
      aria-label={`Open ${outing.title}`}
      className="group bg-surface border border-outline rounded-xl p-md flex flex-col gap-sm cool-card-shadow transition-all hover:border-accent/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
    >
      <div className="flex items-start justify-between gap-sm">
        <div className="min-w-0">
          <div className="flex items-center gap-xs">
            <h3 className="font-title text-title-sm font-semibold text-on-surface break-words group-hover:text-accent transition-colors">
              {outing.title}
            </h3>
            <ChevronRight
              className="w-4 h-4 text-on-surface-muted/70 group-hover:text-accent group-hover:translate-x-0.5 transition-all shrink-0"
              aria-hidden="true"
            />
          </div>
          <p className="font-label text-label-sm text-on-surface-muted mt-0.5">
            Organized by{" "}
            {data.organizer_username ? (
              <span className="font-mono text-accent">@{data.organizer_username}</span>
            ) : (
              organizerLabel
            )}{" "}
            · {updated}
          </p>
        </div>
        {data.is_settled ? (
          <span className="inline-flex items-center px-sm py-0.5 rounded-full bg-positive-container text-positive shrink-0">
            <span className="font-label text-label-sm font-semibold">Settled</span>
          </span>
        ) : (
          <span className="inline-flex items-center px-sm py-0.5 rounded-full bg-accent-container text-accent shrink-0">
            <span className="font-label text-label-sm font-semibold">Active</span>
          </span>
        )}
      </div>

      <div className="flex items-center justify-between gap-sm pt-xs border-t border-table-divider">
        <span className="font-label text-label-sm text-on-surface-muted inline-flex items-center gap-xs min-w-0">
          <Users className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span className="whitespace-normal break-words">
            {data.member_count} member{data.member_count === 1 ? "" : "s"}
            {data.holder_summary ? ` · ${data.holder_summary}` : ""}
          </span>
        </span>
        <span className="font-label text-label-sm font-semibold text-accent">View details →</span>
      </div>
    </Link>
  );
}
