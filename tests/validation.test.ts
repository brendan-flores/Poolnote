import { describe, expect, it } from "vitest";
import {
  MAX_ACCOUNT_LABEL_LENGTH,
  validateDestination,
  validatePaymentMethod,
} from "@/lib/validation";

describe("validatePaymentMethod", () => {
  it("trims and accepts free-form payment methods", () => {
    expect(validatePaymentMethod("  UnionBank  ")).toEqual({ ok: true, value: "UnionBank" });
    expect(validatePaymentMethod("Bank Transfer")).toEqual({ ok: true, value: "Bank Transfer" });
  });

  it("rejects empty and oversized values", () => {
    expect(validatePaymentMethod("   ")).toEqual({ ok: false, error: "Payment method is required." });
    expect(validatePaymentMethod("x".repeat(MAX_ACCOUNT_LABEL_LENGTH + 1))).toEqual({
      ok: false,
      error: `Payment method must be ${MAX_ACCOUNT_LABEL_LENGTH} characters or fewer.`,
    });
  });
});

describe("validateDestination", () => {
  it("trims provided destinations", () => {
    expect(validateDestination("  BPI  ")).toEqual({ ok: true, value: "BPI" });
  });

  it("allows null/undefined as absent", () => {
    expect(validateDestination(null)).toEqual({ ok: true, value: null });
    expect(validateDestination(undefined)).toEqual({ ok: true, value: null });
  });

  it("rejects empty and oversized strings", () => {
    expect(validateDestination("")).toEqual({ ok: false, error: "Destination is required." });
    expect(validateDestination("x".repeat(MAX_ACCOUNT_LABEL_LENGTH + 1))).toEqual({
      ok: false,
      error: `Destination must be ${MAX_ACCOUNT_LABEL_LENGTH} characters or fewer.`,
    });
  });
});
