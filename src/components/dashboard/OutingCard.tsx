"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Copy, Link2, MoreHorizontal } from "lucide-react";
import { toast } from "sonner";
import { formatMinor, getCurrencyPreset } from "@/lib/currency";
import { formatShortDate } from "@/lib/dates";
import { ConfirmDialog } from "@/components/ui/FormModal";
import { OutingFormModal } from "./OutingFormModal";
import { setOutingArchived, deleteOuting } from "@/app/dashboard/actions";
import type { DashboardOuting } from "@/app/dashboard/page";
import type { CurrencyCode } from "@/types/database";

function shareUrl(token: string) {
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  return `${origin}/s/${token}`;
}

function truncatedToken(token: string) {
  return token.length > 8 ? `s/${token.slice(0, 4)}…${token.slice(-4)}` : `s/${token}`;
}

export function OutingCard({ data }: { data: DashboardOuting }) {
  const { outing } = data;
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [copied, setCopied] = useState(false);

  const preset = getCurrencyPreset(outing.currency_code as CurrencyCode);
  const updated = formatShortDate(outing.updated_at.slice(0, 10));

  async function copyLink() {
    const url = shareUrl(outing.share_token);
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = url;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
    }
    setCopied(true);
    toast.success("Share link copied");
    setTimeout(() => setCopied(false), 1500);
  }

  async function toggleArchive() {
    setPending(true);
    const res = await setOutingArchived(outing.id, !outing.is_archived);
    setPending(false);
    setMenuOpen(false);
    if (!res.ok) toast.error(res.error);
    else {
      toast.success(outing.is_archived ? "Outing unarchived." : "Outing archived.");
      router.refresh();
    }
  }

  async function handleDelete() {
    setPending(true);
    const res = await deleteOuting(outing.id);
    setPending(false);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success("Outing deleted.");
    setDeleteOpen(false);
    router.refresh();
  }

  return (
    <article
      onClick={() => router.push(`/outings/${outing.id}`)}
      className="bg-surface border border-outline rounded-xl p-lg flex flex-col gap-md cool-card-shadow cursor-pointer transition-colors hover:border-input-border"
    >
      <header className="flex items-center justify-between gap-sm">
        <div className="min-w-0">
          <div className="flex items-center gap-sm flex-wrap">
            <h2 className="font-title text-title-md text-on-surface truncate">
              <Link href={`/outings/${outing.id}`} className="hover:underline underline-offset-2">
                {outing.title}
              </Link>
            </h2>
            {data.is_settled && (
              <span className="inline-flex items-center px-sm py-0.5 rounded-full bg-positive-container text-positive">
                <span className="font-label text-label-md font-medium">Settled</span>
              </span>
            )}
          </div>
          <p className="font-label text-label-sm text-on-surface-muted tabular-nums mt-0.5">
            {outing.currency_code} ({preset.symbol}) · {data.member_count} members · Updated {updated}
          </p>
        </div>
        <div className="relative shrink-0" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            aria-label={`Options for ${outing.title}`}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((o) => !o)}
            className="inline-flex items-center justify-center w-7 h-7 -mr-xs -mt-xs rounded-md text-on-surface-muted hover:bg-surface-subtle hover:text-on-surface"
          >
            <MoreHorizontal className="w-4 h-4" />
          </button>
          {menuOpen && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setMenuOpen(false)} aria-hidden="true" />
              <div role="menu" className="absolute right-0 mt-xs w-48 bg-surface border border-outline rounded-lg py-xs z-50 cool-card-shadow">
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => { setMenuOpen(false); setEditOpen(true); }}
                  className="w-full text-left px-md py-sm text-body-sm text-on-surface hover:bg-surface-subtle"
                >
                  Edit Outing
                </button>
                <button
                  type="button"
                  role="menuitem"
                  disabled={pending}
                  onClick={toggleArchive}
                  className="w-full text-left px-md py-sm text-body-sm text-on-surface hover:bg-surface-subtle"
                >
                  {outing.is_archived ? "Unarchive" : "Archive"}
                </button>
                <div className="my-xs border-t border-dashed border-divider" />
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => { setMenuOpen(false); setDeleteOpen(true); }}
                  className="w-full text-left px-md py-sm text-body-sm text-destructive hover:bg-surface-subtle"
                >
                  Delete Outing
                </button>
              </div>
            </>
          )}
        </div>
      </header>

      <div className="bg-table-row-alt border border-table-divider rounded-lg px-md py-sm grid grid-cols-2 divide-x divide-table-divider">
        <div className="pr-md">
          <p className="font-label text-label-sm text-on-surface-muted">Pot Remaining</p>
          <p className="font-body text-headline-md text-on-surface tabular-nums">
            {formatMinor(data.pot_remaining_cents, outing.currency_code)}
          </p>
        </div>
        <div className="pl-md">
          <p className="font-label text-label-sm text-on-surface-muted">Total Trip Cost</p>
          <p className="font-body text-title-md text-on-surface tabular-nums">
            {formatMinor(data.total_trip_cost_cents, outing.currency_code)}
          </p>
        </div>
      </div>

      <footer className="pt-sm border-t border-table-divider flex items-center justify-between gap-sm">
        <div className="flex items-center gap-xs min-w-0">
          <Link2 className="w-3.5 h-3.5 text-on-surface-muted shrink-0" />
          <span className="font-mono text-mono-sm text-on-surface-muted truncate">
            {truncatedToken(outing.share_token)}
          </span>
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); copyLink(); }}
            className="inline-flex items-center gap-xs h-7 px-sm rounded-md bg-surface border border-outline text-on-surface hover:bg-surface-subtle transition-colors shrink-0"
          >
            <Copy className="w-3 h-3 text-on-surface-muted" />
            <span className="font-label text-label-md">{copied ? "Copied" : "Copy"}</span>
          </button>
        </div>
      </footer>

      <OutingFormModal
        open={editOpen}
        onOpenChange={setEditOpen}
        initial={{
          id: outing.id,
          title: outing.title,
          description: outing.description ?? "",
          currency_code: outing.currency_code as CurrencyCode,
        }}
      />

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title="Delete outing?"
        confirmLabel="Delete Outing"
        pending={pending}
        onConfirm={handleDelete}
        body={
          <>
            <span className="font-semibold text-on-surface">{outing.title}</span> and all of its members,
            contributions, and expenses will be permanently removed. This cannot be undone.
          </>
        }
      />
    </article>
  );
}
