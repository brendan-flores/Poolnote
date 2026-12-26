import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { classifyLoginIdentifier } from "@/lib/validation";

const INVALID_CREDENTIALS = "Invalid email/username or password.";

function jsonError(status: number, error: string) {
  return NextResponse.json({ ok: false, error }, { status });
}

function isUnconfirmedEmailError(message: string | undefined): boolean {
  return /email not confirmed|not confirmed/i.test(message ?? "");
}

export async function POST(req: NextRequest) {
  if (!isSupabaseConfigured()) {
    return jsonError(503, "Sign-in is temporarily unavailable.");
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonError(400, "Invalid request.");
  }
  const identifier =
    typeof (body as { identifier?: unknown })?.identifier === "string"
      ? (body as { identifier: string }).identifier
      : "";
  const password =
    typeof (body as { password?: unknown })?.password === "string"
      ? (body as { password: string }).password
      : "";

  const classified = classifyLoginIdentifier(identifier);
  if (classified.type === "invalid") {
    return jsonError(400, classified.error);
  }
  if (!password) {
    return jsonError(400, "Enter your password.");
  }

  const supabase = await createClient();
  let email = classified.type === "email" ? classified.value : null;

  if (classified.type === "username") {
    let admin;
    try {
      admin = createAdminClient();
    } catch {
      return jsonError(503, "Sign-in is temporarily unavailable.");
    }
    const { data, error } = await admin.rpc("get_login_email_by_username", {
      p_username: classified.value,
    });
    if (error) {
      console.error("get_login_email_by_username failed");
      return jsonError(500, "Something went wrong. Please try again.");
    }
    if (typeof data !== "string" || !data) {
      return jsonError(401, INVALID_CREDENTIALS);
    }
    email = data;
  }

  const { error: signInError } = await supabase.auth.signInWithPassword({
    email: email!,
    password,
  });
  if (signInError) {
    if (isUnconfirmedEmailError(signInError.message)) {
      return jsonError(401, "Please verify your email address before signing in.");
    }
    return jsonError(401, INVALID_CREDENTIALS);
  }

  return NextResponse.json({ ok: true });
}
