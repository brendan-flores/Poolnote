import Link from "next/link";
import { TicketMark } from "@/components/brand/PoolnoteLogo";

export default function NotFound() {
  return (
    <div className="min-h-dvh bg-canvas flex flex-col">
      <header className="bg-primary text-on-primary">
        <div className="max-w-[1280px] mx-auto px-lg py-md">
          <Link href="/" className="inline-flex items-center gap-xs">
            <TicketMark className="w-5 h-4 text-masthead-muted/80" />
            <span className="font-headline text-label-md font-medium tracking-widest text-masthead-muted/80 uppercase">
              POOLNOTE
            </span>
          </Link>
        </div>
      </header>
      <main className="flex-1 flex items-center justify-center px-lg py-xl">
        <div className="bg-surface border border-outline rounded-xl p-xl max-w-md w-full cool-card-shadow text-center flex flex-col items-center gap-md">
          <p className="font-mono text-mono-sm text-on-surface-muted">404</p>
          <div className="flex flex-col gap-xs">
            <h1 className="font-headline text-headline-md text-on-surface">Page not found</h1>
            <p className="font-body text-body-md text-on-surface-muted">
              This page doesn&apos;t exist or may have been moved.
            </p>
          </div>
          <Link
            href="/dashboard"
            className="h-11 px-lg rounded-md bg-primary text-on-primary inline-flex items-center justify-center font-body text-body-sm font-semibold hover:opacity-95 transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            Go to Dashboard
          </Link>
        </div>
      </main>
    </div>
  );
}
