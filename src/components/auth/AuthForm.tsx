"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "@/lib/toast";
import { createClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { validateEmail, validatePassword } from "@/lib/validation";
import { PasswordInput } from "@/components/ui/PasswordInput";
import { GoogleIcon } from "./GoogleIcon";

export type AuthMode = "signin" | "signup" | "forgot";

export function AuthForm({ mode }: { mode: AuthMode }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const supabaseReady = isSupabaseConfigured();

  async function handleGoogle() {
    if (!supabaseReady) {
      toast.error("Supabase is not configured. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY to .env.local.");
      return;
    }
    const supabase = createClient();
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/auth/callback?next=/dashboard` },
    });
    if (error) toast.error(error.message);
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    if (!supabaseReady) {
      setError("Supabase is not configured yet. See .env.example for required variables.");
      return;
    }
    const fd = new FormData(e.currentTarget);
    const email = String(fd.get("email") ?? "").trim();
    const password = String(fd.get("password") ?? "");

    if (!validateEmail(email)) {
      setError("Enter a valid email address.");
      return;
    }

    setPending(true);
    const supabase = createClient();
    try {
      if (mode === "forgot") {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/auth/callback?next=/auth/update-password`,
        });
        if (error) throw error;
        toast.success("Password reset link sent. Check your email.");
        router.push("/login");
        router.refresh();
        return;
      }

      if (mode === "signup") {
        const fullName = String(fd.get("fullname") ?? "").trim();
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
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: { full_name: fullName },
            emailRedirectTo: `${window.location.origin}/auth/callback?next=/dashboard`,
          },
        });
        if (error) throw error;
        toast.success("Account created. Check your email to confirm, then sign in.");
        router.push("/login");
        router.refresh();
        return;
      }

      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
      router.push("/dashboard");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Try again.");
    } finally {
      setPending(false);
    }
  }

  const isAuthTab = mode === "signin" || mode === "signup";

  return (
    <section className="mt-xl bg-surface border border-outline rounded-xl p-lg cool-card-shadow" aria-label="Authentication">
      {isAuthTab && (
        <div role="tablist" aria-label="Authentication mode" className="grid grid-cols-2 bg-surface-subtle rounded-xl p-xs mb-lg">
          {(
            [
              { key: "signin", label: "Sign in", href: "/login" },
              { key: "signup", label: "Create account", href: "/signup" },
            ] as const
          ).map((m) => {
            const active = mode === m.key;
            return (
              <Link
                key={m.key}
                href={m.href}
                role="tab"
                aria-selected={active}
                className={`py-sm text-center rounded-md transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                  active
                    ? "bg-surface text-primary font-body text-body-sm font-semibold cool-pill-shadow"
                    : "text-on-surface-muted font-body text-body-sm hover:text-on-surface"
                }`}
              >
                {m.label}
              </Link>
            );
          })}
        </div>
      )}

      {mode !== "forgot" && (
        <>
          <button
            type="button"
            onClick={handleGoogle}
            className="w-full h-11 px-lg bg-surface border border-outline rounded-md hover:bg-surface-subtle transition-colors flex items-center justify-center gap-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <GoogleIcon />
            <span className="font-body text-body-sm font-semibold text-on-surface">Continue with Google</span>
          </button>

          <div className="flex items-center gap-md my-lg" role="separator">
            <div className="flex-1 h-px bg-table-divider" />
            <span className="font-label text-label-md text-on-surface-muted">or</span>
            <div className="flex-1 h-px bg-table-divider" />
          </div>
        </>
      )}

      <form onSubmit={handleSubmit} className="space-y-lg" noValidate>
        {mode === "signup" && (
          <div>
            <label htmlFor="fullname-input" className="font-label text-label-md text-on-surface-muted block mb-xs">
              Full name
            </label>
            <input
              id="fullname-input"
              name="fullname"
              type="text"
              autoComplete="name"
              placeholder="e.g., Carla Reyes"
              className="w-full h-11 px-md bg-surface border border-input-border rounded-md font-body text-body-md text-on-surface placeholder:text-placeholder focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent"
            />
          </div>
        )}

        <div>
          <label htmlFor="email-input" className="font-label text-label-md text-on-surface-muted block mb-xs">
            Email
          </label>
          <input
            id="email-input"
            name="email"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            required
            className="w-full h-11 px-md bg-surface border border-input-border rounded-md font-body text-body-md text-on-surface placeholder:text-placeholder focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent"
          />
        </div>

        {mode !== "forgot" && (
          <div>
            {mode === "signin" ? (
              <div className="flex items-center justify-between mb-xs">
                <label htmlFor="password-input" className="font-label text-label-md text-on-surface-muted">
                  Password
                </label>
                <Link
                  href="/login?tab=forgot"
                  className="font-label text-label-md font-semibold text-accent hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded"
                >
                  Forgot password?
                </Link>
              </div>
            ) : (
              <label htmlFor="password-input" className="font-label text-label-md text-on-surface-muted block mb-xs">
                Password
              </label>
            )}
            <PasswordInput
              id="password-input"
              name="password"
              autoComplete={mode === "signin" ? "current-password" : "new-password"}
              placeholder={mode === "signin" ? "Enter your password" : "Create a password"}
            />
            {mode === "signup" && (
              <p className="font-label text-label-sm text-on-surface-muted mt-xs">At least 8 characters.</p>
            )}
          </div>
        )}

        {mode === "signup" && (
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
        )}

        {mode === "forgot" && (
          <p className="font-label text-label-sm text-on-surface-muted -mt-sm">
            Enter your account email and we&apos;ll send you a reset link.
          </p>
        )}

        {error && (
          <p className="font-label text-label-sm text-destructive" role="alert">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={pending}
          className="w-full h-11 px-lg bg-primary text-on-primary rounded-md hover:opacity-95 active:opacity-90 transition-opacity flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 disabled:opacity-60"
        >
          <span className="font-body text-body-sm font-semibold text-on-primary">
            {pending
              ? "Please wait…"
              : mode === "signin"
                ? "Sign in"
                : mode === "signup"
                  ? "Create account"
                  : "Send reset link"}
          </span>
        </button>
      </form>

      {mode === "forgot" && (
        <Link
          href="/login"
          className="mt-md w-full text-center font-label text-label-md font-semibold text-accent hover:underline inline-block"
        >
          ← Back to sign in
        </Link>
      )}
    </section>
  );
}
