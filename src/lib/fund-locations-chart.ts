import type {
  Contribution,
  ContributionCoverage,
  OutingFundAccount,
  OutingMember,
} from "@/types/database";
import {
  formatFundLocationLabel,
  resolveHolderDisplay,
} from "@/lib/validation";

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
  /** Zero-balance slice for a saved fund account tracked in this outing. */
  isTrackedEmpty?: boolean;
  /** Linked outing_fund_accounts.id when this slice is a tracked account. */
  accountId?: string | null;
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
  isTrackedEmpty: boolean;
  accountId: string | null;
}

type ContributionLocationFields = Pick<
  Contribution,
  | "amount_cents"
  | "destination"
  | "fund_account_id"
  | "holder_member_id"
  | "holder_name"
>;

/**
 * Group pooled funds by (account/destination, holder) pairs.
 *
 * - Location label comes from the linked `outing_fund_accounts.account_label`
 *   when `fund_account_id` resolves, else the free-text `destination`.
 * - Holder label resolves `holder_member_id` → member name, else
 *   `holder_name`; when a contribution has no holder of its own, the linked
 *   fund account's holder is used as the fallback.
 * - Saved fund accounts with ₱0 pooled still appear as legend slices
 *   (`isTrackedEmpty`) without affecting percentages.
 */
export function computeFundLocations(
  contributions: ReadonlyArray<ContributionLocationFields>,
  coverages: ReadonlyArray<Pick<ContributionCoverage, "amount_cents">> = [],
  fundAccounts: ReadonlyArray<Pick<OutingFundAccount, "id" | "account_label" | "holder_member_id" | "holder_name">> = [],
  members: ReadonlyArray<OutingMember> = []
): FundLocationsChart {
  const membersById = new Map(members.map((m) => [m.id, m]));
  const accountsById = new Map(fundAccounts.map((a) => [a.id, a]));

  // location+holder key -> aggregate
  const named = new Map<
    string,
    { display: string; amountCents: number; accountId: string | null }
  >();
  let unspecifiedCents = 0;

  for (const contribution of contributions) {
    const amountCents = clampCents(contribution.amount_cents);
    if (amountCents <= 0) continue;

    const account = contribution.fund_account_id
      ? accountsById.get(contribution.fund_account_id)
      : undefined;
    const locationLabel = account?.account_label ?? contribution.destination?.trim() ?? "";
    if (!locationLabel) {
      unspecifiedCents += amountCents;
      continue;
    }

    const holder =
      resolveHolderDisplay(contribution, membersById)?.label ??
      (account ? resolveHolderDisplay(account, membersById)?.label : null);
    const display = formatFundLocationLabel(locationLabel, holder);
    const key = `${locationLabel.toLowerCase()}|${(holder ?? "").toLowerCase()}`;
    const existing = named.get(key);
    if (existing) {
      existing.amountCents += amountCents;
      existing.accountId = existing.accountId ?? account?.id ?? null;
    } else {
      named.set(key, {
        display,
        amountCents,
        accountId: account?.id ?? null,
      });
    }
  }

  for (const coverage of coverages) {
    unspecifiedCents += clampCents(coverage.amount_cents);
  }

  const sortedNamed = [...named.entries()]
    .map(([key, value]) => ({
      key,
      label: value.display,
      amountCents: value.amountCents,
      accountId: value.accountId,
    }))
    .sort((a, b) => b.amountCents - a.amountCents || compareLabels(a.label, b.label));

  let visibleNamed = sortedNamed;
  let otherCents = 0;
  if (sortedNamed.length > MAX_VISIBLE_NAMED) {
    visibleNamed = sortedNamed.slice(0, MAX_VISIBLE_NAMED - 1);
    otherCents = sortedNamed
      .slice(MAX_VISIBLE_NAMED - 1)
      .reduce((sum, item) => sum + item.amountCents, 0);
  }

  const descriptors: SliceDescriptor[] = visibleNamed.map((item) => ({
    key: `named:${item.key}`,
    label: item.label,
    amountCents: item.amountCents,
    normalizedLabel: item.label.trim().toLowerCase(),
    isUnspecified: false,
    isOther: false,
    isTrackedEmpty: false,
    accountId: item.accountId,
  }));
  if (otherCents > 0) {
    descriptors.push({
      key: "other",
      label: "Other",
      amountCents: otherCents,
      normalizedLabel: "other",
      isUnspecified: false,
      isOther: true,
      isTrackedEmpty: false,
      accountId: null,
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
      isTrackedEmpty: false,
      accountId: null,
    });
  }

  // Tracked accounts with no pooled funds yet: append ₱0 legend slices.
  // They never join "Other" and never change totalCents/percentages.
  const pooledKeys = new Set(sortedNamed.map((item) => item.key));
  const visibleAccountIds = new Set(visibleNamed.map((item) => item.accountId).filter(Boolean));
  const sortedAccounts = [...fundAccounts].sort((a, b) =>
    a.account_label.localeCompare(b.account_label)
  );
  for (const account of sortedAccounts) {
    if (visibleAccountIds.has(account.id)) continue;
    const holder = resolveHolderDisplay(account, membersById)?.label ?? null;
    const location = account.account_label.trim();
    if (!location) continue;
    const key = `${location.toLowerCase()}|${(holder ?? "").toLowerCase()}`;
    if (pooledKeys.has(key)) continue; // already represented by a pooled slice
    descriptors.push({
      key: `account:${account.id}`,
      label: formatFundLocationLabel(location, holder),
      amountCents: 0,
      normalizedLabel: "",
      isUnspecified: false,
      isOther: false,
      isTrackedEmpty: true,
      accountId: account.id,
    });
  }

  const totalCents = descriptors.reduce((sum, item) => sum + item.amountCents, 0);
  if (descriptors.length === 0) {
    return { mode: "empty", totalCents: 0, slices: [] };
  }

  const percents =
    totalCents > 0
      ? largestRemainderPercents(
          descriptors.map((item) => item.amountCents),
          totalCents
        )
      : descriptors.map(() => 0);

  let colorIndex = 0;
  const slices: FundLocationSlice[] = [];
  let cursor = 0;

  descriptors.forEach((descriptor, index) => {
    const ratio = totalCents > 0 ? descriptor.amountCents / totalCents : 0;
    const isNeutral =
      descriptor.isUnspecified ||
      descriptor.isOther ||
      descriptor.isTrackedEmpty ||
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
        descriptor.amountCents <= 0
          ? ""
          : descriptors.length === 1
            ? FULL_RING_PATH
            : sectorPath(cursor, cursor + ratio),
      fillClass: classes.fill,
      dotClass: classes.dot,
      isUnspecified: descriptor.isUnspecified,
      isOther: descriptor.isOther,
      isTrackedEmpty: descriptor.isTrackedEmpty || undefined,
      accountId: descriptor.accountId,
    });
    cursor += ratio;
  });

  return {
    mode: descriptors.length === 1 ? "single" : "split",
    totalCents,
    slices,
  };
}
