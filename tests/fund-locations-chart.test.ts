import { describe, expect, it } from "vitest";
import { computeFundLocations } from "@/lib/fund-locations-chart";

describe("computeFundLocations", () => {
  it("returns empty mode when there are no pooled funds", () => {
    const chart = computeFundLocations([], []);
    expect(chart.mode).toBe("empty");
    expect(chart.totalCents).toBe(0);
    expect(chart.slices).toEqual([]);
  });

  it("renders a single named destination as a full ring", () => {
    const chart = computeFundLocations([{ amount_cents: 100000, destination: "BPI" }], []);
    expect(chart.mode).toBe("single");
    expect(chart.totalCents).toBe(100000);
    expect(chart.slices).toHaveLength(1);
    expect(chart.slices[0]).toMatchObject({
      label: "BPI",
      amountCents: 100000,
      percent: 100,
      ratio: 1,
      fillClass: "fill-accent",
      isUnspecified: false,
    });
    expect(chart.slices[0].path).toContain("A 46 46");
  });

  it("groups destinations case-insensitively and keeps unspecified last", () => {
    const chart = computeFundLocations(
      [
        { amount_cents: 100000, destination: "BPI" },
        { amount_cents: 200000, destination: "bpi" },
        { amount_cents: 100000, destination: "  BPI  " },
        { amount_cents: 100000, destination: "Maya" },
      ],
      []
    );
    expect(chart.mode).toBe("split");
    expect(chart.totalCents).toBe(500000);
    expect(chart.slices.map((slice) => slice.label)).toEqual(["BPI", "Maya"]);
    expect(chart.slices[0].amountCents).toBe(400000);
    expect(chart.slices[0].percent).toBe(80);
    expect(chart.slices[1].percent).toBe(20);
    expect(chart.slices.reduce((sum, slice) => sum + slice.percent, 0)).toBe(100);
  });

  it("aggregates blank destinations and coverages into Unspecified", () => {
    const chart = computeFundLocations(
      [
        { amount_cents: 500000, destination: "BPI" },
        { amount_cents: 300000, destination: "GCash" },
        { amount_cents: 200000, destination: null },
      ],
      [{ amount_cents: 100000 }]
    );
    expect(chart.mode).toBe("split");
    expect(chart.totalCents).toBe(1100000);
    expect(chart.slices.map((slice) => slice.label)).toEqual(["BPI", "GCash", "Unspecified"]);
    expect(chart.slices.map((slice) => slice.percent)).toEqual([46, 27, 27]);
    expect(chart.slices[2]).toMatchObject({
      amountCents: 300000,
      isUnspecified: true,
      fillClass: "fill-placeholder",
      dotClass: "bg-placeholder",
    });
  });

  it("rolls up destinations beyond the top slices into Other", () => {
    const chart = computeFundLocations(
      [
        { amount_cents: 500, destination: "Alpha" },
        { amount_cents: 400, destination: "Beta" },
        { amount_cents: 300, destination: "Gamma" },
        { amount_cents: 200, destination: "Delta" },
        { amount_cents: 100, destination: "Epsilon" },
      ],
      []
    );
    expect(chart.mode).toBe("split");
    expect(chart.slices.map((slice) => slice.label)).toEqual(["Alpha", "Beta", "Gamma", "Other"]);
    expect(chart.slices[3]).toMatchObject({ amountCents: 300, isOther: true, percent: 20 });
    expect(chart.slices.map((slice) => slice.percent)).toEqual([33, 27, 20, 20]);
  });

  it("renders coverage-only funds as a single Unspecified ring", () => {
    const chart = computeFundLocations([], [{ amount_cents: 50000 }]);
    expect(chart.mode).toBe("single");
    expect(chart.totalCents).toBe(50000);
    expect(chart.slices[0]).toMatchObject({
      label: "Unspecified",
      percent: 100,
      isUnspecified: true,
      fillClass: "fill-placeholder",
    });
  });
});
