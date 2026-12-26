"use client";

import { useEffect, useRef, useState } from "react";
import { Search, UserPlus, Users } from "lucide-react";
import { toast } from "@/lib/toast";
import { searchPoolnoteUsers, type PoolnoteUserResult } from "@/app/dashboard/actions";
import { validateMemberName } from "@/lib/validation";
import type { MemberDraft } from "@/types/database";
import { cn } from "@/lib/utils";

export type MemberAddResult = { ok: true } | { ok: false; error: string };

/**
 * 2-tab member picker: search registered Poolnote users or add a name-only
 * guest. Used by OutingFormModal (draft list) and MemberStandingsTable
 * (persisted via server action).
 */
export function MemberAddPanel({
  addedUserIds,
  onAddMember,
}: {
  /** user_ids already in the outing/draft list — shown as "Added". */
  addedUserIds: string[];
  onAddMember: (draft: MemberDraft) => Promise<MemberAddResult>;
}) {
  const [tab, setTab] = useState<"users" | "guest">("users");
  const [query, setQuery] = useState("");
  // Results are tagged with the query that produced them; anything else is
  // treated as still searching (avoids setState-in-effect for loading state).
  const [results, setResults] = useState<{
    q: string;
    users: PoolnoteUserResult[];
  } | null>(null);
  const [guestName, setGuestName] = useState("");
  const [pendingId, setPendingId] = useState<string | null>(null);
  const requestSeq = useRef(0);

  const addedSet = new Set(addedUserIds);
  const trimmedQuery = query.trim();

  useEffect(() => {
    const q = trimmedQuery;
    if (q.length === 0) return;
    const seq = ++requestSeq.current;
    const timer = setTimeout(async () => {
      const res = await searchPoolnoteUsers(q);
      if (seq !== requestSeq.current) return; // stale response
      setResults({ q, users: res.ok ? res.users : [] });
    }, 225);
    return () => clearTimeout(timer);
  }, [trimmedQuery]);

  const searching = trimmedQuery.length > 0 && results?.q !== trimmedQuery;
  const visibleResults =
    results && results.q === trimmedQuery ? results.users : null;

  async function addUser(user: PoolnoteUserResult) {
    if (pendingId) return;
    setPendingId(user.id);
    const name =
      user.full_name?.trim() ||
      (user.username ? `@${user.username}` : "Member");
    const res = await onAddMember({
      name,
      user_id: user.id,
      username: user.username,
    });
    setPendingId(null);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success(`${name} added.`);
    setQuery("");
    setResults(null);
  }

  async function addGuest() {
    const name = guestName.trim();
    if (!name || pendingId) return;
    const err = validateMemberName(name);
    if (err) {
      toast.error(err);
      return;
    }
    setPendingId("guest");
    const res = await onAddMember({ name, user_id: null });
    setPendingId(null);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success(`${name} added.`);
    setGuestName("");
  }

  const tabButton = (key: "users" | "guest", label: string) => (
    <button
      key={key}
      id={`member-tab-${key}`}
      type="button"
      role="tab"
      aria-selected={tab === key}
      aria-controls={`member-panel-${key}`}
      onClick={() => setTab(key)}
      className={cn(
        "py-1.5 text-center rounded-md font-label text-label-md transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
        tab === key
          ? "bg-surface text-primary font-semibold cool-pill-shadow"
          : "text-on-surface-muted hover:text-on-surface font-medium"
      )}
    >
      {label}
    </button>
  );

  return (
    <div className="flex flex-col gap-sm">
      <div
        role="tablist"
        aria-label="Add member method"
        className="grid grid-cols-2 bg-surface-subtle rounded-lg p-1"
      >
        {tabButton("users", "Poolnote Users")}
        {tabButton("guest", "Guest (No Account)")}
      </div>

      {tab === "users" ? (
        <div
          id="member-panel-users"
          role="tabpanel"
          aria-labelledby="member-tab-users"
          className="flex flex-col gap-xs"
        >
          <div className="relative">
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 left-md flex items-center text-on-surface-muted"
            >
              <Search className="w-4 h-4" />
            </span>
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              autoComplete="off"
              placeholder="Search @username or name…"
              className="w-full h-10 pl-9 pr-md rounded-md bg-surface border border-input-border font-body text-body-sm text-on-surface placeholder:text-placeholder focus:border-accent focus:ring-1 focus:ring-accent focus:outline-none"
            />
          </div>

          {trimmedQuery.length > 0 && (
            <div className="bg-surface border border-outline rounded-lg divide-y divide-table-divider overflow-hidden max-h-44 overflow-y-auto">
              {searching ? (
                <p className="px-md py-sm font-label text-label-sm text-on-surface-muted">
                  Searching…
                </p>
              ) : !visibleResults || visibleResults.length === 0 ? (
                <p className="px-md py-sm font-label text-label-sm text-on-surface-muted">
                  No matching Poolnote users. You can add them under “Guest (No Account)” instead.
                </p>
              ) : (
                visibleResults.map((u) => {
                  const alreadyAdded = addedSet.has(u.id);
                  const busy = pendingId === u.id;
                  return (
                    <div
                      key={u.id}
                      className="px-sm py-2 flex items-center justify-between gap-sm hover:bg-surface-subtle/60"
                    >
                      <span className="flex items-center gap-xs min-w-0">
                        <span className="w-6 h-6 rounded-full bg-avatar-carla-bg text-avatar-carla-text inline-flex items-center justify-center font-label text-label-sm font-semibold shrink-0">
                          {(u.full_name?.trim() || u.username || "?")
                            .replace(/^@/, "")
                            .slice(0, 2)
                            .toUpperCase()}
                        </span>
                        <span className="min-w-0">
                          <span className="block font-body text-body-sm font-medium text-on-surface break-words">
                            {u.full_name?.trim() || (u.username ? `@${u.username}` : "Poolnote user")}
                          </span>
                          {u.username && (
                            <span className="block font-mono text-mono-sm text-accent break-all">
                              @{u.username}
                            </span>
                          )}
                        </span>
                      </span>
                      <button
                        type="button"
                        disabled={alreadyAdded || busy || Boolean(pendingId)}
                        onClick={() => addUser(u)}
                        className={cn(
                          "font-label text-label-sm font-semibold shrink-0 px-xs py-0.5 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
                          alreadyAdded
                            ? "text-on-surface-muted cursor-default"
                            : "text-accent hover:opacity-80 disabled:opacity-60"
                        )}
                      >
                        {busy ? "Adding…" : alreadyAdded ? "Added" : "+ Add"}
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {trimmedQuery.length === 0 && (
            <p className="font-label text-label-sm text-on-surface-muted flex items-center gap-xs">
              <Users className="w-3.5 h-3.5" aria-hidden="true" />
              Search for friends by @username or name.
            </p>
          )}
        </div>
      ) : (
        <div
          id="member-panel-guest"
          role="tabpanel"
          aria-labelledby="member-tab-guest"
          className="flex items-center gap-sm"
        >
          <label htmlFor="guest-member-name" className="flex-1 block">
            <span className="sr-only">Guest name</span>
            <input
              id="guest-member-name"
              type="text"
              value={guestName}
              onChange={(e) => setGuestName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  e.stopPropagation();
                  void addGuest();
                }
              }}
              placeholder="Enter guest name (no account)…"
              maxLength={50}
              className="w-full h-10 px-md rounded-md bg-surface border border-input-border font-body text-body-sm text-on-surface placeholder:text-placeholder focus:border-accent focus:ring-1 focus:ring-accent focus:outline-none"
            />
          </label>
          <button
            type="button"
            onClick={() => void addGuest()}
            disabled={pendingId === "guest" || !guestName.trim()}
            className="inline-flex items-center justify-center h-10 px-lg rounded-md bg-accent-container border border-accent/35 text-accent font-label text-label-md font-semibold hover:opacity-90 transition-opacity disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent shrink-0"
          >
            <span className="inline-flex items-center gap-xs">
              <UserPlus className="w-4 h-4" aria-hidden="true" />
              {pendingId === "guest" ? "Adding…" : "Add"}
            </span>
          </button>
        </div>
      )}
    </div>
  );
}
