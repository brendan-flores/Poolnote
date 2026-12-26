"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { FormModal } from "@/components/ui/FormModal";
import { toast } from "@/lib/toast";
import { updateAccountProfile } from "@/app/dashboard/actions";
import { normalizeUsername, validateUsername } from "@/lib/validation";

export function AccountSettingsModal({
  open,
  onOpenChange,
  email,
  initialFullName,
  initialUsername,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  email: string;
  initialFullName: string;
  initialUsername: string | null;
}) {
  const router = useRouter();
  const [fullName, setFullName] = useState(initialFullName);
  const [username, setUsername] = useState(initialUsername ?? "");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Reset fields each time the modal opens.
  const [prevOpen, setPrevOpen] = useState(open);
  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) {
      setFullName(initialFullName);
      setUsername(initialUsername ?? "");
      setError(null);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const trimmedUsername = normalizeUsername(username);
    if (trimmedUsername.length > 0) {
      const result = validateUsername(trimmedUsername);
      if (!result.ok) {
        setError(result.error);
        return;
      }
    }

    setPending(true);
    const result = await updateAccountProfile({
      full_name: fullName.trim(),
      username: trimmedUsername.length > 0 ? trimmedUsername : null,
    });
    setPending(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    toast.success("Account settings saved.");
    onOpenChange(false);
    router.refresh();
  }

  const inputClass =
    "w-full h-11 px-md rounded-md bg-surface border border-input-border font-body text-body-md text-on-surface placeholder:text-placeholder focus:border-accent focus:ring-1 focus:ring-accent focus:outline-none";

  return (
    <FormModal
      open={open}
      onOpenChange={onOpenChange}
      title="Account settings"
      description="Update the name and username friends see."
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
              {pending ? "Saving…" : "Save Changes"}
            </span>
          </button>
        </form>
      }
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-lg">
        <div className="flex flex-col gap-xs">
          <label htmlFor="account-email" className="font-label text-label-md text-on-surface-muted">
            Email
          </label>
          <input
            id="account-email"
            type="email"
            value={email}
            readOnly
            disabled
            className={`${inputClass} bg-surface-subtle text-on-surface-muted cursor-not-allowed`}
          />
          <p className="font-label text-label-sm text-on-surface-muted">
            Email can&apos;t be changed here.
          </p>
        </div>

        <div className="flex flex-col gap-xs">
          <label htmlFor="account-full-name" className="font-label text-label-md text-on-surface-muted">
            Full name
          </label>
          <input
            id="account-full-name"
            type="text"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            maxLength={100}
            autoComplete="name"
            className={inputClass}
          />
        </div>

        <div className="flex flex-col gap-xs">
          <label htmlFor="account-username" className="font-label text-label-md text-on-surface-muted">
            Username <span className="text-on-surface-muted/70">(optional)</span>
          </label>
          <div className="relative">
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 left-md flex items-center font-body text-body-md text-on-surface-muted"
            >
              @
            </span>
            <input
              id="account-username"
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoComplete="username"
              placeholder="carla_s"
              className={`${inputClass} pl-8 font-mono`}
            />
          </div>
          <p className="font-label text-label-sm text-on-surface-muted">
            3–24 characters: lowercase letters, numbers, and underscores. Leave empty to remove it.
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
