import Link from "next/link";
import { Eye, Link2, Users, Wallet } from "lucide-react";
import { PoolnoteIconImage, PoolnoteLockup } from "@/components/brand/PoolnoteLogo";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export const dynamic = "force-dynamic";

async function getUser() {
  if (!isSupabaseConfigured()) return null;
  try {
    const supabase = await createClient();
    const { data } = await supabase.auth.getUser();
    return data.user;
  } catch {
    return null;
  }
}

export default async function LandingPage() {
  const user = await getUser();

  return (
    <div className="min-h-screen flex flex-col bg-canvas">
      <div className="mx-auto w-full max-w-[390px] lg:max-w-[1280px] flex-1 flex flex-col">
        {/* Compact Midnight Slate brand header */}
        <header className="sticky top-0 z-30 bg-primary text-on-primary rounded-b-2xl px-lg py-md flex items-center justify-between gap-sm masthead-grid">
          <Link href="/" className="flex items-center gap-sm min-w-0">
            <PoolnoteIconImage surface="dark" className="h-8 w-8" preload />
            <span className="font-headline text-title-md font-bold tracking-wider text-on-primary uppercase truncate">
              POOLNOTE
            </span>
          </Link>
          <Link
            href={user ? "/dashboard" : "/login"}
            className="h-8 px-md bg-white/10 border border-white/15 rounded-full inline-flex items-center justify-center hover:bg-white/15 transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
          >
            <span className="font-label text-label-md font-medium text-on-primary">
              {user ? "Dashboard" : "Sign in"}
            </span>
          </Link>
        </header>

        <main className="flex-1 flex flex-col">
          {/* Hero */}
          <section className="px-lg pt-xl pb-lg lg:pt-16 lg:pb-10" aria-label="Introduction">
            <h1 className="font-headline text-headline-lg lg:text-display-lg text-on-surface text-balance">
              Track group outing funds. Share one live link.
            </h1>
            <p className="font-body text-body-md text-on-surface-muted mt-md max-w-xl">
              Manage a shared pot and itemized expenses in one ledger. Friends open your
              view-only link with no account required.
            </p>
            <div className="mt-xl">
              <Link
                href={user ? "/dashboard" : "/signup"}
                className="w-full sm:w-auto h-12 px-xl bg-primary text-on-primary rounded-md inline-flex items-center justify-center hover:opacity-95 active:opacity-90 transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
              >
                <span className="font-body text-body-md font-semibold text-on-primary">
                  {user ? "Go to dashboard" : "Get started"}
                </span>
              </Link>
              <p className="font-label text-label-sm text-on-surface-muted text-center sm:text-left mt-sm">
                Free to use · PHP (₱) default &amp; multi-currency
              </p>
            </div>
          </section>

          {/* Live-view preview card (static Moalboal sample, clearly labeled) */}
          <section className="px-lg py-sm" aria-label="Live view-only preview">
            <div className="bg-surface border border-outline rounded-xl overflow-hidden cool-card-shadow">
              <div className="bg-table-header border-b border-table-divider px-md py-sm flex items-center justify-between gap-sm">
                <div className="flex items-center gap-xs text-on-surface-muted min-w-0">
                  <Eye className="w-3.5 h-3.5 text-accent shrink-0" aria-hidden="true" />
                  <span className="font-label text-label-md text-on-surface-muted truncate">
                    View-only preview
                  </span>
                </div>
                <span className="font-mono text-mono-sm text-on-surface-muted shrink-0">
                  /s/a94f…e21c
                </span>
              </div>
              <div className="p-md space-y-md">
                <div className="flex items-baseline justify-between gap-sm">
                  <h2 className="font-title text-title-md text-on-surface truncate">
                    Moalboal Weekend
                  </h2>
                  <span className="font-label text-label-sm text-on-surface-muted shrink-0 tabular-nums">
                    5 members
                  </span>
                </div>
                <div className="bg-table-row-alt border border-table-divider rounded-lg px-md py-sm grid grid-cols-2 divide-x divide-table-divider">
                  <div className="pr-md">
                    <p className="font-label text-label-sm text-on-surface-muted">Pot Remaining</p>
                    <p className="font-body text-headline-md text-on-surface tabular-nums mt-0.5">
                      ₱5,500.00
                    </p>
                  </div>
                  <div className="pl-md">
                    <p className="font-label text-label-sm text-on-surface-muted">Total Trip Cost</p>
                    <p className="font-body text-title-md text-on-surface tabular-nums mt-0.5">
                      ₱12,500.00
                    </p>
                  </div>
                </div>
                <div className="space-y-xs">
                  <div
                    className="h-2 w-full rounded-full bg-surface-subtle overflow-hidden flex gap-0.5"
                    role="img"
                    aria-label="68% funded from shared pot, 32% paid out of pocket"
                  >
                    <div className="h-full bg-accent rounded-l-full" style={{ width: "68%" }} />
                    <div className="h-full bg-pot-accent rounded-r-full" style={{ width: "32%" }} />
                  </div>
                  <div className="flex items-center justify-between gap-sm whitespace-nowrap">
                    <div className="flex items-center gap-xs">
                      <span className="w-2 h-2 rounded-full bg-accent shrink-0" aria-hidden="true" />
                      <span className="font-label text-label-sm text-on-surface-muted">Pot · 68%</span>
                    </div>
                    <div className="flex items-center gap-xs">
                      <span className="w-2 h-2 rounded-full bg-pot-accent shrink-0" aria-hidden="true" />
                      <span className="font-label text-label-sm text-pot-accent-text">
                        Out-of-pocket · 32%
                      </span>
                    </div>
                  </div>
                </div>
                <div className="border-t border-table-divider divide-y divide-table-divider">
                  {[
                    { ini: "CA", name: "Carla", net: "+₱2,500.00", cls: "text-positive", bg: "bg-avatar-carla-bg text-avatar-carla-text" },
                    { ini: "KE", name: "Kevin", net: "+₱2,300.00", cls: "text-positive", bg: "bg-avatar-kevin-bg text-avatar-kevin-text" },
                    { ini: "PA", name: "Paolo", net: "−₱200.00", cls: "text-warning", bg: "bg-avatar-paolo-bg text-avatar-paolo-text" },
                  ].map((r) => (
                    <div key={r.name} className="h-10 flex items-center justify-between gap-sm whitespace-nowrap">
                      <div className="flex items-center gap-xs">
                        <span className={`w-6 h-6 rounded-full ${r.bg} inline-flex items-center justify-center font-label text-label-sm font-semibold shrink-0`}>
                          {r.ini}
                        </span>
                        <span className="font-body text-body-sm text-on-surface">{r.name}</span>
                      </div>
                      <span className={`font-label text-label-md font-semibold ${r.cls} tabular-nums`}>
                        {r.net}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </section>

          {/* How it works */}
          <section className="px-lg pt-xl pb-xl" aria-label="How it works">
            <h2 className="font-title text-title-sm text-on-surface mb-md">How it works</h2>
            <div className="bg-surface border border-outline rounded-xl divide-y divide-table-divider cool-card-shadow">
              {[
                {
                  icon: Wallet,
                  title: "Shared pot + itemized splits",
                  body: "Log pool contributions and split expenses equally, for selected friends, or by custom amounts—including out-of-pocket reimbursements.",
                },
                {
                  icon: Users,
                  title: "Dynamic member roster",
                  body: "Add or rename friends anytime. Every update carries straight into forms, splits, and net balances.",
                },
                {
                  icon: Link2,
                  title: "View-only sharing, organizer-only edits",
                  body: "Sign in to manage multiple outings. Friends check live totals from chat links without creating an account or risking accidental edits.",
                },
              ].map((f) => (
                <div key={f.title} className="p-lg flex items-start gap-md">
                  <div className="w-9 h-9 rounded-lg bg-accent-container text-accent flex items-center justify-center shrink-0" aria-hidden="true">
                    <f.icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-title text-title-sm text-on-surface">{f.title}</h3>
                    <p className="font-label text-label-sm text-on-surface-muted mt-xs">{f.body}</p>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </main>

        <footer className="border-t border-outline px-lg py-xl mt-sm bg-canvas">
          <div className="flex items-center justify-between gap-sm">
            <PoolnoteLockup className="h-5 w-auto" />
            <div className="flex items-center gap-lg">
              <Link href="/login" className="font-label text-label-md font-semibold text-accent hover:underline">
                Sign in
              </Link>
              <Link href="/signup" className="font-label text-label-md font-semibold text-accent hover:underline">
                Create account
              </Link>
            </div>
          </div>
          <p className="font-label text-label-sm text-on-surface-muted mt-sm">
            Built for clear group trips on mobile and desktop.
          </p>
        </footer>
      </div>
    </div>
  );
}
