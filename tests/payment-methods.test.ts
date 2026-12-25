import { describe, expect, it } from "vitest";
import { paymentMethodLabel } from "@/lib/payment-methods";
import type { PaymentMethod } from "@/types/database";

describe("paymentMethodLabel", () => {
  it("uses the short ledger label for bank transfers", () => {
    expect(paymentMethodLabel("Bank Transfer")).toBe("Bank");
  });

  it("preserves the other payment method labels", () => {
    const cases: [PaymentMethod, string][] = [
      ["GCash", "GCash"],
      ["Maya", "Maya"],
      ["Cash", "Cash"],
      ["Other", "Other"],
    ];
    for (const [method, label] of cases) {
      expect(paymentMethodLabel(method)).toBe(label);
    }
  });

  it("passes through custom bank/e-wallet labels trimmed", () => {
    expect(paymentMethodLabel("  UnionBank  ")).toBe("UnionBank");
    expect(paymentMethodLabel("BPI")).toBe("BPI");
    expect(paymentMethodLabel("GCash")).toBe("GCash");
  });
});
