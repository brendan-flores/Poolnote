export const PENDING_RESET_EMAIL_KEY = "poolnote_pending_reset_email";
export const RESET_COOLDOWN_UNTIL_KEY = "poolnote_reset_cooldown_until";
export const RESET_COOLDOWN_SECONDS = 60;

export function maskEmail(email: string): string {
  const at = email.lastIndexOf("@");
  if (at <= 0) return "***";
  const local = email.slice(0, at);
  const domain = email.slice(at + 1);
  if (!domain) return `${local.slice(0, 1)}***`;
  return `${local.slice(0, 1)}***@${domain}`;
}
