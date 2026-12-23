const AVATAR_STYLES = [
  { bg: "bg-avatar-carla-bg", text: "text-avatar-carla-text" },
  { bg: "bg-avatar-kevin-bg", text: "text-avatar-kevin-text" },
  { bg: "bg-avatar-bea-bg", text: "text-avatar-bea-text" },
  { bg: "bg-avatar-marco-bg", text: "text-avatar-marco-text" },
  { bg: "bg-avatar-paolo-bg", text: "text-avatar-paolo-text" },
] as const;

export function memberInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

/**
 * Deterministic cool-pastel avatar style by member sort_order (stable index).
 * Pass the member's index within the sorted roster.
 */
export function avatarStyleForIndex(index: number): { bg: string; text: string } {
  return AVATAR_STYLES[((index % AVATAR_STYLES.length) + AVATAR_STYLES.length) % AVATAR_STYLES.length];
}

export function avatarStyleForMember(member: { id: string; sort_order: number }, roster: { id: string; sort_order: number }[]): { bg: string; text: string } {
  const sorted = [...roster].sort((a, b) => a.sort_order - b.sort_order || a.id.localeCompare(b.id));
  const idx = sorted.findIndex((m) => m.id === member.id);
  return avatarStyleForIndex(idx === -1 ? member.sort_order : idx);
}
