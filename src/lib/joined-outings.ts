/**
 * Joined Activities = outings where the user is a linked member but is NOT
 * the owner, and which are not archived. Kept pure so the dashboard query and
 * tests share the same rule.
 */
export function isJoinedActivityCandidate(
  outing: { owner_id?: string | null; is_archived: boolean },
  userId: string
): boolean {
  return outing.owner_id !== userId && !outing.is_archived;
}
