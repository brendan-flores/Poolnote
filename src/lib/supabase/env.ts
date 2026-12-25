export function isSupabaseConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  );
}

/**
 * Pure-format check for PENDING_SIGNUP_ENCRYPTION_KEY: 64-char hex, or a
 * strict base64/base64url string that decodes to exactly 32 bytes
 * (43 base64 chars, optionally one '=' pad). Mirrors parseEncryptionKey()
 * in signupCrypto.ts without importing node:crypto into client bundles.
 */
function isValidPendingSignupEncryptionKey(raw: string | undefined): boolean {
  if (!raw) return false;
  const value = raw.trim();
  if (/^[0-9a-f]{64}$/i.test(value)) return true;
  if (!/^[A-Za-z0-9+/_-]+={0,2}$/.test(value)) return false;
  const body = value.replace(/=+$/, "");
  const padding = value.length - body.length;
  // 32 bytes -> 43 base64 chars (+ at most one '=' pad char).
  return body.length === 43 && padding <= 1;
}

export function isDeferredSignupConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.SUPABASE_SERVICE_ROLE_KEY &&
      process.env.OTP_HMAC_SECRET &&
      process.env.SIGNUP_EMAIL_API_KEY &&
      process.env.SIGNUP_EMAIL_FROM &&
      isValidPendingSignupEncryptionKey(process.env.PENDING_SIGNUP_ENCRYPTION_KEY)
  );
}
