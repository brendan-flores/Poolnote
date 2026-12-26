export default function DashboardLoading() {
  return (
    <div className="min-h-screen flex flex-col bg-canvas" aria-busy="true" aria-label="Loading dashboard">
      <div className="mx-auto w-full max-w-[390px] lg:max-w-[1280px] flex-1 flex flex-col">
        {/* Brand header skeleton */}
        <div className="bg-primary rounded-b-2xl px-lg py-md flex items-center justify-between gap-sm masthead-grid">
          <div className="flex items-center gap-sm">
            <div className="h-[18px] w-5 rounded bg-white/10 animate-pulse motion-reduce:animate-none" />
            <div className="h-5 w-24 rounded bg-white/10 animate-pulse motion-reduce:animate-none" />
          </div>
          <div className="h-9 w-9 rounded-full bg-white/10 animate-pulse motion-reduce:animate-none" />
        </div>

        <div className="px-lg pt-lg flex items-center justify-between gap-sm">
          <div className="h-7 w-28 rounded bg-surface-subtle animate-pulse motion-reduce:animate-none" />
          <div className="h-9 w-28 rounded-md bg-primary/40 animate-pulse motion-reduce:animate-none" />
        </div>

        <div className="px-lg pt-md">
          <div className="grid grid-cols-2 bg-surface-subtle rounded-xl p-xs">
            <div className="py-sm rounded-md bg-surface animate-pulse motion-reduce:animate-none" />
            <div className="py-sm rounded-md animate-pulse motion-reduce:animate-none" />
          </div>
        </div>

        <main className="flex-1 px-lg pt-md pb-xl flex flex-col gap-md">
          <div className="h-10 rounded-md bg-surface border border-outline animate-pulse motion-reduce:animate-none" />
          <div className="grid grid-cols-1 gap-sm md:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="bg-surface border border-outline rounded-xl p-md flex flex-col gap-md cool-card-shadow animate-pulse motion-reduce:animate-none"
              >
                <div className="flex items-center justify-between gap-sm">
                  <div className="h-5 w-40 rounded bg-surface-subtle" />
                  <div className="h-5 w-5 rounded bg-surface-subtle" />
                </div>
                <div className="h-4 w-56 rounded bg-table-row-alt" />
                <div className="grid grid-cols-2 gap-md pt-sm border-t border-table-divider">
                  <div className="h-8 rounded bg-surface-subtle" />
                  <div className="h-8 rounded bg-surface-subtle pl-md border-l border-table-divider" />
                </div>
              </div>
            ))}
          </div>
        </main>
      </div>
    </div>
  );
}
