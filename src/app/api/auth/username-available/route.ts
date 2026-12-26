import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { validateUsername } from "@/lib/validation";

export async function POST(req: NextRequest) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { available: false, error: "Service unavailable." },
      { status: 503 }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ available: false, error: "Invalid request." }, { status: 400 });
  }
  const raw =
    typeof (body as { username?: unknown })?.username === "string"
      ? (body as { username: string }).username
      : "";

  const result = validateUsername(raw);
  if (!result.ok) {
    return NextResponse.json({ available: false, error: result.error });
  }

  const supabase = await createClient();
  // When called by a signed-in user (account settings), exclude their own row
  // so re-saving an unchanged username still reports available.
  const { data: userData } = await supabase.auth.getUser();
  const { data, error } = await supabase.rpc("is_username_available", {
    p_username: result.value,
    p_exclude_user_id: userData.user?.id ?? null,
  });
  if (error) {
    console.error("is_username_available failed");
    return NextResponse.json(
      { available: false, error: "Could not check username. Try again." },
      { status: 500 }
    );
  }

  return NextResponse.json({ available: data === true });
}
