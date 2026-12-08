export default function ReportsLoading() {
  return (
    <div
      role="status"
      aria-label="Memuat laporan portofolio"
      className="space-y-4"
    >
      <span className="sr-only">Memuat laporan portofolio...</span>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="h-7 w-56 rounded bg-surface-active animate-pulse" />
        <div className="flex gap-2">
          <div className="h-9 w-28 rounded-md bg-surface-hover animate-pulse" />
          <div className="h-9 w-28 rounded-md bg-surface-active animate-pulse" />
        </div>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[1, 2, 3, 4].map((idx) => (
          <div
            key={idx}
            className="h-24 rounded-lg border border-line bg-surface p-4 space-y-2"
          >
            <div className="h-3 w-24 rounded bg-surface-hover animate-pulse" />
            <div className="h-6 w-28 rounded bg-surface-active animate-pulse" />
          </div>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="h-72 rounded-lg border border-line bg-surface p-4 lg:col-span-7 animate-pulse" />
        <div className="h-72 rounded-lg border border-line bg-surface p-4 lg:col-span-5 animate-pulse" />
      </div>
    </div>
  );
}
