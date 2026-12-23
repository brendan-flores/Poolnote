"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Lock } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import {
  maskEmail,
  PENDING_RESET_EMAIL_KEY,
  RESET_COOLDOWN_SECONDS,
  RESET_COOLDOWN_UNTIL_KEY,
} from "@/lib/auth/resetFlow";

const CODE_LENGTH = 6;
const EMPTY_DIGITS = Array.from({ length: CODE_LENGTH }, () => "");

function formatCountdown(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

const subscribeNoop = () => () => {};
const getEmailSnapshot = () => sessionStorage.getItem(PENDING_RESET_EMAIL_KEY);
const getCooldownSnapshot = () =>
  Number(sessionStorage.getItem(RESET_COOLDOWN_UNTIL_KEY) ?? 0);
const getMountedSnapshot = () => true;
const getServerMountedSnapshot = () => false;

export function VerifyResetOtpForm() {
  const router = useRouter();
  const supabaseReady = isSupabaseConfigured();

  const [digits, setDigits] = useState<string[]>(EMPTY_DIGITS);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [resent, setResent] = useState(false);
  const [now, setNow] = useState(0);

  const inputsRef = useRef<(HTMLInputElement | null)[]>([]);

  const email = useSyncExternalStore(
    subscribeNoop,
    getEmailSnapshot,
    () => null
  );
  const cooldownUntil = useSyncExternalStore(
    subscribeNoop,
    getCooldownSnapshot,
    () => 0
  );
  const mounted = useSyncExternalStore(
    subscribeNoop,
    getMountedSnapshot,
    getServerMountedSnapshot
  );
  const cooldown =
    now > 0 ? Math.max(0, Math.ceil((cooldownUntil - now) / 1000)) : 0;

  useEffect(() => {
    const tick = () => setNow(Date.now());
    const timeout = setTimeout(tick, 0);
    const interval = setInterval(tick, 1000);
    return () => {
      clearTimeout(timeout);
      clearInterval(interval);
    };
  }, []);

  const code = digits.join("");
  const codeComplete = code.length === CODE_LENGTH;

  const focusDigit = useCallback((index: number) => {
    inputsRef.current[Math.min(Math.max(index, 0), CODE_LENGTH - 1)]?.focus();
  }, []);

  function clearCode() {
    setDigits(EMPTY_DIGITS);
    setError(null);
  }

  function handleDigitChange(index: number, raw: string) {
    const cleaned = raw.replace(/\D/g, "");
    if (!cleaned) {
      setDigits((prev) => {
        const next = [...prev];
        next[index] = "";
        return next;
      });
      return;
    }
    // Paste-like multi-digit entry: distribute across boxes.
    if (cleaned.length > 1) {
      setDigits((prev) => {
        const next = [...prev];
        for (let i = 0; i < cleaned.length && index + i < CODE_LENGTH; i++) {
          next[index + i] = cleaned[i];
        }
        return next;
      });
      focusDigit(Math.min(index + cleaned.length, CODE_LENGTH - 1));
      return;
    }
    setDigits((prev) => {
      const next = [...prev];
      next[index] = cleaned.slice(-1);
      return next;
    });
    if (index < CODE_LENGTH - 1) focusDigit(index + 1);
  }

  function handleKeyDown(index: number, e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Backspace") {
      if (!digits[index] && index > 0) {
        e.preventDefault();
        setDigits((prev) => {
          const next = [...prev];
          next[index - 1] = "";
          return next;
        });
        focusDigit(index - 1);
      }
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      focusDigit(index - 1);
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      focusDigit(index + 1);
    }
  }

  function handlePaste(index: number, e: React.ClipboardEvent<HTMLInputElement>) {
    e.preventDefault();
    const pasted = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, CODE_LENGTH);
    if (!pasted) return;
    setDigits((prev) => {
      const next = [...prev];
      for (let i = 0; i < pasted.length && index + i < CODE_LENGTH; i++) {
        next[index + i] = pasted[i];
      }
      return next;
    });
    focusDigit(Math.min(index + pasted.length, CODE_LENGTH - 1));
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!supabaseReady || !email || !codeComplete || pending) return;
    setError(null);
    setPending(true);
    try {
      const supabase = createClient();
      const { error: verifyError } = await supabase.auth.verifyOtp({
        email,
        token: code,
        type: "recovery",
      });
      if (verifyError) {
        const msg = verifyError.message.toLowerCase();
        const status = (verifyError as { status?: number }).status;
        if (status === 429 || msg.includes("rate") || msg.includes("too many")) {
          setError("Too many attempts. Please wait a moment and try again.");
        } else {
          setError("That code didn’t work or has expired. Check it and try again.");
        }
        return;
      }
      sessionStorage.removeItem(PENDING_RESET_EMAIL_KEY);
      sessionStorage.removeItem(RESET_COOLDOWN_UNTIL_KEY);
      router.replace("/auth/update-password");
      router.refresh();
    } catch {
      setError("Network error. Check your connection and try again.");
    } finally {
      setPending(false);
    }
  }

  async function handleResend() {
    const storedUntil = Number(sessionStorage.getItem(RESET_COOLDOWN_UNTIL_KEY) ?? 0);
    if (!supabaseReady || !email || storedUntil > Date.now() || pending) return;
    setError(null);
    setResent(false);
    try {
      const supabase = createClient();
      const { error: resendError } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/auth/callback?next=/auth/update-password`,
      });
      if (resendError) {
        const msg = resendError.message.toLowerCase();
        const status = (resendError as { status?: number }).status;
        if (status === 429 || msg.includes("rate") || msg.includes("too many")) {
          setError("Too many attempts. Please wait before requesting another code.");
        } else {
          setError(resendError.message || "Couldn’t resend the code. Try again.");
        }
        return;
      }
      sessionStorage.setItem(
        RESET_COOLDOWN_UNTIL_KEY,
        String(Date.now() + RESET_COOLDOWN_SECONDS * 1000)
      );
      setNow(Date.now());
      clearCode();
      focusDigit(0);
      setResent(true);
      toast.success("A new code was sent if an account exists for that email.");
    } catch {
      setError("Network error. Check your connection and try again.");
    }
  }

  const inputBase =
    "otp-digit flex-1 min-w-0 max-w-[44px] h-[52px] text-center font-mono text-xl font-bold tabular-nums bg-surface border rounded-xl p-0 transition-colors focus:outline-none focus:border-2 focus:border-accent focus:ring-2 focus:ring-accent/15";
  const inputBorder = error
    ? "border-destructive/60"
    : "border-input-border";

  return (
    <>
      {/* Main Verification Card */}
      <section
        className="bg-surface border border-outline rounded-2xl p-5 cool-card-shadow flex flex-col items-center"
        aria-labelledby="reset-heading"
      >
        {mounted && !email ? (
          <div className="flex flex-col items-center text-center w-full">
            <h1 id="reset-heading" className="font-headline text-headline-lg font-bold tracking-tight text-on-surface">
              Enter reset code
            </h1>
            <p className="font-body text-body-sm font-normal text-on-surface-muted mt-xs">
              We couldn&apos;t find a pending reset for this session.
            </p>
            <p className="font-body text-body-sm font-normal text-on-surface-muted mt-sm">
              Re-enter your email to get a new recovery code.
            </p>
            <Link
              href="/login?tab=forgot"
              onClick={() => sessionStorage.removeItem(PENDING_RESET_EMAIL_KEY)}
              className="mt-lg w-full h-[44px] px-lg rounded-xl bg-primary text-on-primary flex items-center justify-center font-body text-body-md font-semibold hover:opacity-95 active:opacity-90 transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
            >
              Request a reset code
            </Link>
          </div>
        ) : (
          <>
            <h1 id="reset-heading" className="font-headline text-headline-lg font-bold tracking-tight text-on-surface text-center">
              Enter reset code
            </h1>
            <p className="font-body text-body-sm font-normal text-on-surface-muted text-center mt-xs">
              Enter the 6-digit recovery code sent to
            </p>
            <div className="mt-sm bg-table-header border border-table-divider rounded-md px-md py-1.5 inline-flex items-center justify-center">
              <span className="font-mono text-mono-sm text-on-surface">
                {email ? maskEmail(email) : "•••@•••"}
              </span>
            </div>

            <form onSubmit={handleSubmit} className="w-full mt-lg flex flex-col items-center" noValidate>
              <div className="w-full max-w-[310px]">
                <div
                  className="flex items-center justify-center gap-3.5"
                  role="group"
                  aria-label="6-digit recovery code"
                >
                  <div className="flex items-center gap-2">
                    {digits.slice(0, 3).map((d, i) => (
                      <input
                        key={i}
                        ref={(el) => {
                          inputsRef.current[i] = el;
                        }}
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        maxLength={1}
                        value={d}
                        onChange={(e) => handleDigitChange(i, e.target.value)}
                        onKeyDown={(e) => handleKeyDown(i, e)}
                        onPaste={(e) => handlePaste(i, e)}
                        aria-label={`Digit ${i + 1} of 6`}
                        autoComplete={i === 0 ? "one-time-code" : "off"}
                        disabled={pending}
                        className={`${inputBase} ${inputBorder} text-on-surface`}
                      />
                    ))}
                  </div>
                  <div className="flex items-center gap-2">
                    {digits.slice(3, 6).map((d, i) => {
                      const idx = i + 3;
                      return (
                        <input
                          key={idx}
                          ref={(el) => {
                            inputsRef.current[idx] = el;
                          }}
                          type="text"
                          inputMode="numeric"
                          pattern="[0-9]*"
                          maxLength={1}
                          value={d}
                          onChange={(e) => handleDigitChange(idx, e.target.value)}
                          onKeyDown={(e) => handleKeyDown(idx, e)}
                          onPaste={(e) => handlePaste(idx, e)}
                          aria-label={`Digit ${idx + 1} of 6`}
                          autoComplete="off"
                          disabled={pending}
                          className={`${inputBase} ${inputBorder} text-on-surface`}
                        />
                      );
                    })}
                  </div>
                </div>
              </div>

              {error && (
                <p className="font-label text-label-sm text-destructive mt-sm text-center" role="alert">
                  {error}
                </p>
              )}
              {resent && !error && (
                <p className="font-label text-label-sm text-positive mt-sm text-center" role="status">
                  A new code was sent if an account exists for that email.
                </p>
              )}

              <p className="font-label text-label-sm text-on-surface-muted text-center mt-md">
                Code expires in 10 minutes. Check spam if missing.
              </p>

              <button
                type="submit"
                disabled={!codeComplete || pending || !supabaseReady}
                className="w-full h-[44px] mt-lg px-lg rounded-xl bg-primary text-surface flex items-center justify-center font-body text-body-md font-semibold hover:opacity-95 active:opacity-90 transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 disabled:opacity-60"
              >
                {pending ? "Verifying…" : "Continue to new password"}
              </button>
            </form>

            <div className="w-full border-t border-dashed border-divider my-lg" aria-hidden="true" />

            <div className="flex items-center justify-center gap-xs font-body text-body-sm">
              <span className="text-on-surface-muted">Didn&apos;t get a code?</span>
              {cooldown > 0 ? (
                <span className="font-mono text-mono-sm text-on-surface-muted">
                  Resend in {formatCountdown(cooldown)}
                </span>
              ) : (
                <button
                  type="button"
                  onClick={handleResend}
                  disabled={!supabaseReady}
                  className="font-semibold text-accent hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded px-xs disabled:opacity-60"
                >
                  Resend code
                </button>
              )}
            </div>

            <div className="mt-sm flex items-center justify-center gap-sm font-label text-label-md font-medium text-on-surface-muted">
              <Link
                href="/login?tab=forgot"
                onClick={() => sessionStorage.removeItem(PENDING_RESET_EMAIL_KEY)}
                className="hover:text-on-surface transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded"
              >
                Change email
              </Link>
              <span aria-hidden="true">·</span>
              <Link
                href="/login"
                className="text-accent hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded"
              >
                Back to sign in
              </Link>
            </div>
          </>
        )}
      </section>

      {/* Subtle Inline Security Note */}
      <aside className="mt-lg bg-surface-subtle rounded-xl px-3.5 py-3 flex items-center gap-sm" aria-label="Security notice">
        <Lock className="w-4 h-4 text-on-surface-muted shrink-0" strokeWidth={1.75} aria-hidden="true" />
        <p className="font-label text-label-sm text-on-surface-muted">
          If an account exists for this email, a one-time code was sent.
        </p>
      </aside>
    </>
  );
}
