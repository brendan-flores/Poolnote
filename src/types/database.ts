export type CurrencyCode = "PHP" | "USD" | "EUR" | "JPY" | "SGD" | "KRW" | "AUD";

export type PaymentMethod = string;

export type CoveragePaymentMethod = "GCash" | "Maya" | "Cash" | "Bank Transfer" | "Other";

export type ExpenseCategory =
  | "Food & Drinks"
  | "Transport"
  | "Accommodation"
  | "Activities"
  | "Supplies"
  | "General"
  | "Other";

export type SplitType = "equal" | "selected" | "custom";

export interface Outing {
  id: string;
  owner_id?: string | null; // never present in public RPC payloads
  title: string;
  description: string | null;
  currency_code: CurrencyCode;
  currency_symbol: string;
  share_token: string;
  is_archived: boolean;
  settled_at: string | null; // manual settlement flag; null = not manually settled
  created_at: string;
  updated_at: string;
}

export interface OutingMember {
  id: string;
  outing_id: string;
  name: string;
  user_id?: string | null; // linked Poolnote account; null/undefined = guest
  username?: string | null; // resolved from profiles when user_id is set
  is_guest?: boolean; // public snapshot flag (user_id is never exposed there)
  sort_order: number;
  created_at: string;
}

/** Member as picked in create/edit UIs before it is persisted. */
export interface MemberDraft {
  name: string;
  user_id?: string | null;
  username?: string | null;
}

/** A bank/e-wallet account tracked for a single outing. */
export interface OutingFundAccount {
  id: string;
  outing_id?: string;
  account_label: string;
  holder_member_id: string | null;
  holder_name: string | null;
  created_at: string;
}

export interface Contribution {
  id: string;
  outing_id: string;
  member_id: string;
  amount_cents: number;
  payment_method: PaymentMethod;
  destination?: string | null;
  fund_account_id?: string | null;
  holder_member_id?: string | null;
  holder_name?: string | null;
  note: string | null;
  contributed_at: string; // YYYY-MM-DD
  created_at: string;
}

export interface ContributionCoverage {
  id: string;
  outing_id: string;
  covered_by_member_id: string;  // payer / creditor
  covered_for_member_id: string; // recipient / debtor
  amount_cents: number;
  payment_method: CoveragePaymentMethod;
  note: string | null;
  covered_at: string; // YYYY-MM-DD
  repaid_at: string | null; // null = unpaid
  created_at: string;
}

export interface CoverageBalance {
  from_member_id: string;   // debtor / covered-for
  from_member_name: string;
  to_member_id: string;     // creditor / covered-by
  to_member_name: string;
  amount_cents: number;
}

export interface Expense {
  id: string;
  outing_id: string;
  title: string;
  category: ExpenseCategory;
  amount_cents: number;
  paid_by_member_id: string | null; // null = Central Pot
  split_type: SplitType;
  note: string | null;
  spent_at: string; // YYYY-MM-DD
  created_at: string;
}

export interface ExpenseSplit {
  id: string;
  outing_id: string;
  expense_id: string;
  member_id: string;
  share_cents: number;
}

export interface Profile {
  id: string;
  username: string | null;
  full_name: string | null;
  created_at: string;
  updated_at: string;
}

export interface PublicOutingSnapshot {
  outing: Omit<Outing, "owner_id">;
  members: OutingMember[];
  contributions: Contribution[];
  contribution_coverages?: ContributionCoverage[];
  fund_accounts?: OutingFundAccount[];
  expenses: Expense[];
  expense_splits: ExpenseSplit[];
}

export interface DashboardOutingSummary extends Omit<Outing, "owner_id"> {
  member_count: number;
  contribution_count: number;
  expense_count: number;
  pot_remaining_cents: number;
  total_trip_cost_cents: number;
  is_settled: boolean;
}

/** An outing the signed-in user belongs to but does not own. */
export interface JoinedOutingSummary {
  outing: Omit<Outing, "owner_id">;
  member_count: number;
  organizer_username: string | null;
  organizer_name: string | null;
  is_settled: boolean;
  is_auto_settled: boolean;
  holder_summary?: string | null;
}

export interface MemberStanding {
  member: OutingMember;
  contributed_cents: number;
  out_of_pocket_paid_cents: number;
  total_share_cents: number;
  net_balance_cents: number;
}

export interface Settlement {
  type: "direct" | "refund" | "repay_pot";
  from_member_id: string | null; // null = pot side
  to_member_id: string | null;   // null = pot side
  amount_cents: number;
}

export interface OutingLedger {
  total_pooled_cents: number;
  total_spent_from_pot_cents: number;
  total_out_of_pocket_cents: number;
  total_trip_cost_cents: number;
  pot_cash_remaining_cents: number;
  member_standings: MemberStanding[];
  settlements: Settlement[];
  coverage_balances: CoverageBalance[];
  unpaid_coverage_total_cents: number;
  unpaid_coverage_count: number;
  is_settled: boolean;
}

export interface ExpenseSplitInput {
  member_id: string;
  share_cents: number;
}
