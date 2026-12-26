import type {
  Contribution,
  CurrencyCode,
  MemberDraft,
  OutingMember,
} from "@/types/database";

export const MAX_TITLE_LENGTH = 80;
export const MAX_DESCRIPTION_LENGTH = 300;
export const MAX_NAME_LENGTH = 50;
export const MAX_NOTE_LENGTH = 200;
export const MAX_ACCOUNT_LABEL_LENGTH = 80;
export const MIN_USERNAME_LENGTH = 3;
export const MAX_USERNAME_LENGTH = 24;
export const USERNAME_PATTERN = /^[a-z0-9_]+$/;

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

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * A member counts as "registered" when it is linked to a Poolnote account.
 * `user_id` wins when present (authenticated views); otherwise fall back to
 * the public snapshot's `is_guest` flag.
 */
export function isRegisteredMember(
  member: Pick<OutingMember, "user_id" | "is_guest">
): boolean {
  if (member.user_id !== undefined) return Boolean(member.user_id);
  return member.is_guest === false;
}

export function formatMemberDisplayName(
  member: Pick<OutingMember, "name" | "user_id" | "is_guest">
): string {
  const trimmed = member.name.trim();
  if (!trimmed) return "Member";
  if (!isRegisteredMember(member)) return trimmed;
  return trimmed.split(/\s+/)[0] || trimmed;
}

/**
 * Normalize + validate member drafts for create/edit flows. Trims names,
 * enforces 1–50 chars, validates optional user_id UUIDs, caps the list at
 * 50, and rejects duplicate registered users (guests may share names).
 */
export function validateMemberDrafts(
  drafts: MemberDraft[]
): ValidationResult<MemberDraft[]> {
  if (drafts.length > 50) {
    return { ok: false, error: "An outing can have at most 50 members." };
  }
  const seenUserIds = new Set<string>();
  const value: MemberDraft[] = [];
  for (const draft of drafts) {
    const name = draft.name.trim();
    const nameError = validateMemberName(name);
    if (nameError) return { ok: false, error: nameError };
    const userId = draft.user_id ?? null;
    if (userId !== null) {
      if (!UUID_PATTERN.test(userId)) {
        return { ok: false, error: "Invalid member account." };
      }
      const key = userId.toLowerCase();
      if (seenUserIds.has(key)) {
        return { ok: false, error: "Each registered user can only be added once." };
      }
      seenUserIds.add(key);
    }
    value.push({
      name,
      user_id: userId,
      username: draft.username ?? null,
    });
  }
  return { ok: true, value };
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

/**
 * Validate an optional free-text money-holder / account holder name.
 * Empty input normalizes to null; non-empty must be 1–80 chars.
 */
export function validateHolderName(
  raw: string | null | undefined
): ValidationResult<string | null> {
  if (raw == null) return { ok: true, value: null };
  const value = raw.trim();
  if (value.length === 0) return { ok: true, value: null };
  if (value.length > MAX_ACCOUNT_LABEL_LENGTH) {
    return {
      ok: false,
      error: `Holder name must be ${MAX_ACCOUNT_LABEL_LENGTH} characters or fewer.`,
    };
  }
  return { ok: true, value };
}

export interface ResolvedHolder {
  label: string;
  username: string | null;
  member: OutingMember | null;
}

/**
 * Resolve who holds funds for a contribution/fund account: a linked outing
 * member (name + @username when registered) wins over free-text holder_name.
 */
export function resolveHolderDisplay(
  record: { holder_member_id?: string | null; holder_name?: string | null },
  membersById: Map<string, OutingMember>
): ResolvedHolder | null {
  if (record.holder_member_id) {
    const member = membersById.get(record.holder_member_id) ?? null;
    if (member) {
      return { label: member.name, username: member.username ?? null, member };
    }
  }
  const name = record.holder_name?.trim();
  if (name) return { label: name, username: null, member: null };
  return null;
}

/**
 * Reconcile a contribution's destination with its selected fund account.
 * An omitted destination is derived from the account label; a destination
 * that differs from the label (trimmed, case-insensitive) drops the account
 * link while preserving the user's explicit destination.
 */
export function reconcileFundAccountLink(params: {
  fundAccountId: string | null;
  destination: string;
  accountLabel: string | null;
}): { fundAccountId: string | null; destination: string } {
  if (!params.fundAccountId || params.accountLabel == null) {
    return { fundAccountId: params.fundAccountId, destination: params.destination };
  }
  const label = params.accountLabel.trim();
  if (!params.destination) {
    return { fundAccountId: params.fundAccountId, destination: label };
  }
  if (params.destination.toLowerCase() === label.toLowerCase()) {
    return { fundAccountId: params.fundAccountId, destination: params.destination };
  }
  return { fundAccountId: null, destination: params.destination };
}

/** "BPI · Gab" when a holder is known, otherwise just "BPI". */
export function formatFundLocationLabel(
  accountLabel: string,
  holderLabel: string | null | undefined
): string {
  const account = accountLabel.trim();
  const holder = holderLabel?.trim() ?? "";
  if (account && holder) return `${account} · ${holder}`;
  return account || holder;
}

/**
 * Short "who holds the money and where" summary for joined-activity cards,
 * e.g. "Held by Gab in BPI". Uses the largest pooled (holder, location)
 * bucket; returns null when no contribution records a holder or destination.
 */
export function summarizeTopFundHolder(
  contributions: ReadonlyArray<
    Pick<
      Contribution,
      "amount_cents" | "destination" | "holder_member_id" | "holder_name"
    >
  >,
  members: ReadonlyArray<OutingMember>
): string | null {
  const membersById = new Map(members.map((m) => [m.id, m]));
  const buckets = new Map<string, { holder: string | null; location: string; cents: number }>();

  for (const c of contributions) {
    const cents = Number.isFinite(c.amount_cents) ? Math.max(0, Math.floor(c.amount_cents)) : 0;
    if (cents <= 0) continue;
    const holder = resolveHolderDisplay(c, membersById)?.label ?? null;
    const location = c.destination?.trim() ?? "";
    if (!holder && !location) continue;
    const key = `${(holder ?? "").toLowerCase()}|${location.toLowerCase()}`;
    const bucket = buckets.get(key) ?? { holder, location, cents: 0 };
    bucket.cents += cents;
    buckets.set(key, bucket);
  }

  let best: { holder: string | null; location: string; cents: number } | null = null;
  for (const bucket of buckets.values()) {
    if (!best || bucket.cents > best.cents) best = bucket;
  }
  if (!best) return null;

  if (best.holder && best.location) return `Held by ${best.holder} in ${best.location}`;
  if (best.holder) return `Held by ${best.holder}`;
  return `Held in ${best.location}`;
}

export function validateEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export function validatePassword(password: string): string | null {
  if (password.length < 8) return "Password must be at least 8 characters.";
  return null;
}

/** Trim, strip a single leading "@", and lowercase a username candidate. */
export function normalizeUsername(raw: string): string {
  return raw.trim().replace(/^@+/, "").toLowerCase();
}

export function validateUsername(
  raw: string
): { ok: true; value: string } | { ok: false; error: string } {
  const value = normalizeUsername(raw);
  if (value.length < MIN_USERNAME_LENGTH || value.length > MAX_USERNAME_LENGTH) {
    return {
      ok: false,
      error: `Username must be ${MIN_USERNAME_LENGTH}–${MAX_USERNAME_LENGTH} characters.`,
    };
  }
  if (!USERNAME_PATTERN.test(value)) {
    return { ok: false, error: "Usernames can only use lowercase letters, numbers, and underscores." };
  }
  return { ok: true, value };
}

export type LoginIdentifier =
  | { type: "email"; value: string }
  | { type: "username"; value: string }
  | { type: "invalid"; error: string };

/**
 * Classify a sign-in identifier: anything with "@" past the first character
 * is treated as an email; otherwise it's normalized as a username.
 */
export function classifyLoginIdentifier(raw: string): LoginIdentifier {
  const trimmed = raw.trim();
  if (!trimmed) return { type: "invalid", error: "Enter your email or username." };

  const atIndex = trimmed.indexOf("@");
  if (atIndex > 0) {
    if (!validateEmail(trimmed)) {
      return { type: "invalid", error: "Enter a valid email address." };
    }
    return { type: "email", value: trimmed.toLowerCase() };
  }

  const username = normalizeUsername(trimmed);
  const result = validateUsername(username);
  if (!result.ok) {
    return { type: "invalid", error: "Enter a valid email or username." };
  }
  return { type: "username", value: result.value };
}
