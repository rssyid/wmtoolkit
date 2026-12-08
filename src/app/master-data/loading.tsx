export default function MasterDataLoading() {
  return (
    <div
      role="status"
      aria-label="Memuat master data"
      className="space-y-4"
    >
      <span className="sr-only">Memuat master data...</span>
      <div className="h-7 w-56 rounded bg-surface-active animate-pulse" />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {[1, 2, 3, 4, 5, 6].map((idx) => (
          <div
            key={idx}
            className="h-28 rounded-lg border border-line bg-surface p-4 space-y-2.5"
          >
            <div className="h-4 w-36 rounded bg-surface-active animate-pulse" />
            <div className="h-3 w-full rounded bg-surface-hover animate-pulse" />
            <div className="h-3 w-2/3 rounded bg-surface-hover animate-pulse" />
          </div>
        ))}
      </div>
    </div>
  );
}
