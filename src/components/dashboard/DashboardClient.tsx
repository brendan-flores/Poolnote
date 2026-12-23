"use client";

import { useMemo, useState } from "react";
import { Plus, Search } from "lucide-react";
import { PoolnoteIconImage } from "@/components/brand/PoolnoteLogo";
import { AccountMenu } from "./AccountMenu";
import { OutingCard } from "./OutingCard";
import { OutingFormModal } from "./OutingFormModal";
import type { DashboardOuting } from "@/app/dashboard/page";

export function DashboardClient({
  outings,
  userName,
  userEmail,
  userInitials,
}: {
  outings: DashboardOuting[];
  userName: string;
  userEmail: string;
  userInitials: string;
}) {
  const [tab, setTab] = useState<"active" | "archived">("active");
  const [query, setQuery] = useState("");
  const [newOpen, setNewOpen] = useState(false);

  const active = outings.filter((o) => !o.outing.is_archived);
  const archived = outings.filter((o) => o.outing.is_archived);

  const filtered = useMemo(() => {
    const list = tab === "active" ? active : archived;
    const q = query.trim().toLowerCase();
    if (!q) return list;
    return list.filter((o) => o.outing.title.toLowerCase().includes(q));
  }, [tab, query, active, archived]);

  return (
    <div className="min-h-screen flex flex-col bg-canvas">
      <div className="mx-auto w-full max-w-[390px] lg:max-w-[1280px] flex-1 flex flex-col">
        {/* Midnight Slate brand header */}
        <header className="sticky top-0 z-30 bg-primary text-on-primary rounded-b-2xl px-lg py-md flex items-center justify-between gap-sm masthead-grid">
          <div className="flex items-center gap-sm min-w-0">
            <PoolnoteIconImage surface="dark" className="h-10 w-10" />
            <span className="font-headline text-title-md font-bold tracking-wider text-on-primary uppercase truncate">
              POOLNOTE
            </span>
          </div>
          <AccountMenu name={userName} email={userEmail} initials={userInitials} />
        </header>

        <div className="px-lg pt-lg flex items-center justify-between gap-sm">
          <h1 className="font-headline text-headline-md text-on-surface">My Outings</h1>
          <button
            type="button"
            onClick={() => setNewOpen(true)}
            className="inline-flex items-center justify-center gap-xs h-9 px-md rounded-md bg-primary text-surface transition-opacity hover:opacity-95 active:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span className="font-body text-body-sm font-semibold">New outing</span>
          </button>
        </div>

        {/* Pill-docked tabs */}
        <div className="px-lg pt-md">
          <div role="tablist" aria-label="Outing status" className="grid grid-cols-2 bg-surface-subtle rounded-xl p-xs">
            {(
              [
                { key: "active", label: "Active", count: active.length },
                { key: "archived", label: "Archived", count: archived.length },
              ] as const
            ).map((t) => {
              const isActive = tab === t.key;
              return (
                <button
                  key={t.key}
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setTab(t.key)}
                  className={`py-sm text-center rounded-md transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                    isActive
                      ? "bg-surface text-primary font-body text-body-sm font-semibold cool-pill-shadow"
                      : "text-on-surface-muted font-body text-body-sm hover:text-on-surface"
                  }`}
                >
                  <span className="font-body text-body-sm font-semibold">
                    {t.label}{" "}
                    <span className="tabular-nums text-label-md text-on-surface-muted ml-xs">{t.count}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <main className="flex-1 px-lg pt-md pb-xl flex flex-col gap-md">
          <label className="relative block">
            <span className="sr-only">Search outings</span>
            <span className="pointer-events-none absolute inset-y-0 left-md flex items-center text-on-surface-muted">
              <Search className="w-4 h-4" />
            </span>
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search outings…"
              className="w-full h-10 pl-9 pr-md rounded-md bg-surface border border-input-border font-body text-body-sm text-on-surface placeholder:text-placeholder focus:border-accent focus:ring-1 focus:ring-accent focus:outline-none"
            />
          </label>

          {tab === "active" && active.length === 0 && !query && (
            <div className="bg-surface border border-outline rounded-xl p-lg text-center cool-card-shadow">
              <p className="font-body text-body-md text-on-surface-muted">No outings yet</p>
              <button
                type="button"
                onClick={() => setNewOpen(true)}
                className="mt-md inline-flex items-center gap-xs h-10 px-md rounded-md bg-primary text-on-primary font-body text-body-sm font-semibold hover:opacity-95"
              >
                <Plus className="w-4 h-4" /> New outing
              </button>
            </div>
          )}

          {filtered.length > 0 ? (
            <div className="flex flex-col gap-md">
              {filtered.map((o) => (
                <OutingCard key={o.outing.id} data={o} />
              ))}
            </div>
          ) : (
            query && (
              <p className="font-label text-label-sm text-on-surface-muted text-center py-lg">
                No matching outings.
              </p>
            )
          )}

          {tab === "active" && archived.length > 0 && (
            <div className="py-lg text-center">
              <p className="font-label text-label-sm text-on-surface-muted tabular-nums">
                {archived.length} archived outing{archived.length === 1 ? "" : "s"} ·{" "}
                <button
                  type="button"
                  onClick={() => setTab("archived")}
                  className="text-accent hover:opacity-80"
                >
                  <span className="font-label text-label-md font-semibold">View archived</span>
                </button>
              </p>
            </div>
          )}
        </main>
      </div>

      <OutingFormModal open={newOpen} onOpenChange={setNewOpen} />
    </div>
  );
}
