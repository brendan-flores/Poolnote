import { describe, expect, it } from "vitest";
import { cn } from "@/lib/utils";

const CUSTOM_FONT_SIZES = [
  "display-lg",
  "headline-lg",
  "headline-md",
  "title-md",
  "title-sm",
  "body-md",
  "body-sm",
  "label-md",
  "label-sm",
  "mono-sm",
] as const;

const TEXT_COLORS = [
  "text-positive",
  "text-warning",
  "text-on-surface",
  "text-on-surface-muted",
  "text-accent",
  "text-destructive",
] as const;

describe("cn custom font-size tokens", () => {
  for (const size of CUSTOM_FONT_SIZES) {
    for (const color of TEXT_COLORS) {
      it(`preserves ${size} when merged with ${color}`, () => {
        const merged = cn(`font-label ${size} font-semibold`, color);
        expect(merged).toContain(size);
        expect(merged).toContain(color);
      });
    }
  }

  it("still overrides conflicting font sizes", () => {
    expect(cn("text-label-md", "text-body-sm")).toBe("text-body-sm");
    expect(cn("text-sm", "text-base")).toBe("text-base");
  });
});
