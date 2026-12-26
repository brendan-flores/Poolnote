"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronRight, Copy, Link2, MoreHorizontal } from "lucide-react";
import { toast } from "@/lib/toast";
import { DropdownMenu, DropdownMenuItem, DropdownMenuSeparator } from "@/components/ui/Dropdown";
import { formatMinor, getCurrencyPreset } from "@/lib/currency";
import { formatShortDate } from "@/lib/dates";
import { getOutingSettlementState } from "@/lib/outing-status";
import type { CurrencyCode } from "@/types/database";
import { ConfirmDialog } from "@/components/ui/FormModal";
import { OutingFormModal } from "./OutingFormModal";
import { setOutingArchived, setOutingSettled, deleteOuting } from "@/app/dashboard/actions";
import { getNavTransitionTypes } from "@/lib/navigation-transitions";
import type { DashboardOuting } from "@/app/dashboard/page";

function shareUrl(token: string) {
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  return `${origin}/s/${token}`;
}

function truncatedToken(token: string) {
  return token.length > 8 ? `/s/${token.slice(0, 4)}…${token.slice(-4)}` : `/s/${token}`;
}

export function OutingCard({ data }: { data: DashboardOuting }) {
  const { outing } = data;
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [settleOpen, setSettleOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [copied, setCopied] = useState(false);

  const settlement = getOutingSettlementState(outing.settled_at, data.is_auto_settled);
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
    if (!res.ok) toast.error(res.error);
    else {
      toast.success(outing.is_archived ? "Outing unarchived." : "Outing archived.");
    }
  }

  async function undoSettlement() {
    setPending(true);
    const res = await setOutingSettled(outing.id, false);
    setPending(false);
    if (!res.ok) toast.error(res.error);
    else toast.success("Settlement undone");
  }

  async function confirmMarkSettled() {
    setPending(true);
    const res = await setOutingSettled(outing.id, true);
    setPending(false);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    setSettleOpen(false);
    toast.success("Outing marked as settled", {
      action: {
        label: "Undo",
        onClick: async () => {
          const undo = await setOutingSettled(outing.id, false);
          if (!undo.ok) toast.error(undo.error);
          else toast.success("Settlement undone");
        },
      },
    });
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
  }

  return (
    <article className="group relative bg-surface border border-outline rounded-xl p-md flex flex-col gap-md cool-card-shadow transition-all hover:border-accent/50">
      <Link
        href={`/outings/${outing.id}`}
        transitionTypes={getNavTransitionTypes("forward")}
        aria-label={`Open ${outing.title}`}
        className="absolute inset-0 z-0 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        <span className="sr-only">Open {outing.title}</span>
      </Link>
      <header className="flex items-start justify-between gap-sm">
        <div className="min-w-0">
          <div className="flex items-center gap-xs">
            <h2 className="font-title text-title-md font-semibold text-on-surface whitespace-normal break-words [overflow-wrap:anywhere] group-hover:text-accent transition-colors">
              {outing.title}
            </h2>
            {settlement.isSettled && (
              <span className="inline-flex items-center px-sm py-0.5 rounded-full bg-positive-container text-positive shrink-0">
                <span className="font-label text-label-sm font-semibold">Settled</span>
              </span>
            )}
            <ChevronRight className="w-4 h-4 text-on-surface-muted/70 group-hover:text-accent group-hover:translate-x-0.5 transition-all shrink-0" aria-hidden="true" />
          </div>
          <p className="font-label text-label-sm text-on-surface-muted tabular-nums mt-0.5">
            {outing.currency_code} ({preset.symbol}) · {data.member_count} member{data.member_count === 1 ? "" : "s"} · Updated {updated}
          </p>
        </div>
        <div className="relative z-10 shrink-0">
          <DropdownMenu
            align="end"
            menuLabel={`Options for ${outing.title}`}
            menuClassName="w-48"
            trigger={(state) => (
              <button
                type="button"
                aria-label={`Options for ${outing.title}`}
                aria-expanded={state.open}
                aria-haspopup="menu"
                className="inline-flex items-center justify-center w-7 h-7 -mr-xs -mt-xs rounded-md text-on-surface-muted hover:bg-surface-subtle hover:text-on-surface"
              >
                <MoreHorizontal className="w-4 h-4" />
              </button>
            )}
          >
            <DropdownMenuItem label="Edit Outing" onSelect={() => setEditOpen(true)} />
            {settlement.action === "mark_settled" && (
              <DropdownMenuItem label="Mark as Settled" onSelect={() => setSettleOpen(true)} />
            )}
            {settlement.action === "undo_settlement" && (
              <DropdownMenuItem
                label="Undo Settlement"
                disabled={pending}
                onSelect={undoSettlement}
              />
            )}
            <DropdownMenuItem
              label={outing.is_archived ? "Unarchive" : "Archive"}
              disabled={pending}
              onSelect={toggleArchive}
            />
            <DropdownMenuSeparator />
            <DropdownMenuItem
              label="Delete Outing"
              variant="destructive"
              onSelect={() => setDeleteOpen(true)}
            />
          </DropdownMenu>
        </div>
      </header>

      <div className="grid grid-cols-2 gap-md pt-sm border-t border-table-divider">
        <div>
          <p className="font-label text-label-sm text-on-surface-muted">Pot remaining</p>
          <p className="font-body text-title-md font-bold text-on-surface tabular-nums mt-0.5">
            {formatMinor(data.pot_remaining_cents, outing.currency_code)}
          </p>
        </div>
        <div className="pl-md border-l border-table-divider">
          <p className="font-label text-label-sm text-on-surface-muted">Total cost</p>
          <p className="font-body text-title-md font-semibold text-on-surface-muted tabular-nums mt-0.5">
            {formatMinor(data.total_trip_cost_cents, outing.currency_code)}
          </p>
        </div>
      </div>

      <footer className="pt-sm border-t border-dashed border-divider/60 flex items-center justify-between gap-sm">
        <div className="flex items-center gap-xs min-w-0">
          <Link2 className="w-3.5 h-3.5 text-on-surface-muted shrink-0" />
          <span className="font-mono text-mono-sm text-on-surface-muted truncate">
            {truncatedToken(outing.share_token)}
          </span>
          <button
            type="button"
            onClick={copyLink}
            className="relative z-10 inline-flex items-center gap-xs h-7 px-sm rounded-md bg-surface-subtle/70 text-on-surface-muted hover:bg-surface-subtle hover:text-on-surface transition-colors shrink-0"
          >
            <Copy className="w-3 h-3" />
            <span className="font-label text-label-md font-medium">{copied ? "Copied" : "Copy"}</span>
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
          currency_code: outing.currency_code,
        }}
      />

      <ConfirmDialog
        open={settleOpen}
        onOpenChange={setSettleOpen}
        title="Mark as settled?"
        confirmLabel="Mark as Settled"
        pending={pending}
        onConfirm={confirmMarkSettled}
        body={
          <>
            This flags <span className="font-semibold text-on-surface">{outing.title}</span> as settled on
            your dashboard. Pot remaining is currently{" "}
            <span className="font-semibold text-on-surface tabular-nums">
              {formatMinor(data.pot_remaining_cents, outing.currency_code)}
            </span>{" "}
            — member balances are not changed, no ledger entries are affected, and you can undo this anytime.
          </>
        }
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
