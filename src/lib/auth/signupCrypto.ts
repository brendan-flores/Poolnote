import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  randomBytes,
  randomInt,
  timingSafeEqual,
} from "node:crypto";

export const OTP_TTL_MINUTES = 10;
export const OTP_MAX_ATTEMPTS = 5;
export const OTP_MAX_SENDS_PER_HOUR = 5;
export const IP_RATE_LIMIT_MAX_PER_HOUR = 15;
export const VERIFY_IP_RATE_LIMIT_MAX_PER_HOUR = 30;
export const OTP_RESEND_COOLDOWN_SECONDS = 60;

const PENDING_KEY_BYTES = 32;
const PENDING_IV_BYTES = 12;
const PENDING_TAG_BYTES = 16;

export function normalizeSignupEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

export function generateNumericOtp(): string {
  return randomInt(0, 1_000_000).toString().padStart(6, "0");
}

function hmacHex(secret: string, message: string): string {
  return createHmac("sha256", secret).update(message).digest("hex");
}

export function hashOtp(email: string, otp: string, secret: string): string {
  return hmacHex(secret, `otp:${normalizeSignupEmail(email)}:${otp}`);
}

export function verifyOtpHash(
  email: string,
  otp: string,
  expectedHex: string,
  secret: string
): boolean {
  if (!/^[0-9a-f]{64}$/i.test(expectedHex)) return false;
  const expected = Buffer.from(expectedHex, "hex");
  const actual = Buffer.from(hashOtp(email, otp, secret), "hex");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export function hashRateLimitKey(rawKey: string, secret: string): string {
  return hmacHex(secret, `rl:${rawKey}`);
}

/**
 * Parse PENDING_SIGNUP_ENCRYPTION_KEY: strictly 64-char hex, or strict
 * base64/base64url decoding to exactly 32 bytes. Throws on any other input.
 */
export function parseEncryptionKey(raw: string): Buffer {
  const value = raw.trim();
  if (/^[0-9a-f]{64}$/i.test(value)) {
    return Buffer.from(value, "hex");
  }
  if (/^[A-Za-z0-9+/_-]+={0,2}$/.test(value)) {
    const buf = Buffer.from(value, "base64");
    if (buf.length === PENDING_KEY_BYTES) return buf;
  }
  throw new Error(
    "PENDING_SIGNUP_ENCRYPTION_KEY must be 32 bytes (64-char hex or base64)."
  );
}

/** AAD binding the ciphertext to the normalized pending-signups email row. */
export function buildPasswordAad(email: string): Buffer {
  return Buffer.from(
    `poolnote:signup-password:v1:${normalizeSignupEmail(email)}`,
    "utf8"
  );
}

/**
 * Encrypt a pending-signup password with AES-256-GCM.
 * Output: "v1.<iv_b64url>.<tag_b64url>.<ciphertext_b64url>".
 */
export function encryptPendingPassword(
  email: string,
  password: string,
  key: Buffer
): string {
  const iv = randomBytes(PENDING_IV_BYTES);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(buildPasswordAad(email));
  const ciphertext = Buffer.concat([
    cipher.update(password, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return [
    "v1",
    iv.toString("base64url"),
    tag.toString("base64url"),
    ciphertext.toString("base64url"),
  ].join(".");
}

/**
 * Decrypt a payload produced by encryptPendingPassword. Throws on any
 * format, tamper, key, or AAD (email) mismatch.
 */
export function decryptPendingPassword(
  email: string,
  payload: string,
  key: Buffer
): string {
  const parts = payload.split(".");
  if (parts.length !== 4 || parts[0] !== "v1") {
    throw new Error("Malformed pending password payload.");
  }
  const iv = Buffer.from(parts[1], "base64url");
  const tag = Buffer.from(parts[2], "base64url");
  const ciphertext = Buffer.from(parts[3], "base64url");
  if (iv.length !== PENDING_IV_BYTES || tag.length !== PENDING_TAG_BYTES) {
    throw new Error("Malformed pending password payload.");
  }
  try {
    const decipher = createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAAD(buildPasswordAad(email));
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString(
      "utf8"
    );
  } catch {
    throw new Error("Could not decrypt pending password.");
  }
}
