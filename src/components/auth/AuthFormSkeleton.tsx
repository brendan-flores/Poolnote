const pulse = "animate-pulse motion-reduce:animate-none bg-surface-subtle rounded-md";

/**
 * Card-matched skeleton shown inside <Suspense> while AuthForm loads.
 * Mirrors the section shell in AuthForm.tsx (mt-xl surface card).
 */
export function AuthFormSkeleton() {
  return (
    <section
      className="mt-xl bg-surface border border-outline rounded-xl p-lg cool-card-shadow"
      aria-busy="true"
      aria-label="Loading sign-in form"
    >
      {/* Mode tabs */}
      <div className="grid grid-cols-2 bg-surface-subtle rounded-xl p-xs mb-lg">
        <div className={`${pulse} py-sm mx-0.5`} />
        <div className={`${pulse} py-sm mx-0.5 opacity-60`} />
      </div>

      {/* Google button */}
      <div className={`${pulse} h-11 w-full mb-lg`} />

      {/* Divider */}
      <div className="flex items-center gap-sm mb-lg">
        <div className="flex-1 border-t border-table-divider" />
        <div className="h-3 w-10 rounded bg-table-row-alt" />
        <div className="flex-1 border-t border-table-divider" />
      </div>

      {/* Inputs */}
      <div className="flex flex-col gap-md">
        <div className={`${pulse} h-11 w-full`} />
        <div className={`${pulse} h-11 w-full`} />
      </div>

      {/* Submit */}
      <div className={`${pulse} h-11 w-full mt-lg bg-primary/30`} />
    </section>
  );
}
