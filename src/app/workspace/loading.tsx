export default function WorkspaceLoading() {
  return (
    <div
      role="status"
      aria-label="Memuat daftar proyek workspace"
      className="space-y-4"
    >
      <span className="sr-only">Memuat daftar proyek workspace...</span>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="h-7 w-64 rounded bg-surface-active animate-pulse" />
        <div className="h-9 w-40 rounded-md bg-surface-active animate-pulse" />
      </div>
      <div className="rounded-lg border border-line bg-surface p-3 flex flex-wrap gap-2">
        <div className="h-9 flex-1 min-w-[200px] rounded bg-surface-hover animate-pulse" />
        <div className="h-9 w-32 rounded bg-surface-hover animate-pulse" />
        <div className="h-9 w-32 rounded bg-surface-hover animate-pulse" />
      </div>
      <div className="rounded-lg border border-line bg-surface divide-y divide-line-subtle">
        {[1, 2, 3, 4, 5].map((idx) => (
          <div key={idx} className="flex items-center justify-between gap-4 px-4 py-3">
            <div className="h-4 w-1/3 rounded bg-surface-active animate-pulse" />
            <div className="h-4 w-1/4 rounded bg-surface-hover animate-pulse" />
            <div className="h-5 w-20 rounded-full bg-surface-hover animate-pulse" />
          </div>
        ))}
      </div>
    </div>
  );
}
