"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/ui/FormModal";
import { OutingFormModal } from "@/components/dashboard/OutingFormModal";
import { regenerateShareToken } from "@/app/outings/[id]/actions";
import { setOutingArchivedAction, deleteOutingAction } from "@/app/outings/[id]/settings-actions";
import type { CurrencyCode } from "@/types/database";

export type SettingsTarget = "edit" | "regenerate" | "archive" | "delete" | null;

export function OutingSettingsModal({
  target,
  onClose,
  outing,
}: {
  target: SettingsTarget;
  onClose: () => void;
  outing: {
    id: string;
    title: string;
    description: string | null;
    currency_code: CurrencyCode;
    is_archived: boolean;
  };
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function handleRegenerate() {
    setPending(true);
    const res = await regenerateShareToken(outing.id);
    setPending(false);
    if (!res.ok) { toast.error(res.error); return; }
    toast.success("Share link regenerated. The old link no longer works.");
    onClose();
    router.refresh();
  }

  async function handleArchive() {
    setPending(true);
    const res = await setOutingArchivedAction(outing.id, !outing.is_archived);
    setPending(false);
    if (!res.ok) { toast.error(res.error); return; }
    toast.success(outing.is_archived ? "Outing unarchived." : "Outing archived.");
    onClose();
    router.refresh();
  }

  async function handleDelete() {
    setPending(true);
    const res = await deleteOutingAction(outing.id);
    setPending(false);
    if (!res.ok) { toast.error(res.error); return; }
    toast.success("Outing deleted.");
    onClose();
    router.push("/dashboard");
    router.refresh();
  }

  return (
    <>
      {target === "edit" && (
        <OutingFormModal
          open={true}
          onOpenChange={(o) => { if (!o) onClose(); }}
          initial={{
            id: outing.id,
            title: outing.title,
            description: outing.description ?? "",
            currency_code: outing.currency_code,
          }}
        />
      )}

      <ConfirmDialog
        open={target === "regenerate"}
        onOpenChange={(o) => !o && onClose()}
        title="Regenerate share link?"
        confirmLabel="Regenerate Link"
        pending={pending}
        onConfirm={handleRegenerate}
        body="The current view-only link will immediately stop working for anyone who has it. A new link will be generated."
      />

      <ConfirmDialog
        open={target === "archive"}
        onOpenChange={(o) => !o && onClose()}
        title={outing.is_archived ? "Unarchive outing?" : "Archive outing?"}
        confirmLabel={outing.is_archived ? "Unarchive" : "Archive"}
        pending={pending}
        onConfirm={handleArchive}
        body={
          outing.is_archived
            ? "This outing will return to your Active list on the dashboard."
            : "This outing will move to your Archived list. The share link keeps working."
        }
      />

      <ConfirmDialog
        open={target === "delete"}
        onOpenChange={(o) => !o && onClose()}
        title="Delete outing?"
        confirmLabel="Delete Outing"
        pending={pending}
        onConfirm={handleDelete}
        body={
          <>
            <span className="font-semibold text-on-surface">{outing.title}</span> and all of its members,
            contributions, and expenses will be permanently removed. The share link will stop working.
          </>
        }
      />
    </>
  );
}
