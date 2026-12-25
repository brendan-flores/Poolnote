import type {
  Contribution,
  ContributionCoverage,
  CoverageBalance,
  Expense,
  ExpenseSplit,
  MemberStanding,
  OutingLedger,
  OutingMember,
  Settlement,
  SplitType,
} from "@/types/database";

export interface ExpenseSplitCalcInput {
  member_id: string;
  share_cents: number;
}

export interface CalculateExpenseSplitsArgs {
  totalMinor: number;
  splitType: SplitType;
  members: Pick<OutingMember, "id" | "sort_order">[];
  selectedMemberIds?: string[];
  customShares?: Record<string, number>;
}

function sortMembers<T extends Pick<OutingMember, "id" | "sort_order">>(members: T[]): T[] {
  return [...members].sort((a, b) => a.sort_order - b.sort_order || a.id.localeCompare(b.id));
}

/**
 * Deterministic split calculator. Returns share_cents per member sorted by
 * (sort_order, id). Only rows with share_cents > 0 are stored for
 * 'selected'/'custom' modes; 'equal' always covers every member.
 */
export function calculateExpenseSplits(args: CalculateExpenseSplitsArgs): ExpenseSplitCalcInput[] {
  const { totalMinor, splitType } = args;
  if (!Number.isSafeInteger(totalMinor) || totalMinor <= 0) {
    throw new Error("Expense amount must be a positive integer of minor units.");
  }

  const sorted = sortMembers(args.members);
  if (sorted.length === 0) throw new Error("An outing needs at least one member to split an expense.");

  if (splitType === "equal") {
    const n = sorted.length;
    const base = Math.floor(totalMinor / n);
    const remainder = totalMinor - base * n;
    return sorted.map((m, i) => ({
      member_id: m.id,
      share_cents: base + (i < remainder ? 1 : 0),
    }));
  }

  if (splitType === "selected") {
    const selected = new Set(args.selectedMemberIds ?? []);
    const participants = sorted.filter((m) => selected.has(m.id));
    if (participants.length === 0) throw new Error("Select at least one member to split the expense.");
    const n = participants.length;
    const base = Math.floor(totalMinor / n);
    const remainder = totalMinor - base * n;
    return participants.map((m, i) => ({
      member_id: m.id,
      share_cents: base + (i < remainder ? 1 : 0),
    }));
  }

  // custom
  const customShares = args.customShares ?? {};
  const memberIds = new Set(sorted.map((m) => m.id));
  const entries: ExpenseSplitCalcInput[] = [];
  let sum = 0;
  for (const m of sorted) {
    const raw = customShares[m.id];
    if (raw === undefined || raw === null) continue;
    if (!Number.isSafeInteger(raw) || raw < 0) {
      throw new Error("Custom shares must be non-negative whole minor units.");
    }
    sum += raw;
    if (raw > 0) entries.push({ member_id: m.id, share_cents: raw });
  }
  for (const id of Object.keys(customShares)) {
    if (!memberIds.has(id)) throw new Error("Custom share references a member not in this outing.");
  }
  if (sum !== totalMinor) {
    throw new Error(`Custom shares total ${sum} but expense is ${totalMinor}.`);
  }
  if (entries.length === 0) throw new Error("Custom split must assign a positive share to at least one member.");
  return entries;
}

export interface ComputeLedgerInput {
  members: OutingMember[];
  contributions: Contribution[];
  contributionCoverages?: ContributionCoverage[];
  expenses: Expense[];
  expenseSplits: ExpenseSplit[];
}

export function computeOutingLedger(input: ComputeLedgerInput): OutingLedger {
  const { members, contributions, expenses, expenseSplits } = input;
  const contributionCoverages = input.contributionCoverages ?? [];

  const sortedMembers = sortMembers(members);

  const totalPooledCents =
    contributions.reduce((s, c) => s + c.amount_cents, 0) +
    contributionCoverages.reduce((s, c) => s + c.amount_cents, 0);
  const totalSpentFromPotCents = expenses
    .filter((e) => e.paid_by_member_id === null)
    .reduce((s, e) => s + e.amount_cents, 0);
  const totalOutOfPocketCents = expenses
    .filter((e) => e.paid_by_member_id !== null)
    .reduce((s, e) => s + e.amount_cents, 0);
  const totalTripCostCents = totalSpentFromPotCents + totalOutOfPocketCents;
  const potCashRemainingCents = totalPooledCents - totalSpentFromPotCents;

  const contributedBy = new Map<string, number>();
  for (const c of contributions) {
    contributedBy.set(c.member_id, (contributedBy.get(c.member_id) ?? 0) + c.amount_cents);
  }
  for (const c of contributionCoverages) {
    contributedBy.set(
      c.covered_for_member_id,
      (contributedBy.get(c.covered_for_member_id) ?? 0) + c.amount_cents
    );
  }
  const oopBy = new Map<string, number>();
  for (const e of expenses) {
    if (e.paid_by_member_id) {
      oopBy.set(e.paid_by_member_id, (oopBy.get(e.paid_by_member_id) ?? 0) + e.amount_cents);
    }
  }
  const shareBy = new Map<string, number>();
  for (const s of expenseSplits) {
    shareBy.set(s.member_id, (shareBy.get(s.member_id) ?? 0) + s.share_cents);
  }

  const memberStandings: MemberStanding[] = sortedMembers.map((member) => {
    const contributed = contributedBy.get(member.id) ?? 0;
    const oop = oopBy.get(member.id) ?? 0;
    const share = shareBy.get(member.id) ?? 0;
    return {
      member,
      contributed_cents: contributed,
      out_of_pocket_paid_cents: oop,
      total_share_cents: share,
      net_balance_cents: contributed + oop - share,
    };
  });

  const settlements = computeSettlements(memberStandings, potCashRemainingCents);

  const coverageBalances = computeCoverageBalances(members, contributionCoverages);
  const unpaidCoverageCount = contributionCoverages.filter((c) => c.repaid_at === null).length;
  const unpaidCoverageTotalCents = coverageBalances.reduce((s, b) => s + b.amount_cents, 0);

  const hasActivity =
    contributions.length > 0 || expenses.length > 0 || contributionCoverages.length > 0;
  const isSettled =
    hasActivity &&
    potCashRemainingCents === 0 &&
    unpaidCoverageCount === 0 &&
    memberStandings.every((m) => m.net_balance_cents === 0);

  return {
    total_pooled_cents: totalPooledCents,
    total_spent_from_pot_cents: totalSpentFromPotCents,
    total_out_of_pocket_cents: totalOutOfPocketCents,
    total_trip_cost_cents: totalTripCostCents,
    pot_cash_remaining_cents: potCashRemainingCents,
    member_standings: memberStandings,
    settlements,
    coverage_balances: coverageBalances,
    unpaid_coverage_total_cents: unpaidCoverageTotalCents,
    unpaid_coverage_count: unpaidCoverageCount,
    is_settled: isSettled,
  };
}

/**
 * Net member-to-member coverage debts. Only unpaid coverages
 * (repaid_at === null) count; opposite-direction debts between the same pair
 * offset each other. Deterministic ordering: amount desc, then names asc.
 */
export function computeCoverageBalances(
  members: OutingMember[],
  contributionCoverages: ContributionCoverage[]
): CoverageBalance[] {
  const nameById = new Map(members.map((m) => [m.id, m.name]));

  // Unordered pair → signed cents. Positive means the lexicographically
  // smaller member id owes the larger one; negative means the reverse.
  const pairNet = new Map<string, number>();
  for (const c of contributionCoverages) {
    if (c.repaid_at !== null) continue;
    const debtor = c.covered_for_member_id;
    const creditor = c.covered_by_member_id;
    const [lo, hi] = debtor < creditor ? [debtor, creditor] : [creditor, debtor];
    const sign = debtor === lo ? 1 : -1;
    const key = `${lo}|${hi}`;
    pairNet.set(key, (pairNet.get(key) ?? 0) + sign * c.amount_cents);
  }

  const balances: CoverageBalance[] = [];
  for (const [key, net] of pairNet) {
    if (net === 0) continue;
    const [lo, hi] = key.split("|");
    const debtorIsLo = net > 0;
    const from_member_id = debtorIsLo ? lo : hi;
    const to_member_id = debtorIsLo ? hi : lo;
    balances.push({
      from_member_id,
      from_member_name: nameById.get(from_member_id) ?? "Member",
      to_member_id,
      to_member_name: nameById.get(to_member_id) ?? "Member",
      amount_cents: Math.abs(net),
    });
  }

  return balances.sort(
    (a, b) =>
      b.amount_cents - a.amount_cents ||
      a.from_member_name.localeCompare(b.from_member_name) ||
      a.to_member_name.localeCompare(b.to_member_name)
  );
}

function compareStandings(a: MemberStanding, b: MemberStanding): number {
  return a.member.sort_order - b.member.sort_order || a.member.id.localeCompare(b.member.id);
}

/**
 * Two-phase minimum-transfer settlement:
 * Phase 1 — greedy direct debtor→creditor transfers.
 * Phase 2 — remaining balances reconciled through the pot (refund / repay_pot).
 */
export function computeSettlements(
  standings: MemberStanding[],
  potCashRemainingCents: number
): Settlement[] {
  const debtors = standings
    .filter((s) => s.net_balance_cents < 0)
    .map((s) => ({ ...s, remaining: -s.net_balance_cents }))
    .sort((a, b) => b.remaining - a.remaining || compareStandings(a, b));

  const creditors = standings
    .filter((s) => s.net_balance_cents > 0)
    .map((s) => ({ ...s, remaining: s.net_balance_cents }))
    .sort((a, b) => b.remaining - a.remaining || compareStandings(a, b));

  const settlements: Settlement[] = [];

  // Phase 1: direct transfers
  let di = 0;
  let ci = 0;
  while (di < debtors.length && ci < creditors.length) {
    const d = debtors[di];
    const c = creditors[ci];
    if (d.remaining === 0) { di++; continue; }
    if (c.remaining === 0) { ci++; continue; }
    const amount = Math.min(d.remaining, c.remaining);
    settlements.push({
      type: "direct",
      from_member_id: d.member.id,
      to_member_id: c.member.id,
      amount_cents: amount,
    });
    d.remaining -= amount;
    c.remaining -= amount;
    if (d.remaining === 0) di++;
    if (c.remaining === 0) ci++;
  }

  // Phase 2: pot reconciliation for leftover balances
  const leftoverDebtors = debtors.filter((d) => d.remaining > 0);
  const leftoverCreditors = creditors.filter((c) => c.remaining > 0);

  if (potCashRemainingCents > 0) {
    // Pot holds cash → refund remaining creditors
    let remaining = potCashRemainingCents;
    for (const c of leftoverCreditors) {
      if (remaining <= 0) break;
      const amount = Math.min(c.remaining, remaining);
      settlements.push({
        type: "refund",
        from_member_id: null,
        to_member_id: c.member.id,
        amount_cents: amount,
      });
      remaining -= amount;
    }
  } else if (potCashRemainingCents < 0) {
    // Pot overspent → debtors repay the pot
    let remaining = -potCashRemainingCents;
    for (const d of leftoverDebtors) {
      if (remaining <= 0) break;
      const amount = Math.min(d.remaining, remaining);
      settlements.push({
        type: "repay_pot",
        from_member_id: d.member.id,
        to_member_id: null,
        amount_cents: amount,
      });
      remaining -= amount;
    }
  }

  return settlements;
}
