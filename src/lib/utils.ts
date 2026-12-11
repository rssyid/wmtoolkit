import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import {
  getTodayWibDateKey,
  getWibDateParts,
  toWibCalendarUtcMidnight,
  toWibDateKey,
  WIB_TIMEZONE,
} from "@/lib/wib-date";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Format numbers into Indonesian Rupiah currency string.
 * Example: 120000000 -> "Rp120.000.000"
 */
export function formatIDR(amount: number): string {
  if (isNaN(amount)) return "Rp0";
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  })
    .format(amount)
    .replace(/Rp[\s\u00a0]+/g, "Rp");
}

const ID_MONTHS = [
  "Jan", "Feb", "Mar", "Apr", "Mei", "Jun",
  "Jul", "Agu", "Sep", "Okt", "Nov", "Des"
];

const ID_MONTHS_FULL = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember"
];

/**
 * Format date into Indonesian standard display format.
 * Example: "2026-10-23" -> "23 Okt 2026"
 */
export function formatIDDate(dateInput: string | Date | undefined | null, fullMonth = false): string {
  if (!dateInput) return "-";
  if (typeof dateInput === "string" && !dateInput.trim()) return "-";
  try {
    const monthNames = fullMonth ? ID_MONTHS_FULL : ID_MONTHS;
    const parts = getWibDateParts(dateInput);
    if (!parts) return String(dateInput);
    return `${parts.day} ${monthNames[parts.month - 1]} ${parts.year}`;
  } catch {
    return String(dateInput);
  }
}

/**
 * Calculate difference in calendar days between two dates (WIB calendar).
 */
export function calculateDaysBetween(startDate: string | Date, endDate: string | Date): number {
  try {
    const startUtc = toWibCalendarUtcMidnight(startDate);
    const endUtc = toWibCalendarUtcMidnight(endDate);
    if (!startUtc || !endUtc) return 0;
    const diffTime = endUtc.getTime() - startUtc.getTime();
    const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24));
    return diffDays >= 0 ? diffDays : 0;
  } catch {
    return 0;
  }
}

/**
 * Calculate duration in weeks.
 */
export function calculateWeeksBetween(startDate: string | Date, endDate: string | Date): number {
  const days = calculateDaysBetween(startDate, endDate);
  return Math.ceil(days / 7);
}

/**
 * Determine whether a project should trigger delayed/critical EWS attention.
 */
export function isProjectDelayed(
  project: {
    scheduleVarianceDays?: number | null;
    ewsStatus?: string | null;
    targetEndDate?: string | Date | null;
    status?: string | null;
  },
  now: Date = new Date()
): boolean {
  if (project.status === "Completed" || project.status === "Cancelled") {
    return false;
  }

  let isOverdue = false;
  if (project.targetEndDate) {
    const targetKey = toWibDateKey(project.targetEndDate);
    if (targetKey) {
      const todayKey = getTodayWibDateKey(now);
      isOverdue = targetKey < todayKey;
    }
  }

  return (
    isOverdue ||
    (project.scheduleVarianceDays ?? 0) > 7 ||
    project.ewsStatus === "Warning" ||
    project.ewsStatus === "Critical"
  );
}

/**
 * Format ISO timestamp into WIB time string ("HH.mm" or "HH.mm.ss").
 */
export function formatWibTime(
  dateInput: string | Date | undefined | null,
  withSeconds = false
): string {
  if (!dateInput) return "-";
  try {
    const d = new Date(dateInput);
    if (isNaN(d.getTime())) return "-";
    return new Intl.DateTimeFormat("id-ID", {
      timeZone: WIB_TIMEZONE,
      hour: "2-digit",
      minute: "2-digit",
      ...(withSeconds ? { second: "2-digit" } : {}),
      hour12: false,
    })
      .format(d)
      .replace(/:/g, ".");
  } catch {
    return "-";
  }
}

/**
 * Format date into WIB YYYYMMDD stamp for filenames.
 */
export function formatWibDateStamp(dateInput: Date | string = new Date()): string {
  const key = toWibDateKey(dateInput) || getTodayWibDateKey();
  return key.replace(/-/g, "");
}

/**
 * Status colors map for semantic badges
 */
export type SemanticStatus =
  | "Planned"
  | "In Progress"
  | "On Hold"
  | "Completed"
  | "Cancelled"
  | "Rejected"
  | "Pending Approval"
  | "Draft"
  | "Approved"
  | "Released"
  | "Closed"
  | "Ordered"
  | "Partially Received"
  | "Received";

const STATUS_LABELS_ID: Record<string, string> = {
  planned: "Direncanakan",
  "in progress": "Berjalan",
  "on hold": "Ditunda",
  completed: "Selesai",
  cancelled: "Dibatalkan",
  rejected: "Ditolak",
  "pending approval": "Menunggu persetujuan",
  "need revision": "Perlu revisi",
  "need_revision": "Perlu revisi",
  "needs revision": "Perlu revisi",
  "needs_revision": "Perlu revisi",
  draft: "Draf",
  approved: "Disetujui",
  released: "Dirilis",
  closed: "Ditutup",
  ordered: "Dipesan",
  "partially received": "Diterima sebagian",
  received: "Diterima penuh",
  active: "Aktif",
  inactive: "Nonaktif",
  submitted: "Diajukan",
  pending: "Menunggu",
  recommended: "Direkomendasikan",
  not_recommended: "Tidak direkomendasikan",
};

export type StatusTone = "neutral" | "info" | "success" | "warning" | "danger";

export function resolveStatusMeta(status: string): {
  tone: StatusTone;
  label: string;
} {
  const s = status.trim().toLowerCase();
  const label = STATUS_LABELS_ID[s] || status;

  if (
    s.includes("in progress") ||
    s.includes("in_progress") ||
    s.includes("in review") ||
    s.includes("in_review") ||
    s.includes("berjalan") ||
    s.includes("released") ||
    s === "submitted" ||
    s === "ordered"
  ) {
    return { tone: "info", label };
  }
  if (
    (s.includes("completed") ||
      s.includes("selesai") ||
      s.includes("approved") ||
      s === "active" ||
      s === "recommended" ||
      (s.includes("received") && !s.includes("partially"))) &&
    !s.includes("not_recommended")
  ) {
    return { tone: "success", label };
  }
  if (
    s.includes("on hold") ||
    s.includes("on_hold") ||
    s.includes("tertunda") ||
    s.includes("ditunda") ||
    s.includes("partially received") ||
    s.includes("partially_received") ||
    s.includes("need revision") ||
    s.includes("need_revision") ||
    s.includes("needs revision") ||
    s.includes("needs_revision") ||
    s.includes("pending") ||
    s.includes("menunggu")
  ) {
    return { tone: "warning", label };
  }
  if (
    s.includes("cancel") ||
    s.includes("reject") ||
    s.includes("not_recommended") ||
    s.includes("batal") ||
    s.includes("tolak") ||
    s.includes("delayed") ||
    s.includes("kritis") ||
    s.includes("critical")
  ) {
    return { tone: "danger", label };
  }
  return { tone: "neutral", label };
}

const TONE_CLASS_MAP: Record<StatusTone, { badge: string; dot: string }> = {
  neutral: {
    badge: "bg-status-neutral-bg text-status-neutral-text border-status-neutral-border",
    dot: "bg-status-neutral-dot",
  },
  info: {
    badge: "bg-status-info-bg text-status-info-text border-status-info-border",
    dot: "bg-status-info-dot",
  },
  success: {
    badge: "bg-status-success-bg text-status-success-text border-status-success-border",
    dot: "bg-status-success-dot",
  },
  warning: {
    badge: "bg-status-warning-bg text-status-warning-text border-status-warning-border",
    dot: "bg-status-warning-dot",
  },
  danger: {
    badge: "bg-status-danger-bg text-status-danger-text border-status-danger-border",
    dot: "bg-status-danger-dot",
  },
};

export function getStatusSemanticClass(status: string): {
  badge: string;
  dot: string;
  label: string;
  tone: StatusTone;
} {
  const { tone, label } = resolveStatusMeta(status);
  const { badge, dot } = TONE_CLASS_MAP[tone];
  return { badge, dot, label, tone };
}
