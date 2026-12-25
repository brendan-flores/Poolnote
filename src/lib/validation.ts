import type { CurrencyCode } from "@/types/database";

export const MAX_TITLE_LENGTH = 80;
export const MAX_DESCRIPTION_LENGTH = 300;
export const MAX_NAME_LENGTH = 50;
export const MAX_NOTE_LENGTH = 200;
export const MAX_ACCOUNT_LABEL_LENGTH = 80;

export type ValidationResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: string };

export function validateOutingTitle(title: string): string | null {
  const t = title.trim();
  if (t.length < 1) return "Outing title is required.";
  if (t.length > MAX_TITLE_LENGTH) return `Title must be ${MAX_TITLE_LENGTH} characters or fewer.`;
  return null;
}

export function validateMemberName(name: string): string | null {
  const n = name.trim();
  if (n.length < 1) return "Name is required.";
  if (n.length > MAX_NAME_LENGTH) return `Name must be ${MAX_NAME_LENGTH} characters or fewer.`;
  return null;
}

export function validateDescription(description: string | null | undefined): string | null {
  if (description == null) return null;
  if (description.length > MAX_DESCRIPTION_LENGTH) {
    return `Description must be ${MAX_DESCRIPTION_LENGTH} characters or fewer.`;
  }
  return null;
}

export function validateNote(note: string | null | undefined): string | null {
  if (note == null) return null;
  if (note.length > MAX_NOTE_LENGTH) return `Note must be ${MAX_NOTE_LENGTH} characters or fewer.`;
  return null;
}

export function validatePaymentMethod(raw: string): ValidationResult<string> {
  const value = raw.trim();
  if (value.length < 1) return { ok: false, error: "Payment method is required." };
  if (value.length > MAX_ACCOUNT_LABEL_LENGTH) {
    return { ok: false, error: `Payment method must be ${MAX_ACCOUNT_LABEL_LENGTH} characters or fewer.` };
  }
  return { ok: true, value };
}

export function validateDestination(
  raw: string | null | undefined
): ValidationResult<string | null> {
  if (raw == null) return { ok: true, value: null };
  const value = raw.trim();
  if (value.length < 1) return { ok: false, error: "Destination is required." };
  if (value.length > MAX_ACCOUNT_LABEL_LENGTH) {
    return { ok: false, error: `Destination must be ${MAX_ACCOUNT_LABEL_LENGTH} characters or fewer.` };
  }
  return { ok: true, value };
}

export function validateCurrencyCode(code: string): code is CurrencyCode {
  return ["PHP", "USD", "EUR", "JPY", "SGD", "KRW", "AUD"].includes(code);
}

export function validateEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export function validatePassword(password: string): string | null {
  if (password.length < 8) return "Password must be at least 8 characters.";
  return null;
}
