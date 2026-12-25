export type CurrencyCode = "PHP" | "USD" | "EUR" | "JPY" | "SGD" | "KRW" | "AUD";

export type PaymentMethod = "GCash" | "Maya" | "Cash" | "Bank Transfer" | "Other";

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
  sort_order: number;
  created_at: string;
}

export interface Contribution {
  id: string;
  outing_id: string;
  member_id: string;
  amount_cents: number;
  payment_method: PaymentMethod;
  note: string | null;
  contributed_at: string; // YYYY-MM-DD
  created_at: string;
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

export interface PublicOutingSnapshot {
  outing: Omit<Outing, "owner_id">;
  members: OutingMember[];
  contributions: Contribution[];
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
  is_settled: boolean;
}

export interface ExpenseSplitInput {
  member_id: string;
  share_cents: number;
}
