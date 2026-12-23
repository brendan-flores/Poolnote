import Link from "next/link";
import { TicketMark } from "@/components/brand/PoolnoteLogo";

export default function PublicOutingNotFound() {
  return (
    <div className="min-h-dvh bg-canvas flex flex-col">
      <header className="bg-primary text-on-primary">
        <div className="max-w-[1280px] mx-auto px-lg py-md flex items-center justify-between gap-sm">
          <Link href="/" className="inline-flex items-center gap-xs">
            <TicketMark className="w-5 h-4 text-masthead-muted/80" />
            <span className="font-headline text-label-md font-medium tracking-widest text-masthead-muted/80 uppercase">
              POOLNOTE
            </span>
          </Link>
          <span className="font-label text-label-sm text-masthead-muted/75">View-only link</span>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-lg py-xl">
        <div className="bg-surface border border-outline rounded-xl p-xl max-w-md w-full cool-card-shadow text-center flex flex-col items-center gap-md">
          <span className="w-12 h-12 rounded-full bg-warning-container inline-flex items-center justify-center">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" className="w-6 h-6 text-warning" aria-hidden="true">
              <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z" strokeLinecap="round" strokeLinejoin="round" />
              <line x1="12" y1="9" x2="12" y2="13" strokeLinecap="round" />
              <line x1="12" y1="17" x2="12.01" y2="17" strokeLinecap="round" />
            </svg>
          </span>
          <div className="flex flex-col gap-xs">
            <h1 className="font-headline text-headline-md text-on-surface">This link isn&apos;t active</h1>
            <p className="font-body text-body-md text-on-surface-muted">
              The share link may have expired, been regenerated, or the outing was deleted.
              Ask the organizer for a fresh link.
            </p>
          </div>
          <Link
            href="/signup"
            className="h-11 px-lg rounded-md bg-primary text-on-primary inline-flex items-center justify-center font-body text-body-sm font-semibold hover:opacity-95 transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            Create your own tracker
          </Link>
        </div>
      </main>
    </div>
  );
}
