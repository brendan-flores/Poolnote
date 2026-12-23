import { redirect } from "next/navigation";
import { TicketMark } from "@/components/brand/PoolnoteLogo";
import { VerifyEmailOtpForm } from "@/components/auth/VerifyEmailOtpForm";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { isConfirmedUser } from "@/lib/auth/requireConfirmedUser";

export const dynamic = "force-dynamic";

export default async function VerifyEmailOtpPage() {
  if (isSupabaseConfigured()) {
    try {
      const supabase = await createClient();
      const { data } = await supabase.auth.getUser();
      if (isConfirmedUser(data.user)) redirect("/dashboard");
    } catch {
      // fall through to verification form
    }
  }

  return (
    <div className="min-h-dvh flex flex-col justify-center bg-canvas">
      <div className="w-full max-w-[390px] mx-auto px-lg py-xl">
        <main className="flex flex-col">
          <section className="flex flex-col items-center text-center mb-xl" aria-label="Poolnote">
            <div className="w-10 h-10 rounded-lg bg-primary text-on-primary flex items-center justify-center shrink-0 cool-card-shadow" aria-hidden="true">
              <TicketMark className="w-5 h-[18px] text-masthead-muted" />
            </div>
            <span className="font-headline text-xl font-bold tracking-tight text-on-surface mt-sm">
              Poolnote
            </span>
          </section>
          <VerifyEmailOtpForm />
        </main>
      </div>
    </div>
  );
}
