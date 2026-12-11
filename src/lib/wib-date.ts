/**
 * Helper kalender WIB (Asia/Jakarta, UTC+7) terpadu agar seluruh perhitungan
 * tanggal tetap konsisten pada pukul 00:00-06:59 WIB maupun di server UTC.
 */

export const WIB_TIMEZONE = "Asia/Jakarta";
const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

export interface WibDateParts {
  year: number;
  month: number; // 1-12
  day: number; // 1-31
}

const NAIVE_ISO_DATE_RE =
  /^(\d{4})-(\d{2})-(\d{2})(?:T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?)?$/;

function isValidCalendarParts(year: number, month: number, day: number): boolean {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) {
    return false;
  }
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const check = new Date(Date.UTC(year, month - 1, day));
  return (
    check.getUTCFullYear() === year &&
    check.getUTCMonth() === month - 1 &&
    check.getUTCDate() === day
  );
}

function formatDateInWib(date: Date): string {
  try {
    const formatted = new Intl.DateTimeFormat("en-CA", {
      timeZone: WIB_TIMEZONE,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(date);
    if (/^\d{4}-\d{2}-\d{2}$/.test(formatted)) {
      return formatted;
    }
  } catch {
    // Fallback offset tetap UTC+7 (WIB tidak memiliki DST)
  }
  return new Date(date.getTime() + WIB_OFFSET_MS).toISOString().slice(0, 10);
}

/**
 * Mengonversi nilai tanggal (YYYY-MM-DD, ISO timestamp, atau Date) menjadi
 * kunci tanggal kalender WIB "YYYY-MM-DD".
 *
 * String tanggal polos tanpa zona waktu (mis. "2026-10-23" atau "2026-10-23T00:00:00")
 * dipertahankan sesuai tanggal kalender aslinya agar tidak bergeser.
 * Timestamp berzona waktu (mis. "...Z" atau "+00:00") dikonversi ke tanggal WIB.
 */
export function toWibDateKey(value?: string | Date | null): string | null {
  if (value === null || value === undefined) return null;

  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return null;
    const naiveMatch = trimmed.match(NAIVE_ISO_DATE_RE);
    if (naiveMatch) {
      const year = Number(naiveMatch[1]);
      const month = Number(naiveMatch[2]);
      const day = Number(naiveMatch[3]);
      if (isValidCalendarParts(year, month, day)) {
        return `${naiveMatch[1]}-${naiveMatch[2]}-${naiveMatch[3]}`;
      }
      return null;
    }
  }

  const parsed = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  return formatDateInWib(parsed);
}

/**
 * Mengembalikan tanggal hari ini dalam zona WIB dengan format "YYYY-MM-DD".
 */
export function getTodayWibDateKey(now: Date = new Date()): string {
  const safeNow = Number.isNaN(now.getTime()) ? new Date() : now;
  return formatDateInWib(safeNow);
}

/**
 * Mengurai nilai tanggal menjadi bagian kalender WIB `{ year, month, day }`.
 */
export function getWibDateParts(value?: string | Date | null): WibDateParts | null {
  const key = toWibDateKey(value);
  if (!key) return null;
  const match = key.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  return {
    year: Number(match[1]),
    month: Number(match[2]),
    day: Number(match[3]),
  };
}

/**
 * Mengonversi tanggal kalender WIB menjadi objek Date pada 00:00:00.000 UTC
 * untuk tanggal kalender tersebut. Cocok untuk perbandingan terhadap kolom
 * DateTime DB yang disimpan pada 00:00:00.000Z (mis. targetEndDate, deadline).
 */
export function toWibCalendarUtcMidnight(value: string | Date = new Date()): Date | null {
  const parts = getWibDateParts(value);
  if (!parts) return null;
  return new Date(Date.UTC(parts.year, parts.month - 1, parts.day));
}

/**
 * Menambahkan sejumlah hari kalender ke objek Date UTC midnight.
 */
export function addCalendarDaysUtc(baseUtcMidnight: Date, days: number): Date {
  return new Date(baseUtcMidnight.getTime() + days * MS_PER_DAY);
}
