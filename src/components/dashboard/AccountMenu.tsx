"use client";

import { useState } from "react";
import { ChevronDown, LogOut } from "lucide-react";
import { signOut } from "@/app/dashboard/actions";

export function AccountMenu({
  name,
  email,
  initials,
}: {
  name: string;
  email: string;
  initials: string;
}) {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);

  return (
    <div className="relative shrink-0">
      <button
        type="button"
        aria-label={`Account menu for ${name}`}
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => setOpen((o) => !o)}
        className="inline-flex items-center gap-xs rounded-full p-xs -mr-xs hover:bg-white/10 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
      >
        <span className="w-8 h-8 rounded-full bg-avatar-carla-bg text-avatar-carla-text flex items-center justify-center">
          <span className="font-label text-label-md font-semibold">{initials}</span>
        </span>
        <ChevronDown className="w-3.5 h-3.5 text-masthead-muted" />
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} aria-hidden="true" />
          <div
            role="menu"
            className="absolute right-0 mt-xs w-56 bg-surface border border-outline rounded-lg py-xs z-50 cool-card-shadow"
          >
            <div className="px-md py-sm border-b border-table-divider">
              <p className="font-title text-title-sm text-on-surface truncate">{name}</p>
              <p className="font-label text-label-sm text-on-surface-muted truncate">{email}</p>
            </div>
            <button
              type="button"
              role="menuitem"
              disabled={pending}
              onClick={async () => {
                setPending(true);
                await signOut();
              }}
              className="w-full text-left px-md py-sm text-destructive hover:bg-surface-subtle transition-colors flex items-center gap-sm"
            >
              <LogOut className="w-4 h-4" />
              <span className="font-body text-body-sm">{pending ? "Signing out…" : "Sign Out"}</span>
            </button>
          </div>
        </>
      )}
    </div>
  );
}
