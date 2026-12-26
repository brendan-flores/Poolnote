"use client";

import { useState } from "react";
import { ChevronDown, LogOut, Settings } from "lucide-react";
import { DropdownMenu, DropdownMenuItem } from "@/components/ui/Dropdown";
import { AccountSettingsModal } from "@/components/dashboard/AccountSettingsModal";
import { signOut } from "@/app/dashboard/actions";

export function AccountMenu({
  name,
  email,
  initials,
  username,
  fullName,
}: {
  name: string;
  email: string;
  initials: string;
  username: string | null;
  fullName: string | null;
}) {
  const [pending, setPending] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  return (
    <>
      <DropdownMenu
        align="end"
        menuLabel={`Account menu for ${name}`}
        menuClassName="w-56"
        header={
          <div className="px-md py-sm border-b border-table-divider">
            <p className="font-title text-title-sm text-on-surface break-words">{name}</p>
            {username ? (
              <p className="font-mono text-mono-sm text-accent break-all">@{username}</p>
            ) : (
              <p className="font-label text-label-sm text-on-surface-muted">Add a @username</p>
            )}
            <p className="font-label text-label-sm text-on-surface-muted break-all">{email}</p>
          </div>
        }
        trigger={(state) => (
          <button
            type="button"
            aria-label={`Account menu for ${name}`}
            aria-expanded={state.open}
            aria-haspopup="menu"
            className="inline-flex items-center gap-xs rounded-full p-xs -mr-xs hover:bg-white/10 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
          >
            <span className="w-8 h-8 rounded-full bg-avatar-carla-bg text-avatar-carla-text flex items-center justify-center">
              <span className="font-label text-label-md font-semibold">{initials}</span>
            </span>
            <ChevronDown
              className={`w-3.5 h-3.5 text-masthead-muted transition-transform duration-150 ${state.open ? "rotate-180" : ""}`}
            />
          </button>
        )}
      >
        <DropdownMenuItem
          icon={Settings}
          label="Account settings"
          onSelect={() => setSettingsOpen(true)}
        />
        <DropdownMenuItem
          icon={LogOut}
          variant="destructive"
          disabled={pending}
          label={pending ? "Signing out…" : "Sign Out"}
          onSelect={async () => {
            setPending(true);
            await signOut();
          }}
        />
      </DropdownMenu>
      <AccountSettingsModal
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        email={email}
        initialFullName={fullName ?? name}
        initialUsername={username}
      />
    </>
  );
}
