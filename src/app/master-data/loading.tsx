export default function MasterDataLoading() {
  return (
    <div
      role="status"
      aria-label="Memuat master data"
      className="space-y-6"
    >
      <span className="sr-only">Memuat ringkasan master data...</span>
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-line pb-4">
        <div className="space-y-2">
          <div className="h-6 w-56 rounded bg-surface-active animate-pulse" />
          <div className="h-4 w-96 max-w-full rounded bg-surface-hover animate-pulse" />
        </div>
        <div className="flex items-center gap-2">
          <div className="h-9 w-28 rounded-md bg-surface-active animate-pulse" />
          <div className="h-9 w-28 rounded-md bg-surface-active animate-pulse" />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
        {Array.from({ length: 5 }).map((_, idx) => (
          <div
            key={idx}
            className="h-[64px] rounded-lg border border-line bg-surface p-3 space-y-2 animate-pulse"
          >
            <div className="h-3.5 w-28 rounded bg-surface-active" />
            <div className="h-3 w-24 rounded bg-surface-hover" />
          </div>
        ))}
      </div>

      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="h-10 w-full sm:w-80 rounded-md bg-surface-active animate-pulse" />
        <div className="h-10 w-36 rounded-lg bg-surface-active animate-pulse" />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
        {Array.from({ length: 6 }).map((_, idx) => (
          <div
            key={idx}
            className="h-44 rounded-lg border border-line bg-surface p-4 space-y-3 animate-pulse"
          >
            <div className="h-5 w-44 rounded bg-surface-active" />
            <div className="h-3.5 w-full rounded bg-surface-hover" />
            <div className="h-3.5 w-3/4 rounded bg-surface-hover" />
          </div>
        ))}
      </div>
    </div>
  );
}
