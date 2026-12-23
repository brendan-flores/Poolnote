import { describe, it, expect } from "vitest";
import { parseMajorToMinor, formatMinor } from "@/lib/currency";
import { calculateExpenseSplits, computeOutingLedger } from "@/lib/ledger";
import { isValidISODate, formatLongDate, currentLocalDateISO, formatUpperDate } from "@/lib/dates";
import type { Contribution, Expense, ExpenseSplit, OutingMember } from "@/types/database";

// ---------------------------------------------------------------------------
// Currency
// ---------------------------------------------------------------------------

describe("parseMajorToMinor", () => {
  it("parses whole pesos", () => {
    expect(parseMajorToMinor("3000", "PHP")).toBe(300000);
    expect(parseMajorToMinor("3000.00", "PHP")).toBe(300000);
  });

  it("parses centavos without float math", () => {
    expect(parseMajorToMinor("1250.50", "PHP")).toBe(125050);
    expect(parseMajorToMinor("0.1", "PHP")).toBe(10);
    expect(parseMajorToMinor("19.99", "USD")).toBe(1999);
  });

  it("handles commas and symbols", () => {
    expect(parseMajorToMinor("₱14,000.00", "PHP")).toBe(1400000);
    expect(parseMajorToMinor("1,234.56", "USD")).toBe(123456);
    expect(parseMajorToMinor("$1,000", "USD")).toBe(100000);
  });

  it("rejects invalid input", () => {
    expect(parseMajorToMinor("", "PHP")).toBeNull();
    expect(parseMajorToMinor("abc", "PHP")).toBeNull();
    expect(parseMajorToMinor("-5", "PHP")).toBeNull();
    expect(parseMajorToMinor("10.9999", "PHP")).toBeNull(); // excess decimals
    expect(parseMajorToMinor("1.2.3", "PHP")).toBeNull();
  });

  it("supports zero-decimal JPY/KRW", () => {
    expect(parseMajorToMinor("5000", "JPY")).toBe(5000);
    expect(parseMajorToMinor("1,000", "JPY")).toBe(1000);
    expect(parseMajorToMinor("12.5", "JPY")).toBeNull();
    expect(parseMajorToMinor("₩10,000", "KRW")).toBe(10000);
  });
});

describe("formatMinor", () => {
  it("formats with symbol and separators", () => {
    expect(formatMinor(1400000, "PHP")).toBe("₱14,000.00");
    expect(formatMinor(550000, "PHP")).toBe("₱5,500.00");
  });

  it("formats signed values with typographic minus", () => {
    expect(formatMinor(-20000, "PHP", { signed: true })).toBe("−₱200.00");
    expect(formatMinor(250000, "PHP", { signed: true })).toBe("+₱2,500.00");
    expect(formatMinor(0, "PHP", { signed: true })).toBe("₱0.00");
  });

  it("compactWhole drops .00 for whole units only", () => {
    expect(formatMinor(300000, "PHP", { compactWhole: true })).toBe("₱3,000");
    expect(formatMinor(33334, "PHP", { compactWhole: true })).toBe("₱333.34");
    expect(formatMinor(550000, "PHP", { compactWhole: true })).toBe("₱5,500");
  });

  it("formats zero-decimal currencies", () => {
    expect(formatMinor(5000, "JPY")).toBe("¥5,000");
    expect(formatMinor(10000, "KRW")).toBe("₩10,000");
  });
});

// ---------------------------------------------------------------------------
// Split calculator
// ---------------------------------------------------------------------------

const members: Pick<OutingMember, "id" | "sort_order">[] = [
  { id: "carla", sort_order: 0 },
  { id: "kevin", sort_order: 1 },
  { id: "bea", sort_order: 2 },
  { id: "marco", sort_order: 3 },
  { id: "paolo", sort_order: 4 },
];

describe("calculateExpenseSplits", () => {
  it("equal split with odd centavos distributes remainder deterministically", () => {
    const splits = calculateExpenseSplits({ totalMinor: 10000, splitType: "equal", members });
    // ₱100.00 / 5 = 2000 each — no remainder here; use 3 members for odd case
    const three = members.slice(0, 3);
    const odd = calculateExpenseSplits({ totalMinor: 10000, splitType: "equal", members: three });
    // 10000 / 3 = 3333 r 1 → first sorted member gets 3334
    expect(odd).toEqual([
      { member_id: "carla", share_cents: 3334 },
      { member_id: "kevin", share_cents: 3333 },
      { member_id: "bea", share_cents: 3333 },
    ]);
    expect(splits.reduce((s, x) => s + x.share_cents, 0)).toBe(10000);
    expect(odd.reduce((s, x) => s + x.share_cents, 0)).toBe(10000);
  });

  it("selected split excludes non-participants", () => {
    const splits = calculateExpenseSplits({
      totalMinor: 200000,
      splitType: "selected",
      members,
      selectedMemberIds: ["carla", "kevin", "bea", "marco"],
    });
    expect(splits).toHaveLength(4);
    expect(splits.every((s) => s.member_id !== "paolo")).toBe(true);
    expect(splits.every((s) => s.share_cents === 50000)).toBe(true);
  });

  it("custom split validates sum and stores only positive shares", () => {
    const ok = calculateExpenseSplits({
      totalMinor: 200000,
      splitType: "custom",
      members,
      customShares: { carla: 30000, kevin: 50000, bea: 30000, marco: 40000, paolo: 50000 },
    });
    expect(ok).toHaveLength(5);
    expect(ok.reduce((s, x) => s + x.share_cents, 0)).toBe(200000);

    const zeroFiltered = calculateExpenseSplits({
      totalMinor: 200000,
      splitType: "custom",
      members,
      customShares: { carla: 200000, kevin: 0, bea: 0, marco: 0, paolo: 0 },
    });
    expect(zeroFiltered).toEqual([{ member_id: "carla", share_cents: 200000 }]);

    expect(() =>
      calculateExpenseSplits({
        totalMinor: 200000,
        splitType: "custom",
        members,
        customShares: { carla: 100000 },
      })
    ).toThrow(/total/);

    expect(() =>
      calculateExpenseSplits({
        totalMinor: 200000,
        splitType: "custom",
        members,
        customShares: { carla: 200001 },
      })
    ).toThrow(/total/);

    expect(() =>
      calculateExpenseSplits({
        totalMinor: 200000,
        splitType: "custom",
        members,
        customShares: { carla: -1, kevin: 200001 },
      })
    ).toThrow(/non-negative/);

    expect(() =>
      calculateExpenseSplits({
        totalMinor: 200000,
        splitType: "custom",
        members,
        customShares: { carla: 200000, stranger: 0 },
      })
    ).toThrow(/not in this outing/);
  });
});

// ---------------------------------------------------------------------------
// Dates
// ---------------------------------------------------------------------------

describe("dates", () => {
  it("validates ISO dates", () => {
    expect(isValidISODate("2026-12-20")).toBe(true);
    expect(isValidISODate("2026-13-01")).toBe(false);
    expect(isValidISODate("2026-02-30")).toBe(false);
    expect(isValidISODate("12/20/2026")).toBe(false);
  });

  it("formats without UTC shift", () => {
    expect(formatLongDate("2026-12-20")).toMatch(/^Sun, Dec 20, 2026$|^Sat, Dec 20, 2026$/);
    expect(formatUpperDate("2026-12-20")).toContain("DEC 20, 2026");
    expect(currentLocalDateISO()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});

// ---------------------------------------------------------------------------
// Moalboal Weekend canonical fixture
// ---------------------------------------------------------------------------

const moalboalMembers: OutingMember[] = [
  { id: "m-carla", outing_id: "o1", name: "Carla", sort_order: 0, created_at: "" },
  { id: "m-kevin", outing_id: "o1", name: "Kevin", sort_order: 1, created_at: "" },
  { id: "m-bea", outing_id: "o1", name: "Bea", sort_order: 2, created_at: "" },
  { id: "m-marco", outing_id: "o1", name: "Marco", sort_order: 3, created_at: "" },
  { id: "m-paolo", outing_id: "o1", name: "Paolo", sort_order: 4, created_at: "" },
];

const moalboalContributions: Contribution[] = [
  { id: "c1", outing_id: "o1", member_id: "m-carla", amount_cents: 300000, payment_method: "GCash", note: null, contributed_at: "2026-12-17", created_at: "" },
  { id: "c2", outing_id: "o1", member_id: "m-kevin", amount_cents: 300000, payment_method: "GCash", note: null, contributed_at: "2026-12-17", created_at: "" },
  { id: "c3", outing_id: "o1", member_id: "m-bea", amount_cents: 300000, payment_method: "Bank Transfer", note: null, contributed_at: "2026-12-18", created_at: "" },
  { id: "c4", outing_id: "o1", member_id: "m-marco", amount_cents: 300000, payment_method: "Cash", note: null, contributed_at: "2026-12-18", created_at: "" },
  { id: "c5", outing_id: "o1", member_id: "m-paolo", amount_cents: 200000, payment_method: "Maya", note: null, contributed_at: "2026-12-19", created_at: "" },
];

const moalboalExpenses: Expense[] = [
  { id: "e1", outing_id: "o1", title: "Beachfront Resort", category: "Accommodation", amount_cents: 650000, paid_by_member_id: null, split_type: "equal", note: null, spent_at: "2026-12-19", created_at: "" },
  { id: "e2", outing_id: "o1", title: "Van Rental (Round-trip)", category: "Transport", amount_cents: 200000, paid_by_member_id: "m-carla", split_type: "equal", note: null, spent_at: "2026-12-19", created_at: "" },
  { id: "e3", outing_id: "o1", title: "Sardine Run & Gear", category: "Activities", amount_cents: 200000, paid_by_member_id: null, split_type: "selected", note: null, spent_at: "2026-12-20", created_at: "" },
  { id: "e4", outing_id: "o1", title: "Seafood Dinner", category: "Food & Drinks", amount_cents: 200000, paid_by_member_id: "m-kevin", split_type: "custom", note: null, spent_at: "2026-12-20", created_at: "" },
];

const moalboalSplits: ExpenseSplit[] = [
  // e1 equal 650000/5 = 130000 each
  ...["m-carla", "m-kevin", "m-bea", "m-marco", "m-paolo"].map((id, i) => ({ id: `s1-${i}`, outing_id: "o1", expense_id: "e1", member_id: id, share_cents: 130000 })),
  // e2 equal 200000/5 = 40000 each
  ...["m-carla", "m-kevin", "m-bea", "m-marco", "m-paolo"].map((id, i) => ({ id: `s2-${i}`, outing_id: "o1", expense_id: "e2", member_id: id, share_cents: 40000 })),
  // e3 selected 200000/4 = 50000 each (no paolo)
  ...["m-carla", "m-kevin", "m-bea", "m-marco"].map((id, i) => ({ id: `s3-${i}`, outing_id: "o1", expense_id: "e3", member_id: id, share_cents: 50000 })),
  // e4 custom
  { id: "s4-0", outing_id: "o1", expense_id: "e4", member_id: "m-carla", share_cents: 30000 },
  { id: "s4-1", outing_id: "o1", expense_id: "e4", member_id: "m-kevin", share_cents: 50000 },
  { id: "s4-2", outing_id: "o1", expense_id: "e4", member_id: "m-bea", share_cents: 30000 },
  { id: "s4-3", outing_id: "o1", expense_id: "e4", member_id: "m-marco", share_cents: 40000 },
  { id: "s4-4", outing_id: "o1", expense_id: "e4", member_id: "m-paolo", share_cents: 50000 },
];

describe("Moalboal Weekend fixture", () => {
  const ledger = computeOutingLedger({
    members: moalboalMembers,
    contributions: moalboalContributions,
    expenses: moalboalExpenses,
    expenseSplits: moalboalSplits,
  });

  it("computes totals", () => {
    expect(ledger.total_pooled_cents).toBe(1400000);
    expect(ledger.total_spent_from_pot_cents).toBe(850000);
    expect(ledger.total_out_of_pocket_cents).toBe(400000);
    expect(ledger.total_trip_cost_cents).toBe(1250000);
    expect(ledger.pot_cash_remaining_cents).toBe(550000);
  });

  it("computes standings", () => {
    const byName = Object.fromEntries(ledger.member_standings.map((s) => [s.member.name, s]));
    expect(byName.Carla.net_balance_cents).toBe(250000);
    expect(byName.Kevin.net_balance_cents).toBe(230000);
    expect(byName.Bea.net_balance_cents).toBe(50000);
    expect(byName.Marco.net_balance_cents).toBe(40000);
    expect(byName.Paolo.net_balance_cents).toBe(-20000);

    expect(byName.Carla.contributed_cents).toBe(300000);
    expect(byName.Carla.out_of_pocket_paid_cents).toBe(200000);
    expect(byName.Carla.total_share_cents).toBe(250000);
    expect(byName.Kevin.total_share_cents).toBe(270000);
    expect(byName.Paolo.total_share_cents).toBe(220000);
  });

  it("computes settlements", () => {
    expect(ledger.settlements).toEqual([
      { type: "direct", from_member_id: "m-paolo", to_member_id: "m-carla", amount_cents: 20000 },
      { type: "refund", from_member_id: null, to_member_id: "m-carla", amount_cents: 230000 },
      { type: "refund", from_member_id: null, to_member_id: "m-kevin", amount_cents: 230000 },
      { type: "refund", from_member_id: null, to_member_id: "m-bea", amount_cents: 50000 },
      { type: "refund", from_member_id: null, to_member_id: "m-marco", amount_cents: 40000 },
    ]);
  });

  it("is not settled (pot remains)", () => {
    expect(ledger.is_settled).toBe(false);
  });

  it("satisfies the accounting invariant", () => {
    const sum = ledger.member_standings.reduce((s, m) => s + m.net_balance_cents, 0);
    expect(sum).toBe(ledger.pot_cash_remaining_cents);
  });
});

describe("settlement edge cases", () => {
  it("empty outing is not settled", () => {
    const l = computeOutingLedger({ members: [], contributions: [], expenses: [], expenseSplits: [] });
    expect(l.is_settled).toBe(false);
    expect(l.pot_cash_remaining_cents).toBe(0);
  });

  it("fully settled outing is settled", () => {
    const l = computeOutingLedger({
      members: moalboalMembers.slice(0, 2),
      contributions: [
        { ...moalboalContributions[0], member_id: "m-carla", amount_cents: 10000 },
        { ...moalboalContributions[1], member_id: "m-kevin", amount_cents: 10000 },
      ],
      expenses: [
        { ...moalboalExpenses[0], amount_cents: 20000, paid_by_member_id: null, title: "Shared" },
      ],
      expenseSplits: [
        { id: "x1", outing_id: "o1", expense_id: "e1", member_id: "m-carla", share_cents: 10000 },
        { id: "x2", outing_id: "o1", expense_id: "e1", member_id: "m-kevin", share_cents: 10000 },
      ],
    });
    expect(l.pot_cash_remaining_cents).toBe(0);
    expect(l.is_settled).toBe(true);
    expect(l.settlements).toEqual([]);
  });

  it("overspent pot generates repay_pot transfers", () => {
    // Everyone contributed 0 net-wise but pot is negative: member paid OOP expense
    const l = computeOutingLedger({
      members: moalboalMembers.slice(0, 1),
      contributions: [],
      expenses: [
        { ...moalboalExpenses[1], amount_cents: 5000, paid_by_member_id: "m-carla" },
      ],
      expenseSplits: [
        { id: "y1", outing_id: "o1", expense_id: "e2", member_id: "m-carla", share_cents: 5000 },
      ],
    });
    // Carla paid 5000 OOP, share 5000 → net 0; pot spent 0 → pot 0. Not a repay case.
    expect(l.pot_cash_remaining_cents).toBe(0);

    // Now: pot expense exceeds contributions
    const l2 = computeOutingLedger({
      members: moalboalMembers.slice(0, 2),
      contributions: [
        { ...moalboalContributions[0], member_id: "m-carla", amount_cents: 3000 },
      ],
      expenses: [
        { ...moalboalExpenses[0], amount_cents: 10000, paid_by_member_id: null },
      ],
      expenseSplits: [
        { id: "z1", outing_id: "o1", expense_id: "e1", member_id: "m-carla", share_cents: 5000 },
        { id: "z2", outing_id: "o1", expense_id: "e1", member_id: "m-kevin", share_cents: 5000 },
      ],
    });
    // pooled 3000, pot spent 10000 → pot = -7000
    expect(l2.pot_cash_remaining_cents).toBe(-7000);
    // standings: carla 3000-5000=-2000, kevin 0-5000=-5000; sum -7000 ✓
    expect(l2.settlements).toContainEqual({ type: "repay_pot", from_member_id: "m-kevin", to_member_id: null, amount_cents: 5000 });
    expect(l2.settlements).toContainEqual({ type: "repay_pot", from_member_id: "m-carla", to_member_id: null, amount_cents: 2000 });
  });

  it("invariant holds for random-ish cases", () => {
    const l = computeOutingLedger({
      members: moalboalMembers,
      contributions: moalboalContributions.slice(0, 2),
      expenses: moalboalExpenses.slice(0, 2),
      expenseSplits: moalboalSplits.slice(0, 10),
    });
    const sum = l.member_standings.reduce((s, m) => s + m.net_balance_cents, 0);
    expect(sum).toBe(l.pot_cash_remaining_cents);
  });
});
