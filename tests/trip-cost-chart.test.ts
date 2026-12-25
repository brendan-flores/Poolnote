import { describe, expect, it } from "vitest";
import { computeTripCostPie } from "@/lib/trip-cost-chart";

describe("computeTripCostPie", () => {
  it("Moalboal fixture: 68/32 split with raw-ratio geometry", () => {
    const pie = computeTripCostPie(850000, 400000);
    expect(pie.mode).toBe("split");
    expect(pie.potPct).toBe(68);
    expect(pie.oopPct).toBe(32);
    expect(pie.potRatio).toBeCloseTo(0.68, 10);
    expect(pie.endpoint).toEqual({ x: 8.38, y: 69.59 });
    expect(pie.potPath).toBe("M 50 50 L 50 4 A 46 46 0 1 1 8.38 69.59 Z");
    expect(pie.oopPath).toBe("M 50 50 L 8.38 69.59 A 46 46 0 0 1 50 4 Z");
  });

  it("zero total renders empty mode", () => {
    const pie = computeTripCostPie(0, 0);
    expect(pie.mode).toBe("empty");
    expect(pie.potPct).toBe(0);
    expect(pie.oopPct).toBe(0);
    expect(pie.potPath).toBe("");
    expect(pie.oopPath).toBe("");
  });

  it("100% From Fund renders pot-only", () => {
    const pie = computeTripCostPie(500000, 0);
    expect(pie.mode).toBe("pot-only");
    expect(pie.potPct).toBe(100);
    expect(pie.oopPct).toBe(0);
  });

  it("100% Out-of-Pocket renders oop-only", () => {
    const pie = computeTripCostPie(0, 500000);
    expect(pie.mode).toBe("oop-only");
    expect(pie.potPct).toBe(0);
    expect(pie.oopPct).toBe(100);
  });

  it("exact 50/50 split uses small arcs and bottom endpoint", () => {
    const pie = computeTripCostPie(250000, 250000);
    expect(pie.mode).toBe("split");
    expect(pie.potPct).toBe(50);
    expect(pie.oopPct).toBe(50);
    expect(pie.endpoint).toEqual({ x: 50, y: 96 });
    expect(pie.potPath).toContain("A 46 46 0 0 1 50 96 Z");
    expect(pie.oopPath).toContain("A 46 46 0 0 1 50 4 Z");
  });

  it("fractional 1/3 split angles from raw ratio, not rounded pct", () => {
    const pie = computeTripCostPie(100000, 200000);
    expect(pie.mode).toBe("split");
    expect(pie.potPct).toBe(33);
    expect(pie.oopPct).toBe(67);
    expect(pie.potPct + pie.oopPct).toBe(100);
    // theta = (1/3) * 2π → endpoint (89.84, 73); a rounded 33% would differ.
    expect(pie.endpoint).toEqual({ x: 89.84, y: 73 });
    expect(pie.potRatio).toBeCloseTo(1 / 3, 10);
  });

  it("half-percent rounding edge keeps pct sum at 100", () => {
    const pie = computeTripCostPie(335, 665);
    expect(pie.mode).toBe("split");
    expect(pie.potPct).toBe(34);
    expect(pie.oopPct).toBe(66);
    expect(pie.potPct + pie.oopPct).toBe(100);
    // Angle still reflects the exact 0.335 ratio.
    expect(pie.potRatio).toBeCloseTo(0.335, 10);
    expect(pie.endpoint).toEqual({ x: 89.59, y: 73.42 });
  });

  it("degenerate tiny pot ratio falls back to dominant circle", () => {
    const pie = computeTripCostPie(1, 100000000);
    expect(pie.mode).toBe("oop-only");
    expect(pie.potPct).toBe(0);
    expect(pie.oopPct).toBe(100);
    expect(Number.isNaN(pie.endpoint.x)).toBe(false);
    expect(pie.potPath).toBe("");
    expect(pie.oopPath).toBe("");
  });

  it("degenerate tiny oop ratio falls back to dominant circle", () => {
    const pie = computeTripCostPie(100000000, 1);
    expect(pie.mode).toBe("pot-only");
    expect(pie.potPct).toBe(100);
    expect(pie.oopPct).toBe(0);
    expect(Number.isNaN(pie.endpoint.x)).toBe(false);
  });

  it("negative and non-finite inputs clamp safely", () => {
    const pie = computeTripCostPie(-500, Number.NaN);
    expect(pie.mode).toBe("empty");
    expect(pie.potPct).toBe(0);
    expect(pie.oopPct).toBe(0);

    const clamped = computeTripCostPie(-100, 200);
    expect(clamped.mode).toBe("oop-only");
    expect(clamped.potPct).toBe(0);
    expect(clamped.oopPct).toBe(100);
  });
});
