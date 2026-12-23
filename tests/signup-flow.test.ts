import { describe, it, expect } from "vitest";
import { maskEmail } from "@/lib/auth/resetFlow";
import {
  formatCountdown,
  getRemainingCooldownSeconds,
  isRateLimitError,
  PENDING_SIGNUP_EMAIL_KEY,
  SIGNUP_COOLDOWN_SECONDS,
  SIGNUP_COOLDOWN_UNTIL_KEY,
} from "@/lib/auth/signupFlow";

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

describe("signupFlow constants", () => {
  it("uses distinct sessionStorage keys from the reset flow", () => {
    expect(PENDING_SIGNUP_EMAIL_KEY).toBe("poolnote_pending_signup_email");
    expect(SIGNUP_COOLDOWN_UNTIL_KEY).toBe("poolnote_signup_cooldown_until");
    expect(SIGNUP_COOLDOWN_SECONDS).toBe(60);
  });
});

// ---------------------------------------------------------------------------
// maskEmail (re-exported from resetFlow)
// ---------------------------------------------------------------------------

describe("maskEmail", () => {
  it("masks the local part, keeping first char and domain", () => {
    expect(maskEmail("carla@gmail.com")).toBe("c***@gmail.com");
    expect(maskEmail("a@b.co")).toBe("a***@b.co");
  });

  it("returns *** when there is no @ or it is at index 0", () => {
    expect(maskEmail("noatsign")).toBe("***");
    expect(maskEmail("@domain.com")).toBe("***");
  });

  it("handles empty domain after @", () => {
    expect(maskEmail("user@")).toBe("u***");
  });
});

// ---------------------------------------------------------------------------
// formatCountdown
// ---------------------------------------------------------------------------

describe("formatCountdown", () => {
  it("formats seconds as m:ss", () => {
    expect(formatCountdown(0)).toBe("0:00");
    expect(formatCountdown(5)).toBe("0:05");
    expect(formatCountdown(59)).toBe("0:59");
    expect(formatCountdown(60)).toBe("1:00");
    expect(formatCountdown(61)).toBe("1:01");
    expect(formatCountdown(125)).toBe("2:05");
  });

  it("clamps negative values to 0", () => {
    expect(formatCountdown(-1)).toBe("0:00");
    expect(formatCountdown(-100)).toBe("0:00");
  });

  it("floors fractional seconds", () => {
    expect(formatCountdown(5.9)).toBe("0:05");
    expect(formatCountdown(59.9)).toBe("0:59");
  });

  it("handles values >= 60 seconds", () => {
    expect(formatCountdown(3600)).toBe("60:00");
    expect(formatCountdown(3661)).toBe("61:01");
  });
});

// ---------------------------------------------------------------------------
// getRemainingCooldownSeconds
// ---------------------------------------------------------------------------

describe("getRemainingCooldownSeconds", () => {
  it("returns 0 for null cooldownUntil", () => {
    expect(getRemainingCooldownSeconds(null, 1000)).toBe(0);
  });

  it("returns 0 for non-finite cooldownUntil", () => {
    expect(getRemainingCooldownSeconds(NaN, 1000)).toBe(0);
    expect(getRemainingCooldownSeconds(Infinity, 1000)).toBe(0);
  });

  it("returns full duration for a future cooldown", () => {
    const now = 1_000_000;
    const until = now + 60_000; // 60s in the future
    expect(getRemainingCooldownSeconds(until, now)).toBe(60);
  });

  it("returns partial remaining for a partially elapsed cooldown", () => {
    const now = 1_000_000;
    const until = now + 30_500; // 30.5s remaining
    expect(getRemainingCooldownSeconds(until, now)).toBe(31); // ceil
  });

  it("returns 0 for a past cooldown", () => {
    const now = 1_000_000;
    const until = now - 5_000; // 5s ago
    expect(getRemainingCooldownSeconds(until, now)).toBe(0);
  });

  it("returns 0 when cooldownUntil equals now", () => {
    expect(getRemainingCooldownSeconds(1000, 1000)).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// isRateLimitError
// ---------------------------------------------------------------------------

describe("isRateLimitError", () => {
  it("returns false for null/undefined", () => {
    expect(isRateLimitError(null)).toBe(false);
    expect(isRateLimitError(undefined)).toBe(false);
  });

  it("returns true for HTTP status 429", () => {
    expect(isRateLimitError({ status: 429, message: "whatever" })).toBe(true);
  });

  it("returns false for non-429 status codes", () => {
    expect(isRateLimitError({ status: 400, message: "bad request" })).toBe(false);
    expect(isRateLimitError({ status: 500, message: "server error" })).toBe(false);
    expect(isRateLimitError({ status: 401, message: "unauthorized" })).toBe(false);
  });

  it("returns true when message contains 'rate' (case-insensitive)", () => {
    expect(isRateLimitError({ message: "Rate limit exceeded" })).toBe(true);
    expect(isRateLimitError({ message: "rate limit" })).toBe(true);
    expect(isRateLimitError({ message: "RATE LIMIT" })).toBe(true);
  });

  it("returns true when message contains 'too many' (case-insensitive)", () => {
    expect(isRateLimitError({ message: "Too many requests" })).toBe(true);
    expect(isRateLimitError({ message: "too many attempts" })).toBe(true);
    expect(isRateLimitError({ message: "TOO MANY" })).toBe(true);
  });

  it("returns false for unrelated errors", () => {
    expect(isRateLimitError({ message: "Invalid OTP" })).toBe(false);
    expect(isRateLimitError({ message: "Email not confirmed" })).toBe(false);
    expect(isRateLimitError({ message: "" })).toBe(false);
  });

  it("returns true when both status 429 and message present", () => {
    expect(isRateLimitError({ status: 429, message: "Too many requests" })).toBe(true);
  });
});
