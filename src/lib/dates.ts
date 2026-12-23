/**
 * Timezone-safe date helpers. Never feed raw "YYYY-MM-DD" into `new Date()`
 * for display — that parses as UTC and can shift a day in local timezones.
 */

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTHS_FULL = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function parseISODateParts(iso: string): { y: number; m: number; d: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!match) return null;
  const y = parseInt(match[1], 10);
  const m = parseInt(match[2], 10);
  const d = parseInt(match[3], 10);
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  return { y, m, d };
}

function toLocalDate(y: number, m: number, d: number): Date {
  return new Date(y, m - 1, d);
}

export function isValidISODate(iso: string): boolean {
  const p = parseISODateParts(iso);
  if (!p) return false;
  const dt = toLocalDate(p.y, p.m, p.d);
  return dt.getFullYear() === p.y && dt.getMonth() === p.m - 1 && dt.getDate() === p.d;
}

export function formatShortDate(iso: string): string {
  const p = parseISODateParts(iso);
  if (!p) return iso;
  return `${MONTHS[p.m - 1]} ${p.d}, ${p.y}`;
}

export function formatLongDate(iso: string): string {
  const p = parseISODateParts(iso);
  if (!p) return iso;
  const dt = toLocalDate(p.y, p.m, p.d);
  return `${DAYS[dt.getDay()]}, ${MONTHS[p.m - 1]} ${p.d}, ${p.y}`;
}

export function formatUpperDate(iso: string): string {
  const p = parseISODateParts(iso);
  if (!p) return iso.toUpperCase();
  const dt = toLocalDate(p.y, p.m, p.d);
  return `${DAYS[dt.getDay()].toUpperCase()}, ${MONTHS[p.m - 1].toUpperCase()} ${p.d}, ${p.y}`;
}

export function currentLocalDateISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function formatRelativeDay(iso: string): string {
  if (iso === currentLocalDateISO()) return "Today";
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  const yIso = `${yesterday.getFullYear()}-${String(yesterday.getMonth() + 1).padStart(2, "0")}-${String(yesterday.getDate()).padStart(2, "0")}`;
  if (iso === yIso) return "Yesterday";
  return formatShortDate(iso);
}

export function monthName(m: number): string {
  return MONTHS_FULL[m - 1] ?? "";
}
