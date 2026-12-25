"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { toast } from "@/lib/toast";
import { formatMinor } from "@/lib/currency";
import type { CurrencyCode, MemberStanding } from "@/types/database";
import { MemberAvatar } from "./MemberAvatar";
import { cn } from "@/lib/utils";

// Lazy-loaded so read-only views (e.g. /s/[token]) never ship the dialog chunk.
const FormModal = dynamic(() =>
  import("@/components/ui/FormModal").then((m) => m.FormModal)
);
const ConfirmDialog = dynamic(() =>
  import("@/components/ui/FormModal").then((m) => m.ConfirmDialog)
);

type MemberActionResult = { ok: true } | { ok: false; error: string };

export function MemberStandingsTable({
  standings,
  currencyCode,
  readOnly = false,
  onMemberClick,
  onAddMember,
  onRenameMember,
  onDeleteMember,
}: {
  standings: MemberStanding[];
  currencyCode: CurrencyCode;
  outingId: string;
  readOnly?: boolean;
  onMemberClick?: (memberId: string) => void;
  onAddMember?: (name: string) => Promise<MemberActionResult>;
  onRenameMember?: (memberId: string, name: string) => Promise<MemberActionResult>;
  onDeleteMember?: (memberId: string) => Promise<MemberActionResult>;
}) {
  const [newName, setNewName] = useState("");
  const [addOpen, setAddOpen] = useState(true);
  const [pending, setPending] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<MemberStanding | null>(null);
  const [deletePending, setDeletePending] = useState(false);

  const editingStanding = editingId
    ? standings.find((s) => s.member.id === editingId) ?? null
    : null;

  const rowActionable = !readOnly || Boolean(onMemberClick);

  function activateRow(s: MemberStanding) {
    if (readOnly) {
      if (onMemberClick) onMemberClick(s.member.id);
    } else {
      openEditor(s);
    }
  }

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    const name = newName.trim();
    if (!name || !onAddMember) return;
    setPending(true);
    const res = await onAddMember(name);
    setPending(false);
    if (!res.ok) toast.error(res.error);
    else setNewName("");
  }

  async function handleRename(memberId: string) {
    const name = editName.trim();
    if (!name || !onRenameMember) return;
    setPending(true);
    const res = await onRenameMember(memberId, name);
    setPending(false);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    setEditingId(null);
    setEditName("");
  }

  async function handleDelete() {
    if (!deleteTarget || !onDeleteMember) return;
    setDeletePending(true);
    const res = await onDeleteMember(deleteTarget.member.id);
    setDeletePending(false);
    if (!res.ok) {
      toast.error(res.error);
      setDeleteTarget(null);
      return;
    }
    toast.success(`${deleteTarget.member.name} removed.`);
    setDeleteTarget(null);
  }

  function openEditor(s: MemberStanding) {
    setEditingId(s.member.id);
    setEditName(s.member.name);
  }

  function closeEditor() {
    setEditingId(null);
    setEditName("");
  }

  return (
    <section className="flex flex-col gap-sm" aria-labelledby="members-heading">
      <div className="flex items-center justify-between gap-sm">
        <h2 id="members-heading" className="font-title text-title-sm text-on-surface">
          Members &amp; Standings
        </h2>
        {!readOnly && (
          <button
            type="button"
            onClick={() => setAddOpen((o) => !o)}
            aria-expanded={addOpen}
            className="inline-flex items-center gap-xs text-label-md text-accent hover:opacity-80 transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-sm px-xs py-xs"
          >
            <span className="font-label text-label-md font-semibold">+ Add</span>
          </button>
        )}
      </div>

      {!readOnly && addOpen && (
        <form onSubmit={handleAdd} className="flex items-center gap-sm">
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                handleAdd(e);
              }
            }}
            placeholder="Add friend&apos;s name…"
            maxLength={50}
            className="flex-1 h-10 px-md rounded-md bg-surface border border-input-border font-body text-body-md text-on-surface placeholder:text-placeholder focus:border-accent focus:ring-1 focus:ring-accent focus:outline-none"
          />
          <button
            type="submit"
            disabled={pending || !newName.trim()}
            className="inline-flex items-center justify-center h-10 px-lg rounded-md bg-primary text-surface font-label text-body-sm font-semibold transition-opacity hover:opacity-95 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent shrink-0"
          >
            Add
          </button>
        </form>
      )}

      <div className="bg-surface border border-outline rounded-xl overflow-hidden cool-card-shadow">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse table-fixed min-w-[320px]">
            <thead>
              <tr className="bg-table-header border-b border-table-divider h-9">
                <th scope="col" className="pl-3 pr-1.5 text-left font-label text-[10px] sm:text-[11px] tracking-tight font-semibold uppercase text-on-surface-muted whitespace-nowrap w-[22%]">
                  MEMBER
                </th>
                <th scope="col" className="px-1.5 text-right font-label text-[10px] sm:text-[11px] tracking-tight font-semibold uppercase text-on-surface-muted whitespace-nowrap w-[16%]">
                  FUND IN
                </th>
                <th scope="col" className="px-1.5 text-right font-label text-[10px] sm:text-[11px] tracking-tight font-semibold uppercase text-on-surface-muted whitespace-nowrap w-[18%]">
                  SELF-PAID
                </th>
                <th scope="col" className="pl-1.5 pr-2.5 text-right font-label text-[10px] sm:text-[11px] tracking-tight font-semibold uppercase text-on-surface-muted whitespace-nowrap w-[22%]">
                  BILL
                </th>
                <th scope="col" className="pl-2 pr-3 text-right font-label text-[10px] sm:text-[11px] tracking-tight font-semibold uppercase text-on-surface-muted whitespace-nowrap w-[22%]">
                  NET BAL
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-table-divider">
              {standings.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-md py-md text-center font-label text-label-sm text-on-surface-muted">
                    No members yet — add a friend above.
                  </td>
                </tr>
              )}
              {standings.map((s, i) => {
                const net = s.net_balance_cents;
                const netClass =
                  net > 0 ? "text-positive" : net < 0 ? "text-warning" : "text-on-surface-muted";
                const netText = formatMinor(net, currencyCode, { signed: true, compactWhole: true });
                return (
                  <tr
                    key={s.member.id}
                    className={cn(
                      "h-11 transition-colors",
                      i % 2 === 0 ? "bg-surface" : "bg-table-row-alt",
                      rowActionable && "hover:bg-surface-subtle/40 cursor-pointer"
                    )}
                    onClick={() => activateRow(s)}
                  >
                    <td className="pl-3 pr-1.5 whitespace-nowrap">
                      {rowActionable ? (
                        <button
                          type="button"
                          aria-label={readOnly ? s.member.name : `Edit ${s.member.name}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            activateRow(s);
                          }}
                          className="flex items-center gap-xs w-full min-w-0 text-left rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                        >
                          <MemberAvatar name={s.member.name} index={i} />
                          <span className="font-label text-label-md font-medium text-on-surface truncate">
                            {s.member.name}
                          </span>
                        </button>
                      ) : (
                        <div className="flex items-center gap-xs min-w-0">
                          <MemberAvatar name={s.member.name} index={i} />
                          <span className="font-label text-label-md font-medium text-on-surface truncate">
                            {s.member.name}
                          </span>
                        </div>
                      )}
                    </td>
                    <td className="px-1.5 text-right font-label text-[11px] sm:text-[12px] text-on-surface tabular-nums whitespace-nowrap">
                      {formatMinor(s.contributed_cents, currencyCode, { compactWhole: true })}
                    </td>
                    <td className="px-1.5 text-right font-label text-[11px] sm:text-[12px] text-on-surface tabular-nums whitespace-nowrap">
                      {formatMinor(s.out_of_pocket_paid_cents, currencyCode, { compactWhole: true })}
                    </td>
                    <td className="pl-1.5 pr-2.5 text-right font-label text-[11px] sm:text-[12px] text-on-surface-muted tabular-nums whitespace-nowrap">
                      {formatMinor(s.total_share_cents, currencyCode, { compactWhole: true })}
                    </td>
                    <td className={cn("pl-2 pr-3 text-right font-label text-[11px] sm:text-[12px] tabular-nums whitespace-nowrap", net !== 0 && "font-semibold", netClass)}>
                      {netText}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="bg-table-row-alt border-t border-table-divider px-md py-sm">
          <p className="font-label text-label-sm text-on-surface-muted whitespace-nowrap truncate">
            Net Bal = (Fund In + Self-Paid) − Bill{readOnly ? "" : " · Tap row to edit"}
          </p>
        </div>
      </div>

      {editingStanding && !readOnly && (
        <FormModal
          open
          onOpenChange={(o) => {
            if (!o) closeEditor();
          }}
          title="Edit member"
          description="Update the member name or remove them from this outing."
          footer={
            <div className="flex items-center gap-sm">
              {onDeleteMember && (
                <button
                  type="button"
                  onClick={() => {
                    setDeleteTarget(editingStanding);
                    closeEditor();
                  }}
                  className="h-11 px-md rounded-md border border-outline bg-surface text-destructive font-body text-body-sm font-semibold hover:bg-surface-subtle transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent shrink-0"
                >
                  Remove
                </button>
              )}
              <button
                type="button"
                onClick={closeEditor}
                className="flex-1 h-11 rounded-md border border-outline bg-surface text-on-surface font-body text-body-sm font-semibold hover:bg-surface-subtle transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={pending || !onRenameMember || !editName.trim()}
                onClick={() => handleRename(editingStanding.member.id)}
                className="flex-1 h-11 rounded-md bg-primary text-surface font-body text-body-sm font-semibold hover:opacity-95 transition-opacity disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                {pending ? "Saving…" : "Save"}
              </button>
            </div>
          }
        >
          <div className="flex flex-col gap-xs">
            <label htmlFor={`member-name-${editingStanding.member.id}`} className="font-label text-label-md text-on-surface-muted">
              Name
            </label>
            <input
              id={`member-name-${editingStanding.member.id}`}
              autoFocus
              type="text"
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleRename(editingStanding.member.id);
                }
                if (e.key === "Escape") closeEditor();
              }}
              maxLength={50}
              className="w-full h-11 px-md rounded-md bg-surface border border-input-border font-body text-body-md text-on-surface focus:border-accent focus:ring-1 focus:ring-accent focus:outline-none"
            />
          </div>
        </FormModal>
      )}

      {deleteTarget !== null && (
        <ConfirmDialog
          open={deleteTarget !== null}
          onOpenChange={(o) => !o && setDeleteTarget(null)}
          title={`Remove ${deleteTarget?.member.name ?? "member"}?`}
          confirmLabel="Remove"
          pending={deletePending}
          onConfirm={handleDelete}
          body="Only members with no linked contributions, expenses, or splits can be removed. If this member has transactions, edit or delete those records first."
        />
      )}
    </section>
  );
}
