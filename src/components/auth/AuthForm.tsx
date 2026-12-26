"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "@/lib/toast";
import { createClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import {
  classifyLoginIdentifier,
  normalizeUsername,
  validateEmail,
  validatePassword,
  validateUsername,
} from "@/lib/validation";
import {
  PENDING_RESET_EMAIL_KEY,
  RESET_COOLDOWN_SECONDS,
  RESET_COOLDOWN_UNTIL_KEY,
} from "@/lib/auth/resetFlow";
import {
  isRateLimitError,
  PENDING_SIGNUP_EMAIL_KEY,
  SIGNUP_COOLDOWN_SECONDS,
  SIGNUP_COOLDOWN_UNTIL_KEY,
} from "@/lib/auth/signupFlow";
import { PasswordInput } from "@/components/ui/PasswordInput";
import { GoogleIcon } from "./GoogleIcon";

export type AuthMode = "signin" | "signup" | "forgot";

const INPUT_CLASS =
  "w-full h-11 px-md bg-surface border border-input-border rounded-md font-body text-body-md text-on-surface placeholder:text-placeholder focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent";
const LABEL_CLASS = "font-label text-label-md text-on-surface-muted block mb-xs";
const MAX_FULL_NAME_LENGTH = 100;

export function AuthForm({ mode, notice }: { mode: AuthMode; notice?: string }) {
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
    const password = String(fd.get("password") ?? "");

    const isSignin = mode === "signin";
    const rawIdentifier = String(fd.get(isSignin ? "identifier" : "email") ?? "").trim();
    const email = rawIdentifier;

    let fullName = "";
    let username = "";
    let confirmPassword = "";
    if (mode === "signup") {
      fullName = String(fd.get("fullname") ?? "").trim().slice(0, MAX_FULL_NAME_LENGTH);
      username = normalizeUsername(String(fd.get("username") ?? ""));
      confirmPassword = String(fd.get("confirm_password") ?? "");

      const usernameResult = validateUsername(username);
      if (!usernameResult.ok) {
        setError(usernameResult.error);
        return;
      }

      if (!validateEmail(email)) {
        setError("Enter a valid email address.");
        return;
      }
      const pwError = validatePassword(password);
      if (pwError) {
        setError(pwError);
        return;
      }
      if (password !== confirmPassword) {
        setError("Passwords do not match.");
        return;
      }
    } else if (isSignin) {
      if (classifyLoginIdentifier(rawIdentifier).type === "invalid") {
        setError("Enter a valid email or username.");
        return;
      }
      if (!password) {
        setError("Enter your password.");
        return;
      }
    } else if (!validateEmail(email)) {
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
        sessionStorage.setItem(PENDING_RESET_EMAIL_KEY, email);
        sessionStorage.setItem(
          RESET_COOLDOWN_UNTIL_KEY,
          String(Date.now() + RESET_COOLDOWN_SECONDS * 1000)
        );
        router.push("/auth/verify-reset-otp");
        router.refresh();
        return;
      }

      if (mode === "signup") {
        // Check username availability before creating the account.
        try {
          const availRes = await fetch("/api/auth/username-available", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ username }),
          });
          const avail = (await availRes.json()) as {
            available?: boolean;
            error?: string;
          };
          if (!availRes.ok || avail.available !== true) {
            setError(avail.error || "That username is already taken.");
            return;
          }
        } catch {
          setError("Could not check username availability. Try again.");
          return;
        }

        // Direct Supabase signup: the auth user is created immediately and a
        // confirmation email carries a 6-digit OTP. Only the email (never the
        // password or name) is kept client-side.
        const metadata: Record<string, string> = {};
        if (fullName.length > 0) metadata.full_name = fullName;
        metadata.username = username;
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { data: metadata },
        });
        if (error) {
          setError(
            isRateLimitError(error)
              ? "Too many attempts. Please wait before trying again."
              : error.message || "Something went wrong. Try again."
          );
          return;
        }
        if (data.session && data.user?.email_confirmed_at) {
          router.push("/dashboard");
          router.refresh();
          return;
        }
        try {
          sessionStorage.setItem(PENDING_SIGNUP_EMAIL_KEY, email);
          sessionStorage.setItem(
            SIGNUP_COOLDOWN_UNTIL_KEY,
            String(Date.now() + SIGNUP_COOLDOWN_SECONDS * 1000)
          );
        } catch {
          // storage unavailable — OTP page will show its fallback UI
        }
        toast.success("If this email is eligible, we've sent a 6-digit verification code.");
        router.push("/auth/verify-email-otp");
        router.refresh();
        return;
      }

      // Username-or-email sign-in goes through the server route so usernames
      // can be resolved without exposing account emails to the client.
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ identifier: rawIdentifier, password }),
      });
      const result = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || result.ok !== true) {
        setError(result.error || "Invalid email/username or password.");
        return;
      }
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

      {notice && (
        <p
          className="font-label text-label-sm text-accent bg-accent-container/40 border border-accent/30 rounded-md px-md py-sm mb-lg"
          role="status"
        >
          {notice}
        </p>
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
            <label htmlFor="fullname-input" className={LABEL_CLASS}>
              Full name
            </label>
            <input
              id="fullname-input"
              name="fullname"
              type="text"
              autoComplete="name"
              maxLength={MAX_FULL_NAME_LENGTH}
              placeholder="e.g., Carla Reyes"
              className={INPUT_CLASS}
            />
          </div>
        )}

        {mode === "signup" && (
          <div>
            <label htmlFor="username-input" className={LABEL_CLASS}>
              Username
            </label>
            <div className="relative">
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 left-md flex items-center font-body text-body-md text-on-surface-muted"
              >
                @
              </span>
              <input
                id="username-input"
                name="username"
                type="text"
                autoComplete="username"
                placeholder="carla_s"
                required
                className={`${INPUT_CLASS} pl-8`}
              />
            </div>
            <p className="font-label text-label-sm text-on-surface-muted mt-xs">
              Use this or your email to sign in, and let friends find you.
            </p>
          </div>
        )}

        <div>
          <label htmlFor="email-input" className={LABEL_CLASS}>
            {mode === "signin" ? "Email or username" : "Email"}
          </label>
          <input
            id="email-input"
            name={mode === "signin" ? "identifier" : "email"}
            type={mode === "signin" ? "text" : "email"}
            autoComplete={mode === "signin" ? "username" : "email"}
            placeholder={mode === "signin" ? "you@example.com or @username" : "you@example.com"}
            required
            className={INPUT_CLASS}
          />
        </div>

        {mode === "signup" && (
          <>
            <div>
              <label htmlFor="password-input" className={LABEL_CLASS}>
                Password
              </label>
              <PasswordInput
                id="password-input"
                name="password"
                autoComplete="new-password"
                placeholder="Create a password"
              />
              <p className="font-label text-label-sm text-on-surface-muted mt-xs">
                At least 8 characters.
              </p>
            </div>
            <div>
              <label htmlFor="confirm-password-input" className={LABEL_CLASS}>
                Confirm password
              </label>
              <PasswordInput
                id="confirm-password-input"
                name="confirm_password"
                autoComplete="new-password"
                placeholder="Re-enter your password"
                toggleLabel="confirm password"
              />
            </div>
          </>
        )}

        {mode === "signin" && (
          <div>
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
            <PasswordInput
              id="password-input"
              name="password"
              autoComplete="current-password"
              placeholder="Enter your password"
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
