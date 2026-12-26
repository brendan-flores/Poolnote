import { describe, expect, it } from "vitest";
import {
  formatFundLocationLabel,
  isRegisteredMember,
  reconcileFundAccountLink,
  resolveHolderDisplay,
  summarizeTopFundHolder,
  validateHolderName,
} from "@/lib/validation";
import type { OutingMember } from "@/types/database";

const gab: OutingMember = {
  id: "m1",
  outing_id: "o1",
  name: "Gab",
  user_id: "u1",
  username: "gab_t",
  is_guest: false,
  sort_order: 0,
  created_at: "2026-01-01T00:00:00Z",
};

const tito: OutingMember = {
  id: "m2",
  outing_id: "o1",
  name: "Tito Boy",
  user_id: null,
  username: null,
  is_guest: true,
  sort_order: 1,
  created_at: "2026-01-01T00:00:00Z",
};

const membersById = new Map([[gab.id, gab], [tito.id, tito]]);

describe("validateHolderName", () => {
  it("normalizes empty input to null", () => {
    expect(validateHolderName(null)).toEqual({ ok: true, value: null });
    expect(validateHolderName(undefined)).toEqual({ ok: true, value: null });
    expect(validateHolderName("   ")).toEqual({ ok: true, value: null });
  });

  it("trims and accepts 1–80 chars", () => {
    expect(validateHolderName("  Gab  ")).toEqual({ ok: true, value: "Gab" });
    expect(validateHolderName("x".repeat(80))).toEqual({ ok: true, value: "x".repeat(80) });
  });

  it("rejects names over 80 chars", () => {
    const res = validateHolderName("x".repeat(81));
    expect(res.ok).toBe(false);
  });
});

describe("resolveHolderDisplay", () => {
  it("resolves a linked member with username", () => {
    const res = resolveHolderDisplay({ holder_member_id: "m1" }, membersById);
    expect(res).toEqual({ label: "Gab", username: "gab_t", member: gab });
  });

  it("resolves a guest member without username", () => {
    const res = resolveHolderDisplay({ holder_member_id: "m2" }, membersById);
    expect(res).toEqual({ label: "Tito Boy", username: null, member: tito });
  });

  it("falls back to free-text holder_name", () => {
    const res = resolveHolderDisplay({ holder_name: "  Tito Boy ", holder_member_id: null }, membersById);
    expect(res).toEqual({ label: "Tito Boy", username: null, member: null });
  });

  it("returns null when nothing is set", () => {
    expect(resolveHolderDisplay({}, membersById)).toBeNull();
    expect(resolveHolderDisplay({ holder_member_id: "missing", holder_name: null }, membersById)).toBeNull();
  });
});

describe("formatFundLocationLabel", () => {
  it("joins account and holder with a middot", () => {
    expect(formatFundLocationLabel("BPI", "Gab")).toBe("BPI · Gab");
    expect(formatFundLocationLabel("BPI", null)).toBe("BPI");
    expect(formatFundLocationLabel("", "Gab")).toBe("Gab");
    expect(formatFundLocationLabel("  ", "  ")).toBe("");
  });
});

describe("summarizeTopFundHolder", () => {
  it("returns null with no holder/destination data", () => {
    expect(summarizeTopFundHolder([{ amount_cents: 1000 }], [gab])).toBeNull();
    expect(summarizeTopFundHolder([], [gab])).toBeNull();
  });

  it("summarizes the largest pooled holder+location bucket", () => {
    const res = summarizeTopFundHolder(
      [
        { amount_cents: 500000, destination: "BPI", holder_member_id: "m1", holder_name: null },
        { amount_cents: 200000, destination: "BPI", holder_member_id: null, holder_name: "Tito Boy" },
        { amount_cents: 100000, destination: "GCash", holder_member_id: null, holder_name: "Tito Boy" },
      ],
      [gab, tito]
    );
    expect(res).toBe("Held by Gab in BPI");
  });

  it("handles holder-only and location-only buckets", () => {
    expect(
      summarizeTopFundHolder(
        [{ amount_cents: 1000, destination: null, holder_member_id: "m2", holder_name: null }],
        [tito]
      )
    ).toBe("Held by Tito Boy");
    expect(
      summarizeTopFundHolder(
        [{ amount_cents: 1000, destination: "Maya", holder_member_id: null, holder_name: null }],
        []
      )
    ).toBe("Held in Maya");
  });
});

describe("reconcileFundAccountLink", () => {
  it("keeps the link when destination matches the account label", () => {
    expect(
      reconcileFundAccountLink({
        fundAccountId: "a1",
        destination: "bpi",
        accountLabel: "  BPI  ",
      })
    ).toEqual({ fundAccountId: "a1", destination: "bpi" });
  });

  it("derives destination from the account label when omitted", () => {
    expect(
      reconcileFundAccountLink({
        fundAccountId: "a1",
        destination: "",
        accountLabel: "  BPI  ",
      })
    ).toEqual({ fundAccountId: "a1", destination: "BPI" });
  });

  it("clears the link but preserves an explicit differing destination", () => {
    expect(
      reconcileFundAccountLink({
        fundAccountId: "a1",
        destination: "Maya wallet",
        accountLabel: "BPI",
      })
    ).toEqual({ fundAccountId: null, destination: "Maya wallet" });
  });

  it("is a no-op without a fund account", () => {
    expect(
      reconcileFundAccountLink({
        fundAccountId: null,
        destination: "GCash",
        accountLabel: "BPI",
      })
    ).toEqual({ fundAccountId: null, destination: "GCash" });
  });
});

describe("isRegisteredMember sanity for holder flows", () => {
  it("distinguishes registered vs guest members", () => {
    expect(isRegisteredMember(gab)).toBe(true);
    expect(isRegisteredMember(tito)).toBe(false);
    expect(isRegisteredMember({ user_id: null, is_guest: true })).toBe(false);
    expect(isRegisteredMember({ is_guest: false })).toBe(true);
  });
});
