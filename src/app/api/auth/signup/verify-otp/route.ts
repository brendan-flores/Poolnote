import { NextRequest, NextResponse } from "next/server";
import { createAdminClient, type AdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { isDeferredSignupConfigured } from "@/lib/supabase/env";
import {
  decryptPendingPassword,
  hashRateLimitKey,
  normalizeSignupEmail,
  parseEncryptionKey,
  verifyOtpHash,
  OTP_MAX_ATTEMPTS,
  VERIFY_IP_RATE_LIMIT_MAX_PER_HOUR,
} from "@/lib/auth/signupCrypto";
import { validateEmail } from "@/lib/validation";

function jsonError(status: number, error: string, extra: Record<string, unknown> = {}) {
  return NextResponse.json({ ok: false, error, ...extra }, { status });
}

/** Scrub all credentials from a claimed/exhausted pending row. */
async function scrubPendingRow(admin: AdminClient, id: string) {
  const nowIso = new Date().toISOString();
  await admin
    .from("pending_signups")
    .update({
      password_ciphertext: null,
      full_name: null,
      otp_hash: null,
      otp_expires_at: null,
      consumed_at: nowIso,
      updated_at: nowIso,
    })
    .eq("id", id)
    .then(() => undefined, () => undefined);
}

function isDuplicateUserError(err: unknown): boolean {
  const e = err as { code?: string; error_code?: string; message?: string };
  const code = e?.code ?? e?.error_code;
  const message = e?.message ?? "";
  return (
    code === "email_exists" ||
    code === "user_already_exists" ||
    /already been registered|already exists|already registered/i.test(message)
  );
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
  const rawEmail = typeof (body as { email?: unknown })?.email === "string"
    ? (body as { email: string }).email
    : "";
  const token = typeof (body as { token?: unknown })?.token === "string"
    ? (body as { token: string }).token.trim()
    : "";

  const admin = createAdminClient();
  const secret = process.env.OTP_HMAC_SECRET!;

  // --- IP rate limit (30/hr) to deter code spraying --------------------------
  const forwarded = req.headers.get("x-forwarded-for");
  const ip = forwarded?.split(",")[0]?.trim() || req.headers.get("x-real-ip")?.trim() || null;
  if (ip) {
    const { data: allowed, error: rlError } = await admin.rpc("claim_signup_rate_limit", {
      p_key_hash: hashRateLimitKey(ip, secret),
      p_max_requests: VERIFY_IP_RATE_LIMIT_MAX_PER_HOUR,
      p_window_seconds: 3600,
    });
    if (rlError) {
      console.error("verify rate-limit rpc failed");
    } else if (allowed === false) {
      return jsonError(429, "Too many attempts. Please try again later.", {
        code: "rate_limited",
      });
    }
  }

  // --- Validate inputs --------------------------------------------------------
  if (!validateEmail(rawEmail)) {
    return jsonError(400, "Enter a valid email address.");
  }
  const email = normalizeSignupEmail(rawEmail);
  if (!/^\d{6}$/.test(token)) {
    return jsonError(400, "Enter the 6-digit code.");
  }

  // --- Best-effort purge ------------------------------------------------------
  try {
    await admin.rpc("purge_expired_pending_signups");
  } catch {
    console.warn("pending signup purge failed");
  }

  // --- Atomically consume one attempt -----------------------------------------
  const { data: attemptRows, error: attemptError } = await admin.rpc(
    "consume_signup_otp_attempt",
    { p_email: email }
  );
  if (attemptError) {
    console.error("consume_signup_otp_attempt failed");
    return jsonError(500, "Something went wrong. Please try again.");
  }
  const attempt = Array.isArray(attemptRows) ? attemptRows[0] : attemptRows;
  if (!attempt) {
    // Distinguish "too many attempts" from generic invalid/expired safely.
    const { data: row } = await admin
      .from("pending_signups")
      .select("attempt_count, otp_expires_at, verified_at, consumed_at")
      .eq("email", email)
      .maybeSingle();
    const attemptsExhausted =
      row &&
      (row as { attempt_count: number }).attempt_count >= OTP_MAX_ATTEMPTS &&
      (row as { verified_at: string | null }).verified_at === null &&
      (row as { consumed_at: string | null }).consumed_at === null &&
      (row as { otp_expires_at: string | null }).otp_expires_at !== null &&
      new Date((row as { otp_expires_at: string }).otp_expires_at).getTime() > Date.now();
    if (attemptsExhausted) {
      return jsonError(429, "Too many attempts. Please request a new code.", {
        code: "too_many_attempts",
      });
    }
    return jsonError(400, "Invalid or expired code.");
  }

  const { id: pendingId, otp_hash: otpHash } = attempt as {
    id: string;
    otp_hash: string | null;
    attempt_count: number;
  };

  if (!otpHash || !verifyOtpHash(email, token, otpHash, secret)) {
    return jsonError(400, "Invalid or expired code.");
  }

  // --- Atomic claim: mark verified+consumed and fetch credentials in one ----
  // conditional update so a double-submit/replay can never win twice.
  const nowIso = new Date().toISOString();
  const { data: claimed, error: claimError } = await admin
    .from("pending_signups")
    .update({
      verified_at: nowIso,
      consumed_at: nowIso,
      otp_hash: null,
      otp_expires_at: null,
      updated_at: nowIso,
    })
    .eq("id", pendingId)
    .is("verified_at", null)
    .is("consumed_at", null)
    .gt("otp_expires_at", nowIso)
    .select("id, email, full_name, password_ciphertext")
    .maybeSingle();
  if (claimError) {
    console.error("pending_signups claim update failed");
    return jsonError(500, "Something went wrong. Please try again.");
  }
  if (!claimed) {
    return jsonError(
      409,
      "This verification session was already used or expired. Please sign up again.",
      { code: "SIGNUP_RESTART_REQUIRED" }
    );
  }

  const claimedRow = claimed as {
    id: string;
    email: string;
    full_name: string | null;
    password_ciphertext: string | null;
  };

  if (!claimedRow.password_ciphertext) {
    await scrubPendingRow(admin, claimedRow.id);
    return jsonError(
      400,
      "Your signup details expired. Please sign up again.",
      { code: "SIGNUP_RESTART_REQUIRED" }
    );
  }

  let password: string;
  try {
    password = decryptPendingPassword(
      claimedRow.email,
      claimedRow.password_ciphertext,
      encryptionKey
    );
  } catch {
    await scrubPendingRow(admin, claimedRow.id);
    return jsonError(
      500,
      "Could not verify your signup details. Please sign up again.",
      { code: "SIGNUP_RESTART_REQUIRED" }
    );
  }

  // --- Race guard: email may have registered via OAuth meanwhile --------------
  const { data: userExists, error: existsError } = await admin.rpc(
    "auth_user_exists_by_email",
    { p_email: claimedRow.email }
  );
  if (existsError) {
    console.error("auth_user_exists_by_email failed");
    await scrubPendingRow(admin, claimedRow.id);
    return jsonError(500, "Something went wrong. Please try again.");
  }
  if (userExists === true) {
    await admin.from("pending_signups").delete().eq("id", claimedRow.id);
    return jsonError(409, "An account with this email already exists. Please sign in.", {
      code: "already_registered",
    });
  }

  // --- Create the confirmed auth user now that the OTP is verified -----------
  const { error: createError } = await admin.auth.admin.createUser({
    email: claimedRow.email,
    password,
    email_confirm: true,
    user_metadata: claimedRow.full_name ? { full_name: claimedRow.full_name } : {},
  });

  if (createError) {
    if (isDuplicateUserError(createError)) {
      await admin.from("pending_signups").delete().eq("id", claimedRow.id);
      return jsonError(
        409,
        "An account with this email already exists. Please sign in.",
        { code: "already_registered" }
      );
    }
    await scrubPendingRow(admin, claimedRow.id);
    console.error("admin.createUser failed");
    return jsonError(
      500,
      "Could not finish creating your account. Please sign up again.",
      { code: "SIGNUP_RESTART_REQUIRED" }
    );
  }

  // Account created — the pending row is no longer needed.
  await admin
    .from("pending_signups")
    .delete()
    .eq("id", claimedRow.id)
    .then(() => undefined, () => undefined);

  // --- Establish a server-side session for the new user ----------------------
  let signedIn = false;
  try {
    const supabase = await createClient();
    const { error: signInError } = await supabase.auth.signInWithPassword({
      email: claimedRow.email,
      password,
    });
    signedIn = !signInError;
  } catch {
    signedIn = false;
  }

  return NextResponse.json(
    signedIn
      ? { ok: true, redirectTo: "/dashboard" }
      : { ok: true, redirectTo: "/login?signup=created", signInRequired: true }
  );
}
