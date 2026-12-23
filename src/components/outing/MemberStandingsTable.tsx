"use client";

import { useState } from "react";
import { toast } from "sonner";
import { formatMinor } from "@/lib/currency";
import type { CurrencyCode, MemberStanding } from "@/types/database";
import { MemberAvatar } from "./MemberAvatar";
import { ConfirmDialog, FormModal } from "@/components/ui/FormModal";
import { cn } from "@/lib/utils";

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
  const [pending, setPending] = useState(false);
  const [editTarget, setEditTarget] = useState<MemberStanding | null>(null);
  const [editName, setEditName] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<MemberStanding | null>(null);
  const [deletePending, setDeletePending] = useState(false);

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

  function openEdit(s: MemberStanding) {
    setEditTarget(s);
    setEditName(s.member.name);
  }

  async function handleRename(e: React.FormEvent) {
    e.preventDefault();
    const name = editName.trim();
    if (!name || !editTarget || !onRenameMember) return;
    setPending(true);
    const res = await onRenameMember(editTarget.member.id, name);
    setPending(false);
    if (!res.ok) toast.error(res.error);
    else setEditTarget(null);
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

  return (
    <section className="flex flex-col gap-sm" aria-labelledby="members-heading">
      <div className="flex items-center justify-between gap-sm">
        <h2 id="members-heading" className="font-title text-title-sm text-on-surface">
          Members &amp; Standings
        </h2>
        {!readOnly && (
          <span className="font-label text-label-sm text-on-surface-muted">Tap row to edit</span>
        )}
      </div>

      {!readOnly && (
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
                <th scope="col" className="pl-md pr-xs text-left font-label text-label-md font-semibold text-on-surface-muted whitespace-nowrap w-[28%]">
                  MEMBER
                </th>
                <th scope="col" className="px-xs text-right font-label text-label-md font-semibold text-on-surface-muted whitespace-nowrap w-[17%]">
                  IN
                </th>
                <th scope="col" className="px-xs text-right font-label text-label-md font-semibold text-on-surface-muted whitespace-nowrap w-[17%]">
                  OUT
                </th>
                <th scope="col" className="px-xs text-right font-label text-label-md font-semibold text-on-surface-muted whitespace-nowrap w-[18%]">
                  SHARE
                </th>
                <th scope="col" className="pl-xs pr-md text-right font-label text-label-md font-semibold text-on-surface-muted whitespace-nowrap w-[20%]">
                  NET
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
                      (!readOnly || Boolean(onMemberClick)) && "hover:bg-surface-subtle/40 cursor-pointer"
                    )}
                    onClick={() => {
                      if (readOnly && onMemberClick) onMemberClick(s.member.id);
                      else if (!readOnly) openEdit(s);
                    }}
                  >
                    <td className="pl-md pr-xs whitespace-nowrap">
                      {readOnly && !onMemberClick ? (
                        <div className="flex items-center gap-xs min-w-0">
                          <MemberAvatar name={s.member.name} index={i} />
                          <span className="font-label text-label-md font-medium text-on-surface truncate">
                            {s.member.name}
                          </span>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (readOnly && onMemberClick) onMemberClick(s.member.id);
                            else if (!readOnly) openEdit(s);
                          }}
                          className="flex items-center gap-xs w-full min-w-0 text-left rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                        >
                          <MemberAvatar name={s.member.name} index={i} />
                          <span className="font-label text-label-md font-medium text-on-surface truncate">
                            {s.member.name}
                          </span>
                        </button>
                      )}
                    </td>
                    <td className="px-xs text-right font-label text-label-md text-on-surface tabular-nums whitespace-nowrap">
                      {formatMinor(s.contributed_cents, currencyCode, { compactWhole: true })}
                    </td>
                    <td className="px-xs text-right font-label text-label-md text-on-surface tabular-nums whitespace-nowrap">
                      {formatMinor(s.out_of_pocket_paid_cents, currencyCode, { compactWhole: true })}
                    </td>
                    <td className="px-xs text-right font-label text-label-md text-on-surface-muted tabular-nums whitespace-nowrap">
                      {formatMinor(s.total_share_cents, currencyCode, { compactWhole: true })}
                    </td>
                    <td className={cn("pl-xs pr-md text-right font-label text-label-md tabular-nums whitespace-nowrap", net !== 0 && "font-semibold", netClass)}>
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
            Net = (In + Out) − Share{readOnly ? "" : " · Tap row to edit"}
          </p>
        </div>
      </div>

      <FormModal
        open={editTarget !== null}
        onOpenChange={(o) => !o && setEditTarget(null)}
        title="Edit member"
        footer={
          <div className="flex gap-sm">
            <button
              type="button"
              onClick={() => setEditTarget(null)}
              className="flex-1 h-11 rounded-md border border-outline bg-surface font-body text-body-sm font-semibold text-on-surface hover:bg-surface-subtle transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="edit-member-form"
              disabled={pending || !editName.trim()}
              className="flex-1 h-11 rounded-md bg-primary text-on-primary font-body text-body-sm font-semibold hover:opacity-90 transition-opacity disabled:opacity-60"
            >
              {pending ? "Saving…" : "Save"}
            </button>
          </div>
        }
      >
        <form id="edit-member-form" onSubmit={handleRename} className="flex flex-col gap-md">
          <div className="flex flex-col gap-xs">
            <label htmlFor="edit-member-name" className="font-label text-label-md text-on-surface-muted">
              Name
            </label>
            <input
              id="edit-member-name"
              type="text"
              autoFocus
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              maxLength={50}
              className="w-full h-11 px-md rounded-md bg-surface border border-input-border font-body text-body-md text-on-surface focus:border-accent focus:ring-1 focus:ring-accent focus:outline-none"
            />
          </div>
          {onDeleteMember && (
            <button
              type="button"
              onClick={() => {
                const target = editTarget;
                setEditTarget(null);
                if (target) setDeleteTarget(target);
              }}
              className="self-start font-label text-label-md font-semibold text-destructive hover:opacity-80 transition-opacity"
            >
              Remove member
            </button>
          )}
        </form>
      </FormModal>

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        title={`Remove ${deleteTarget?.member.name ?? "member"}?`}
        confirmLabel="Remove"
        pending={deletePending}
        onConfirm={handleDelete}
        body="Only members with no linked contributions, expenses, or splits can be removed. If this member has transactions, edit or delete those records first."
      />
    </section>
  );
}
