export default function DashboardLoading() {
  return (
    <div
      role="status"
      aria-label="Memuat dashboard"
      className="space-y-4"
    >
      <span className="sr-only">Memuat dashboard...</span>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-2">
          <div className="h-6 w-48 rounded bg-surface-active animate-pulse" />
          <div className="h-3.5 w-72 rounded bg-surface-hover animate-pulse" />
        </div>
        <div className="h-9 w-36 rounded-md bg-surface-active animate-pulse" />
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[1, 2, 3, 4].map((idx) => (
          <div
            key={idx}
            className="h-24 rounded-lg border border-line bg-surface p-4 space-y-2"
          >
            <div className="h-3 w-24 rounded bg-surface-hover animate-pulse" />
            <div className="h-6 w-32 rounded bg-surface-active animate-pulse" />
          </div>
        ))}
      </div>
      <div className="h-72 rounded-lg border border-line bg-surface p-4 space-y-3">
        <div className="h-4 w-52 rounded bg-surface-active animate-pulse" />
        <div className="h-52 w-full rounded bg-surface-hover animate-pulse" />
      </div>
    </div>
  );
}
