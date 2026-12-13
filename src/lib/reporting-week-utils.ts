import type {
  ReportingCalendarSetting,
  ReportingWeekDefinition,
  ResolvedReportingWeek,
} from "@/types";
import {
  addCalendarDaysUtc,
  getWibDateParts,
  toWibCalendarUtcMidnight,
  toWibDateKey,
} from "@/lib/wib-date";

export interface WeekdayOption {
  value: number;
  label: string;
  shortLabel: string;
}

export const WEEKDAY_OPTIONS: ReadonlyArray<WeekdayOption> = [
  { value: 0, label: "Minggu", shortLabel: "Min" },
  { value: 1, label: "Senin", shortLabel: "Sen" },
  { value: 2, label: "Selasa", shortLabel: "Sel" },
  { value: 3, label: "Rabu", shortLabel: "Rab" },
  { value: 4, label: "Kamis", shortLabel: "Kam" },
  { value: 5, label: "Jumat", shortLabel: "Jum" },
  { value: 6, label: "Sabtu", shortLabel: "Sab" },
];

export interface ReportingCyclePreset {
  id: string;
  label: string;
  weekStartDay: number;
  description: string;
}

export const REPORTING_CYCLE_PRESETS: ReadonlyArray<ReportingCyclePreset> = [
  {
    id: "business-week",
    label: "Business week (Senin sampai Minggu)",
    weekStartDay: 1,
    description: "Minggu laporan dimulai hari Senin dan berakhir hari Minggu.",
  },
  {
    id: "thursday-wednesday",
    label: "Siklus Kamis sampai Rabu",
    weekStartDay: 4,
    description: "Minggu laporan dimulai hari Kamis dan cut-off pada hari Rabu.",
  },
];

export const DEFAULT_REPORTING_CALENDAR_SETTING: ReportingCalendarSetting = {
  id: "default",
  weekStartDay: 1,
  defaultWeekPrefix: "W",
  updatedById: null,
};

export interface ReportingWeekKey {
  year: number;
  month: number;
  weekOrder: number;
}

function normalizeWeekStartDay(weekStartDay: number): number {
  if (!Number.isFinite(weekStartDay)) return 1;
  return ((Math.trunc(weekStartDay) % 7) + 7) % 7;
}

function normalizeWeekPrefix(weekPrefix?: string | null): string {
  const trimmed = (weekPrefix || "").trim();
  return trimmed || "W";
}

function formatUtcDateKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/**
 * Menghasilkan daftar minggu default berurutan untuk (year, month) berdasarkan
 * hari awal siklus (`weekStartDay`, 0=Minggu..6=Sabtu).
 *
 * Aturan kepemilikan bulan deterministik: setiap minggu 7 hari dimiliki oleh bulan
 * tempat `endDate` berada, sehingga setiap tanggal kalender masuk tepat ke 1 minggu
 * tanpa celah atau duplikasi lintas bulan (4 atau 5 minggu per bulan).
 */
export function generateDefaultWeeksForMonth(
  year: number,
  month: number,
  weekStartDay = 1,
  weekPrefix = "W"
): ResolvedReportingWeek[] {
  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) {
    return [];
  }

  const normalizedStartDay = normalizeWeekStartDay(weekStartDay);
  const weekEndDay = (normalizedStartDay + 6) % 7;
  const prefix = normalizeWeekPrefix(weekPrefix);
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();

  const weeks: ResolvedReportingWeek[] = [];
  for (let day = 1; day <= daysInMonth; day += 1) {
    const endUtc = new Date(Date.UTC(year, month - 1, day));
    if (endUtc.getUTCDay() !== weekEndDay) continue;

    const startUtc = addCalendarDaysUtc(endUtc, -6);
    const weekOrder = weeks.length + 1;
    weeks.push({
      year,
      month,
      weekOrder,
      weekName: `${prefix}${weekOrder}`,
      startDate: formatUtcDateKey(startUtc),
      endDate: formatUtcDateKey(endUtc),
      isCustom: false,
    });
  }

  return weeks;
}

/**
 * Mengembalikan daftar minggu aktif untuk (year, month): memakai override khusus
 * bila tersedia di `customDefinitions`, atau fallback ke generasi otomatis.
 */
export function resolveWeeksForMonth(
  year: number,
  month: number,
  setting?: Pick<ReportingCalendarSetting, "weekStartDay" | "defaultWeekPrefix"> | null,
  customDefinitions?: ReadonlyArray<ReportingWeekDefinition> | null
): ResolvedReportingWeek[] {
  const customForMonth = (customDefinitions || [])
    .filter((def) => def.year === year && def.month === month)
    .sort((a, b) => a.weekOrder - b.weekOrder);

  if (customForMonth.length > 0) {
    const mapped: ResolvedReportingWeek[] = [];
    for (const def of customForMonth) {
      const startKey = toWibDateKey(def.startDate);
      const endKey = toWibDateKey(def.endDate);
      if (!startKey || !endKey) continue;
      mapped.push({
        year: def.year,
        month: def.month,
        weekOrder: def.weekOrder,
        weekName: def.weekName.trim() || `W${def.weekOrder}`,
        startDate: startKey,
        endDate: endKey,
        isCustom: true,
      });
    }
    if (mapped.length > 0) {
      return mapped;
    }
  }

  return generateDefaultWeeksForMonth(
    year,
    month,
    setting?.weekStartDay ?? 1,
    setting?.defaultWeekPrefix ?? "W"
  );
}

/**
 * Memetakan sebuah tanggal (YYYY-MM-DD / ISO / Date) ke minggu laporan yang mencakupnya.
 */
export function resolveWeekForDate(
  dateStr: string | Date | null | undefined,
  setting?: Pick<ReportingCalendarSetting, "weekStartDay" | "defaultWeekPrefix"> | null,
  customDefinitions?: ReadonlyArray<ReportingWeekDefinition> | null
): ResolvedReportingWeek | null {
  const dateKey = toWibDateKey(dateStr);
  if (!dateKey) return null;

  const sortedCustom = [...(customDefinitions || [])].sort(compareWeekKey);
  for (const def of sortedCustom) {
    const startKey = toWibDateKey(def.startDate);
    const endKey = toWibDateKey(def.endDate);
    if (startKey && endKey && startKey <= dateKey && dateKey <= endKey) {
      return {
        year: def.year,
        month: def.month,
        weekOrder: def.weekOrder,
        weekName: def.weekName.trim() || `W${def.weekOrder}`,
        startDate: startKey,
        endDate: endKey,
        isCustom: true,
      };
    }
  }

  const utcMidnight = toWibCalendarUtcMidnight(dateKey);
  if (!utcMidnight) return null;

  const normalizedStartDay = normalizeWeekStartDay(setting?.weekStartDay ?? 1);
  const weekEndDay = (normalizedStartDay + 6) % 7;
  const offsetToEnd = (weekEndDay - utcMidnight.getUTCDay() + 7) % 7;
  const endUtc = addCalendarDaysUtc(utcMidnight, offsetToEnd);
  const ownerYear = endUtc.getUTCFullYear();
  const ownerMonth = endUtc.getUTCMonth() + 1;

  const ownerWeeks = resolveWeeksForMonth(ownerYear, ownerMonth, setting, customDefinitions);
  const matched = ownerWeeks.find((w) => w.startDate <= dateKey && dateKey <= w.endDate);
  if (matched) return matched;

  const parts = getWibDateParts(dateKey);
  if (parts) {
    const candidates: Array<{ year: number; month: number }> = [
      { year: parts.year, month: parts.month },
      parts.month === 1
        ? { year: parts.year - 1, month: 12 }
        : { year: parts.year, month: parts.month - 1 },
      parts.month === 12
        ? { year: parts.year + 1, month: 1 }
        : { year: parts.year, month: parts.month + 1 },
    ];
    for (const c of candidates) {
      const monthWeeks = resolveWeeksForMonth(c.year, c.month, setting, customDefinitions);
      const found = monthWeeks.find((w) => w.startDate <= dateKey && dateKey <= w.endDate);
      if (found) return found;
    }
  }

  const fallbackWeeks = generateDefaultWeeksForMonth(
    ownerYear,
    ownerMonth,
    normalizedStartDay,
    setting?.defaultWeekPrefix ?? "W"
  );
  return fallbackWeeks.find((w) => w.startDate <= dateKey && dateKey <= w.endDate) ?? null;
}

/**
 * Pembanding terurut untuk kunci minggu `(year, month, weekOrder)`.
 * Mengembalikan negatif bila `a < b`, 0 bila sama, dan positif bila `a > b`.
 */
export function compareWeekKey(a: ReportingWeekKey, b: ReportingWeekKey): number {
  if (a.year !== b.year) return a.year - b.year;
  if (a.month !== b.month) return a.month - b.month;
  return a.weekOrder - b.weekOrder;
}
