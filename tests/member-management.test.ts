import { describe, expect, it } from "vitest";
import {
  formatMemberDisplayName,
  isRegisteredMember,
  validateMemberDrafts,
} from "@/lib/validation";
import { isJoinedActivityCandidate } from "@/lib/joined-outings";

const UID_A = "11111111-1111-4111-8111-111111111111";
const UID_B = "22222222-2222-4222-8222-222222222222";

describe("isRegisteredMember", () => {
  it("returns true when user_id is set", () => {
    expect(isRegisteredMember({ user_id: UID_A })).toBe(true);
  });

  it("returns false when user_id is explicitly null", () => {
    expect(isRegisteredMember({ user_id: null })).toBe(false);
  });

  it("falls back to is_guest when user_id is undefined (public snapshot)", () => {
    expect(isRegisteredMember({ is_guest: true })).toBe(false);
    expect(isRegisteredMember({ is_guest: false })).toBe(true);
  });
});

describe("formatMemberDisplayName", () => {
  it("shows only the first name token for registered members (user_id)", () => {
    expect(
      formatMemberDisplayName({ name: "Brendan Emmanuel Flores", user_id: UID_A })
    ).toBe("Brendan");
  });

  it("shows only the first name token for registered members (public is_guest shape)", () => {
    expect(
      formatMemberDisplayName({ name: "Brendan Emmanuel Flores", is_guest: false })
    ).toBe("Brendan");
  });

  it("keeps single-word and @username names intact for registered members", () => {
    expect(formatMemberDisplayName({ name: "@brendan", user_id: UID_A })).toBe("@brendan");
    expect(formatMemberDisplayName({ name: "Cher", user_id: UID_A })).toBe("Cher");
  });

  it("trims extra whitespace before taking the first token", () => {
    expect(
      formatMemberDisplayName({ name: "  Brendan   Emmanuel Flores  ", user_id: UID_A })
    ).toBe("Brendan");
  });

  it("keeps the full trimmed name for guests", () => {
    expect(
      formatMemberDisplayName({ name: "  Juan Dela Cruz ", user_id: null, is_guest: true })
    ).toBe("Juan Dela Cruz");
  });

  it("falls back to 'Member' for empty names", () => {
    expect(formatMemberDisplayName({ name: "   ", user_id: null })).toBe("Member");
  });
});

describe("validateMemberDrafts", () => {
  it("trims names and keeps registered users and guests", () => {
    const res = validateMemberDrafts([
      { name: "  Carla  ", user_id: UID_A, username: "carla_s" },
      { name: "Bea", user_id: null },
    ]);
    expect(res).toEqual({
      ok: true,
      value: [
        { name: "Carla", user_id: UID_A, username: "carla_s" },
        { name: "Bea", user_id: null, username: null },
      ],
    });
  });

  it("rejects duplicate registered user_ids", () => {
    const res = validateMemberDrafts([
      { name: "Carla", user_id: UID_A },
      { name: "Carla Again", user_id: UID_A.toUpperCase() },
    ]);
    expect(res).toEqual({
      ok: false,
      error: "Each registered user can only be added once.",
    });
  });

  it("allows guests with the same name", () => {
    const res = validateMemberDrafts([
      { name: "Bea", user_id: null },
      { name: "bea", user_id: null },
    ]);
    expect(res.ok).toBe(true);
  });

  it("rejects invalid names and user_id formats", () => {
    expect(validateMemberDrafts([{ name: "   ", user_id: null }])).toEqual({
      ok: false,
      error: "Name is required.",
    });
    expect(validateMemberDrafts([{ name: "x".repeat(51), user_id: null }])).toEqual({
      ok: false,
      error: "Name must be 50 characters or fewer.",
    });
    expect(validateMemberDrafts([{ name: "Bea", user_id: "not-a-uuid" }])).toEqual({
      ok: false,
      error: "Invalid member account.",
    });
  });

  it("caps the list at 50 members", () => {
    const drafts = Array.from({ length: 51 }, (_, i) => ({
      name: `Guest ${i}`,
      user_id: null,
    }));
    expect(validateMemberDrafts(drafts)).toEqual({
      ok: false,
      error: "An outing can have at most 50 members.",
    });
  });
});

describe("isJoinedActivityCandidate", () => {
  it("includes outings owned by someone else that are not archived", () => {
    expect(
      isJoinedActivityCandidate({ owner_id: UID_B, is_archived: false }, UID_A)
    ).toBe(true);
  });

  it("excludes outings the user owns", () => {
    expect(
      isJoinedActivityCandidate({ owner_id: UID_A, is_archived: false }, UID_A)
    ).toBe(false);
  });

  it("excludes archived outings", () => {
    expect(
      isJoinedActivityCandidate({ owner_id: UID_B, is_archived: true }, UID_A)
    ).toBe(false);
  });
});
