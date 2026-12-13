"use client";

import React, { useMemo } from "react";
import { AlertTriangle, CalendarRange, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { MasterDataPageHeader } from "@/components/master-data/master-data-page-header";
import { ReportingCalendarManager } from "@/components/master-data/reporting-calendar-manager";
import { useUserUiState } from "@/context/domains/user-ui-context";
import { useMasterDataState } from "@/context/domains/master-data-context";
import { useProjectsWorkflowState } from "@/context/domains/projects-workflow-context";
import {
  REPORTING_CYCLE_PRESETS,
  WEEKDAY_OPTIONS,
} from "@/lib/reporting-week-utils";

export default function MasterDataReportingCalendarPage() {
  const { isLoading, loadError, canManageSystem, activeRole } = useUserUiState();
  const {
    reportingCalendarSetting,
    reportingWeekDefinitions,
    refreshMasterDataSlice,
  } = useMasterDataState();
  const { refreshProjectsSlice } = useProjectsWorkflowState();

  const handleRetryLoad = async () => {
    await Promise.all([
      refreshMasterDataSlice({ broadcast: false }),
      refreshProjectsSlice({ broadcast: false }),
    ]);
  };

  const isAdmin = canManageSystem && activeRole === "ADMIN";

  const calendarSummary = useMemo(() => {
    const rawStartDay = reportingCalendarSetting?.weekStartDay ?? 1;
    const startDay = ((Math.trunc(rawStartDay) % 7) + 7) % 7;
    const endDay = (startDay + 6) % 7;

    const startLabel =
      WEEKDAY_OPTIONS.find((opt) => opt.value === startDay)?.label ?? "Senin";
    const endLabel =
      WEEKDAY_OPTIONS.find((opt) => opt.value === endDay)?.label ?? "Minggu";

    const matchingPreset = REPORTING_CYCLE_PRESETS.find(
      (preset) => preset.weekStartDay === startDay
    );
    const weekPrefix = (reportingCalendarSetting?.defaultWeekPrefix || "W").trim() || "W";

    const uniqueMonths = new Set(
      (reportingWeekDefinitions || []).map((def) => `${def.year}-${def.month}`)
    );

    return {
      cycleValue: `${startLabel} sampai ${endLabel}`,
      cycleHint: matchingPreset
        ? matchingPreset.id === "business-week"
          ? "Preset Business week"
          : "Preset siklus Kamis sampai Rabu"
        : "Siklus harian kustom",
      weekPrefix,
      customizedMonthsCount: uniqueMonths.size,
      totalCustomDefinitions: (reportingWeekDefinitions || []).length,
    };
  }, [reportingCalendarSetting, reportingWeekDefinitions]);

  return (
    <div className="space-y-5">
      <MasterDataPageHeader
        title="Kalender pelaporan mingguan"
        description="Atur siklus awal minggu laporan (seperti Business week atau Kamis sampai Rabu) serta penamaan dan rentang minggu per bulan."
        icon={CalendarRange}
        backHref="/master-data"
        canManageSystem={isAdmin}
        readOnlyMessage="Mode baca aktif. Hanya Admin yang dapat mengubah aturan siklus atau jadwal minggu pelaporan."
        summaryItems={[
          {
            label: "Siklus aktif",
            value: isLoading ? "-" : calendarSummary.cycleValue,
            hint: isLoading ? "Memuat aturan siklus..." : calendarSummary.cycleHint,
          },
          {
            label: "Awalan minggu",
            value: isLoading ? "-" : calendarSummary.weekPrefix,
            hint: isLoading
              ? "Memuat format nama..."
              : `Format otomatis: ${calendarSummary.weekPrefix}1, ${calendarSummary.weekPrefix}2`,
          },
          {
            label: "Bulan berkustomisasi",
            value: isLoading ? "-" : `${calendarSummary.customizedMonthsCount} bulan`,
            tone:
              !isLoading && calendarSummary.customizedMonthsCount > 0
                ? "success"
                : "default",
            hint: isLoading
              ? "Memuat jadwal kustom..."
              : calendarSummary.totalCustomDefinitions > 0
              ? `${calendarSummary.totalCustomDefinitions} definisi minggu khusus`
              : "Semua bulan mengikuti jadwal otomatis",
          },
        ]}
      />

      {isLoading ? (
        <div
          role="status"
          aria-live="polite"
          aria-label="Memuat kalender pelaporan mingguan"
          className="space-y-4"
        >
          <span className="sr-only">Memuat kalender pelaporan mingguan...</span>
          <div className="rounded-lg border border-line bg-surface p-5 space-y-4 animate-pulse">
            <div className="space-y-2">
              <div className="h-4 w-44 rounded bg-line-subtle" />
              <div className="h-3 w-80 max-w-full rounded bg-line-subtle" />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="h-9 rounded bg-line-subtle" />
              <div className="h-9 rounded bg-line-subtle" />
            </div>
          </div>
          <div className="rounded-lg border border-line bg-surface p-5 space-y-4 animate-pulse">
            <div className="space-y-2">
              <div className="h-4 w-56 rounded bg-line-subtle" />
              <div className="h-3 w-72 max-w-full rounded bg-line-subtle" />
            </div>
            <div className="h-40 rounded bg-line-subtle" />
          </div>
        </div>
      ) : loadError ? (
        <div
          role="alert"
          className="rounded-lg border border-status-danger-border bg-status-danger-bg p-5 space-y-3"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle
              className="w-5 h-5 text-status-danger-text shrink-0 mt-0.5"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <div className="space-y-1">
              <h2 className="text-sm font-semibold text-ink-primary">
                Gagal memuat pengaturan kalender pelaporan
              </h2>
              <p className="text-xs text-ink-secondary leading-relaxed">
                {loadError}
              </p>
            </div>
          </div>
          <div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void handleRetryLoad()}
              className="min-h-[44px] sm:min-h-0 sm:h-9 gap-1.5 text-xs"
            >
              <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>Muat ulang data</span>
            </Button>
          </div>
        </div>
      ) : (
        <ReportingCalendarManager showReadOnlyBanner={false} />
      )}
    </div>
  );
}
