export type TripCostPieMode = "empty" | "pot-only" | "oop-only" | "split";

export interface TripCostPie {
  mode: TripCostPieMode;
  potPct: number;
  oopPct: number;
  /** Raw pot fraction of total (0..1), unclamped by display rounding. */
  potRatio: number;
  /** Clockwise endpoint of the From Fund slice on the 12-o'clock start. */
  endpoint: { x: number; y: number };
  /** SVG path for the From Fund slice; empty unless mode === "split". */
  potPath: string;
  /** SVG path for the Out-of-Pocket slice; empty unless mode === "split". */
  oopPath: string;
}

const CX = 50;
const CY = 50;
const RADIUS = 46;
const START_X = 50;
const START_Y = 4;

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function clampCents(value: number): number {
  return Number.isFinite(value) ? Math.max(0, value) : 0;
}

/**
 * Geometry for the Total Trip Cost split pie (viewBox "0 0 100 100").
 * Slice angles are driven by the raw pot/total ratio — not the rounded
 * display percentages — so visual proportions match real amounts.
 * Endpoint coordinates are rounded to 2 decimals for deterministic
 * SSR/client markup (no hydration mismatches).
 */
export function computeTripCostPie(potCents: number, oopCents: number): TripCostPie {
  const pot = clampCents(potCents);
  const oop = clampCents(oopCents);
  const total = pot + oop;

  if (total <= 0) {
    return {
      mode: "empty",
      potPct: 0,
      oopPct: 0,
      potRatio: 0,
      endpoint: { x: START_X, y: START_Y },
      potPath: "",
      oopPath: "",
    };
  }

  if (oop <= 0) {
    return {
      mode: "pot-only",
      potPct: 100,
      oopPct: 0,
      potRatio: 1,
      endpoint: { x: START_X, y: START_Y },
      potPath: "",
      oopPath: "",
    };
  }

  if (pot <= 0) {
    return {
      mode: "oop-only",
      potPct: 0,
      oopPct: 100,
      potRatio: 0,
      endpoint: { x: START_X, y: START_Y },
      potPath: "",
      oopPath: "",
    };
  }

  const potRatio = pot / total;
  const potPct = Math.round(potRatio * 100);
  const oopPct = 100 - potPct;

  const theta = potRatio * Math.PI * 2;
  const x = round2(CX + RADIUS * Math.sin(theta));
  const y = round2(CY - RADIUS * Math.cos(theta));

  // Degenerate ratios (e.g. 1 cent vs 100,000,000) round the endpoint back
  // onto the 12-o'clock start, which would emit an invalid zero-length arc.
  // Fall back to a solid dominant-category circle; legend still shows the
  // real (rounded) percentages and amounts.
  if (x === START_X && y === START_Y) {
    const dominantIsPot = potRatio > 0.5;
    return {
      mode: dominantIsPot ? "pot-only" : "oop-only",
      potPct,
      oopPct,
      potRatio,
      endpoint: { x: START_X, y: START_Y },
      potPath: "",
      oopPath: "",
    };
  }

  const largeArcPot = potRatio > 0.5 ? 1 : 0;
  const largeArcOop = 1 - potRatio > 0.5 ? 1 : 0;

  return {
    mode: "split",
    potPct,
    oopPct,
    potRatio,
    endpoint: { x, y },
    potPath: `M ${CX} ${CY} L ${START_X} ${START_Y} A ${RADIUS} ${RADIUS} 0 ${largeArcPot} 1 ${x} ${y} Z`,
    oopPath: `M ${CX} ${CY} L ${x} ${y} A ${RADIUS} ${RADIUS} 0 ${largeArcOop} 1 ${START_X} ${START_Y} Z`,
  };
}
