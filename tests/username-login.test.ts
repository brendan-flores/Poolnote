import { describe, expect, it } from "vitest";
import {
  classifyLoginIdentifier,
  normalizeUsername,
  validateUsername,
} from "@/lib/validation";

describe("normalizeUsername", () => {
  it("trims, strips leading @, and lowercases", () => {
    expect(normalizeUsername("  @Carla_S  ")).toBe("carla_s");
    expect(normalizeUsername("@@Bob")).toBe("bob");
    expect(normalizeUsername("plain_name")).toBe("plain_name");
  });
});

describe("validateUsername", () => {
  it("accepts valid usernames and returns normalized value", () => {
    expect(validateUsername("carla_s")).toEqual({ ok: true, value: "carla_s" });
    expect(validateUsername("@CARLA_S")).toEqual({ ok: true, value: "carla_s" });
    expect(validateUsername("a1_b")).toEqual({ ok: true, value: "a1_b" });
    expect(validateUsername("x".repeat(24))).toEqual({ ok: true, value: "x".repeat(24) });
  });

  it("rejects usernames that are too short or too long", () => {
    expect(validateUsername("ab")).toEqual({
      ok: false,
      error: "Username must be 3–24 characters.",
    });
    expect(validateUsername("x".repeat(25))).toEqual({
      ok: false,
      error: "Username must be 3–24 characters.",
    });
    expect(validateUsername("@")).toEqual({
      ok: false,
      error: "Username must be 3–24 characters.",
    });
  });

  it("rejects invalid characters, spaces, and hyphens", () => {
    for (const bad of ["carla s", "car-la", "carla.s", "carla!", "ünïcode"]) {
      expect(validateUsername(bad)).toEqual({
        ok: false,
        error: "Usernames can only use lowercase letters, numbers, and underscores.",
      });
    }
  });
});

describe("classifyLoginIdentifier", () => {
  it("classifies emails", () => {
    expect(classifyLoginIdentifier("  You@Example.COM ")).toEqual({
      type: "email",
      value: "you@example.com",
    });
  });

  it("classifies @-prefixed and bare usernames", () => {
    expect(classifyLoginIdentifier("@Carla_S")).toEqual({
      type: "username",
      value: "carla_s",
    });
    expect(classifyLoginIdentifier("carla_s")).toEqual({
      type: "username",
      value: "carla_s",
    });
  });

  it("rejects invalid identifiers", () => {
    expect(classifyLoginIdentifier("")).toEqual({
      type: "invalid",
      error: "Enter your email or username.",
    });
    expect(classifyLoginIdentifier("   ")).toEqual({
      type: "invalid",
      error: "Enter your email or username.",
    });
    expect(classifyLoginIdentifier("not-an-email@")).toEqual({
      type: "invalid",
      error: "Enter a valid email address.",
    });
    expect(classifyLoginIdentifier("ab")).toEqual({
      type: "invalid",
      error: "Enter a valid email or username.",
    });
    expect(classifyLoginIdentifier("bad name")).toEqual({
      type: "invalid",
      error: "Enter a valid email or username.",
    });
  });
});
