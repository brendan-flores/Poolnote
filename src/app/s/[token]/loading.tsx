export default function PublicOutingLoading() {
  return (
    <div className="min-h-dvh bg-canvas" aria-busy="true" aria-label="Loading outing">
      <div className="max-w-[1280px] w-full mx-auto flex flex-col px-md pt-md lg:grid lg:grid-cols-[420px_minmax(0,1fr)] lg:items-start lg:gap-lg lg:px-lg lg:py-lg">
        {/* Masthead skeleton: view-only pill + brand + refresh placeholder */}
        <div className="bg-primary rounded-b-2xl px-lg pt-md pb-lg masthead-grid animate-pulse motion-reduce:animate-none">
          <div className="flex items-center justify-between gap-sm mb-lg">
            <div className="h-8 w-20 rounded-full bg-white/10" />
            <div className="h-4 w-16 rounded bg-white/10" />
            <div className="h-8 w-20 rounded-full bg-white/10" />
          </div>
          <div className="h-7 w-3/4 rounded bg-white/10 mb-sm" />
          <div className="flex items-center gap-sm mb-lg">
            <div className="h-6 w-24 rounded bg-white/10" />
            <div className="h-6 w-20 rounded bg-white/10" />
            <div className="h-6 w-24 rounded bg-white/10" />
          </div>
          <div className="relative -mx-lg my-md flex items-center" aria-hidden="true">
            <span className="w-3 h-3 -ml-1.5 rounded-full bg-canvas shrink-0" />
            <div className="flex-1 border-t border-dashed border-masthead-divider/25" />
            <span className="w-3 h-3 -mr-1.5 rounded-full bg-canvas shrink-0" />
          </div>
          <div className="pt-xs">
            <div className="h-4 w-28 rounded bg-white/10 mb-xs" />
            <div className="h-10 w-48 rounded bg-white/10 mb-md" />
            <div className="grid grid-cols-2 gap-md">
              <div className="h-10 rounded bg-white/10" />
              <div className="h-10 rounded bg-white/10" />
            </div>
          </div>
        </div>

        <div className="flex min-w-0 flex-col">
          {/* Tab bar skeleton */}
          <div className="pt-lg">
            <div className="grid grid-cols-3 bg-surface-subtle rounded-xl p-xs max-w-md">
              <div className="py-sm rounded-md bg-surface animate-pulse motion-reduce:animate-none" />
              <div className="py-sm rounded-md animate-pulse motion-reduce:animate-none" />
              <div className="py-sm rounded-md animate-pulse motion-reduce:animate-none" />
            </div>
          </div>

          {/* Overview cards skeleton */}
          <div className="py-lg pb-xl flex flex-col gap-lg">
            <div className="bg-surface border border-outline rounded-xl p-md flex flex-col gap-sm cool-card-shadow animate-pulse motion-reduce:animate-none">
              <div className="h-5 w-32 rounded bg-surface-subtle" />
              <div className="h-8 w-40 rounded bg-table-row-alt" />
              <div className="flex gap-sm pt-xs">
                <div className="h-4 w-24 rounded bg-table-row-alt" />
                <div className="h-4 w-20 rounded bg-table-row-alt" />
              </div>
            </div>
            <div className="bg-surface border border-outline rounded-xl p-md flex flex-col gap-sm cool-card-shadow animate-pulse motion-reduce:animate-none">
              <div className="flex items-baseline justify-between gap-sm">
                <div className="h-4 w-28 rounded bg-surface-subtle" />
                <div className="h-6 w-24 rounded bg-table-row-alt" />
              </div>
              <div className="flex items-center gap-lg pt-xs">
                <div className="w-20 h-20 rounded-full bg-surface-subtle shrink-0" />
                <div className="flex-1 flex flex-col gap-xs">
                  <div className="h-4 w-full rounded bg-table-row-alt" />
                  <div className="h-4 w-4/5 rounded bg-table-row-alt" />
                  <div className="h-4 w-3/5 rounded bg-table-row-alt" />
                </div>
              </div>
            </div>
            <div className="bg-surface border border-outline rounded-xl overflow-hidden cool-card-shadow animate-pulse motion-reduce:animate-none">
              <div className="h-9 bg-table-header border-b border-table-divider" />
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="h-11 border-b border-table-divider flex items-center gap-sm px-md">
                  <div className="h-7 w-7 rounded-full bg-surface-subtle" />
                  <div className="h-4 w-28 rounded bg-surface-subtle" />
                  <div className="ml-auto h-4 w-16 rounded bg-surface-subtle" />
                </div>
              ))}
            </div>
            <div className="bg-surface border border-outline rounded-xl overflow-hidden cool-card-shadow animate-pulse motion-reduce:animate-none">
              <div className="h-9 bg-table-header border-b border-table-divider" />
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-11 border-b border-table-divider flex items-center gap-sm px-md">
                  <div className="h-4 w-20 rounded bg-surface-subtle" />
                  <div className="h-4 w-32 rounded bg-surface-subtle" />
                  <div className="ml-auto h-4 w-20 rounded bg-surface-subtle" />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
