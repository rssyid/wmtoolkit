export default function RootLoading() {
  return (
    <div
      role="status"
      aria-label="Memuat halaman"
      className="space-y-4 p-4 sm:p-6"
    >
      <span className="sr-only">Memuat halaman...</span>
      <div className="h-7 w-56 rounded bg-surface-active animate-pulse" />
      <div className="rounded-lg border border-line bg-surface p-6 space-y-3">
        <div className="h-4 w-2/3 rounded bg-surface-active animate-pulse" />
        <div className="h-4 w-1/2 rounded bg-surface-hover animate-pulse" />
        <div className="h-36 w-full rounded bg-surface-hover animate-pulse" />
      </div>
    </div>
  );
}
