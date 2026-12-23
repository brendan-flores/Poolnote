import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isDeferredSignupConfigured } from "@/lib/supabase/env";
import { validateEmail, validatePassword } from "@/lib/validation";
import { sendSignupOtpEmail, SignupEmailError } from "@/lib/auth/signupEmail";
import {
  encryptPendingPassword,
  generateNumericOtp,
  hashOtp,
  hashRateLimitKey,
  normalizeSignupEmail,
  OTP_MAX_SENDS_PER_HOUR,
  OTP_RESEND_COOLDOWN_SECONDS,
  OTP_TTL_MINUTES,
  parseEncryptionKey,
  IP_RATE_LIMIT_MAX_PER_HOUR,
} from "@/lib/auth/signupCrypto";

interface PendingSignupRow {
  id: string;
  email: string;
  full_name: string | null;
  password_ciphertext: string | null;
  otp_hash: string | null;
  otp_expires_at: string | null;
  attempt_count: number;
  send_count: number;
  window_started_at: string;
  last_sent_at: string | null;
  verified_at: string | null;
  consumed_at: string | null;
  created_at: string;
  updated_at: string;
}

const SEND_WINDOW_MS = 60 * 60 * 1000;
const MAX_FULL_NAME_LENGTH = 100;

function jsonError(status: number, error: string, extra: Record<string, unknown> = {}) {
  return NextResponse.json({ ok: false, error, ...extra }, { status });
}

function clientIpKeyHash(req: NextRequest): string | null {
  // Best-effort client IP. On Vercel/most proxies x-forwarded-for is set by
  // the edge; if your deployment strips it, IP rate limiting silently
  // degrades to per-request (email cooldowns still apply).
  const forwarded = req.headers.get("x-forwarded-for");
  const ip = forwarded?.split(",")[0]?.trim() || req.headers.get("x-real-ip")?.trim() || null;
  if (!ip) return null;
  const secret = process.env.OTP_HMAC_SECRET;
  return secret ? hashRateLimitKey(ip, secret) : null;
}

export async function POST(req: NextRequest) {
  if (!isDeferredSignupConfigured()) {
    return jsonError(503, "Sign-up is temporarily unavailable.");
  }

  let encryptionKey: Buffer;
  try {
    encryptionKey = parseEncryptionKey(process.env.PENDING_SIGNUP_ENCRYPTION_KEY ?? "");
  } catch {
    return jsonError(503, "Sign-up is temporarily unavailable.");
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonError(400, "Invalid request.");
  }
  const payload = body as {
    email?: unknown;
    password?: unknown;
    confirmPassword?: unknown;
    fullName?: unknown;
  } | null;
  const rawEmail = typeof payload?.email === "string" ? payload.email : "";
  const password = typeof payload?.password === "string" ? payload.password : "";
  const confirmPassword =
    typeof payload?.confirmPassword === "string" ? payload.confirmPassword : "";
  const fullName =
    typeof payload?.fullName === "string"
      ? payload.fullName.trim().slice(0, MAX_FULL_NAME_LENGTH)
      : "";

  // --- IP rate limit (15/hr) ------------------------------------------------
  const admin = createAdminClient();
  const ipHash = clientIpKeyHash(req);
  if (ipHash) {
    const { data: allowed, error: rlError } = await admin.rpc("claim_signup_rate_limit", {
      p_key_hash: ipHash,
      p_max_requests: IP_RATE_LIMIT_MAX_PER_HOUR,
      p_window_seconds: 3600,
    });
    if (rlError) {
      console.error("signup rate-limit rpc failed");
    } else if (allowed === false) {
      return jsonError(429, "Too many requests. Please try again later.", {
        code: "rate_limited",
      });
    }
  }

  // --- Validate inputs -------------------------------------------------------
  if (!validateEmail(rawEmail)) {
    return jsonError(400, "Enter a valid email address.");
  }
  const email = normalizeSignupEmail(rawEmail);
  const pwError = validatePassword(password);
  if (pwError) {
    return jsonError(400, pwError);
  }
  if (password !== confirmPassword) {
    return jsonError(400, "Passwords do not match.");
  }
  const secret = process.env.OTP_HMAC_SECRET!;

  // --- Best-effort purge -----------------------------------------------------
  try {
    await admin.rpc("purge_expired_pending_signups");
  } catch {
    console.warn("pending signup purge failed");
  }

  // --- Anti-enumeration: existing auth user gets a generic success -----------
  const { data: userExists, error: existsError } = await admin.rpc(
    "auth_user_exists_by_email",
    { p_email: email }
  );
  if (existsError) {
    console.error("auth_user_exists_by_email failed");
    return jsonError(500, "Something went wrong. Please try again.");
  }
  if (userExists === true) {
    return NextResponse.json({ ok: true, cooldownSeconds: OTP_RESEND_COOLDOWN_SECONDS });
  }

  // --- Existing pending row: cooldown + hourly send cap ----------------------
  const { data: existingData, error: fetchError } = await admin
    .from("pending_signups")
    .select("*")
    .eq("email", email)
    .maybeSingle();
  if (fetchError) {
    console.error("pending_signups read failed");
    return jsonError(500, "Something went wrong. Please try again.");
  }
  const existing = (existingData as PendingSignupRow | null) ?? null;

  const now = Date.now();
  if (existing?.last_sent_at) {
    const elapsed = now - new Date(existing.last_sent_at).getTime();
    const remaining = Math.ceil(
      (OTP_RESEND_COOLDOWN_SECONDS * 1000 - elapsed) / 1000
    );
    if (remaining > 0) {
      return jsonError(429, "Please wait before requesting another code.", {
        code: "cooldown",
        cooldownSeconds: remaining,
      });
    }
  }

  const windowStart = existing ? new Date(existing.window_started_at).getTime() : 0;
  const windowExpired = !existing || now - windowStart >= SEND_WINDOW_MS;
  const sendCount = windowExpired ? 1 : (existing?.send_count ?? 0) + 1;
  if (!windowExpired && sendCount > OTP_MAX_SENDS_PER_HOUR) {
    return jsonError(429, "Too many codes requested. Please try again later.", {
      code: "rate_limited",
    });
  }

  // --- Issue fresh OTP + encrypt password (stored encrypted only) ------------
  const otp = generateNumericOtp();
  const otpHash = hashOtp(email, otp, secret);
  const passwordCiphertext = encryptPendingPassword(email, password, encryptionKey);
  const otpExpiresAt = new Date(now + OTP_TTL_MINUTES * 60_000).toISOString();
  const windowStartedAt = windowExpired
    ? new Date(now).toISOString()
    : existing!.window_started_at;
  const lastSentAt = new Date(now).toISOString();

  const upsertPayload = {
    email,
    full_name: fullName.length > 0 ? fullName : null,
    password_ciphertext: passwordCiphertext,
    otp_hash: otpHash,
    otp_expires_at: otpExpiresAt,
    attempt_count: 0,
    send_count: sendCount,
    window_started_at: windowStartedAt,
    last_sent_at: lastSentAt,
    verified_at: null,
    consumed_at: null,
    updated_at: lastSentAt,
  };

  const { error: upsertError } = await admin
    .from("pending_signups")
    .upsert(upsertPayload, { onConflict: "email" });
  if (upsertError) {
    console.error("pending_signups upsert failed");
    return jsonError(500, "Something went wrong. Please try again.");
  }

  // --- Deliver email; roll back to the full prior snapshot on failure --------
  try {
    await sendSignupOtpEmail({ to: email, code: otp, expiresMinutes: OTP_TTL_MINUTES });
  } catch (err) {
    if (existing) {
      await admin
        .from("pending_signups")
        .upsert({ ...existing, updated_at: new Date().toISOString() }, { onConflict: "email" })
        .then(() => undefined, () => undefined);
    } else {
      await admin
        .from("pending_signups")
        .delete()
        .eq("email", email)
        .then(() => undefined, () => undefined);
    }
    if (err instanceof SignupEmailError) {
      console.error("signup otp email failed:", err.message);
    } else {
      console.error("signup otp email failed");
    }
    return jsonError(502, "Could not send the verification code. Please try again.");
  }

  return NextResponse.json({ ok: true, cooldownSeconds: OTP_RESEND_COOLDOWN_SECONDS });
}
