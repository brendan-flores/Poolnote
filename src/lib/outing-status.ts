export type SettlementAction = "mark_settled" | "undo_settlement" | "none";

export interface SettlementState {
  isSettled: boolean;
  action: SettlementAction;
}

/**
 * Combines the manual `outings.settled_at` flag with the computed
 * auto-settled signal from the ledger. Manual flag wins for the badge;
 * `action` tells the UI which settlement control (if any) to offer.
 */
export function getOutingSettlementState(
  settledAt: string | null,
  isAutoSettled: boolean
): SettlementState {
  const isSettled = settledAt !== null || isAutoSettled;
  const action: SettlementAction =
    settledAt !== null ? "undo_settlement" : isAutoSettled ? "none" : "mark_settled";
  return { isSettled, action };
}
