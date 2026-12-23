import { PoolnoteLockup } from "@/components/brand/PoolnoteLogo";
import { VerifyResetOtpForm } from "@/components/auth/VerifyResetOtpForm";

export const dynamic = "force-dynamic";

export default function VerifyResetOtpPage() {
  return (
    <div className="min-h-dvh flex flex-col justify-center bg-canvas">
      <div className="w-full max-w-[390px] mx-auto px-lg py-xl">
        <main className="flex flex-col">
          <section className="flex flex-col items-center text-center mb-xl" aria-label="Poolnote">
            <h1 className="sr-only">Poolnote</h1>
            <PoolnoteLockup className="h-10 w-auto" />
          </section>
          <VerifyResetOtpForm />
        </main>
      </div>
    </div>
  );
}
