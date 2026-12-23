import { cn } from "@/lib/utils";

/**
 * Single source of truth for Poolnote brand assets.
 * Raster masters live in `Logo/` (read-only); production derivatives are
 * generated into `public/brand/` and referenced here.
 */

/** Tiny split-ticket vector mark — crisp at masthead scale. */
export function TicketMark({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 14" fill="none" aria-hidden="true" className={className}>
      <rect x="1" y="1" width="10" height="7" rx="1.5" stroke="currentColor" strokeWidth="1.4" />
      <rect x="5" y="6" width="10" height="7" rx="1.5" fill="#112233" stroke="currentColor" strokeWidth="1.4" />
      <circle cx="10" cy="6" r="1" fill="currentColor" />
    </svg>
  );
}

/**
 * Square brand icon (`/brand/poolnote-icon.png`, trimmed 512×512 RGBA).
 * `surface="dark"` mounts it on a Frost Slate plate so the navy artwork
 * stays legible on `#112233` mastheads; `surface="light"` renders the raw
 * transparent PNG for light surfaces.
 */
export function PoolnoteIconImage({
  surface = "light",
  className = "",
  alt = "Poolnote",
}: {
  surface?: "light" | "dark";
  className?: string;
  alt?: string;
}) {
  if (surface === "dark") {
    return (
      <span
        className={cn(
          "inline-flex items-center justify-center bg-[#F4F8FC] rounded-[24%] overflow-hidden shrink-0",
          className
        )}
      >
        <img
          src="/brand/poolnote-icon.png"
          alt={alt}
          width={512}
          height={512}
          className="block h-full w-full object-contain"
          style={{ padding: "12%", boxSizing: "border-box" }}
        />
      </span>
    );
  }
  return (
    <img
      src="/brand/poolnote-icon.png"
      alt={alt}
      width={512}
      height={512}
      className={cn("block object-contain", className)}
    />
  );
}

/** Horizontal lockup (mark + wordmark) for light surfaces. */
export function PoolnoteLockup({
  className = "",
  alt = "Poolnote",
}: {
  className?: string;
  alt?: string;
}) {
  return (
    <img
      src="/brand/poolnote-logo.png"
      alt={alt}
      width={1011}
      height={256}
      className={cn("block object-contain", className)}
    />
  );
}
