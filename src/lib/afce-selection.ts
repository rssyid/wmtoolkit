/**
 * Helper murni untuk memilih AFCE utama (aktif tunggal) per proyek.
 *
 * Aturan prioritas:
 * 1. AFCE yang belum diarsipkan (`!deletedAt`) dan statusnya bukan `Rejected`
 *    (atau `REJECTED` untuk enum DB), diambil yang paling baru.
 * 2. Bila tidak ada, AFCE `Rejected` terbaru yang belum diarsipkan.
 * 3. Opsional (`allowArchivedFallback`): AFCE terbaru dari arsip, dipakai
 *    untuk proyek yang sudah dihapus agar ringkasan nominal tetap terbaca.
 *
 * Urutan "terbaru": `createdAt` desc (bila kedua AFCE punya nilai valid),
 * lalu `afceNumber` desc (perbandingan numerik), lalu posisi array terakhir.
 */

export interface AfceSelectable {
  afceNumber?: string | null;
  status?: string | null;
  deletedAt?: string | Date | null;
  createdAt?: string | Date | null;
}

export interface SelectPrimaryAfceOptions {
  /** Izinkan fallback ke AFCE arsip terbaru bila tidak ada AFCE yang belum diarsipkan. */
  allowArchivedFallback?: boolean;
}

export function isRejectedAfceStatus(status?: string | null): boolean {
  return status === "Rejected" || status === "REJECTED";
}

function toTimeMs(value?: string | Date | null): number | null {
  if (!value) return null;
  const ms = value instanceof Date ? value.getTime() : new Date(value).getTime();
  return Number.isFinite(ms) ? ms : null;
}

/**
 * Pembanding urutan terbaru lebih dulu. Mengembalikan angka negatif bila `a`
 * lebih baru daripada `b`.
 */
export function compareAfceRecencyDesc(a: AfceSelectable, b: AfceSelectable): number {
  const aMs = toTimeMs(a.createdAt);
  const bMs = toTimeMs(b.createdAt);
  if (aMs !== null && bMs !== null && aMs !== bMs) {
    return bMs - aMs;
  }
  const aNum = (a.afceNumber || "").trim();
  const bNum = (b.afceNumber || "").trim();
  if (aNum !== bNum) {
    return bNum.localeCompare(aNum, "en", { numeric: true, sensitivity: "base" });
  }
  return 0;
}

function pickNewest<T extends AfceSelectable>(items: Array<{ item: T; index: number }>): T | undefined {
  if (items.length === 0) return undefined;
  const sorted = [...items].sort((x, y) => {
    const diff = compareAfceRecencyDesc(x.item, y.item);
    if (diff !== 0) return diff;
    // Posisi array yang lebih akhir dianggap lebih baru (query DB berurutan ASC).
    return y.index - x.index;
  });
  return sorted[0].item;
}

export function selectPrimaryAfce<T extends AfceSelectable>(
  afces: readonly T[] | null | undefined,
  options: SelectPrimaryAfceOptions = {}
): T | undefined {
  if (!afces || afces.length === 0) return undefined;
  const indexed = afces.map((item, index) => ({ item, index }));
  const notArchived = indexed.filter(({ item }) => !item.deletedAt);

  const active = notArchived.filter(({ item }) => !isRejectedAfceStatus(item.status));
  const primaryActive = pickNewest(active);
  if (primaryActive) return primaryActive;

  const rejected = notArchived.filter(({ item }) => isRejectedAfceStatus(item.status));
  const latestRejected = pickNewest(rejected);
  if (latestRejected) return latestRejected;

  if (options.allowArchivedFallback) {
    return pickNewest(indexed);
  }
  return undefined;
}

/**
 * Memilih AFCE utama untuk satu proyek dari daftar AFCE lintas proyek.
 */
export function selectPrimaryAfceForProject<T extends AfceSelectable & { projectId: string }>(
  afces: readonly T[] | null | undefined,
  projectId: string,
  options: SelectPrimaryAfceOptions = {}
): T | undefined {
  if (!afces || !projectId) return undefined;
  return selectPrimaryAfce(
    afces.filter((a) => a.projectId === projectId),
    options
  );
}

/**
 * Mengelompokkan AFCE per proyek lalu memilih AFCE utama masing-masing.
 */
export function buildPrimaryAfceByProject<T extends AfceSelectable & { projectId: string }>(
  afces: readonly T[] | null | undefined,
  options: SelectPrimaryAfceOptions = {}
): Map<string, T> {
  const grouped = new Map<string, T[]>();
  for (const a of afces || []) {
    const list = grouped.get(a.projectId);
    if (list) list.push(a);
    else grouped.set(a.projectId, [a]);
  }
  const result = new Map<string, T>();
  for (const [projectId, list] of grouped) {
    const selected = selectPrimaryAfce(list, options);
    if (selected) result.set(projectId, selected);
  }
  return result;
}
