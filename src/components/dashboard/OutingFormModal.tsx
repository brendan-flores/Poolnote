"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, Link2, X } from "lucide-react";
import { toast } from "sonner";
import { FormModal } from "@/components/ui/FormModal";
import { CURRENCY_PRESETS, CURRENCY_CODES } from "@/lib/currency";
import type { CurrencyCode } from "@/types/database";
import { createOuting, updateOuting } from "@/app/dashboard/actions";
import { validateMemberName } from "@/lib/validation";

export interface OutingFormInitial {
  id?: string;
  title: string;
  description: string;
  currency_code: CurrencyCode;
  member_names?: string[];
}

export function OutingFormModal({
  open,
  onOpenChange,
  initial,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initial?: OutingFormInitial;
}) {
  const router = useRouter();
  const isEdit = Boolean(initial?.id);
  const [title, setTitle] = useState(initial?.title ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [currency, setCurrency] = useState<CurrencyCode>(initial?.currency_code ?? "PHP");
  const [members, setMembers] = useState<string[]>(initial?.member_names ?? []);
  const [memberInput, setMemberInput] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Reset when reopened with new initial values
  const [prevOpen, setPrevOpen] = useState(open);
  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) {
      setTitle(initial?.title ?? "");
      setDescription(initial?.description ?? "");
      setCurrency(initial?.currency_code ?? "PHP");
      setMembers(initial?.member_names ?? []);
      setMemberInput("");
      setError(null);
    }
  }

  function addMember() {
    const name = memberInput.trim();
    if (!name) return;
    const err = validateMemberName(name);
    if (err) {
      toast.error(err);
      return;
    }
    if (members.some((m) => m.toLowerCase() === name.toLowerCase())) {
      toast.error("That name is already added.");
      return;
    }
    setMembers((ms) => [...ms, name]);
    setMemberInput("");
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setPending(true);
    const result = isEdit
      ? await updateOuting({ id: initial!.id!, title, description, currency_code: currency })
      : await createOuting({ title, description, currency_code: currency, member_names: members });
    setPending(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    toast.success(isEdit ? "Outing updated." : "Outing created.");
    onOpenChange(false);
    router.refresh();
    if (!isEdit && result.id) router.push(`/outings/${result.id}`);
  }

  return (
    <FormModal
      open={open}
      onOpenChange={onOpenChange}
      title={isEdit ? "Edit Outing" : "New Outing"}
      footer={
        <form onSubmit={handleSubmit} className="flex items-center gap-sm">
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="w-1/3 h-[44px] px-md rounded-md bg-surface border border-outline text-on-surface flex items-center justify-center transition-colors hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent shrink-0"
          >
            <span className="font-body text-body-sm font-semibold">Cancel</span>
          </button>
          <button
            type="submit"
            disabled={pending}
            className="flex-1 h-[44px] px-md rounded-md bg-primary text-surface flex items-center justify-center transition-opacity hover:opacity-95 active:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-60"
          >
            <span className="font-body text-body-sm font-semibold">
              {pending ? "Saving…" : isEdit ? "Save Changes" : "Create Outing"}
            </span>
          </button>
        </form>
      }
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-lg">
        <div className="flex flex-col gap-xs">
          <label htmlFor="outing-name" className="font-label text-label-md text-on-surface-muted">
            Outing name
          </label>
          <input
            id="outing-name"
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={80}
            required
            className="w-full h-11 px-md rounded-md bg-surface border border-input-border font-body text-body-md text-on-surface focus:border-accent focus:ring-1 focus:ring-accent focus:outline-none"
          />
        </div>

        <div className="flex flex-col gap-xs">
          <label htmlFor="outing-desc" className="font-label text-label-md text-on-surface-muted">
            Description (optional)
          </label>
          <textarea
            id="outing-desc"
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={300}
            placeholder="e.g., 3-day trip, cabin stay, food & transport"
            className="w-full px-md py-sm rounded-md bg-surface border border-input-border font-body text-body-sm text-on-surface placeholder:text-placeholder resize-none focus:border-accent focus:ring-1 focus:ring-accent focus:outline-none"
          />
        </div>

        <div className="flex flex-col gap-xs">
          <label htmlFor="outing-currency" className="font-label text-label-md text-on-surface-muted">
            Currency
          </label>
          <div className="relative">
            <select
              id="outing-currency"
              value={currency}
              onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
              className="w-full h-11 pl-md pr-xl rounded-md bg-surface border border-input-border font-body text-body-md text-on-surface appearance-none focus:border-accent focus:ring-1 focus:ring-accent focus:outline-none"
            >
              {CURRENCY_CODES.map((code) => {
                const p = CURRENCY_PRESETS[code];
                return (
                  <option key={code} value={code}>
                    {code} — {p.name} ({p.symbol})
                  </option>
                );
              })}
            </select>
            <ChevronDown className="w-4 h-4 text-on-surface-muted pointer-events-none absolute right-md top-1/2 -translate-y-1/2" />
          </div>
          <p className="font-label text-label-sm text-on-surface-muted">
            Defaults to PHP. Also supports USD, EUR, JPY, SGD, KRW, and AUD.
          </p>
        </div>

        {!isEdit && (
          <div className="flex flex-col gap-sm">
            <div className="flex items-center justify-between gap-sm">
              <span className="font-label text-label-md text-on-surface-muted">Members (optional)</span>
              <span className="font-label text-label-sm text-on-surface-muted tabular-nums">
                {members.length} added
              </span>
            </div>
            <div className="flex items-center gap-sm">
              <input
                type="text"
                value={memberInput}
                onChange={(e) => setMemberInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addMember();
                  }
                }}
                placeholder="Add friend&apos;s name…"
                maxLength={50}
                className="flex-1 h-10 px-md rounded-md bg-surface border border-input-border font-body text-body-sm text-on-surface placeholder:text-placeholder focus:border-accent focus:ring-1 focus:ring-accent focus:outline-none"
              />
              <button
                type="button"
                onClick={addMember}
                className="inline-flex items-center justify-center h-10 px-lg rounded-md bg-accent-container border border-accent/35 text-accent hover:opacity-90 transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent shrink-0"
              >
                <span className="font-label text-label-md font-semibold">Add</span>
              </button>
            </div>
            {members.length > 0 && (
              <div className="flex flex-wrap items-center gap-sm">
                {members.map((m) => (
                  <span
                    key={m}
                    className="inline-flex items-center gap-xs h-8 pl-md pr-sm rounded-full bg-surface-subtle border border-outline text-on-surface"
                  >
                    <span className="font-label text-label-md">{m}</span>
                    <button
                      type="button"
                      aria-label={`Remove ${m}`}
                      onClick={() => setMembers((ms) => ms.filter((x) => x !== m))}
                      className="inline-flex items-center justify-center w-5 h-5 rounded-full text-on-surface-muted hover:text-on-surface"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </span>
                ))}
              </div>
            )}
            <p className="font-label text-label-sm text-on-surface-muted">
              You can add, rename, or remove friends anytime later.
            </p>
          </div>
        )}

        <div className="bg-table-row-alt border border-outline rounded-xl px-md py-sm flex items-start gap-sm">
          <Link2 className="w-4 h-4 text-accent shrink-0 mt-0.5" />
          <p className="font-label text-label-sm text-on-surface-muted text-balance">
            A unique view-only link (<span className="font-mono text-mono-sm text-on-surface">/s/…</span>) will be
            generated automatically so friends can open it without logging in.
          </p>
        </div>

        {error && (
          <p className="font-label text-label-sm text-destructive" role="alert">
            {error}
          </p>
        )}
      </form>
    </FormModal>
  );
}
