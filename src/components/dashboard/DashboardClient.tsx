"use client";

import { useMemo, useRef, useState, type KeyboardEvent } from "react";
import { Plus, Search, Users } from "lucide-react";
import { TicketMark } from "@/components/brand/TicketMark";
import { AccountMenu } from "./AccountMenu";
import { OutingCard } from "./OutingCard";
import { JoinedActivityCard } from "./JoinedActivityCard";
import { OutingFormModal } from "./OutingFormModal";
import type { DashboardOuting } from "@/app/dashboard/page";
import type { JoinedOutingSummary } from "@/types/database";

type TabKey = "active" | "archived";

const TABS: { key: TabKey; label: string }[] = [
  { key: "active", label: "Active" },
  { key: "archived", label: "Archived" },
];

function SearchInput({
  query,
  onChange,
}: {
  query: string;
  onChange: (q: string) => void;
}) {
  return (
    <label className="relative block">
      <span className="sr-only">Search outings</span>
      <span className="pointer-events-none absolute inset-y-0 left-md flex items-center text-on-surface-muted">
        <Search className="w-4 h-4" />
      </span>
      <input
        type="search"
        value={query}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Search outings…"
        className="w-full h-10 pl-9 pr-md rounded-md bg-surface border border-input-border font-body text-body-sm text-on-surface placeholder:text-placeholder focus:border-accent focus:ring-1 focus:ring-accent focus:outline-none"
      />
    </label>
  );
}

export function DashboardClient({
  outings,
  joinedOutings,
  userName,
  userEmail,
  userInitials,
  userUsername,
  userFullName,
}: {
  outings: DashboardOuting[];
  joinedOutings: JoinedOutingSummary[];
  userName: string;
  userEmail: string;
  userInitials: string;
  userUsername: string | null;
  userFullName: string | null;
}) {
  const [tab, setTab] = useState<TabKey>("active");
  const [query, setQuery] = useState("");
  const [newOpen, setNewOpen] = useState(false);
  const tabRefs = useRef<Record<TabKey, HTMLButtonElement | null>>({
    active: null,
    archived: null,
  });

  const active = outings.filter((o) => !o.outing.is_archived);
  const archived = outings.filter((o) => o.outing.is_archived);

  const filteredActive = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return active;
    return active.filter((o) => o.outing.title.toLowerCase().includes(q));
  }, [query, active]);

  const filteredArchived = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return archived;
    return archived.filter((o) => o.outing.title.toLowerCase().includes(q));
  }, [query, archived]);

  function selectTab(next: TabKey) {
    setTab(next);
    tabRefs.current[next]?.focus();
  }

  function onTabKeyDown(e: KeyboardEvent<HTMLButtonElement>, current: TabKey) {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    const idx = TABS.findIndex((t) => t.key === current);
    const next = TABS[(idx + (e.key === "ArrowRight" ? 1 : TABS.length - 1)) % TABS.length];
    selectTab(next.key);
  }

  const hasQuery = query.trim().length > 0;

  return (
    <div className="min-h-screen flex flex-col bg-canvas">
      <div className="mx-auto w-full max-w-[390px] lg:max-w-[1280px] flex-1 flex flex-col">
        {/* Midnight Slate brand header */}
        <header className="sticky top-0 z-30 bg-primary text-on-primary rounded-b-2xl px-lg py-md flex items-center justify-between gap-sm masthead-grid">
          <div className="flex items-center gap-sm min-w-0">
            <TicketMark className="w-5 h-[18px] text-masthead-muted shrink-0" />
            <span className="font-headline text-title-md font-bold tracking-wider text-on-primary uppercase truncate">
              POOLNOTE
            </span>
          </div>
          <AccountMenu
            name={userName}
            email={userEmail}
            initials={userInitials}
            username={userUsername}
            fullName={userFullName}
          />
        </header>

        <div className="px-lg pt-lg flex items-center justify-between gap-sm">
          <h1 className="font-headline text-headline-md text-on-surface">My Activities</h1>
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
            {TABS.map((t) => {
              const count = t.key === "active" ? active.length : archived.length;
              const isActive = tab === t.key;
              return (
                <button
                  key={t.key}
                  ref={(el) => { tabRefs.current[t.key] = el; }}
                  role="tab"
                  id={`tab-${t.key}`}
                  aria-selected={isActive}
                  aria-controls={`panel-${t.key}`}
                  tabIndex={isActive ? 0 : -1}
                  onClick={() => setTab(t.key)}
                  onKeyDown={(e) => onTabKeyDown(e, t.key)}
                  className={`py-sm text-center rounded-md transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                    isActive
                      ? "bg-surface text-primary font-body text-body-sm font-semibold cool-pill-shadow"
                      : "text-on-surface-muted font-body text-body-sm hover:text-on-surface"
                  }`}
                >
                  <span className="font-body text-body-sm font-semibold">
                    {t.label}{" "}
                    <span className="tabular-nums text-label-md text-on-surface-muted ml-xs">{count}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <main className="flex-1 px-lg pt-md pb-xl flex flex-col">
          {/* Active panel */}
          <div
            role="tabpanel"
            id="panel-active"
            aria-labelledby="tab-active"
            tabIndex={0}
            className={tab === "active" ? "panel-enter flex flex-col gap-md" : "hidden"}
          >
            <SearchInput query={query} onChange={setQuery} />

            {filteredActive.length > 0 ? (
              <div className="grid grid-cols-1 gap-sm md:grid-cols-2 lg:grid-cols-3">
                {filteredActive.map((o) => (
                  <OutingCard key={o.outing.id} data={o} />
                ))}
              </div>
            ) : hasQuery ? (
              <p className="font-label text-label-sm text-on-surface-muted text-center py-lg">
                No matching outings.
              </p>
            ) : (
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

            {archived.length > 0 && (
              <div className="py-lg text-center">
                <p className="font-label text-label-sm text-on-surface-muted tabular-nums">
                  {archived.length} archived outing{archived.length === 1 ? "" : "s"} ·{" "}
                  <button
                    type="button"
                    onClick={() => selectTab("archived")}
                    className="text-accent hover:opacity-80"
                  >
                    <span className="font-label text-label-md font-semibold">View archived</span>
                  </button>
                </p>
              </div>
            )}
          </div>

          {/* Archived panel */}
          <div
            role="tabpanel"
            id="panel-archived"
            aria-labelledby="tab-archived"
            tabIndex={0}
            className={tab === "archived" ? "panel-enter flex flex-col gap-md" : "hidden"}
          >
            <SearchInput query={query} onChange={setQuery} />

            {filteredArchived.length > 0 ? (
              <div className="grid grid-cols-1 gap-sm md:grid-cols-2 lg:grid-cols-3">
                {filteredArchived.map((o) => (
                  <OutingCard key={o.outing.id} data={o} />
                ))}
              </div>
            ) : hasQuery ? (
              <p className="font-label text-label-sm text-on-surface-muted text-center py-lg">
                No matching outings.
              </p>
            ) : (
              <div className="bg-surface border border-outline rounded-xl p-lg text-center cool-card-shadow">
                <p className="font-body text-body-md text-on-surface-muted">No archived outings.</p>
              </div>
            )}
          </div>
        </main>

        {/* Joined Activities: outings where another organizer added this user */}
        <section
          id="joined-activities-section"
          className="px-lg pb-xl pt-sm border-t border-table-divider flex flex-col gap-xs"
          aria-labelledby="joined-heading"
        >
          <div className="flex items-center gap-xs">
            <h2 id="joined-heading" className="font-title text-title-md text-on-surface">
              Joined Activities
            </h2>
            <span className="inline-flex items-center justify-center h-5 px-2 rounded-full bg-surface-subtle text-on-surface-muted font-label text-label-sm font-semibold tabular-nums">
              {joinedOutings.length}
            </span>
          </div>
          <p className="font-label text-label-sm text-on-surface-muted">
            Outings where you were added as a member by another organizer.
          </p>

          {joinedOutings.length > 0 ? (
            <div className="max-h-[320px] overflow-y-auto flex flex-col gap-sm pr-0.5">
              {joinedOutings.map((j) => (
                <JoinedActivityCard key={j.outing.id} data={j} />
              ))}
            </div>
          ) : (
            <div className="bg-surface border border-dashed border-divider rounded-xl p-lg text-center flex flex-col items-center gap-xs">
              <span className="w-10 h-10 rounded-full bg-surface-subtle text-on-surface-muted flex items-center justify-center mb-xs">
                <Users className="w-5 h-5" aria-hidden="true" />
              </span>
              <p className="font-title text-title-sm text-on-surface">No joined activities yet</p>
              <p className="font-label text-label-sm text-on-surface-muted max-w-[320px]">
                {userUsername ? (
                  <>
                    When an organizer adds{" "}
                    <span className="font-mono text-on-surface">@{userUsername}</span> to an
                    outing, it will appear here automatically.
                  </>
                ) : (
                  "Set a @username in Account settings so organizers can find and add you."
                )}
              </p>
            </div>
          )}
        </section>
      </div>

      <OutingFormModal open={newOpen} onOpenChange={setNewOpen} />
    </div>
  );
}
