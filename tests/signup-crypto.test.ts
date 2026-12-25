import { describe, it, expect } from "vitest";
import { randomBytes } from "node:crypto";
import {
  normalizeSignupEmail,
  generateNumericOtp,
  hashOtp,
  verifyOtpHash,
  hashRateLimitKey,
  parseEncryptionKey,
  buildPasswordAad,
  encryptPendingPassword,
  decryptPendingPassword,
  OTP_TTL_MINUTES,
  OTP_MAX_ATTEMPTS,
  OTP_MAX_SENDS_PER_HOUR,
  IP_RATE_LIMIT_MAX_PER_HOUR,
} from "@/lib/auth/signupCrypto";

const SECRET = "test-secret-key";
const EMAIL = "user@example.com";
const KEY_HEX = "a".repeat(64);
const KEY = Buffer.from(KEY_HEX, "hex");

describe("signup crypto constants", () => {
  it("exports the agreed policy constants", () => {
    expect(OTP_TTL_MINUTES).toBe(10);
    expect(OTP_MAX_ATTEMPTS).toBe(5);
    expect(OTP_MAX_SENDS_PER_HOUR).toBe(5);
    expect(IP_RATE_LIMIT_MAX_PER_HOUR).toBe(15);
  });
});

describe("normalizeSignupEmail", () => {
  it("trims and lowercases", () => {
    expect(normalizeSignupEmail("  User@Example.COM ")).toBe("user@example.com");
  });
});

describe("generateNumericOtp", () => {
  it("returns a 6-digit zero-padded string", () => {
    for (let i = 0; i < 50; i++) {
      const otp = generateNumericOtp();
      expect(otp).toMatch(/^\d{6}$/);
    }
  });
});

describe("hashOtp / verifyOtpHash", () => {
  const email = "User@Example.com";
  const otp = "123456";

  it("verifies a matching code", () => {
    const hash = hashOtp(email, otp, SECRET);
    expect(verifyOtpHash(email, otp, hash, SECRET)).toBe(true);
  });

  it("rejects a wrong code", () => {
    const hash = hashOtp(email, otp, SECRET);
    expect(verifyOtpHash(email, "654321", hash, SECRET)).toBe(false);
  });

  it("is domain-separated by normalized email", () => {
    const hash = hashOtp("user@example.com", otp, SECRET);
    expect(verifyOtpHash("other@example.com", otp, hash, SECRET)).toBe(false);
    expect(verifyOtpHash("user@example.com", otp, hash, "different-secret")).toBe(false);
  });

  it("normalizes email case/whitespace identically for hash and verify", () => {
    const hash = hashOtp("  USER@EXAMPLE.COM ", otp, SECRET);
    expect(verifyOtpHash("user@example.com", otp, hash, SECRET)).toBe(true);
  });

  it("rejects malformed expected hashes without throwing", () => {
    expect(verifyOtpHash(email, otp, "", SECRET)).toBe(false);
    expect(verifyOtpHash(email, otp, "not-hex", SECRET)).toBe(false);
    expect(verifyOtpHash(email, otp, "a".repeat(63), SECRET)).toBe(false);
    expect(verifyOtpHash(email, otp, "g".repeat(64), SECRET)).toBe(false);
  });
});

describe("hashRateLimitKey", () => {
  it("never stores the raw key and is deterministic per secret", () => {
    const hash = hashRateLimitKey("203.0.113.7", SECRET);
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hash).not.toContain("203.0.113.7");
    expect(hashRateLimitKey("203.0.113.7", SECRET)).toBe(hash);
    expect(hashRateLimitKey("203.0.113.7", "other")).not.toBe(hash);
    expect(hashRateLimitKey("198.51.100.9", SECRET)).not.toBe(hash);
  });
});

describe("parseEncryptionKey", () => {
  it("accepts 64-char hex (any case)", () => {
    expect(parseEncryptionKey(KEY_HEX)).toEqual(KEY);
    expect(parseEncryptionKey(KEY_HEX.toUpperCase())).toEqual(KEY);
    expect(parseEncryptionKey(`  ${KEY_HEX}  `)).toEqual(KEY);
  });

  it("accepts base64 that decodes to exactly 32 bytes", () => {
    const b64 = randomBytes(32).toString("base64");
    const parsed = parseEncryptionKey(b64);
    expect(parsed.length).toBe(32);
    expect(parsed.toString("base64")).toBe(b64);
  });

  it("accepts unpadded base64 of 32 bytes", () => {
    const b64url = randomBytes(32).toString("base64url");
    expect(parseEncryptionKey(b64url).length).toBe(32);
  });

  it("rejects invalid lengths, characters, and empty input", () => {
    expect(() => parseEncryptionKey("")).toThrow();
    expect(() => parseEncryptionKey("   ")).toThrow();
    expect(() => parseEncryptionKey("a".repeat(63))).toThrow();
    expect(() => parseEncryptionKey("a".repeat(65))).toThrow();
    expect(() => parseEncryptionKey("g".repeat(64))).toThrow();
    expect(() => parseEncryptionKey("z".repeat(44))).toThrow(); // decodes to 33 bytes
    expect(() => parseEncryptionKey("a".repeat(42))).toThrow(); // decodes to 31 bytes
    expect(() => parseEncryptionKey("not a key!!!")).toThrow();
  });
});

describe("encryptPendingPassword / decryptPendingPassword", () => {
  it("round-trips ASCII and Unicode passwords", () => {
    for (const pw of ["password123", "pässwörd🔑 ünïcode", "x".repeat(500)]) {
      const payload = encryptPendingPassword(EMAIL, pw, KEY);
      expect(payload.startsWith("v1.")).toBe(true);
      expect(payload).not.toContain(pw);
      expect(decryptPendingPassword(EMAIL, payload, KEY)).toBe(pw);
    }
  });

  it("uses a random IV per encryption", () => {
    const a = encryptPendingPassword(EMAIL, "same-password", KEY);
    const b = encryptPendingPassword(EMAIL, "same-password", KEY);
    expect(a).not.toBe(b);
    expect(a.split(".")[1]).not.toBe(b.split(".")[1]);
  });

  it("rejects tampered ciphertext, tag, and IV", () => {
    const payload = encryptPendingPassword(EMAIL, "password123", KEY);
    const parts = payload.split(".");
    // Flip a middle base64url char — avoids the pad-bit tail of the last char.
    const flip = (s: string) => {
      const i = Math.floor(s.length / 2);
      return s.slice(0, i) + (s[i] === "A" ? "B" : "A") + s.slice(i + 1);
    };

    const badCt = [...parts];
    badCt[3] = flip(parts[3]);
    expect(() => decryptPendingPassword(EMAIL, badCt.join("."), KEY)).toThrow();

    const badTag = [...parts];
    badTag[2] = flip(parts[2]);
    expect(() => decryptPendingPassword(EMAIL, badTag.join("."), KEY)).toThrow();

    const badIv = [...parts];
    badIv[1] = flip(parts[1]);
    expect(() => decryptPendingPassword(EMAIL, badIv.join("."), KEY)).toThrow();
  });

  it("rejects a wrong key", () => {
    const payload = encryptPendingPassword(EMAIL, "password123", KEY);
    const otherKey = randomBytes(32);
    expect(() => decryptPendingPassword(EMAIL, payload, otherKey)).toThrow();
  });

  it("binds ciphertext to the normalized email via AAD", () => {
    const payload = encryptPendingPassword("User@Example.com", "password123", KEY);
    // Same normalized email decrypts...
    expect(decryptPendingPassword("  USER@example.COM ", payload, KEY)).toBe("password123");
    // ...a different email does not.
    expect(() => decryptPendingPassword("other@example.com", payload, KEY)).toThrow();
  });

  it("rejects bad version prefix and malformed payloads", () => {
    const payload = encryptPendingPassword(EMAIL, "password123", KEY);
    expect(() => decryptPendingPassword(EMAIL, payload.replace(/^v1/, "v2"), KEY)).toThrow();
    expect(() => decryptPendingPassword(EMAIL, "", KEY)).toThrow();
    expect(() => decryptPendingPassword(EMAIL, "v1.only.three", KEY)).toThrow();
    expect(() => decryptPendingPassword(EMAIL, "v1.a.b.c.d", KEY)).toThrow();
  });

  it("buildPasswordAad is deterministic and email-bound", () => {
    const aad = buildPasswordAad("  USER@EXAMPLE.COM ");
    expect(aad.toString("utf8")).toBe(
      "poolnote:signup-password:v1:user@example.com"
    );
    expect(buildPasswordAad("user@example.com")).toEqual(aad);
    expect(buildPasswordAad("other@example.com")).not.toEqual(aad);
  });
});
