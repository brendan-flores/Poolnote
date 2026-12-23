import { describe, it, expect, vi, beforeEach } from "vitest";
import { readFileSync, existsSync } from "node:fs";
import { NextRequest } from "next/server";

vi.mock("@/lib/supabase/env", () => ({
  isSupabaseConfigured: vi.fn(() => true),
  isDeferredSignupConfigured: vi.fn(() => true),
}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));
vi.mock("@/lib/auth/signupEmail", () => ({
  sendSignupOtpEmail: vi.fn(),
  SignupEmailError: class SignupEmailError extends Error {
    constructor(message: string) {
      super(message);
      this.name = "SignupEmailError";
    }
  },
}));

import { POST as requestOtp } from "@/app/api/auth/signup/request-otp/route";
import { POST as resendOtp } from "@/app/api/auth/signup/resend-otp/route";
import { POST as verifyOtp } from "@/app/api/auth/signup/verify-otp/route";
import { isConfirmedUser } from "@/lib/auth/requireConfirmedUser";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { sendSignupOtpEmail, SignupEmailError } from "@/lib/auth/signupEmail";
import { isDeferredSignupConfigured } from "@/lib/supabase/env";
import {
  decryptPendingPassword,
  encryptPendingPassword,
  hashOtp,
  normalizeSignupEmail,
  OTP_TTL_MINUTES,
  parseEncryptionKey,
} from "@/lib/auth/signupCrypto";

const SECRET = "test-hmac-secret";
const ENC_KEY_HEX = "a".repeat(64);
const ENC_KEY = Buffer.from(ENC_KEY_HEX, "hex");
const EMAIL = "newuser@example.com";
const PASSWORD = "password123";

const VALID_BODY = {
  fullName: "Test User",
  email: EMAIL,
  password: PASSWORD,
  confirmPassword: PASSWORD,
};

// ---------------------------------------------------------------------------
// Mock plumbing
// ---------------------------------------------------------------------------

type QueryResult = { data?: unknown; error?: { message: string } | null };

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type MockBuilder = Record<string, any> & { __result: QueryResult };

function makeBuilder(result: QueryResult): MockBuilder {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const b: any = {
    __result: result,
  };
  for (const m of [
    "select", "eq", "neq", "is", "not", "gt", "gte", "lt", "lte", "in",
    "order", "limit", "delete", "update", "insert", "upsert", "contains",
    "filter", "match",
  ]) {
    b[m] = vi.fn(() => b);
  }
  b.maybeSingle = vi.fn(async () => b.__result);
  b.single = vi.fn(async () => b.__result);
  // Thenable so `await builder` resolves the configured result.
  b.then = (onFulfilled: (v: QueryResult) => unknown, onRejected?: (e: unknown) => unknown) =>
    Promise.resolve(b.__result).then(onFulfilled, onRejected);
  return b as MockBuilder;
}

interface MockAdmin {
  rpc: ReturnType<typeof vi.fn>;
  from: ReturnType<typeof vi.fn>;
  auth: { admin: { createUser: ReturnType<typeof vi.fn> } };
  builders: MockBuilder[];
  rpcResults: Record<string, QueryResult>;
  tableResults: QueryResult[];
}

function setupAdmin(): MockAdmin {
  const mock: MockAdmin = {
    rpc: vi.fn(),
    from: vi.fn(),
    auth: { admin: { createUser: vi.fn() } },
    builders: [],
    rpcResults: {},
    tableResults: [],
  };
  mock.rpc.mockImplementation(async (name: string) => {
    return mock.rpcResults[name] ?? { data: null, error: null };
  });
  mock.from.mockImplementation(() => {
    const result = mock.tableResults.shift() ?? { data: null, error: null };
    const b = makeBuilder(result);
    mock.builders.push(b);
    return b;
  });
  vi.mocked(createAdminClient).mockReturnValue(mock as never);
  return mock;
}

function postJson(
  path: string,
  body: unknown,
  headers: Record<string, string> = {}
): NextRequest {
  return new NextRequest(`http://localhost${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
}

async function body(res: Response) {
  return (await res.json()) as Record<string, unknown>;
}

beforeEach(() => {
  vi.clearAllMocks();
  process.env.OTP_HMAC_SECRET = SECRET;
  process.env.PENDING_SIGNUP_ENCRYPTION_KEY = ENC_KEY_HEX;
  vi.mocked(isDeferredSignupConfigured).mockReturnValue(true);
  vi.mocked(sendSignupOtpEmail).mockResolvedValue(undefined);
});

// ---------------------------------------------------------------------------
// isConfirmedUser
// ---------------------------------------------------------------------------

describe("isConfirmedUser", () => {
  it("rejects null/undefined users", () => {
    expect(isConfirmedUser(null)).toBe(false);
    expect(isConfirmedUser(undefined)).toBe(false);
  });
  it("rejects users without email_confirmed_at", () => {
    expect(isConfirmedUser({ email_confirmed_at: null } as never)).toBe(false);
    expect(isConfirmedUser({} as never)).toBe(false);
  });
  it("accepts users with email_confirmed_at set", () => {
    expect(
      isConfirmedUser({ email_confirmed_at: "2026-01-01T00:00:00Z" } as never)
    ).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// request-otp
// ---------------------------------------------------------------------------

describe("POST /api/auth/signup/request-otp", () => {
  it("returns 503 when deferred signup is not configured (no signUp fallback)", async () => {
    vi.mocked(isDeferredSignupConfigured).mockReturnValue(false);
    const admin = setupAdmin();
    const res = await requestOtp(postJson("/api/auth/signup/request-otp", VALID_BODY));
    expect(res.status).toBe(503);
    expect(createAdminClient).not.toHaveBeenCalled();
    expect(admin.from).not.toHaveBeenCalled();
    expect(sendSignupOtpEmail).not.toHaveBeenCalled();
  });

  it("returns 503 when PENDING_SIGNUP_ENCRYPTION_KEY is missing or invalid", async () => {
    for (const bad of ["", "not-a-key", "a".repeat(63), "g".repeat(64)]) {
      vi.clearAllMocks();
      process.env.PENDING_SIGNUP_ENCRYPTION_KEY = bad;
      const res = await requestOtp(postJson("/api/auth/signup/request-otp", VALID_BODY));
      expect(res.status).toBe(503);
      expect(createAdminClient).not.toHaveBeenCalled();
      expect(sendSignupOtpEmail).not.toHaveBeenCalled();
    }
  });

  it("rejects a weak password", async () => {
    setupAdmin();
    const res = await requestOtp(
      postJson("/api/auth/signup/request-otp", { ...VALID_BODY, password: "short", confirmPassword: "short" })
    );
    expect(res.status).toBe(400);
    expect(sendSignupOtpEmail).not.toHaveBeenCalled();
  });

  it("rejects mismatched confirmPassword", async () => {
    setupAdmin();
    const res = await requestOtp(
      postJson("/api/auth/signup/request-otp", { ...VALID_BODY, confirmPassword: "different1" })
    );
    expect(res.status).toBe(400);
    expect((await body(res)).error).toMatch(/match/i);
    expect(sendSignupOtpEmail).not.toHaveBeenCalled();
  });

  it("returns generic success for an already-registered email without side effects", async () => {
    const admin = setupAdmin();
    admin.rpcResults.auth_user_exists_by_email = { data: true, error: null };
    const res = await requestOtp(postJson("/api/auth/signup/request-otp", VALID_BODY));
    expect(res.status).toBe(200);
    const json = await body(res);
    expect(json.ok).toBe(true);
    expect(admin.from).not.toHaveBeenCalled();
    expect(sendSignupOtpEmail).not.toHaveBeenCalled();
  });

  it("stores hashed OTP + encrypted password + full_name and emails a code", async () => {
    const admin = setupAdmin();
    admin.rpcResults.auth_user_exists_by_email = { data: false, error: null };
    admin.tableResults.push({ data: null, error: null }); // existing row lookup
    admin.tableResults.push({ data: null, error: null }); // upsert
    const res = await requestOtp(
      postJson("/api/auth/signup/request-otp", { ...VALID_BODY, email: "  NEWUSER@Example.com " })
    );
    expect(res.status).toBe(200);
    expect((await body(res)).ok).toBe(true);

    const upsertBuilder = admin.builders[1];
    const upsertPayload = upsertBuilder.upsert.mock.calls[0][0] as Record<string, unknown>;
    expect(upsertPayload.email).toBe(EMAIL);
    expect(upsertPayload.full_name).toBe("Test User");
    expect(upsertPayload.otp_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(upsertPayload.verified_at).toBeNull();
    expect(upsertPayload.consumed_at).toBeNull();

    // Password is stored only as AES-256-GCM ciphertext — never plaintext.
    const ciphertext = upsertPayload.password_ciphertext as string;
    expect(ciphertext.startsWith("v1.")).toBe(true);
    expect(ciphertext).not.toContain(PASSWORD);
    expect(decryptPendingPassword(EMAIL, ciphertext, ENC_KEY)).toBe(PASSWORD);
    expect(JSON.stringify(upsertPayload)).not.toContain(PASSWORD);

    expect(sendSignupOtpEmail).toHaveBeenCalledTimes(1);
    const mail = vi.mocked(sendSignupOtpEmail).mock.calls[0][0];
    expect(mail.to).toBe(EMAIL);
    expect(mail.code).toMatch(/^\d{6}$/);
    expect(mail.expiresMinutes).toBe(OTP_TTL_MINUTES);
    // The emailed code must match the stored hash.
    expect(hashOtp(EMAIL, mail.code, SECRET)).toBe(upsertPayload.otp_hash);
  });

  it("stores null full_name when the name is blank", async () => {
    const admin = setupAdmin();
    admin.rpcResults.auth_user_exists_by_email = { data: false, error: null };
    admin.tableResults.push({ data: null, error: null });
    admin.tableResults.push({ data: null, error: null });
    const res = await requestOtp(
      postJson("/api/auth/signup/request-otp", { ...VALID_BODY, fullName: "   " })
    );
    expect(res.status).toBe(200);
    const upsertPayload = admin.builders[1].upsert.mock.calls[0][0] as Record<string, unknown>;
    expect(upsertPayload.full_name).toBeNull();
  });

  it("enforces the 60s resend cooldown", async () => {
    const admin = setupAdmin();
    admin.rpcResults.auth_user_exists_by_email = { data: false, error: null };
    admin.tableResults.push({
      data: {
        id: "p1",
        email: EMAIL,
        last_sent_at: new Date().toISOString(),
        window_started_at: new Date().toISOString(),
        send_count: 1,
      },
      error: null,
    });
    const res = await requestOtp(postJson("/api/auth/signup/request-otp", VALID_BODY));
    expect(res.status).toBe(429);
    const json = await body(res);
    expect(json.code).toBe("cooldown");
    expect(typeof json.cooldownSeconds).toBe("number");
    expect(sendSignupOtpEmail).not.toHaveBeenCalled();
  });

  it("enforces the hourly send cap", async () => {
    const admin = setupAdmin();
    admin.rpcResults.auth_user_exists_by_email = { data: false, error: null };
    const old = new Date(Date.now() - 2 * 60 * 1000).toISOString(); // cooldown passed
    admin.tableResults.push({
      data: {
        id: "p1",
        email: EMAIL,
        last_sent_at: old,
        window_started_at: new Date().toISOString(), // fresh window
        send_count: 5,
      },
      error: null,
    });
    const res = await requestOtp(postJson("/api/auth/signup/request-otp", VALID_BODY));
    expect(res.status).toBe(429);
    expect(sendSignupOtpEmail).not.toHaveBeenCalled();
  });

  it("rolls back state and returns 502 when email delivery fails (new row)", async () => {
    const admin = setupAdmin();
    admin.rpcResults.auth_user_exists_by_email = { data: false, error: null };
    admin.tableResults.push({ data: null, error: null }); // no existing row
    admin.tableResults.push({ data: null, error: null }); // upsert ok
    admin.tableResults.push({ data: null, error: null }); // delete rollback
    vi.mocked(sendSignupOtpEmail).mockRejectedValue(new SignupEmailError("provider down"));
    const res = await requestOtp(postJson("/api/auth/signup/request-otp", VALID_BODY));
    expect(res.status).toBe(502);
    const delBuilder = admin.builders[2];
    expect(delBuilder.delete).toHaveBeenCalled();
    expect(delBuilder.eq).toHaveBeenCalledWith("email", EMAIL);
  });

  it("restores the full prior snapshot (incl. credentials) on send failure", async () => {
    const priorRow = {
      id: "p1",
      email: EMAIL,
      full_name: "Old Name",
      password_ciphertext: "v1.prior.ciphertext.here",
      otp_hash: "f".repeat(64),
      otp_expires_at: new Date(Date.now() + 60_000).toISOString(),
      attempt_count: 2,
      send_count: 2,
      window_started_at: new Date(Date.now() - 30 * 60_000).toISOString(),
      last_sent_at: new Date(Date.now() - 2 * 60_000).toISOString(),
      verified_at: null,
      consumed_at: null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    const admin = setupAdmin();
    admin.rpcResults.auth_user_exists_by_email = { data: false, error: null };
    admin.tableResults.push({ data: priorRow, error: null }); // existing row
    admin.tableResults.push({ data: null, error: null }); // upsert ok
    admin.tableResults.push({ data: null, error: null }); // rollback upsert
    vi.mocked(sendSignupOtpEmail).mockRejectedValue(new SignupEmailError("provider down"));
    const res = await requestOtp(postJson("/api/auth/signup/request-otp", VALID_BODY));
    expect(res.status).toBe(502);
    const restoreBuilder = admin.builders[2];
    const restorePayload = restoreBuilder.upsert.mock.calls[0][0] as Record<string, unknown>;
    expect(restorePayload.full_name).toBe("Old Name");
    expect(restorePayload.password_ciphertext).toBe("v1.prior.ciphertext.here");
    expect(restorePayload.otp_hash).toBe("f".repeat(64));
    expect(restorePayload.attempt_count).toBe(2);
  });
});

// ---------------------------------------------------------------------------
// resend-otp
// ---------------------------------------------------------------------------

function activePendingRow(overrides: Record<string, unknown> = {}) {
  return {
    id: "p1",
    email: EMAIL,
    full_name: "Test User",
    password_ciphertext: "v1.prior.ciphertext.here",
    otp_hash: "e".repeat(64),
    otp_expires_at: new Date(Date.now() + 5 * 60_000).toISOString(),
    attempt_count: 2,
    send_count: 1,
    window_started_at: new Date(Date.now() - 2 * 60 * 60_000).toISOString(), // expired window
    last_sent_at: new Date(Date.now() - 2 * 60_000).toISOString(), // cooldown passed
    verified_at: null,
    consumed_at: null,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    ...overrides,
  };
}

describe("POST /api/auth/signup/resend-otp", () => {
  it("returns 503 when deferred signup is not configured", async () => {
    vi.mocked(isDeferredSignupConfigured).mockReturnValue(false);
    const res = await resendOtp(postJson("/api/auth/signup/resend-otp", { email: EMAIL }));
    expect(res.status).toBe(503);
    expect(sendSignupOtpEmail).not.toHaveBeenCalled();
  });

  it("returns generic 200 for an already-registered email with no side effects", async () => {
    const admin = setupAdmin();
    admin.rpcResults.auth_user_exists_by_email = { data: true, error: null };
    const res = await resendOtp(postJson("/api/auth/signup/resend-otp", { email: EMAIL }));
    expect(res.status).toBe(200);
    expect((await body(res)).ok).toBe(true);
    expect(admin.from).not.toHaveBeenCalled();
    expect(sendSignupOtpEmail).not.toHaveBeenCalled();
  });

  it("returns generic 200 (no write, no email) for missing/inactive rows", async () => {
    const scenarios: Array<Record<string, unknown> | null> = [
      null, // no pending row
      activePendingRow({ password_ciphertext: null }),
      activePendingRow({ verified_at: new Date().toISOString() }),
      activePendingRow({ consumed_at: new Date().toISOString() }),
      activePendingRow({ otp_expires_at: new Date(Date.now() - 1000).toISOString() }),
      activePendingRow({ otp_expires_at: null }),
    ];
    for (const row of scenarios) {
      vi.clearAllMocks();
      process.env.PENDING_SIGNUP_ENCRYPTION_KEY = ENC_KEY_HEX;
      vi.mocked(isDeferredSignupConfigured).mockReturnValue(true);
      vi.mocked(sendSignupOtpEmail).mockResolvedValue(undefined);
      const admin = setupAdmin();
      admin.rpcResults.auth_user_exists_by_email = { data: false, error: null };
      admin.tableResults.push({ data: row, error: null });
      const res = await resendOtp(postJson("/api/auth/signup/resend-otp", { email: EMAIL }));
      expect(res.status).toBe(200);
      expect((await body(res)).ok).toBe(true);
      expect(admin.builders).toHaveLength(1); // lookup only — no update/upsert
      expect(sendSignupOtpEmail).not.toHaveBeenCalled();
    }
  });

  it("rotates only the OTP and preserves full_name + password_ciphertext", async () => {
    const admin = setupAdmin();
    admin.rpcResults.auth_user_exists_by_email = { data: false, error: null };
    admin.tableResults.push({ data: activePendingRow(), error: null }); // lookup
    admin.tableResults.push({ data: { id: "p1" }, error: null }); // guarded update
    const res = await resendOtp(postJson("/api/auth/signup/resend-otp", { email: EMAIL }));
    expect(res.status).toBe(200);
    expect((await body(res)).ok).toBe(true);

    const updateBuilder = admin.builders[1];
    const updatePayload = updateBuilder.update.mock.calls[0][0] as Record<string, unknown>;
    expect(updatePayload.otp_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(updatePayload.otp_hash).not.toBe("e".repeat(64));
    expect(updatePayload.otp_expires_at).toBeTruthy();
    expect(updatePayload.attempt_count).toBe(0);
    // Credentials are untouched by the rotation payload.
    expect(updatePayload).not.toHaveProperty("full_name");
    expect(updatePayload).not.toHaveProperty("password_ciphertext");

    // Guarded update filters.
    expect(updateBuilder.eq).toHaveBeenCalledWith("id", "p1");
    expect(updateBuilder.is).toHaveBeenCalledWith("verified_at", null);
    expect(updateBuilder.is).toHaveBeenCalledWith("consumed_at", null);
    expect(updateBuilder.not).toHaveBeenCalledWith("password_ciphertext", "is", null);
    expect(updateBuilder.select).toHaveBeenCalledWith("id");

    expect(sendSignupOtpEmail).toHaveBeenCalledTimes(1);
    const mail = vi.mocked(sendSignupOtpEmail).mock.calls[0][0];
    expect(mail.code).toMatch(/^\d{6}$/);
    expect(hashOtp(EMAIL, mail.code, SECRET)).toBe(updatePayload.otp_hash);
  });

  it("enforces the 60s cooldown", async () => {
    const admin = setupAdmin();
    admin.rpcResults.auth_user_exists_by_email = { data: false, error: null };
    admin.tableResults.push({
      data: activePendingRow({ last_sent_at: new Date().toISOString() }),
      error: null,
    });
    const res = await resendOtp(postJson("/api/auth/signup/resend-otp", { email: EMAIL }));
    expect(res.status).toBe(429);
    expect((await body(res)).code).toBe("cooldown");
    expect(sendSignupOtpEmail).not.toHaveBeenCalled();
  });

  it("enforces the hourly send cap", async () => {
    const admin = setupAdmin();
    admin.rpcResults.auth_user_exists_by_email = { data: false, error: null };
    admin.tableResults.push({
      data: activePendingRow({
        send_count: 5,
        window_started_at: new Date().toISOString(), // fresh window
        last_sent_at: new Date(Date.now() - 2 * 60_000).toISOString(),
      }),
      error: null,
    });
    const res = await resendOtp(postJson("/api/auth/signup/resend-otp", { email: EMAIL }));
    expect(res.status).toBe(429);
    expect(sendSignupOtpEmail).not.toHaveBeenCalled();
  });

  it("returns generic 200 without emailing when the guarded update loses the race", async () => {
    const admin = setupAdmin();
    admin.rpcResults.auth_user_exists_by_email = { data: false, error: null };
    admin.tableResults.push({ data: activePendingRow(), error: null });
    admin.tableResults.push({ data: null, error: null }); // update matched nothing
    const res = await resendOtp(postJson("/api/auth/signup/resend-otp", { email: EMAIL }));
    expect(res.status).toBe(200);
    expect(sendSignupOtpEmail).not.toHaveBeenCalled();
  });

  it("restores the full prior snapshot on send failure", async () => {
    const prior = activePendingRow();
    const admin = setupAdmin();
    admin.rpcResults.auth_user_exists_by_email = { data: false, error: null };
    admin.tableResults.push({ data: prior, error: null }); // lookup
    admin.tableResults.push({ data: { id: "p1" }, error: null }); // update ok
    admin.tableResults.push({ data: null, error: null }); // rollback upsert
    vi.mocked(sendSignupOtpEmail).mockRejectedValue(new SignupEmailError("provider down"));
    const res = await resendOtp(postJson("/api/auth/signup/resend-otp", { email: EMAIL }));
    expect(res.status).toBe(502);
    const restoreBuilder = admin.builders[2];
    const restorePayload = restoreBuilder.upsert.mock.calls[0][0] as Record<string, unknown>;
    expect(restorePayload.full_name).toBe("Test User");
    expect(restorePayload.password_ciphertext).toBe("v1.prior.ciphertext.here");
    expect(restorePayload.otp_hash).toBe("e".repeat(64));
    expect(restorePayload.send_count).toBe(1);
  });
});

// ---------------------------------------------------------------------------
// verify-otp
// ---------------------------------------------------------------------------

const VALID_CODE = "123456";

function consumeRow(email: string, code: string) {
  return {
    id: "pending-1",
    otp_hash: hashOtp(email, code, SECRET),
    attempt_count: 1,
  };
}

function claimedRow(overrides: Record<string, unknown> = {}) {
  return {
    id: "pending-1",
    email: EMAIL,
    full_name: "Test User",
    password_ciphertext: encryptPendingPassword(
      EMAIL,
      PASSWORD,
      parseEncryptionKey(ENC_KEY_HEX)
    ),
    ...overrides,
  };
}

describe("POST /api/auth/signup/verify-otp", () => {
  function setupVerify(
    overrides: Partial<MockAdmin["rpcResults"]> = {},
    table: QueryResult[] = []
  ) {
    const admin = setupAdmin();
    admin.rpcResults.claim_signup_rate_limit = { data: true, error: null };
    admin.rpcResults.auth_user_exists_by_email = { data: false, error: null };
    admin.rpcResults.consume_signup_otp_attempt = {
      data: [consumeRow(normalizeSignupEmail(EMAIL), VALID_CODE)],
      error: null,
    };
    Object.assign(admin.rpcResults, overrides);
    admin.tableResults.push(...table);
    return admin;
  }

  function mockSignIn(error: { message: string } | null = null) {
    const signInWithPassword = vi.fn(async () => ({
      data: {},
      error,
    }));
    vi.mocked(createClient).mockResolvedValue({
      auth: { signInWithPassword },
    } as never);
    return signInWithPassword;
  }

  it("returns 503 when PENDING_SIGNUP_ENCRYPTION_KEY is invalid", async () => {
    process.env.PENDING_SIGNUP_ENCRYPTION_KEY = "bad-key";
    const res = await verifyOtp(postJson("/api/auth/signup/verify-otp", { email: EMAIL, token: VALID_CODE }));
    expect(res.status).toBe(503);
  });

  it("rejects malformed tokens", async () => {
    setupVerify();
    const res = await verifyOtp(postJson("/api/auth/signup/verify-otp", { email: EMAIL, token: "12" }));
    expect(res.status).toBe(400);
  });

  it("returns 400 for an invalid code", async () => {
    setupVerify();
    const res = await verifyOtp(
      postJson("/api/auth/signup/verify-otp", { email: EMAIL, token: "000000" })
    );
    expect(res.status).toBe(400);
    expect((await body(res)).error).toMatch(/invalid or expired/i);
  });

  it("returns 400 when no pending attempt exists", async () => {
    const admin = setupVerify({ consume_signup_otp_attempt: { data: [], error: null } }, [
      { data: null, error: null }, // row lookup for attempt status
    ]);
    const res = await verifyOtp(
      postJson("/api/auth/signup/verify-otp", { email: EMAIL, token: VALID_CODE })
    );
    expect(res.status).toBe(400);
    expect(admin.builders[0].maybeSingle).toHaveBeenCalled();
  });

  it("returns 429 when attempts are exhausted", async () => {
    setupVerify({ consume_signup_otp_attempt: { data: [], error: null } }, [
      {
        data: {
          attempt_count: 5,
          otp_expires_at: new Date(Date.now() + 60_000).toISOString(),
          verified_at: null,
          consumed_at: null,
        },
        error: null,
      },
    ]);
    const res = await verifyOtp(
      postJson("/api/auth/signup/verify-otp", { email: EMAIL, token: VALID_CODE })
    );
    expect(res.status).toBe(429);
  });

  it("claims atomically, creates the confirmed user, deletes the row, and signs in", async () => {
    const admin = setupVerify({}, [
      { data: claimedRow(), error: null }, // atomic claim update
      { data: null, error: null }, // pending_signups delete
    ]);
    admin.auth.admin.createUser.mockResolvedValue({ data: { user: { id: "u1" } }, error: null });
    const signInWithPassword = mockSignIn();

    const res = await verifyOtp(
      postJson("/api/auth/signup/verify-otp", { email: EMAIL, token: VALID_CODE })
    );
    expect(res.status).toBe(200);
    const json = await body(res);
    expect(json.ok).toBe(true);
    expect(json.redirectTo).toBe("/dashboard");

    // Atomic claim: single conditional update that burns the OTP.
    const claimBuilder = admin.builders[0];
    const claimPayload = claimBuilder.update.mock.calls[0][0] as Record<string, unknown>;
    expect(claimPayload.verified_at).toBeTruthy();
    expect(claimPayload.consumed_at).toBeTruthy();
    expect(claimPayload.otp_hash).toBeNull();
    expect(claimPayload.otp_expires_at).toBeNull();
    expect(claimBuilder.eq).toHaveBeenCalledWith("id", "pending-1");
    expect(claimBuilder.is).toHaveBeenCalledWith("verified_at", null);
    expect(claimBuilder.is).toHaveBeenCalledWith("consumed_at", null);
    expect(claimBuilder.gt).toHaveBeenCalledWith("otp_expires_at", expect.any(String));

    // Account created with email_confirm:true and full_name metadata.
    expect(admin.auth.admin.createUser).toHaveBeenCalledWith({
      email: EMAIL,
      password: PASSWORD,
      email_confirm: true,
      user_metadata: { full_name: "Test User" },
    });

    // Pending row deleted after successful creation.
    const delBuilder = admin.builders[1];
    expect(delBuilder.delete).toHaveBeenCalled();
    expect(delBuilder.eq).toHaveBeenCalledWith("id", "pending-1");

    expect(signInWithPassword).toHaveBeenCalledWith({ email: EMAIL, password: PASSWORD });
  });

  it("returns 409 SIGNUP_RESTART_REQUIRED on a lost concurrent claim (no createUser)", async () => {
    const admin = setupVerify({}, [
      { data: null, error: null }, // claim matched nothing
    ]);
    const res = await verifyOtp(
      postJson("/api/auth/signup/verify-otp", { email: EMAIL, token: VALID_CODE })
    );
    expect(res.status).toBe(409);
    const json = await body(res);
    expect(json.code).toBe("SIGNUP_RESTART_REQUIRED");
    expect(admin.auth.admin.createUser).not.toHaveBeenCalled();
  });

  it("scrubs credentials and returns 400 when password_ciphertext is missing", async () => {
    const admin = setupVerify({}, [
      { data: claimedRow({ password_ciphertext: null }), error: null },
      { data: null, error: null }, // scrub update
    ]);
    const res = await verifyOtp(
      postJson("/api/auth/signup/verify-otp", { email: EMAIL, token: VALID_CODE })
    );
    expect(res.status).toBe(400);
    expect((await body(res)).code).toBe("SIGNUP_RESTART_REQUIRED");
    const scrubBuilder = admin.builders[1];
    const scrubPayload = scrubBuilder.update.mock.calls[0][0] as Record<string, unknown>;
    expect(scrubPayload.password_ciphertext).toBeNull();
    expect(scrubPayload.full_name).toBeNull();
    expect(admin.auth.admin.createUser).not.toHaveBeenCalled();
  });

  it("scrubs credentials and returns 500 on tampered ciphertext", async () => {
    const good = encryptPendingPassword(EMAIL, PASSWORD, ENC_KEY);
    const parts = good.split(".");
    const i = Math.floor(parts[3].length / 2);
    parts[3] = parts[3].slice(0, i) + (parts[3][i] === "A" ? "B" : "A") + parts[3].slice(i + 1);
    const admin = setupVerify({}, [
      { data: claimedRow({ password_ciphertext: parts.join(".") }), error: null },
      { data: null, error: null }, // scrub update
    ]);
    const res = await verifyOtp(
      postJson("/api/auth/signup/verify-otp", { email: EMAIL, token: VALID_CODE })
    );
    expect(res.status).toBe(500);
    expect((await body(res)).code).toBe("SIGNUP_RESTART_REQUIRED");
    expect(admin.auth.admin.createUser).not.toHaveBeenCalled();
  });

  it("deletes the row and returns 409 when the email registered meanwhile", async () => {
    const admin = setupVerify(
      { auth_user_exists_by_email: { data: true, error: null } },
      [
        { data: claimedRow(), error: null }, // claim
        { data: null, error: null }, // delete
      ]
    );
    const res = await verifyOtp(
      postJson("/api/auth/signup/verify-otp", { email: EMAIL, token: VALID_CODE })
    );
    expect(res.status).toBe(409);
    const delBuilder = admin.builders[1];
    expect(delBuilder.delete).toHaveBeenCalled();
    expect(delBuilder.eq).toHaveBeenCalledWith("id", "pending-1");
    expect(admin.auth.admin.createUser).not.toHaveBeenCalled();
  });

  it("returns 409 on duplicate createUser error code and deletes the row", async () => {
    const admin = setupVerify({}, [
      { data: claimedRow(), error: null }, // claim
      { data: null, error: null }, // delete
    ]);
    admin.auth.admin.createUser.mockResolvedValue({
      data: null,
      error: { message: "A user with this email address has already been registered", code: "email_exists" },
    });
    const res = await verifyOtp(
      postJson("/api/auth/signup/verify-otp", { email: EMAIL, token: VALID_CODE })
    );
    expect(res.status).toBe(409);
    expect((await body(res)).error).toMatch(/already exists/i);
    expect(admin.builders[1].delete).toHaveBeenCalled();
  });

  it("detects duplicates via error_code and message regex", async () => {
    for (const err of [
      { message: "User already exists", error_code: "user_already_exists" },
      { message: "A user with this email address has already been registered" },
    ]) {
      vi.clearAllMocks();
      process.env.PENDING_SIGNUP_ENCRYPTION_KEY = ENC_KEY_HEX;
      const admin = setupVerify({}, [
        { data: claimedRow(), error: null },
        { data: null, error: null },
      ]);
      admin.auth.admin.createUser.mockResolvedValue({ data: null, error: err });
      const res = await verifyOtp(
        postJson("/api/auth/signup/verify-otp", { email: EMAIL, token: VALID_CODE })
      );
      expect(res.status).toBe(409);
    }
  });

  it("does NOT treat a bare 422 non-duplicate error as 409", async () => {
    const admin = setupVerify({}, [
      { data: claimedRow(), error: null }, // claim
      { data: null, error: null }, // scrub update
    ]);
    admin.auth.admin.createUser.mockResolvedValue({
      data: null,
      error: { status: 422, message: "Password should be at least 6 characters" },
    });
    const res = await verifyOtp(
      postJson("/api/auth/signup/verify-otp", { email: EMAIL, token: VALID_CODE })
    );
    expect(res.status).toBe(500);
    expect((await body(res)).code).toBe("SIGNUP_RESTART_REQUIRED");
    const scrubBuilder = admin.builders[1];
    const scrubPayload = scrubBuilder.update.mock.calls[0][0] as Record<string, unknown>;
    expect(scrubPayload.password_ciphertext).toBeNull();
    expect(scrubPayload.full_name).toBeNull();
  });

  it("scrubs credentials and returns 500 on non-duplicate createUser failure", async () => {
    const admin = setupVerify({}, [
      { data: claimedRow(), error: null }, // claim
      { data: null, error: null }, // scrub update
    ]);
    admin.auth.admin.createUser.mockResolvedValue({
      data: null,
      error: { message: "database unavailable" },
    });
    const res = await verifyOtp(
      postJson("/api/auth/signup/verify-otp", { email: EMAIL, token: VALID_CODE })
    );
    expect(res.status).toBe(500);
    expect((await body(res)).code).toBe("SIGNUP_RESTART_REQUIRED");
  });

  it("falls back to /login?signup=created when sign-in fails after creation", async () => {
    const admin = setupVerify({}, [
      { data: claimedRow(), error: null },
      { data: null, error: null }, // delete
    ]);
    admin.auth.admin.createUser.mockResolvedValue({ data: { user: { id: "u1" } }, error: null });
    mockSignIn({ message: "no session" });
    const res = await verifyOtp(
      postJson("/api/auth/signup/verify-otp", { email: EMAIL, token: VALID_CODE })
    );
    expect(res.status).toBe(200);
    const json = await body(res);
    expect(json.ok).toBe(true);
    expect(json.redirectTo).toBe("/login?signup=created");
    expect(json.signInRequired).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// Source-level regression: deferred flows must not use Supabase signUp/OTP APIs
// ---------------------------------------------------------------------------

describe("deferred signup source guards", () => {
  const authFormSrc = readFileSync("src/components/auth/AuthForm.tsx", "utf8");
  const verifyEmailSrc = readFileSync("src/components/auth/VerifyEmailOtpForm.tsx", "utf8");
  const resetSrc = readFileSync("src/components/auth/VerifyResetOtpForm.tsx", "utf8");
  const requestOtpSrc = readFileSync("src/app/api/auth/signup/request-otp/route.ts", "utf8");
  const resendOtpSrc = readFileSync("src/app/api/auth/signup/resend-otp/route.ts", "utf8");
  const verifyOtpSrc = readFileSync("src/app/api/auth/signup/verify-otp/route.ts", "utf8");

  it("AuthForm uses supabase.auth.signUp, not the request-otp API", () => {
    expect(authFormSrc).toContain("auth.signUp");
    expect(authFormSrc).not.toContain("/api/auth/signup/request-otp");
  });

  it("VerifyEmailOtpForm uses supabase verifyOtp + resend, not the signup API", () => {
    expect(verifyEmailSrc).toContain("auth.verifyOtp");
    expect(verifyEmailSrc).toContain('type: "signup"');
    expect(verifyEmailSrc).toContain("auth.resend");
    expect(verifyEmailSrc).not.toContain("/api/auth/signup/verify-otp");
    expect(verifyEmailSrc).not.toContain("/api/auth/signup/resend-otp");
    expect(verifyEmailSrc).not.toContain("/api/auth/signup/request-otp");
  });

  it("password reset OTP flow is preserved (type: recovery)", () => {
    expect(resetSrc).toContain('type: "recovery"');
  });

  it("API routes never call supabase.auth.signUp or the removed complete flow", () => {
    for (const src of [requestOtpSrc, resendOtpSrc, verifyOtpSrc]) {
      expect(src).not.toContain("auth.signUp");
      expect(src).not.toContain("complete-signup");
      expect(src).not.toContain("poolnote_signup_ticket");
      expect(src).not.toContain("claim_signup_verification_ticket");
    }
  });

  it("two-step signup artifacts are fully removed", () => {
    expect(existsSync("src/app/api/auth/signup/complete/route.ts")).toBe(false);
    expect(existsSync("src/app/auth/complete-signup/page.tsx")).toBe(false);
    expect(existsSync("src/components/auth/CompleteSignupForm.tsx")).toBe(false);
  });
});
