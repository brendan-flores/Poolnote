import { Suspense } from "react";
import { redirect } from "next/navigation";
import { Eye } from "lucide-react";
import { PoolnoteLockup } from "@/components/brand/PoolnoteLogo";
import { AuthForm } from "@/components/auth/AuthForm";
import { AuthFormSkeleton } from "@/components/auth/AuthFormSkeleton";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { isConfirmedUser } from "@/lib/auth/requireConfirmedUser";

export const dynamic = "force-dynamic";

export default async function SignupPage() {
  if (isSupabaseConfigured()) {
    try {
      const supabase = await createClient();
      const { data } = await supabase.auth.getUser();
      if (isConfirmedUser(data.user)) redirect("/dashboard");
    } catch {
      // fall through to signup form
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-canvas">
      <div className="mx-auto w-full max-w-[390px] lg:max-w-[480px] flex-1 flex flex-col">
        <main className="flex-1 px-lg pb-xl flex flex-col">
          <section className="pt-lg lg:pt-16 flex flex-col items-center text-center" aria-label="Poolnote">
            <h1 className="sr-only">Poolnote</h1>
            <PoolnoteLockup className="h-10 w-auto" preload />
            <p className="font-body text-body-md text-on-surface-muted mt-xs">
              Create a free account to start tracking group outings.
            </p>
          </section>

          <Suspense fallback={<AuthFormSkeleton />}>
            <AuthForm mode="signup" />
          </Suspense>

          <aside className="mt-lg bg-table-row-alt border border-outline rounded-xl px-lg py-md flex items-start gap-md" aria-label="View-only link note">
            <Eye className="w-4 h-4 text-accent shrink-0 mt-0.5" aria-hidden="true" />
            <p className="font-label text-label-sm text-on-surface-muted">
              Just viewing a friend&apos;s outing? You don&apos;t need an account—open the
              view-only link (<code className="font-mono text-mono-sm text-on-surface">/s/…</code>) they shared.
            </p>
          </aside>
        </main>
      </div>
    </div>
  );
}
