"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  CalendarRange,
  CheckCircle2,
  Info,
  Plus,
  RotateCcw,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { StatusPill } from "@/components/shared/status-pill";
import {
  useMasterDataState,
  useUserUiState,
} from "@/context/app-state-context";
import {
  REPORTING_CYCLE_PRESETS,
  WEEKDAY_OPTIONS,
  resolveWeeksForMonth,
} from "@/lib/reporting-week-utils";
import {
  addCalendarDaysUtc,
  getTodayWibDateKey,
  getWibDateParts,
  toWibCalendarUtcMidnight,
} from "@/lib/wib-date";
import { cn, formatIDDate } from "@/lib/utils";

interface DraftWeekRow {
  weekOrder: number;
  weekName: string;
  startDate: string;
  endDate: string;
}

export interface ReportingCalendarManagerProps {
  /** Tampilkan catatan mode baca saja di dalam komponen untuk non-Admin. */
  showReadOnlyBanner?: boolean;
}

const MONTH_OPTIONS: ReadonlyArray<{ value: number; label: string }> = [
  { value: 1, label: "Januari" },
  { value: 2, label: "Februari" },
  { value: 3, label: "Maret" },
  { value: 4, label: "April" },
  { value: 5, label: "Mei" },
  { value: 6, label: "Juni" },
  { value: 7, label: "Juli" },
  { value: 8, label: "Agustus" },
  { value: 9, label: "September" },
  { value: 10, label: "Oktober" },
  { value: 11, label: "November" },
  { value: 12, label: "Desember" },
];

function formatUtcYmd(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function buildNextWeekDates(
  existingRows: DraftWeekRow[],
  year: number,
  month: number
): { startDate: string; endDate: string } {
  const lastRow = existingRows[existingRows.length - 1];
  if (lastRow) {
    const lastEnd = toWibCalendarUtcMidnight(lastRow.endDate);
    if (lastEnd) {
      const nextStart = addCalendarDaysUtc(lastEnd, 1);
      const nextEnd = addCalendarDaysUtc(nextStart, 6);
      return {
        startDate: formatUtcYmd(nextStart),
        endDate: formatUtcYmd(nextEnd),
      };
    }
  }
  const monthStart = new Date(Date.UTC(year, month - 1, 1));
  const monthEnd = addCalendarDaysUtc(monthStart, 6);
  return {
    startDate: formatUtcYmd(monthStart),
    endDate: formatUtcYmd(monthEnd),
  };
}

/**
 * Pengelola kalender pelaporan mingguan di modul Master Data khusus Admin.
 * Mengatur siklus awal minggu bawaan, awalan nama minggu, serta kustomisasi
 * penamaan dan rentang tanggal minggu per bulan.
 */
export function ReportingCalendarManager({
  showReadOnlyBanner = true,
}: ReportingCalendarManagerProps) {
  const {
    reportingCalendarSetting,
    reportingWeekDefinitions,
    saveReportingCalendarSetting,
    saveReportingWeekDefinitions,
    resetReportingWeekDefinitions,
  } = useMasterDataState();
  const { canManageSystem, activeRole } = useUserUiState();
  const isAdmin = canManageSystem && activeRole === "ADMIN";

  // State Panel 1: Aturan minggu bawaan
  const [draftWeekStartDay, setDraftWeekStartDay] = useState<number>(
    reportingCalendarSetting.weekStartDay
  );
  const [draftPrefix, setDraftPrefix] = useState<string>(
    reportingCalendarSetting.defaultWeekPrefix || "W"
  );
  const [settingError, setSettingError] = useState<string | null>(null);
  const [isSavingSetting, setIsSavingSetting] = useState(false);

  useEffect(() => {
    setDraftWeekStartDay(reportingCalendarSetting.weekStartDay);
    setDraftPrefix(reportingCalendarSetting.defaultWeekPrefix || "W");
    setSettingError(null);
  }, [reportingCalendarSetting]);

  const savedPrefix = (reportingCalendarSetting.defaultWeekPrefix || "W").trim();
  const cleanDraftPrefix = draftPrefix.trim();
  const isSettingDirty =
    draftWeekStartDay !== reportingCalendarSetting.weekStartDay ||
    cleanDraftPrefix !== savedPrefix;

  const activePreset = useMemo(
    () =>
      REPORTING_CYCLE_PRESETS.find(
        (preset) => preset.weekStartDay === draftWeekStartDay
      ) ?? null,
    [draftWeekStartDay]
  );

  // State Panel 2: Penamaan dan rentang minggu per bulan
  const todayParts = useMemo(
    () =>
      getWibDateParts(getTodayWibDateKey()) ?? {
        year: 2026,
        month: 1,
        day: 1,
      },
    []
  );
  const [selectedYear, setSelectedYear] = useState<number>(todayParts.year);
  const [selectedMonth, setSelectedMonth] = useState<number>(todayParts.month);

  const yearOptions = useMemo(() => {
    const defYears = reportingWeekDefinitions.map((d) => d.year);
    const minYear = Math.min(todayParts.year - 2, ...defYears);
    const maxYear = Math.max(todayParts.year + 3, ...defYears);
    const list: number[] = [];
    for (let y = minYear; y <= maxYear; y += 1) {
      list.push(y);
    }
    return list;
  }, [reportingWeekDefinitions, todayParts.year]);

  const resolvedMonthWeeks = useMemo(
    () =>
      resolveWeeksForMonth(
        selectedYear,
        selectedMonth,
        reportingCalendarSetting,
        reportingWeekDefinitions
      ),
    [
      selectedYear,
      selectedMonth,
      reportingCalendarSetting,
      reportingWeekDefinitions,
    ]
  );

  const isCustomMonth = useMemo(
    () => resolvedMonthWeeks.some((week) => week.isCustom),
    [resolvedMonthWeeks]
  );

  const [draftWeeks, setDraftWeeks] = useState<DraftWeekRow[]>(() =>
    resolvedMonthWeeks.map((week) => ({
      weekOrder: week.weekOrder,
      weekName: week.weekName,
      startDate: week.startDate,
      endDate: week.endDate,
    }))
  );
  const [monthError, setMonthError] = useState<string | null>(null);
  const [invalidRows, setInvalidRows] = useState<Record<number, boolean>>({});
  const [isSavingMonth, setIsSavingMonth] = useState(false);
  const [isResettingMonth, setIsResettingMonth] = useState(false);

  useEffect(() => {
    setDraftWeeks(
      resolvedMonthWeeks.map((week) => ({
        weekOrder: week.weekOrder,
        weekName: week.weekName,
        startDate: week.startDate,
        endDate: week.endDate,
      }))
    );
    setMonthError(null);
    setInvalidRows({});
  }, [resolvedMonthWeeks]);

  const isMonthDirty = useMemo(() => {
    if (draftWeeks.length !== resolvedMonthWeeks.length) return true;
    return draftWeeks.some((row, idx) => {
      const ref = resolvedMonthWeeks[idx];
      if (!ref) return true;
      return (
        row.weekOrder !== ref.weekOrder ||
        row.weekName.trim() !== ref.weekName.trim() ||
        row.startDate !== ref.startDate ||
        row.endDate !== ref.endDate
      );
    });
  }, [draftWeeks, resolvedMonthWeeks]);

  const selectedMonthLabel =
    MONTH_OPTIONS.find((m) => m.value === selectedMonth)?.label ??
    String(selectedMonth);

  const handleSaveSetting = async () => {
    if (!isAdmin || isSavingSetting) return;
    if (!cleanDraftPrefix) {
      setSettingError(
        "Awalan nama minggu wajib diisi, contohnya W agar menghasilkan W1 dan seterusnya."
      );
      return;
    }
    if (cleanDraftPrefix.length > 10) {
      setSettingError("Awalan nama minggu maksimal 10 karakter.");
      return;
    }

    setSettingError(null);
    setIsSavingSetting(true);
    try {
      await saveReportingCalendarSetting({
        weekStartDay: draftWeekStartDay,
        defaultWeekPrefix: cleanDraftPrefix,
      });
    } finally {
      setIsSavingSetting(false);
    }
  };

  const handleWeekFieldChange = (
    index: number,
    field: "weekName" | "startDate" | "endDate",
    value: string
  ) => {
    setDraftWeeks((prev) =>
      prev.map((row, idx) =>
        idx === index ? { ...row, [field]: value } : row
      )
    );
    setMonthError(null);
    setInvalidRows((prev) => {
      if (!prev[index]) return prev;
      const next = { ...prev };
      delete next[index];
      return next;
    });
  };

  const handleAddWeek = () => {
    if (!isAdmin || draftWeeks.length >= 5) return;
    const nextOrder = draftWeeks.length + 1;
    const prefix = cleanDraftPrefix || savedPrefix || "W";
    const { startDate, endDate } = buildNextWeekDates(
      draftWeeks,
      selectedYear,
      selectedMonth
    );
    setDraftWeeks((prev) => [
      ...prev,
      {
        weekOrder: nextOrder,
        weekName: `${prefix}${nextOrder}`,
        startDate,
        endDate,
      },
    ]);
    setMonthError(null);
  };

  const handleRemoveWeek = (index: number) => {
    if (!isAdmin || draftWeeks.length <= 1) return;
    setDraftWeeks((prev) =>
      prev
        .filter((_, idx) => idx !== index)
        .map((row, idx) => ({
          ...row,
          weekOrder: idx + 1,
        }))
    );
    setMonthError(null);
    setInvalidRows({});
  };

  const handleSaveMonth = async () => {
    if (!isAdmin || isSavingMonth || isResettingMonth) return;

    if (draftWeeks.length === 0) {
      setMonthError(
        "Minimal 1 minggu harus tersedia sebelum menyimpan jadwal bulan ini."
      );
      return;
    }

    const rowErrors: Record<number, boolean> = {};
    let firstMessage: string | null = null;

    for (let i = 0; i < draftWeeks.length; i += 1) {
      const row = draftWeeks[i];
      const cleanName = row.weekName.trim();
      const rowNum = i + 1;

      if (!cleanName) {
        rowErrors[i] = true;
        firstMessage =
          firstMessage ??
          `Nama minggu pada urutan ke-${rowNum} wajib diisi sebelum disimpan.`;
        continue;
      }
      if (cleanName.length > 20) {
        rowErrors[i] = true;
        firstMessage =
          firstMessage ??
          `Nama minggu "${cleanName}" maksimal 20 karakter.`;
        continue;
      }

      const startUtc = toWibCalendarUtcMidnight(row.startDate);
      const endUtc = toWibCalendarUtcMidnight(row.endDate);
      if (!startUtc || !endUtc) {
        rowErrors[i] = true;
        firstMessage =
          firstMessage ??
          `Tanggal mulai dan tanggal selesai pada ${cleanName} wajib diisi dengan format yang valid.`;
        continue;
      }
      if (startUtc > endUtc) {
        rowErrors[i] = true;
        firstMessage =
          firstMessage ??
          `Tanggal mulai pada ${cleanName} tidak boleh melebihi tanggal selesai. Perbaiki rentang tanggal lalu coba simpan ulang.`;
        continue;
      }

      if (i > 0) {
        const prevRow = draftWeeks[i - 1];
        const prevEndUtc = toWibCalendarUtcMidnight(prevRow.endDate);
        if (prevEndUtc && startUtc <= prevEndUtc) {
          rowErrors[i] = true;
          rowErrors[i - 1] = true;
          firstMessage =
            firstMessage ??
            `Rentang tanggal ${cleanName} bertumpuk atau mendahului ${prevRow.weekName.trim() || `urutan ke-${i}`}. Pastikan urutan tanggal antar minggu berlanjut tanpa tumpang tindih.`;
        }
      }
    }

    if (firstMessage) {
      setInvalidRows(rowErrors);
      setMonthError(firstMessage);
      return;
    }

    setInvalidRows({});
    setMonthError(null);
    setIsSavingMonth(true);
    try {
      await saveReportingWeekDefinitions({
        year: selectedYear,
        month: selectedMonth,
        weeks: draftWeeks.map((row, idx) => ({
          weekOrder: idx + 1,
          weekName: row.weekName.trim(),
          startDate: row.startDate,
          endDate: row.endDate,
        })),
      });
    } finally {
      setIsSavingMonth(false);
    }
  };

  const handleResetMonth = async () => {
    if (!isAdmin || !isCustomMonth || isResettingMonth || isSavingMonth) return;
    setMonthError(null);
    setInvalidRows({});
    setIsResettingMonth(true);
    try {
      await resetReportingWeekDefinitions({
        year: selectedYear,
        month: selectedMonth,
      });
    } finally {
      setIsResettingMonth(false);
    }
  };

  return (
    <div className="space-y-4">
      {showReadOnlyBanner && !isAdmin && (
        <div
          role="status"
          className="rounded-lg border border-status-info-border bg-status-info-bg p-4 flex items-start gap-3 text-xs text-status-info-text"
        >
          <Info
            className="w-4 h-4 shrink-0 mt-0.5"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <div className="space-y-0.5">
            <p className="font-semibold text-ink-primary">
              Mode baca saja untuk kalender pelaporan
            </p>
            <p className="leading-relaxed">
              Hanya pengguna dengan peran Admin yang dapat mengubah aturan siklus
              atau jadwal minggu pelaporan. Anda tetap dapat meninjau jadwal
              aktif yang berlaku pada bulan terpilih.
            </p>
          </div>
        </div>
      )}

      {/* Panel 1: Aturan minggu bawaan */}
      <section className="rounded-lg border border-line bg-surface text-ink-primary overflow-hidden">
        <div className="p-5 border-b border-line-subtle bg-sidebar">
          <h2 className="text-sm font-semibold tracking-tight text-ink-primary">
            Aturan minggu bawaan
          </h2>
          <p className="text-xs text-ink-secondary mt-0.5">
            Tentukan hari awal siklus mingguan dan awalan nama minggu untuk
            penjadwalan otomatis di laporan matriks mingguan.
          </p>
        </div>

        <div className="p-5 space-y-4">
          <div className="space-y-2">
            <span className="block text-xs font-medium text-ink-primary">
              Preset siklus cepat
            </span>
            <div className="flex flex-wrap gap-2">
              {REPORTING_CYCLE_PRESETS.map((preset) => {
                const selected = draftWeekStartDay === preset.weekStartDay;
                return (
                  <Button
                    key={preset.id}
                    type="button"
                    size="sm"
                    variant={selected ? "default" : "outline"}
                    disabled={!isAdmin || isSavingSetting}
                    onClick={() => {
                      setDraftWeekStartDay(preset.weekStartDay);
                      setSettingError(null);
                    }}
                    aria-pressed={selected}
                    className="min-h-[44px] sm:min-h-0 sm:h-9 text-xs"
                  >
                    {preset.label}
                  </Button>
                );
              })}
            </div>
            <p className="text-[11px] text-ink-muted leading-relaxed">
              {activePreset
                ? activePreset.description
                : "Menggunakan hari awal siklus khusus sesuai pilihan di bawah."}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label
                htmlFor="reporting-week-start-day"
                className="block text-xs font-medium text-ink-primary"
              >
                Hari awal minggu
              </label>
              <Select
                value={String(draftWeekStartDay)}
                onValueChange={(val) => {
                  setDraftWeekStartDay(Number(val));
                  setSettingError(null);
                }}
                disabled={!isAdmin || isSavingSetting}
              >
                <SelectTrigger
                  id="reporting-week-start-day"
                  className="h-11 sm:h-9 text-xs"
                >
                  <SelectValue placeholder="Pilih hari awal minggu" />
                </SelectTrigger>
                <SelectContent>
                  {WEEKDAY_OPTIONS.map((opt) => (
                    <SelectItem key={opt.value} value={String(opt.value)}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="reporting-week-prefix"
                className="block text-xs font-medium text-ink-primary"
              >
                Awalan nama minggu
              </label>
              <Input
                id="reporting-week-prefix"
                type="text"
                value={draftPrefix}
                maxLength={10}
                disabled={!isAdmin || isSavingSetting}
                error={Boolean(settingError)}
                onChange={(e) => {
                  setDraftPrefix(e.target.value);
                  setSettingError(null);
                }}
                placeholder="Contoh: W"
                className="h-11 sm:h-9 font-mono"
              />
              <p className="text-[11px] text-ink-muted">
                Contoh hasil otomatis:{" "}
                <span className="font-mono text-ink-secondary">
                  {cleanDraftPrefix || "W"}1, {cleanDraftPrefix || "W"}2,{" "}
                  {cleanDraftPrefix || "W"}3, {cleanDraftPrefix || "W"}4
                </span>
              </p>
            </div>
          </div>

          {settingError && (
            <div
              role="alert"
              className="rounded-md border border-status-danger-border bg-status-danger-bg px-3 py-2 text-xs text-status-danger-text flex items-center gap-2"
            >
              <AlertCircle
                className="w-3.5 h-3.5 shrink-0"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <span>{settingError}</span>
            </div>
          )}
        </div>

        <div className="px-5 py-3.5 bg-sidebar border-t border-line-subtle flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs">
            {isSettingDirty ? (
              <>
                <span
                  className="h-2 w-2 rounded-full bg-status-warning-dot shrink-0"
                  aria-hidden="true"
                />
                <span className="text-status-warning-text font-medium">
                  Perubahan aturan minggu belum disimpan
                </span>
              </>
            ) : (
              <>
                <CheckCircle2
                  className="w-3.5 h-3.5 text-status-success-text shrink-0"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <span className="text-ink-secondary">
                  Sesuai aturan kalender bawaan yang aktif
                </span>
              </>
            )}
          </div>

          <Button
            type="button"
            size="sm"
            onClick={() => void handleSaveSetting()}
            disabled={!isAdmin || isSavingSetting || !isSettingDirty}
            isLoading={isSavingSetting}
            className="h-11 sm:h-9 text-xs font-medium"
          >
            Simpan aturan minggu
          </Button>
        </div>
      </section>

      {/* Panel 2: Penamaan dan rentang minggu per bulan */}
      <section className="rounded-lg border border-line bg-surface text-ink-primary overflow-hidden">
        <div className="p-5 border-b border-line-subtle bg-sidebar flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold tracking-tight text-ink-primary">
              Penamaan dan rentang minggu per bulan
            </h2>
            <p className="text-xs text-ink-secondary mt-0.5">
              Atur penamaan dan rentang tanggal minggu secara khusus apabila
              periode bulan tertentu berbeda dari aturan bawaan.
            </p>
          </div>
          <div className="shrink-0">
            <StatusPill
              tone={isCustomMonth ? "info" : "neutral"}
              label={isCustomMonth ? "Kustom" : "Otomatis"}
              size="md"
            />
          </div>
        </div>

        <div className="p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label
                htmlFor="reporting-calendar-year"
                className="block text-xs font-medium text-ink-primary"
              >
                Tahun
              </label>
              <Select
                value={String(selectedYear)}
                onValueChange={(val) => setSelectedYear(Number(val))}
              >
                <SelectTrigger
                  id="reporting-calendar-year"
                  className="h-11 sm:h-9 text-xs font-mono tabular-nums"
                >
                  <SelectValue placeholder="Pilih tahun" />
                </SelectTrigger>
                <SelectContent>
                  {yearOptions.map((y) => (
                    <SelectItem
                      key={y}
                      value={String(y)}
                      className="font-mono tabular-nums"
                    >
                      {y}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="reporting-calendar-month"
                className="block text-xs font-medium text-ink-primary"
              >
                Bulan
              </label>
              <Select
                value={String(selectedMonth)}
                onValueChange={(val) => setSelectedMonth(Number(val))}
              >
                <SelectTrigger
                  id="reporting-calendar-month"
                  className="h-11 sm:h-9 text-xs"
                >
                  <SelectValue placeholder="Pilih bulan" />
                </SelectTrigger>
                <SelectContent>
                  {MONTH_OPTIONS.map((m) => (
                    <SelectItem key={m.value} value={String(m.value)}>
                      {m.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {draftWeeks.length === 0 ? (
            <div className="rounded-md border border-line bg-canvas p-6 text-center space-y-2">
              <CalendarRange
                className="w-6 h-6 text-ink-muted mx-auto"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <p className="text-xs font-medium text-ink-primary">
                Belum ada minggu terdaftar untuk {selectedMonthLabel}{" "}
                <span className="tabular-nums">{selectedYear}</span>.
              </p>
              <p className="text-[11px] text-ink-muted">
                Tambahkan minimal satu baris minggu agar periode ini dapat
                digunakan pada laporan matriks mingguan.
              </p>
              {isAdmin && (
                <div className="pt-1">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={handleAddWeek}
                    className="min-h-[44px] sm:min-h-0 sm:h-9 text-xs"
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Tambah minggu</span>
                  </Button>
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-md border border-line overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[640px]">
                <thead>
                  <tr className="border-b border-line-subtle bg-sidebar text-[11px] font-semibold text-ink-muted">
                    <th className="px-3 py-2 w-16 text-center">Urutan</th>
                    <th className="px-3 py-2 min-w-[140px]">Nama minggu</th>
                    <th className="px-3 py-2 min-w-[160px]">Tanggal mulai</th>
                    <th className="px-3 py-2 min-w-[160px]">Tanggal selesai</th>
                    <th className="px-3 py-2 w-20 text-center">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line-subtle text-xs">
                  {draftWeeks.map((row, idx) => {
                    const hasRowError = Boolean(invalidRows[idx]);
                    const startLabel = row.startDate
                      ? formatIDDate(row.startDate, true)
                      : "-";
                    const endLabel = row.endDate
                      ? formatIDDate(row.endDate, true)
                      : "-";
                    return (
                      <tr
                        key={`${selectedYear}-${selectedMonth}-${idx}`}
                        className={cn(
                          "transition-colors",
                          hasRowError && "bg-status-danger-bg/40"
                        )}
                      >
                        <td className="px-3 py-2 text-center font-mono tabular-nums text-ink-secondary font-medium">
                          {idx + 1}
                        </td>
                        <td className="px-3 py-2">
                          <Input
                            type="text"
                            inputSize="sm"
                            aria-label={`Nama minggu urutan ${idx + 1}`}
                            value={row.weekName}
                            maxLength={20}
                            disabled={!isAdmin || isSavingMonth || isResettingMonth}
                            error={hasRowError && !row.weekName.trim()}
                            onChange={(e) =>
                              handleWeekFieldChange(
                                idx,
                                "weekName",
                                e.target.value
                              )
                            }
                            placeholder={`Contoh: W${idx + 1}`}
                            className="h-11 sm:h-7 font-mono"
                          />
                        </td>
                        <td className="px-3 py-2">
                          <div className="space-y-1">
                            <Input
                              type="date"
                              inputSize="sm"
                              aria-label={`Tanggal mulai minggu urutan ${idx + 1}`}
                              value={row.startDate}
                              disabled={!isAdmin || isSavingMonth || isResettingMonth}
                              error={hasRowError}
                              className="h-11 sm:h-7"
                              onChange={(e) =>
                                handleWeekFieldChange(
                                  idx,
                                  "startDate",
                                  e.target.value
                                )
                              }
                            />
                            <span className="block text-[11px] text-ink-muted tabular-nums">
                              {startLabel}
                            </span>
                          </div>
                        </td>
                        <td className="px-3 py-2">
                          <div className="space-y-1">
                            <Input
                              type="date"
                              inputSize="sm"
                              aria-label={`Tanggal selesai minggu urutan ${idx + 1}`}
                              value={row.endDate}
                              disabled={!isAdmin || isSavingMonth || isResettingMonth}
                              error={hasRowError}
                              className="h-11 sm:h-7"
                              onChange={(e) =>
                                handleWeekFieldChange(
                                  idx,
                                  "endDate",
                                  e.target.value
                                )
                              }
                            />
                            <span className="block text-[11px] text-ink-muted tabular-nums">
                              {endLabel}
                            </span>
                          </div>
                        </td>
                        <td className="px-3 py-2 text-center">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            disabled={
                              !isAdmin ||
                              draftWeeks.length <= 1 ||
                              isSavingMonth ||
                              isResettingMonth
                            }
                            onClick={() => handleRemoveWeek(idx)}
                            aria-label={`Hapus minggu urutan ${idx + 1}`}
                            title={
                              draftWeeks.length <= 1
                                ? "Minimal 1 minggu harus dipertahankan"
                                : `Hapus minggu urutan ${idx + 1}`
                            }
                            className="min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 sm:h-7 sm:w-7 text-ink-muted hover:text-status-danger-text"
                          >
                            <Trash2
                              className="w-3.5 h-3.5"
                              strokeWidth={1.75}
                              aria-hidden="true"
                            />
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {monthError && (
            <div
              role="alert"
              className="rounded-md border border-status-danger-border bg-status-danger-bg px-3 py-2 text-xs text-status-danger-text flex items-start gap-2"
            >
              <AlertCircle
                className="w-3.5 h-3.5 shrink-0 mt-0.5"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <span>{monthError}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={
                !isAdmin ||
                draftWeeks.length >= 5 ||
                isSavingMonth ||
                isResettingMonth
              }
              onClick={handleAddWeek}
              className="min-h-[44px] sm:min-h-0 sm:h-9 text-xs"
            >
              <Plus className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>Tambah minggu</span>
            </Button>

            <span className="text-[11px] font-mono text-ink-muted tabular-nums">
              {draftWeeks.length}/5 minggu pada {selectedMonthLabel}{" "}
              {selectedYear}
            </span>
          </div>
        </div>

        <div className="px-5 py-3.5 bg-sidebar border-t border-line-subtle flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs">
            {isMonthDirty ? (
              <>
                <span
                  className="h-2 w-2 rounded-full bg-status-warning-dot shrink-0"
                  aria-hidden="true"
                />
                <span className="text-status-warning-text font-medium">
                  Ada perubahan jadwal bulan {selectedMonthLabel} yang belum
                  disimpan
                </span>
              </>
            ) : (
              <>
                <CheckCircle2
                  className="w-3.5 h-3.5 text-status-success-text shrink-0"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <span className="text-ink-secondary">
                  {isCustomMonth
                    ? `Menggunakan jadwal kustom untuk ${selectedMonthLabel} ${selectedYear}`
                    : `Menggunakan jadwal otomatis untuk ${selectedMonthLabel} ${selectedYear}`}
                </span>
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={
                !isAdmin ||
                !isCustomMonth ||
                isSavingMonth ||
                isResettingMonth
              }
              isLoading={isResettingMonth}
              onClick={() => void handleResetMonth()}
              className="h-11 sm:h-9 text-xs"
            >
              <RotateCcw
                className="w-3.5 h-3.5"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <span>Kembalikan ke otomatis</span>
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={!isAdmin || isSavingMonth || isResettingMonth}
              isLoading={isSavingMonth}
              onClick={() => void handleSaveMonth()}
              className="h-11 sm:h-9 text-xs font-medium"
            >
              Simpan jadwal bulan ini
            </Button>
          </div>
        </div>
      </section>
    </div>
  );
}
