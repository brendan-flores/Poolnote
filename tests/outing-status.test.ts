import { describe, it, expect } from "vitest";
import { getOutingSettlementState } from "@/lib/outing-status";

describe("getOutingSettlementState", () => {
  it("not settled, no manual flag → offers Mark as Settled", () => {
    expect(getOutingSettlementState(null, false)).toEqual({
      isSettled: false,
      action: "mark_settled",
    });
  });

  it("manual settled_at → settled, offers Undo Settlement", () => {
    expect(getOutingSettlementState("2026-12-24T00:00:00.000Z", false)).toEqual({
      isSettled: true,
      action: "undo_settlement",
    });
  });

  it("auto-settled only → settled badge, no settlement action", () => {
    expect(getOutingSettlementState(null, true)).toEqual({
      isSettled: true,
      action: "none",
    });
  });

  it("manual + auto-settled → settled, offers Undo Settlement", () => {
    expect(getOutingSettlementState("2026-12-24T00:00:00.000Z", true)).toEqual({
      isSettled: true,
      action: "undo_settlement",
    });
  });
});
