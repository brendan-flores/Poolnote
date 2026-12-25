import Image from "next/image";
import { cn } from "@/lib/utils";

/**
 * Single source of truth for Poolnote brand assets.
 * Raster masters live in `Logo/` (read-only); production derivatives are
 * generated into `public/brand/` and referenced here.
 * The vector `TicketMark` lives in `./TicketMark` so SVG-only consumers
 * don't pull in the `next/image` runtime.
 */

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
  preload = false,
}: {
  surface?: "light" | "dark";
  className?: string;
  alt?: string;
  preload?: boolean;
}) {
  if (surface === "dark") {
    return (
      <span
        className={cn(
          "inline-flex items-center justify-center bg-[#F4F8FC] rounded-[24%] overflow-hidden shrink-0",
          className
        )}
      >
        <Image
          src="/brand/poolnote-icon.png"
          alt={alt}
          width={512}
          height={512}
          sizes="40px"
          preload={preload}
          className="block h-full w-full object-contain"
          style={{ padding: "12%", boxSizing: "border-box" }}
        />
      </span>
    );
  }
  return (
    <Image
      src="/brand/poolnote-icon.png"
      alt={alt}
      width={512}
      height={512}
      sizes="40px"
      preload={preload}
      className={cn("block object-contain", className)}
    />
  );
}

/** Horizontal lockup (mark + wordmark) for light surfaces. */
export function PoolnoteLockup({
  className = "",
  alt = "Poolnote",
  preload = false,
}: {
  className?: string;
  alt?: string;
  preload?: boolean;
}) {
  return (
    <Image
      src="/brand/poolnote-logo.png"
      alt={alt}
      width={1011}
      height={256}
      sizes="160px"
      preload={preload}
      className={cn("block object-contain", className)}
    />
  );
}
