export default function OutingLoading() {
  return (
    <div className="min-h-dvh bg-canvas" aria-busy="true" aria-label="Loading outing">
      <div className="mx-auto flex w-full max-w-[1280px] flex-col px-md pb-28 pt-md lg:grid lg:grid-cols-[420px_minmax(0,1fr)] lg:items-start lg:gap-lg lg:px-lg lg:py-lg lg:pb-lg">
        {/* Masthead skeleton */}
        <div className="bg-primary rounded-b-2xl px-lg pt-md pb-lg masthead-grid animate-pulse motion-reduce:animate-none">
          <div className="flex items-center justify-between gap-sm mb-lg">
            <div className="h-9 w-9 rounded-full bg-white/10" />
            <div className="h-4 w-20 rounded bg-white/10" />
            <div className="h-9 w-9 rounded-full bg-white/10" />
          </div>
          <div className="h-7 w-3/4 rounded bg-white/10 mb-sm" />
          <div className="h-4 w-1/2 rounded bg-white/10 mb-lg" />
          <div className="h-12 w-2/3 rounded bg-white/10 mb-md" />
          <div className="grid grid-cols-2 gap-md">
            <div className="h-10 rounded bg-white/10" />
            <div className="h-10 rounded bg-white/10" />
          </div>
        </div>

        {/* Mobile tab bar skeleton */}
        <div className="sticky top-0 z-20 -mx-md border-b border-outline bg-canvas/95 backdrop-blur lg:hidden">
          <div className="flex px-md gap-xs py-sm">
            <div className="flex-1 h-11 rounded-md bg-surface-subtle animate-pulse motion-reduce:animate-none" />
            <div className="flex-1 h-11 rounded-md bg-surface-subtle animate-pulse motion-reduce:animate-none" />
          </div>
        </div>

        {/* Overview cards skeleton */}
        <div className="flex flex-col gap-md pt-md lg:pt-0">
          <div className="bg-surface border border-outline rounded-xl p-lg flex flex-col gap-md cool-card-shadow animate-pulse motion-reduce:animate-none">
            <div className="h-5 w-32 rounded bg-surface-subtle" />
            <div className="h-8 w-40 rounded bg-table-row-alt" />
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
          <div className="bg-surface border border-outline rounded-xl p-lg flex flex-col gap-sm cool-card-shadow animate-pulse motion-reduce:animate-none">
            <div className="h-5 w-36 rounded bg-surface-subtle" />
            <div className="h-4 w-full rounded bg-table-row-alt" />
            <div className="h-4 w-4/5 rounded bg-table-row-alt" />
          </div>
        </div>

        {/* Ledger skeleton */}
        <div className="hidden min-w-0 flex-col gap-md pt-md lg:flex lg:pt-0 lg:col-start-2 lg:row-start-1">
          <div className="flex items-center justify-between gap-sm">
            <div className="h-6 w-16 rounded bg-surface-subtle animate-pulse motion-reduce:animate-none" />
            <div className="flex items-center gap-sm">
              <div className="h-11 flex-1 rounded-full bg-surface-subtle animate-pulse motion-reduce:animate-none" />
              <div className="h-11 flex-1 rounded-full bg-primary/30 animate-pulse motion-reduce:animate-none" />
            </div>
          </div>
          <div className="bg-surface border border-outline rounded-xl overflow-hidden cool-card-shadow animate-pulse motion-reduce:animate-none">
            <div className="h-9 bg-table-header border-b border-table-divider" />
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="h-11 border-b border-table-divider flex items-center gap-sm px-lg">
                <div className="h-4 w-16 rounded bg-surface-subtle" />
                <div className="h-4 w-32 rounded bg-surface-subtle" />
                <div className="ml-auto h-4 w-20 rounded bg-surface-subtle" />
              </div>
            ))}
          </div>
        </div>

        {/* Mobile bottom action bar skeleton */}
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-outline bg-surface/95 px-md py-sm pb-[calc(env(safe-area-inset-bottom)+0.5rem)] backdrop-blur lg:hidden">
          <div className="flex items-center gap-sm">
            <div className="flex-1 h-11 rounded-full bg-surface-subtle animate-pulse motion-reduce:animate-none" />
            <div className="flex-1 h-11 rounded-full bg-primary/40 animate-pulse motion-reduce:animate-none" />
          </div>
        </div>
      </div>
    </div>
  );
}
