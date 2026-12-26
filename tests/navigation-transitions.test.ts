import { describe, it, expect } from "vitest";
import {
  NAV_TRANSITION_TYPES,
  getNavTransitionTypes,
  getNavPushOptions,
} from "@/lib/navigation-transitions";

describe("NAV_TRANSITION_TYPES", () => {
  it("exposes forward and back type names", () => {
    expect(NAV_TRANSITION_TYPES.forward).toBe("nav-forward");
    expect(NAV_TRANSITION_TYPES.back).toBe("nav-back");
  });
});

describe("getNavTransitionTypes", () => {
  it("returns a non-empty array for forward", () => {
    const types = getNavTransitionTypes("forward");
    expect(types).toHaveLength(1);
    expect(types[0]).toBe("nav-forward");
  });

  it("returns a non-empty array for back", () => {
    const types = getNavTransitionTypes("back");
    expect(types).toHaveLength(1);
    expect(types[0]).toBe("nav-back");
  });

  it("forward and back produce distinct types", () => {
    expect(getNavTransitionTypes("forward")).not.toEqual(getNavTransitionTypes("back"));
  });
});

describe("getNavPushOptions", () => {
  it("matches the NavigateOptions shape for forward", () => {
    expect(getNavPushOptions("forward")).toEqual({
      scroll: true,
      transitionTypes: ["nav-forward"],
    });
  });

  it("matches the NavigateOptions shape for back", () => {
    expect(getNavPushOptions("back")).toEqual({
      scroll: false,
      transitionTypes: ["nav-back"],
    });
  });
});
