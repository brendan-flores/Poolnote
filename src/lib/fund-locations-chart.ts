import type { Contribution, ContributionCoverage } from "@/types/database";

export type FundLocationMode = "empty" | "single" | "split";
export type FundLocationColor = "accent" | "pot-accent" | "positive" | "warning" | "placeholder";

export interface FundLocationSlice {
  key: string;
  label: string;
  amountCents: number;
  percent: number;
  ratio: number;
  path: string;
  fillClass: string;
  dotClass: string;
  isUnspecified: boolean;
  isOther: boolean;
}

export interface FundLocationsChart {
  mode: FundLocationMode;
  totalCents: number;
  slices: FundLocationSlice[];
}

const CX = 50;
const CY = 50;
const OUTER_R = 46;
const INNER_R = 25;
const MAX_VISIBLE_NAMED = 4;
const PALETTE: FundLocationColor[] = ["accent", "pot-accent", "positive", "warning"];
const COLOR_CLASSES: Record<FundLocationColor, { fill: string; dot: string }> = {
  accent: { fill: "fill-accent", dot: "bg-accent" },
  "pot-accent": { fill: "fill-pot-accent", dot: "bg-pot-accent" },
  positive: { fill: "fill-positive", dot: "bg-positive" },
  warning: { fill: "fill-warning", dot: "bg-warning" },
  placeholder: { fill: "fill-placeholder", dot: "bg-placeholder" },
};
const NEUTRAL_DESTINATIONS = new Set([
  "cash",
  "cash in hand",
  "coins & loose change",
  "safe deposit box",
]);

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function clampCents(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.floor(value));
}

function pointOnRing(angle: number, radius: number): string {
  const x = CX + radius * Math.sin(angle);
  const y = CY - radius * Math.cos(angle);
  return `${round2(x)} ${round2(y)}`;
}

const FULL_RING_PATH = [
  `M ${CX} ${CY - OUTER_R}`,
  `A ${OUTER_R} ${OUTER_R} 0 1 1 ${CX} ${CY + OUTER_R}`,
  `A ${OUTER_R} ${OUTER_R} 0 1 1 ${CX} ${CY - OUTER_R}`,
  "Z",
  `M ${CX} ${CY - INNER_R}`,
  `A ${INNER_R} ${INNER_R} 0 1 0 ${CX} ${CY + INNER_R}`,
  `A ${INNER_R} ${INNER_R} 0 1 0 ${CX} ${CY - INNER_R}`,
  "Z",
].join(" ");

function sectorPath(startRatio: number, endRatio: number): string {
  const startAngle = startRatio * Math.PI * 2;
  const endAngle = endRatio * Math.PI * 2;
  const largeArc = endAngle - startAngle > Math.PI ? 1 : 0;
  const outerStart = pointOnRing(startAngle, OUTER_R);
  const outerEnd = pointOnRing(endAngle, OUTER_R);
  const innerEnd = pointOnRing(endAngle, INNER_R);
  const innerStart = pointOnRing(startAngle, INNER_R);
  return [
    `M ${outerStart}`,
    `A ${OUTER_R} ${OUTER_R} 0 ${largeArc} 1 ${outerEnd}`,
    `L ${innerEnd}`,
    `A ${INNER_R} ${INNER_R} 0 ${largeArc} 0 ${innerStart}`,
    "Z",
  ].join(" ");
}

function largestRemainderPercents(amounts: number[], total: number): number[] {
  const raw = amounts.map((amount) => (amount / total) * 100);
  const floors = raw.map((value) => Math.floor(value));
  let remaining = 100 - floors.reduce((sum, value) => sum + value, 0);
  const order = raw
    .map((value, index) => ({ index, fraction: value - Math.floor(value) }))
    .sort((a, b) => b.fraction - a.fraction || a.index - b.index);
  for (let i = 0; i < order.length && remaining > 0; i += 1) {
    floors[order[i].index] += 1;
    remaining -= 1;
  }
  return floors;
}

function compareLabels(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

interface SliceDescriptor {
  key: string;
  label: string;
  amountCents: number;
  normalizedLabel: string;
  isUnspecified: boolean;
  isOther: boolean;
}

export function computeFundLocations(
  contributions: ReadonlyArray<Pick<Contribution, "amount_cents" | "destination">>,
  coverages: ReadonlyArray<Pick<ContributionCoverage, "amount_cents">> = []
): FundLocationsChart {
  const named = new Map<string, { display: string; amountCents: number }>();
  let unspecifiedCents = 0;

  for (const contribution of contributions) {
    const amountCents = clampCents(contribution.amount_cents);
    if (amountCents <= 0) continue;
    const destination = contribution.destination?.trim() ?? "";
    if (!destination) {
      unspecifiedCents += amountCents;
      continue;
    }
    const key = destination.toLowerCase();
    const existing = named.get(key);
    if (existing) {
      existing.amountCents += amountCents;
    } else {
      named.set(key, { display: destination, amountCents });
    }
  }

  for (const coverage of coverages) {
    unspecifiedCents += clampCents(coverage.amount_cents);
  }

  const sortedNamed = [...named.entries()]
    .map(([key, value]) => ({ key, label: value.display, amountCents: value.amountCents }))
    .sort((a, b) => b.amountCents - a.amountCents || compareLabels(a.label, b.label));

  let visibleNamed = sortedNamed;
  let otherCents = 0;
  if (sortedNamed.length > MAX_VISIBLE_NAMED) {
    visibleNamed = sortedNamed.slice(0, MAX_VISIBLE_NAMED - 1);
    otherCents = sortedNamed.slice(MAX_VISIBLE_NAMED - 1).reduce((sum, item) => sum + item.amountCents, 0);
  }

  const descriptors: SliceDescriptor[] = visibleNamed.map((item) => ({
    key: `named:${item.key}`,
    label: item.label,
    amountCents: item.amountCents,
    normalizedLabel: item.label.trim().toLowerCase(),
    isUnspecified: false,
    isOther: false,
  }));
  if (otherCents > 0) {
    descriptors.push({
      key: "other",
      label: "Other",
      amountCents: otherCents,
      normalizedLabel: "other",
      isUnspecified: false,
      isOther: true,
    });
  }
  if (unspecifiedCents > 0) {
    descriptors.push({
      key: "unspecified",
      label: "Unspecified",
      amountCents: unspecifiedCents,
      normalizedLabel: "unspecified",
      isUnspecified: true,
      isOther: false,
    });
  }

  const totalCents = descriptors.reduce((sum, item) => sum + item.amountCents, 0);
  if (totalCents <= 0 || descriptors.length === 0) {
    return { mode: "empty", totalCents: 0, slices: [] };
  }

  const percents = largestRemainderPercents(
    descriptors.map((item) => item.amountCents),
    totalCents
  );

  let colorIndex = 0;
  const slices: FundLocationSlice[] = [];
  let cursor = 0;

  descriptors.forEach((descriptor, index) => {
    const ratio = descriptor.amountCents / totalCents;
    const isNeutral =
      descriptor.isUnspecified ||
      descriptor.isOther ||
      NEUTRAL_DESTINATIONS.has(descriptor.normalizedLabel);
    const color: FundLocationColor = isNeutral
      ? "placeholder"
      : PALETTE[colorIndex++ % PALETTE.length];
    const classes = COLOR_CLASSES[color];
    slices.push({
      key: descriptor.key,
      label: descriptor.label,
      amountCents: descriptor.amountCents,
      percent: percents[index],
      ratio,
      path:
        descriptors.length === 1
          ? FULL_RING_PATH
          : sectorPath(cursor, cursor + ratio),
      fillClass: classes.fill,
      dotClass: classes.dot,
      isUnspecified: descriptor.isUnspecified,
      isOther: descriptor.isOther,
    });
    cursor += ratio;
  });

  return {
    mode: descriptors.length === 1 ? "single" : "split",
    totalCents,
    slices,
  };
}
