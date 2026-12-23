export { maskEmail } from "./resetFlow";

export const PENDING_SIGNUP_EMAIL_KEY = "poolnote_pending_signup_email";
export const SIGNUP_COOLDOWN_UNTIL_KEY = "poolnote_signup_cooldown_until";
export const SIGNUP_COOLDOWN_SECONDS = 60;

export function formatCountdown(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const m = Math.floor(clamped / 60);
  const s = clamped % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function getRemainingCooldownSeconds(
  cooldownUntilMs: number | null,
  nowMs: number
): number {
  if (cooldownUntilMs === null || !Number.isFinite(cooldownUntilMs)) return 0;
  return Math.max(0, Math.ceil((cooldownUntilMs - nowMs) / 1000));
}

export function isRateLimitError(
  err: { status?: number; message?: string } | null | undefined
): boolean {
  if (!err) return false;
  if (err.status === 429) return true;
  const msg = err.message ?? "";
  return /rate|too many/i.test(msg);
}
