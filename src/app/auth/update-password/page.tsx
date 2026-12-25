"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "@/lib/toast";
import { ArrowLeft } from "lucide-react";
import { PoolnoteLockup } from "@/components/brand/PoolnoteLogo";
import { PasswordInput } from "@/components/ui/PasswordInput";
import { createClient } from "@/lib/supabase/client";
import { validatePassword } from "@/lib/validation";

export default function UpdatePasswordPage() {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const fd = new FormData(e.currentTarget);
    const password = String(fd.get("password") ?? "");
    const confirm = String(fd.get("confirm_password") ?? "");

    const pwError = validatePassword(password);
    if (pwError) {
      setError(pwError);
      return;
    }
    if (password !== confirm) {
      setError("Passwords do not match.");
      return;
    }

    setPending(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      toast.success("Password updated.");
      router.push("/dashboard");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
      setPending(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-canvas">
      <div className="mx-auto w-full max-w-[390px] lg:max-w-[480px] flex-1 flex flex-col">
        <header className="px-lg pt-md pb-xs flex items-center">
          <Link
            href="/"
            className="inline-flex items-center gap-xs min-h-[44px] pr-md -ml-xs pl-xs rounded-md text-on-surface-muted hover:text-on-surface transition-colors"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="font-label text-label-md">Back</span>
          </Link>
        </header>
        <main className="flex-1 px-lg pb-xl flex flex-col">
          <section className="mt-md flex flex-col items-center text-center">
            <PoolnoteLockup className="h-10 w-auto" preload />
            <h1 className="font-headline text-headline-md text-on-surface mt-md">Set a new password</h1>
            <p className="font-body text-body-md text-on-surface-muted mt-xs">
              Choose a new password for your Poolnote account.
            </p>
          </section>

          <section className="mt-xl bg-surface border border-outline rounded-xl p-lg cool-card-shadow">
            <form onSubmit={handleSubmit} className="space-y-lg" noValidate>
              <div>
                <label htmlFor="password-input" className="font-label text-label-md text-on-surface-muted block mb-xs">
                  New password
                </label>
                <PasswordInput
                  id="password-input"
                  name="password"
                  autoComplete="new-password"
                  placeholder="Create a password"
                />
                <p className="font-label text-label-sm text-on-surface-muted mt-xs">At least 8 characters.</p>
              </div>
              <div>
                <label htmlFor="confirm-password-input" className="font-label text-label-md text-on-surface-muted block mb-xs">
                  Confirm password
                </label>
                <PasswordInput
                  id="confirm-password-input"
                  name="confirm_password"
                  autoComplete="new-password"
                  placeholder="Re-enter your password"
                />
              </div>
              {error && (
                <p className="font-label text-label-sm text-destructive" role="alert">{error}</p>
              )}
              <button
                type="submit"
                disabled={pending}
                className="w-full h-11 px-lg bg-primary text-on-primary rounded-md hover:opacity-95 transition-opacity font-body text-body-sm font-semibold disabled:opacity-60"
              >
                {pending ? "Updating…" : "Update password"}
              </button>
            </form>
          </section>
        </main>
      </div>
    </div>
  );
}
