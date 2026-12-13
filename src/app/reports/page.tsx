"use client";

import React, { Suspense, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  BarChart3,
  CalendarRange,
  Camera,
  Copy,
  Download,
  FileDown,
  FileSpreadsheet,
  FolderGit2,
  Grid2x2,
  Loader2,
  PackageCheck,
  Presentation,
  Printer,
  RefreshCw,
  RotateCcw,
  TableProperties,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { EmptyState } from "@/components/shared/empty-state";
import { useMasterDataState } from "@/context/domains/master-data-context";
import { useProjectsWorkflowState } from "@/context/domains/projects-workflow-context";
import { useUserUiState } from "@/context/domains/user-ui-context";
import { isProjectOwner } from "@/lib/access-control";
import { formatIDDate, formatWibTime } from "@/lib/utils";
import { getTodayWibDateKey, getWibDateParts } from "@/lib/wib-date";
import {
  resolveWeekForDate,
  resolveWeeksForMonth,
  WEEKDAY_OPTIONS,
} from "@/lib/reporting-week-utils";
import {
  buildPortfolioReportRows,
  computeLocationBreakdown,
  computePortfolioSummary,
  DEFAULT_PORTFOLIO_FILTER,
  describeActiveFilters,
  extractPortfolioFilterOptions,
  toCalendarDateKey,
  type PortfolioReportFilter,
} from "@/lib/report-portfolio-utils";
import {
  buildWmSummaryReport,
  type WmSummaryRow,
} from "@/lib/report-wm-summary-utils";
import {
  buildWeeklyOutlookReport,
  extractWeeklyOutlookYears,
  type WeeklyOutlookRow,
} from "@/lib/report-weekly-outlook-utils";
import { buildWeeklySlideDeckPlan } from "@/lib/report-weekly-slide-utils";
import {
  buildWeeklyMatrixReport,
  type WeeklyMatrixRow,
} from "@/lib/report-wm-weekly-matrix-utils";
import { PortfolioFilterBar } from "@/components/reports/portfolio-filter-bar";
import { PortfolioExecutiveSummary } from "@/components/reports/portfolio-executive-summary";
import { PortfolioDetailTable } from "@/components/reports/portfolio-detail-table";
import { WmSummaryTable } from "@/components/reports/wm-summary-table";
import { WmSummaryEditDrawer } from "@/components/reports/wm-summary-edit-drawer";
import {
  WeeklyOutlookSummary,
  type WeeklyOutlookViewFormat,
} from "@/components/reports/weekly-outlook-summary";
import { WeeklyOutlookTable } from "@/components/reports/weekly-outlook-table";
import { WeeklyAttentionTable } from "@/components/reports/weekly-attention-table";
import { WeeklyOutlookEditDrawer } from "@/components/reports/weekly-outlook-edit-drawer";
import { WeeklyMatrixTable } from "@/components/reports/weekly-matrix-table";
import { WeeklyMatrixEditDrawer } from "@/components/reports/weekly-matrix-edit-drawer";
import type { WeeklyOutlookStatus } from "@/types";

function WeeklySlidePreviewSkeleton() {
  return (
    <section
      aria-label="Memuat pratinjau slide 16:9"
      className="overflow-hidden rounded-lg border border-line bg-surface print:hidden"
    >
      <div className="flex items-center justify-between border-b border-line bg-sidebar px-4 py-3">
        <div className="flex items-center gap-2 text-xs font-semibold text-ink-primary">
          <Presentation className="h-4 w-4 text-brand" strokeWidth={1.75} aria-hidden="true" />
          <span>Pratinjau slide 16:9</span>
        </div>
        <span className="font-mono text-xs text-ink-muted tabular-nums">
          1920x1080
        </span>
      </div>
      <div
        role="status"
        aria-live="polite"
        className="flex aspect-video w-full flex-col items-center justify-center gap-3 bg-canvas p-6 text-center"
      >
        <Loader2
          className="h-6 w-6 animate-spin text-brand"
          strokeWidth={1.75}
          aria-hidden="true"
        />
        <div className="space-y-1">
          <p className="text-sm font-semibold text-ink-primary">
            Menyiapkan pratinjau slide 16:9...
          </p>
          <p className="text-xs text-ink-secondary">
            Menyusun tampilan slide presentasi dari data laporan mingguan.
          </p>
        </div>
      </div>
    </section>
  );
}

const WeeklySlidePreview = dynamic(
  () =>
    import("@/components/reports/weekly-slide-preview").then(
      (m) => m.WeeklySlidePreview
    ),
  {
    ssr: false,
    loading: () => <WeeklySlidePreviewSkeleton />,
  }
);

const PortfolioCharts = dynamic(
  () =>
    import("@/components/reports/portfolio-charts").then(
      (m) => m.PortfolioCharts
    ),
  {
    ssr: false,
    loading: () => (
      <div
        role="status"
        aria-label="Memuat grafik portofolio"
        className="grid grid-cols-1 gap-4 lg:grid-cols-12"
      >
        <div className="h-80 rounded-lg border border-line bg-surface p-4 lg:col-span-7 animate-pulse" />
        <div className="h-80 rounded-lg border border-line bg-surface p-4 lg:col-span-5 animate-pulse" />
      </div>
    ),
  }
);

const WeeklyOutlookCharts = dynamic(
  () =>
    import("@/components/reports/weekly-outlook-charts").then(
      (m) => m.WeeklyOutlookCharts
    ),
  {
    ssr: false,
    loading: () => (
      <div
        role="status"
        aria-label="Memuat grafik laporan mingguan"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2"
      >
        <div className="h-48 animate-pulse rounded-lg border border-line bg-surface p-4" />
        <div className="h-48 animate-pulse rounded-lg border border-line bg-surface p-4" />
      </div>
    ),
  }
);

type ReportsTab = "portfolio" | "wm-summary" | "weekly-outlook" | "weekly-matrix";

const MATRIX_MONTH_OPTIONS = [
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
] as const;

function ReportsPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const tabParam = searchParams.get("tab");
  const initialTab: ReportsTab =
    tabParam === "wm-summary"
      ? "wm-summary"
      : tabParam === "weekly-outlook"
      ? "weekly-outlook"
      : tabParam === "weekly-matrix"
      ? "weekly-matrix"
      : "portfolio";

  const {
    isLoading,
    loadError,
    activeUserId,
    userProfile,
    activeRole,
    canEditProjects,
    canManageProject,
  } = useUserUiState();

  const {
    companies,
    locations,
    reportingCalendarSetting,
    reportingWeekDefinitions,
  } = useMasterDataState();

  const {
    projects,
    afces,
    prs,
    pos,
    grs,
    uspks,
    spkContracts,
    dailyProgress,
    weeklyProgress,
    workItemWeeklyEntries,
    saveWmSummaryRow,
    saveWeeklyOutlookRow,
    saveWeeklyMatrixRow,
  } = useProjectsWorkflowState();

  const [activeTab, setActiveTab] = useState<ReportsTab>(initialTab);
  const [printTimestamp, setPrintTimestamp] = useState<Date | null>(null);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    setPrintTimestamp(new Date());
  }, []);

  const handleTabChange = (nextTab: ReportsTab) => {
    setActiveTab(nextTab);
    router.replace(`/reports?tab=${nextTab}`, { scroll: false });
  };
  const [filters, setFilters] = useState<PortfolioReportFilter>(
    DEFAULT_PORTFOLIO_FILTER
  );
  const [isExportingExcel, setIsExportingExcel] = useState(false);
  const [isDownloadingPng, setIsDownloadingPng] = useState(false);
  const [isDownloadingAllSlidePng, setIsDownloadingAllSlidePng] = useState(false);
  const [isCopyingPng, setIsCopyingPng] = useState(false);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [editingRowKey, setEditingRowKey] = useState<string | null>(null);
  const [weeklyTargetYear, setWeeklyTargetYear] = useState<string>("all");
  const [weeklyCutOffDate, setWeeklyCutOffDate] = useState<string>(
    () => toCalendarDateKey(new Date()) || new Date().toISOString().slice(0, 10)
  );
  const [weeklyOutlookFilter, setWeeklyOutlookFilter] = useState<
    WeeklyOutlookStatus | "all"
  >("all");
  const [weeklyViewFormat, setWeeklyViewFormat] =
    useState<WeeklyOutlookViewFormat>("standard");
  const [activeWeeklySlideIndex, setActiveWeeklySlideIndex] = useState<number>(0);
  const [editingWeeklyProjectId, setEditingWeeklyProjectId] = useState<string | null>(
    null
  );
  const [hasInitializedWeeklyYear, setHasInitializedWeeklyYear] = useState(false);
  const [matrixYear, setMatrixYear] = useState<number>(() => {
    const todayKey = getTodayWibDateKey();
    const resolved = resolveWeekForDate(
      todayKey,
      reportingCalendarSetting,
      reportingWeekDefinitions
    );
    return (
      resolved?.year ??
      getWibDateParts(todayKey)?.year ??
      new Date().getFullYear()
    );
  });
  const [matrixMonth, setMatrixMonth] = useState<number>(() => {
    const todayKey = getTodayWibDateKey();
    const resolved = resolveWeekForDate(
      todayKey,
      reportingCalendarSetting,
      reportingWeekDefinitions
    );
    return (
      resolved?.month ??
      getWibDateParts(todayKey)?.month ??
      new Date().getMonth() + 1
    );
  });
  const [matrixActiveWeekOrder, setMatrixActiveWeekOrder] = useState<number>(() => {
    const todayKey = getTodayWibDateKey();
    const resolved = resolveWeekForDate(
      todayKey,
      reportingCalendarSetting,
      reportingWeekDefinitions
    );
    return resolved?.weekOrder ?? 1;
  });
  const hasManualMatrixPeriodRef = useRef(false);
  const [matrixOnlyMyProjects, setMatrixOnlyMyProjects] = useState(false);
  const [matrixOnlyInProgress, setMatrixOnlyInProgress] = useState(false);

  useEffect(() => {
    if (hasManualMatrixPeriodRef.current) return;
    const todayKey = getTodayWibDateKey();
    const resolved = resolveWeekForDate(
      todayKey,
      reportingCalendarSetting,
      reportingWeekDefinitions
    );
    const todayParts = getWibDateParts(todayKey);
    const nextYear =
      resolved?.year ?? todayParts?.year ?? new Date().getFullYear();
    const nextMonth =
      resolved?.month ?? todayParts?.month ?? new Date().getMonth() + 1;
    const nextWeekOrder = resolved?.weekOrder ?? 1;

    setMatrixYear(nextYear);
    setMatrixMonth(nextMonth);
    setMatrixActiveWeekOrder(nextWeekOrder);
  }, [reportingCalendarSetting, reportingWeekDefinitions]);
  const [editingMatrixTarget, setEditingMatrixTarget] = useState<{
    projectId: string;
    workItemId: string;
  } | null>(null);

  const activeProjectsCount = useMemo(
    () => projects.filter((p) => !p.deletedAt).length,
    [projects]
  );

  const availableWeeklyYears = useMemo(
    () => extractWeeklyOutlookYears(projects),
    [projects]
  );

  useEffect(() => {
    if (hasInitializedWeeklyYear || availableWeeklyYears.length === 0) return;
    const currentYear = String(new Date().getFullYear());
    if (availableWeeklyYears.includes(currentYear)) {
      setWeeklyTargetYear(currentYear);
    } else {
      setWeeklyTargetYear(availableWeeklyYears[0]);
    }
    setHasInitializedWeeklyYear(true);
  }, [availableWeeklyYears, hasInitializedWeeklyYear]);

  const filterOptions = useMemo(
    () => extractPortfolioFilterOptions(projects),
    [projects]
  );

  const reportRows = useMemo(
    () => buildPortfolioReportRows(projects, pos, spkContracts, filters),
    [projects, pos, spkContracts, filters]
  );

  const summary = useMemo(
    () => computePortfolioSummary(reportRows),
    [reportRows]
  );

  const locationBreakdown = useMemo(
    () => computeLocationBreakdown(reportRows),
    [reportRows]
  );

  const wmSummaryReport = useMemo(
    () =>
      buildWmSummaryReport(
        {
          projects,
          afces,
          prs,
          pos,
          grs,
          spkContracts,
          dailyProgress,
          weeklyProgress,
        },
        filters
      ),
    [
      projects,
      afces,
      prs,
      pos,
      grs,
      spkContracts,
      dailyProgress,
      weeklyProgress,
      filters,
    ]
  );

  const editingRow: WmSummaryRow | null = useMemo(() => {
    if (!editingRowKey) return null;
    for (const group of wmSummaryReport.groups) {
      const found = group.rows.find((r) => r.rowKey === editingRowKey);
      if (found) return found;
    }
    return null;
  }, [editingRowKey, wmSummaryReport.groups]);

  const weeklyOutlookReport = useMemo(
    () =>
      buildWeeklyOutlookReport(
        {
          projects,
          afces,
          prs,
          pos,
          grs,
          uspks,
          spkContracts,
          dailyProgress,
          weeklyProgress,
        },
        filters,
        {
          targetYear: weeklyTargetYear,
          cutOffDate: weeklyCutOffDate,
          outlookFilter: weeklyOutlookFilter,
        }
      ),
    [
      projects,
      afces,
      prs,
      pos,
      grs,
      uspks,
      spkContracts,
      dailyProgress,
      weeklyProgress,
      filters,
      weeklyTargetYear,
      weeklyCutOffDate,
      weeklyOutlookFilter,
    ]
  );

  const editingWeeklyRow: WeeklyOutlookRow | null = useMemo(() => {
    if (!editingWeeklyProjectId) return null;
    for (const group of weeklyOutlookReport.groups) {
      const found = group.rows.find((r) => r.projectId === editingWeeklyProjectId);
      if (found) return found;
    }
    return null;
  }, [editingWeeklyProjectId, weeklyOutlookReport.groups]);

  const matrixWeeks = useMemo(
    () =>
      resolveWeeksForMonth(
        matrixYear,
        matrixMonth,
        reportingCalendarSetting,
        reportingWeekDefinitions
      ),
    [
      matrixYear,
      matrixMonth,
      reportingCalendarSetting,
      reportingWeekDefinitions,
    ]
  );

  const effectiveMatrixWeekOrder = useMemo(() => {
    if (matrixWeeks.length === 0) return 1;
    const exists = matrixWeeks.some((w) => w.weekOrder === matrixActiveWeekOrder);
    return exists ? matrixActiveWeekOrder : matrixWeeks[0].weekOrder;
  }, [matrixWeeks, matrixActiveWeekOrder]);

  const activeMatrixWeek = useMemo(
    () =>
      matrixWeeks.find((w) => w.weekOrder === effectiveMatrixWeekOrder) ??
      matrixWeeks[0] ??
      null,
    [matrixWeeks, effectiveMatrixWeekOrder]
  );

  const availableMatrixYears = useMemo(() => {
    const years = new Set<number>([matrixYear]);
    const todayYear = getWibDateParts(getTodayWibDateKey())?.year;
    if (todayYear) {
      years.add(todayYear - 1);
      years.add(todayYear);
      years.add(todayYear + 1);
    }
    for (const yr of availableWeeklyYears) {
      const parsed = Number(yr);
      if (Number.isInteger(parsed)) years.add(parsed);
    }
    for (const def of reportingWeekDefinitions) {
      if (Number.isInteger(def.year)) years.add(def.year);
    }
    for (const entry of workItemWeeklyEntries) {
      if (Number.isInteger(entry.year)) years.add(entry.year);
    }
    return Array.from(years).sort((a, b) => b - a);
  }, [
    matrixYear,
    availableWeeklyYears,
    reportingWeekDefinitions,
    workItemWeeklyEntries,
  ]);

  const matrixCycleLabel = useMemo(() => {
    const rawStart = reportingCalendarSetting?.weekStartDay ?? 1;
    const startDay = ((Math.trunc(rawStart) % 7) + 7) % 7;
    const endDay = (startDay + 6) % 7;
    const startLabel =
      WEEKDAY_OPTIONS.find((d) => d.value === startDay)?.label ?? "Senin";
    const endLabel =
      WEEKDAY_OPTIONS.find((d) => d.value === endDay)?.label ?? "Minggu";
    return `${startLabel} sampai ${endLabel}`;
  }, [reportingCalendarSetting]);

  const filteredProjectIds = useMemo(
    () => new Set(reportRows.map((row) => row.id)),
    [reportRows]
  );

  const filteredProjects = useMemo(
    () => projects.filter((p) => !p.deletedAt && filteredProjectIds.has(p.id)),
    [projects, filteredProjectIds]
  );

  const matrixFilteredProjects = useMemo(() => {
    return filteredProjects.filter((p) => {
      if (matrixOnlyMyProjects && !isProjectOwner(activeUserId, p)) {
        return false;
      }
      if (matrixOnlyInProgress && p.status !== "In Progress") {
        return false;
      }
      return true;
    });
  }, [
    filteredProjects,
    matrixOnlyMyProjects,
    matrixOnlyInProgress,
    activeUserId,
  ]);

  const weeklyMatrixReport = useMemo(
    () =>
      buildWeeklyMatrixReport({
        projects: matrixFilteredProjects,
        companies,
        locations,
        pos,
        grs,
        uspks,
        spkContracts,
        dailyProgress,
        weeklyProgress,
        workItemWeeklyEntries,
        calendarSetting: reportingCalendarSetting,
        weekDefinitions: reportingWeekDefinitions,
        year: matrixYear,
        month: matrixMonth,
        activeWeekOrder: effectiveMatrixWeekOrder,
        selectedCompanyName:
          filters.companyNames.length === 1 ? filters.companyNames[0] : undefined,
      }),
    [
      matrixFilteredProjects,
      companies,
      locations,
      pos,
      grs,
      uspks,
      spkContracts,
      dailyProgress,
      weeklyProgress,
      workItemWeeklyEntries,
      reportingCalendarSetting,
      reportingWeekDefinitions,
      matrixYear,
      matrixMonth,
      effectiveMatrixWeekOrder,
      filters.companyNames,
    ]
  );

  const editingMatrixRow: WeeklyMatrixRow | null = useMemo(() => {
    if (!editingMatrixTarget) return null;
    for (const group of weeklyMatrixReport.groups) {
      if (group.projectId !== editingMatrixTarget.projectId) continue;
      const found = group.rows.find(
        (r) => r.workItemId === editingMatrixTarget.workItemId
      );
      if (found) return found;
    }
    return null;
  }, [editingMatrixTarget, weeklyMatrixReport.groups]);

  const activeFilterLabels = useMemo(
    () => describeActiveFilters(filters),
    [filters]
  );

  const matrixExportFilterLabels = useMemo(() => {
    const labels = [...activeFilterLabels];
    if (matrixOnlyMyProjects) labels.push("Filter cepat: Proyek saya");
    if (matrixOnlyInProgress) labels.push("Filter cepat: Hanya berjalan");
    return labels;
  }, [activeFilterLabels, matrixOnlyMyProjects, matrixOnlyInProgress]);

  const weeklySlidePlan = useMemo(
    () => buildWeeklySlideDeckPlan(weeklyOutlookReport),
    [weeklyOutlookReport]
  );

  useEffect(() => {
    setActiveWeeklySlideIndex(0);
  }, [filters, weeklyTargetYear, weeklyCutOffDate, weeklyOutlookFilter, activeTab]);

  const clampedWeeklySlideIndex = useMemo(() => {
    if (weeklySlidePlan.length === 0) return 0;
    return Math.min(Math.max(0, activeWeeklySlideIndex), weeklySlidePlan.length - 1);
  }, [activeWeeklySlideIndex, weeklySlidePlan.length]);

  const weeklySlideMeta = useMemo(
    () =>
      printTimestamp
        ? {
            generatedAt: printTimestamp,
            filterLabels: activeFilterLabels,
          }
        : null,
    [printTimestamp, activeFilterLabels]
  );

  const generatedByName = userProfile?.fullName || "Pengguna WM-Toolkit";

  const handleExportExcel = async () => {
    if (activeTab === "weekly-matrix") {
      if (weeklyMatrixReport.totalRows === 0) {
        toast.error(
          "Belum ada item pekerjaan untuk diekspor ke Excel matriks progres mingguan."
        );
        return;
      }
      try {
        setIsExportingExcel(true);
        await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
        const { exportWeeklyMatrixToExcel } = await import("@/lib/report-export-utils");
        const fileName = exportWeeklyMatrixToExcel(weeklyMatrixReport, {
          generatedBy: generatedByName,
          generatedRole: activeRole,
          generatedAt: new Date(),
          filterLabels: matrixExportFilterLabels,
        });
        toast.success(`Berhasil mengunduh ${fileName}`);
      } catch (err) {
        console.error("Gagal ekspor Excel matriks progres mingguan:", err);
        toast.error(
          "File Excel matriks progres mingguan belum bisa dibuat. Coba ekspor lagi."
        );
      } finally {
        setIsExportingExcel(false);
      }
      return;
    }

    if (activeTab === "weekly-outlook") {
      if (weeklyOutlookReport.summary.totalProjects === 0) {
        toast.error("Belum ada data proyek untuk diekspor ke Excel laporan mingguan.");
        return;
      }
      try {
        setIsExportingExcel(true);
        await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
        const { exportWeeklyOutlookToExcel } = await import("@/lib/report-export-utils");
        const fileName = exportWeeklyOutlookToExcel(weeklyOutlookReport, {
          generatedBy: generatedByName,
          generatedRole: activeRole,
          generatedAt: new Date(),
          filterLabels: activeFilterLabels,
        });
        toast.success(`Berhasil mengunduh ${fileName}`);
      } catch (err) {
        console.error("Gagal ekspor Excel laporan mingguan:", err);
        toast.error("File Excel laporan mingguan belum bisa dibuat. Coba ekspor lagi.");
      } finally {
        setIsExportingExcel(false);
      }
      return;
    }

    if (activeTab === "wm-summary") {
      if (wmSummaryReport.totalItems === 0) {
        toast.error("Belum ada item pembelian untuk diekspor ke Excel ringkasan proyek WM.");
        return;
      }
      try {
        setIsExportingExcel(true);
        await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
        const { exportWmSummaryToExcel } = await import("@/lib/report-export-utils");
        const fileName = exportWmSummaryToExcel(wmSummaryReport, {
          generatedBy: generatedByName,
          generatedRole: activeRole,
          generatedAt: new Date(),
          filterLabels: activeFilterLabels,
        });
        toast.success(`Berhasil mengunduh ${fileName}`);
      } catch (err) {
        console.error("Gagal ekspor Excel ringkasan proyek WM:", err);
        toast.error("File Excel ringkasan proyek WM belum bisa dibuat. Coba ekspor lagi.");
      } finally {
        setIsExportingExcel(false);
      }
      return;
    }

    if (reportRows.length === 0) {
      toast.error("Belum ada data proyek untuk diekspor ke Excel.");
      return;
    }
    try {
      setIsExportingExcel(true);
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      const { exportPortfolioToExcel } = await import("@/lib/report-export-utils");
      const fileName = exportPortfolioToExcel(
        reportRows,
        summary,
        locationBreakdown,
        {
          generatedBy: generatedByName,
          generatedRole: activeRole,
          generatedAt: new Date(),
          filterLabels: activeFilterLabels,
        }
      );
      toast.success(`Berhasil mengunduh ${fileName}`);
    } catch (err) {
      console.error("Gagal ekspor Excel:", err);
      toast.error("File Excel belum bisa dibuat. Coba ekspor lagi.");
    } finally {
      setIsExportingExcel(false);
    }
  };

  const handleExportCsv = async () => {
    if (activeTab === "weekly-matrix") {
      if (weeklyMatrixReport.totalRows === 0) {
        toast.error(
          "Belum ada item pekerjaan untuk diekspor ke CSV matriks progres mingguan."
        );
        return;
      }
      try {
        const { exportWeeklyMatrixToCsv } = await import("@/lib/report-export-utils");
        const fileName = exportWeeklyMatrixToCsv(weeklyMatrixReport, {
          generatedBy: generatedByName,
          generatedRole: activeRole,
          generatedAt: new Date(),
          filterLabels: matrixExportFilterLabels,
        });
        toast.success(`Berhasil mengunduh ${fileName}`);
      } catch (err) {
        console.error("Gagal ekspor CSV matriks progres mingguan:", err);
        toast.error(
          "File CSV matriks progres mingguan belum bisa dibuat. Coba ekspor lagi."
        );
      }
      return;
    }

    if (reportRows.length === 0) {
      toast.error("Belum ada data proyek untuk diekspor ke CSV.");
      return;
    }
    try {
      const { exportPortfolioToCsv } = await import("@/lib/report-export-utils");
      const fileName = exportPortfolioToCsv(reportRows, new Date());
      toast.success(`Berhasil mengunduh ${fileName}`);
    } catch (err) {
      console.error("Gagal ekspor CSV:", err);
      toast.error("File CSV belum bisa dibuat. Coba ekspor lagi.");
    }
  };

  const handleDownloadWeeklySlidePng = async (slideIndex?: number) => {
    if (weeklyOutlookReport.summary.totalProjects === 0) {
      toast.error("Belum ada proyek untuk diunduh sebagai slide PNG.");
      return;
    }
    try {
      setIsDownloadingPng(true);
      const targetIndex = slideIndex ?? clampedWeeklySlideIndex;
      const { downloadWeeklySlidePng } = await import(
        "@/lib/report-weekly-slide-capture"
      );
      const fileName = await downloadWeeklySlidePng(
        weeklyOutlookReport,
        {
          generatedAt: new Date(),
          filterLabels: activeFilterLabels,
        },
        targetIndex
      );
      toast.success(`Berhasil mengunduh slide ${fileName}`);
    } catch (err) {
      console.error("Gagal mengunduh PNG slide 16:9:", err);
      toast.error("Gambar PNG slide 16:9 belum bisa dibuat. Coba unduh lagi.");
    } finally {
      setIsDownloadingPng(false);
    }
  };

  const handleDownloadAllWeeklySlidesPng = async () => {
    if (weeklyOutlookReport.summary.totalProjects === 0) {
      toast.error("Belum ada proyek untuk diunduh sebagai slide PNG.");
      return;
    }
    try {
      setIsDownloadingAllSlidePng(true);
      const { downloadAllWeeklySlidesPng } = await import(
        "@/lib/report-weekly-slide-capture"
      );
      const files = await downloadAllWeeklySlidesPng(weeklyOutlookReport, {
        generatedAt: new Date(),
        filterLabels: activeFilterLabels,
      });
      toast.success(`Berhasil mengunduh ${files.length} file PNG slide 16:9.`);
    } catch (err) {
      console.error("Gagal mengunduh seluruh PNG slide 16:9:", err);
      toast.error("Seluruh slide PNG 16:9 belum bisa diunduh. Coba lagi.");
    } finally {
      setIsDownloadingAllSlidePng(false);
    }
  };

  const handleCopyWeeklySlidePng = async (slideIndex?: number) => {
    if (weeklyOutlookReport.summary.totalProjects === 0) {
      toast.error("Belum ada proyek untuk disalin.");
      return;
    }
    try {
      setIsCopyingPng(true);
      const targetIndex = slideIndex ?? clampedWeeklySlideIndex;
      const { copyWeeklySlidePngToClipboard } = await import(
        "@/lib/report-weekly-slide-capture"
      );
      const result = await copyWeeklySlidePngToClipboard(
        weeklyOutlookReport,
        {
          generatedAt: new Date(),
          filterLabels: activeFilterLabels,
        },
        targetIndex
      );
      if (result.copied) {
        toast.success(`Slide ${targetIndex + 1} tersalin ke clipboard.`);
      } else {
        toast.error(
          result.fallbackReason ||
            "Slide belum bisa disalin ke clipboard. Gunakan tombol Unduh PNG sebagai gantinya."
        );
      }
    } catch (err) {
      console.error("Gagal menyalin PNG slide 16:9:", err);
      toast.error("Slide belum bisa disalin ke clipboard. Gunakan tombol Unduh PNG sebagai gantinya.");
    } finally {
      setIsCopyingPng(false);
    }
  };

  const handleDownloadWmPng = async () => {
    if (activeTab === "weekly-matrix") {
      if (weeklyMatrixReport.totalRows === 0) {
        toast.error("Belum ada item pekerjaan untuk dibuat gambarnya.");
        return;
      }
      try {
        setIsDownloadingPng(true);
        const { downloadWeeklyMatrixPng } = await import(
          "@/lib/report-weekly-matrix-capture"
        );
        const fileName = await downloadWeeklyMatrixPng(weeklyMatrixReport, {
          generatedAt: new Date(),
          filterLabels: matrixExportFilterLabels,
        });
        toast.success(`Berhasil mengunduh gambar ${fileName}`);
      } catch (err) {
        console.error("Gagal mengunduh PNG matriks progres mingguan:", err);
        toast.error(
          "Gambar PNG matriks progres mingguan belum bisa dibuat. Coba unduh lagi."
        );
      } finally {
        setIsDownloadingPng(false);
      }
      return;
    }

    if (activeTab === "weekly-outlook") {
      if (weeklyViewFormat === "slide-16x9") {
        await handleDownloadWeeklySlidePng(clampedWeeklySlideIndex);
        return;
      }
      if (weeklyOutlookReport.summary.totalProjects === 0) {
        toast.error("Belum ada proyek untuk dibuat gambarnya.");
        return;
      }
      try {
        setIsDownloadingPng(true);
        const { downloadWeeklyOutlookPng } = await import(
          "@/lib/report-weekly-image-capture"
        );
        const fileName = await downloadWeeklyOutlookPng(weeklyOutlookReport, {
          generatedAt: new Date(),
          filterLabels: activeFilterLabels,
        });
        toast.success(`Berhasil mengunduh gambar ${fileName}`);
      } catch (err) {
        console.error("Gagal mengunduh PNG laporan mingguan:", err);
        toast.error("Gambar PNG laporan mingguan belum bisa dibuat. Coba unduh lagi.");
      } finally {
        setIsDownloadingPng(false);
      }
      return;
    }

    if (wmSummaryReport.totalItems === 0) {
      toast.error("Belum ada item pembelian untuk dibuat gambarnya.");
      return;
    }
    try {
      setIsDownloadingPng(true);
      const { downloadWmSummaryPng } = await import("@/lib/report-image-capture");
      const fileName = await downloadWmSummaryPng(wmSummaryReport, {
        generatedAt: new Date(),
        filterLabels: activeFilterLabels,
      });
      toast.success(`Berhasil mengunduh gambar ${fileName}`);
    } catch (err) {
      console.error("Gagal mengunduh PNG ringkasan proyek WM:", err);
      toast.error("Gambar PNG ringkasan proyek WM belum bisa dibuat. Coba unduh lagi.");
    } finally {
      setIsDownloadingPng(false);
    }
  };

  const handleCopyWmPng = async () => {
    if (activeTab === "weekly-matrix") {
      if (weeklyMatrixReport.totalRows === 0) {
        toast.error("Belum ada item pekerjaan untuk disalin.");
        return;
      }
      try {
        setIsCopyingPng(true);
        const { copyWeeklyMatrixPng } = await import(
          "@/lib/report-weekly-matrix-capture"
        );
        await copyWeeklyMatrixPng(weeklyMatrixReport, {
          generatedAt: new Date(),
          filterLabels: matrixExportFilterLabels,
        });
        toast.success("Gambar matriks progres mingguan tersalin ke clipboard.");
      } catch (err) {
        console.error("Gagal menyalin PNG matriks progres mingguan:", err);
        toast.error(
          err instanceof Error
            ? err.message
            : "Gambar belum bisa disalin ke clipboard. Gunakan tombol Unduh PNG sebagai gantinya."
        );
      } finally {
        setIsCopyingPng(false);
      }
      return;
    }

    if (activeTab === "weekly-outlook") {
      if (weeklyViewFormat === "slide-16x9") {
        await handleCopyWeeklySlidePng(clampedWeeklySlideIndex);
        return;
      }
      if (weeklyOutlookReport.summary.totalProjects === 0) {
        toast.error("Belum ada proyek untuk disalin.");
        return;
      }
      try {
        setIsCopyingPng(true);
        const { copyWeeklyOutlookPngToClipboard } = await import(
          "@/lib/report-weekly-image-capture"
        );
        const result = await copyWeeklyOutlookPngToClipboard(weeklyOutlookReport, {
          generatedAt: new Date(),
          filterLabels: activeFilterLabels,
        });
        if (result.copied) {
          toast.success("Gambar laporan mingguan tersalin ke clipboard.");
        } else {
          toast.error(
            result.fallbackReason ||
              "Gambar belum bisa disalin ke clipboard. Gunakan tombol Unduh PNG sebagai gantinya."
          );
        }
      } catch (err) {
        console.error("Gagal menyalin PNG laporan mingguan:", err);
        toast.error("Gambar belum bisa disalin ke clipboard. Gunakan tombol Unduh PNG sebagai gantinya.");
      } finally {
        setIsCopyingPng(false);
      }
      return;
    }

    if (wmSummaryReport.totalItems === 0) {
      toast.error("Belum ada item pembelian untuk disalin.");
      return;
    }
    try {
      setIsCopyingPng(true);
      const { copyWmSummaryPngToClipboard } = await import(
        "@/lib/report-image-capture"
      );
      const result = await copyWmSummaryPngToClipboard(wmSummaryReport, {
        generatedAt: new Date(),
        filterLabels: activeFilterLabels,
      });
      if (result.copied) {
        toast.success("Gambar tabel ringkasan proyek WM tersalin ke clipboard.");
      } else {
        toast.error(
          result.fallbackReason ||
            "Gambar belum bisa disalin ke clipboard. Gunakan tombol Unduh PNG sebagai gantinya."
        );
      }
    } catch (err) {
      console.error("Gagal menyalin PNG ringkasan proyek WM:", err);
      toast.error("Gambar belum bisa disalin ke clipboard. Gunakan tombol Unduh PNG sebagai gantinya.");
    } finally {
      setIsCopyingPng(false);
    }
  };

  const handlePrintPdf = async () => {
    if (activeTab === "weekly-matrix") {
      if (weeklyMatrixReport.totalRows === 0) {
        toast.error(
          "Belum ada item pekerjaan untuk diekspor ke PDF matriks progres mingguan."
        );
        return;
      }
      try {
        setIsExportingPdf(true);
        const { downloadWeeklyMatrixPdf } = await import(
          "@/lib/report-weekly-matrix-capture"
        );
        const fileName = await downloadWeeklyMatrixPdf(weeklyMatrixReport, {
          generatedAt: new Date(),
          filterLabels: matrixExportFilterLabels,
        });
        toast.success(`Berhasil mengunduh ${fileName}`);
      } catch (err) {
        console.error("Gagal ekspor PDF matriks progres mingguan:", err);
        toast.error(
          "File PDF matriks progres mingguan belum bisa dibuat. Coba unduh lagi."
        );
      } finally {
        setIsExportingPdf(false);
      }
      return;
    }

    if (activeTab === "weekly-outlook") {
      if (weeklyOutlookReport.summary.totalProjects === 0) {
        toast.error("Belum ada data proyek untuk diekspor ke PDF laporan mingguan.");
        return;
      }
      try {
        setIsExportingPdf(true);
        let fileName: string;
        if (weeklyViewFormat === "slide-16x9") {
          const { downloadWeeklySlidesPdf16x9 } = await import(
            "@/lib/report-weekly-slide-capture"
          );
          fileName = await downloadWeeklySlidesPdf16x9(weeklyOutlookReport, {
            generatedAt: new Date(),
            filterLabels: activeFilterLabels,
          });
        } else {
          const { downloadWeeklyOutlookPdf } = await import(
            "@/lib/report-weekly-image-capture"
          );
          fileName = await downloadWeeklyOutlookPdf(weeklyOutlookReport, {
            generatedAt: new Date(),
            filterLabels: activeFilterLabels,
          });
        }
        toast.success(`Berhasil mengunduh ${fileName}`);
      } catch (err) {
        console.error("Gagal ekspor PDF laporan mingguan:", err);
        toast.error("File PDF laporan mingguan belum bisa dibuat. Coba unduh lagi.");
      } finally {
        setIsExportingPdf(false);
      }
      return;
    }

    if (activeTab === "wm-summary") {
      if (wmSummaryReport.totalItems === 0) {
        toast.error("Belum ada item pembelian untuk diekspor ke PDF ringkasan proyek WM.");
        return;
      }
      try {
        setIsExportingPdf(true);
        const { downloadWmSummaryPdf } = await import("@/lib/report-image-capture");
        const fileName = await downloadWmSummaryPdf(wmSummaryReport, {
          generatedAt: new Date(),
          filterLabels: activeFilterLabels,
        });
        toast.success(`Berhasil mengunduh ${fileName}`);
      } catch (err) {
        console.error("Gagal ekspor PDF ringkasan proyek WM:", err);
        toast.error("File PDF ringkasan proyek WM belum bisa dibuat. Coba unduh lagi.");
      } finally {
        setIsExportingPdf(false);
      }
      return;
    }

    if (reportRows.length === 0) {
      toast.error("Belum ada data proyek untuk dicetak.");
      return;
    }
    window.print();
  };

  const handleToggleDelayedFilter = () => {
    setFilters((prev) => ({
      ...prev,
      ewsStatus: prev.ewsStatus === "delayed" ? "all" : "delayed",
    }));
  };

  if (isLoading) {
    return (
      <div
        className="space-y-4"
        role="status"
        aria-live="polite"
        aria-label="Memuat data laporan portofolio"
      >
        <div className="h-7 w-72 animate-pulse rounded-xs bg-surface-active" />
        <div className="h-24 w-full animate-pulse rounded-lg border border-line bg-surface" />
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="h-44 animate-pulse rounded-lg border border-line bg-surface lg:col-span-7" />
          <div className="h-44 animate-pulse rounded-lg border border-line bg-surface lg:col-span-5" />
        </div>
        <p className="text-xs text-ink-muted">
          Memuat data laporan portofolio proyek...
        </p>
      </div>
    );
  }

  if (loadError) {
    return (
      <div
        role="alert"
        className="space-y-3 rounded-lg border border-status-danger-border bg-status-danger-bg p-5 text-status-danger-text"
      >
        <div className="flex items-start gap-3">
          <AlertTriangle
            className="mt-0.5 h-5 w-5 shrink-0"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <div>
            <h1 className="text-base font-semibold">
              Gagal memuat data laporan
            </h1>
            <p className="mt-1 text-xs">{loadError}</p>
          </div>
        </div>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => window.location.reload()}
          className="gap-1.5 text-xs"
        >
          <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
          <span>Muat ulang halaman</span>
        </Button>
      </div>
    );
  }

  const hasVisibleRows =
    activeTab === "weekly-matrix"
      ? weeklyMatrixReport.totalRows > 0
      : activeTab === "weekly-outlook"
      ? weeklyOutlookReport.summary.totalProjects > 0
      : activeTab === "wm-summary"
      ? wmSummaryReport.totalItems > 0
      : reportRows.length > 0;

  const isWeeklySlideMode =
    activeTab === "weekly-outlook" && weeklyViewFormat === "slide-16x9";

  return (
    <div className="space-y-4">
      {/* Header Formal Khusus Cetak / PDF */}
      {activeTab !== "weekly-outlook" && (
        <div className="mb-4 hidden border-b-2 border-line-strong pb-3 print:block">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-brand">
                WM-Toolkit: Pemantauan teknis dan sipil kebun
              </p>
              <h2 className="mt-0.5 text-xl font-bold text-ink-primary">
                {activeTab === "wm-summary"
                  ? wmSummaryReport.reportTitle.replace(
                      /^Summary Project WM\b/,
                      "Ringkasan proyek WM"
                    )
                  : activeTab === "weekly-matrix"
                  ? `Matriks progres mingguan (${weeklyMatrixReport.monthLabel}${
                      weeklyMatrixReport.activeWeek
                        ? ` - ${weeklyMatrixReport.activeWeek.weekName}`
                        : ""
                    })`
                  : "Laporan rekap portofolio dan status proyek"}
              </h2>
            </div>
            <div className="text-right text-[11px] text-ink-secondary tabular-nums">
              <p>
                Tanggal cetak:{" "}
                {printTimestamp
                  ? `${formatIDDate(printTimestamp, true)} ${formatWibTime(printTimestamp)} WIB`
                  : "-"}
              </p>
              <p>
                Dicetak oleh: {generatedByName} ({activeRole})
              </p>
            </div>
          </div>
          <p className="mt-2 text-[11px] text-ink-secondary">
            <strong>Cakupan filter:</strong>{" "}
            {activeFilterLabels.length > 0
              ? activeFilterLabels.join(" | ")
              : "Seluruh proyek aktif"}
          </p>
        </div>
      )}

      {/* Header Layar + Aksi Ekspor */}
      <header className="flex flex-col justify-between gap-3 md:flex-row md:items-center print:hidden">
        <div className="min-w-0">
          <h1 className="text-[18px] font-semibold leading-6 tracking-tight text-ink-primary">
            Laporan portofolio dan status proyek
          </h1>
          <p className="mt-0.5 text-xs text-ink-secondary">
            Rekap progres fisik, pencapaian AFCE hingga material di lokasi, serta serapan komitmen PO dan SPK.
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            onClick={handleExportExcel}
            disabled={!hasVisibleRows}
            isLoading={isExportingExcel}
            className="min-h-[44px] gap-1.5 sm:min-h-0 sm:h-8"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            <span>{isExportingExcel ? "Menyiapkan..." : "Ekspor Excel (.xlsx)"}</span>
          </Button>

          {(activeTab === "portfolio" || activeTab === "weekly-matrix") && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleExportCsv}
              disabled={!hasVisibleRows}
              className="min-h-[44px] gap-1.5 sm:min-h-0 sm:h-8"
            >
              <Download className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>Ekspor CSV</span>
            </Button>
          )}

          {activeTab !== "portfolio" && (
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleDownloadWmPng}
                disabled={!hasVisibleRows || isDownloadingAllSlidePng}
                isLoading={isDownloadingPng}
                className="min-h-[44px] gap-1.5 sm:min-h-0 sm:h-8"
              >
                <Camera className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                <span>
                  {isDownloadingPng
                    ? "Merender..."
                    : isWeeklySlideMode
                    ? "Unduh PNG 16:9"
                    : "Unduh PNG"}
                </span>
              </Button>

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleCopyWmPng}
                disabled={!hasVisibleRows || isDownloadingAllSlidePng}
                isLoading={isCopyingPng}
                className="min-h-[44px] gap-1.5 sm:min-h-0 sm:h-8"
              >
                <Copy className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                <span>
                  {isCopyingPng
                    ? "Menyalin..."
                    : isWeeklySlideMode
                    ? "Salin slide 16:9"
                    : "Salin gambar"}
                </span>
              </Button>
            </>
          )}

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handlePrintPdf}
            disabled={!hasVisibleRows || isDownloadingAllSlidePng}
            isLoading={isExportingPdf}
            className="min-h-[44px] gap-1.5 sm:min-h-0 sm:h-8"
          >
            {activeTab === "portfolio" ? (
              <>
                <Printer className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                <span>Cetak / PDF</span>
              </>
            ) : (
              <>
                <FileDown className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                <span>
                  {isExportingPdf
                    ? "Menyiapkan PDF..."
                    : isWeeklySlideMode
                    ? "Unduh PDF 16:9"
                    : "Unduh PDF"}
                </span>
              </>
            )}
          </Button>
        </div>
      </header>

      {/* State Kosong 1: Belum ada proyek sama sekali di sistem */}
      {activeProjectsCount === 0 ? (
        <EmptyState
          title="Belum ada data proyek untuk dilaporkan"
          description="Laporan terisi otomatis setelah Anda menambahkan minimal satu proyek di ruang kerja."
          icon={<FolderGit2 className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />}
          actionLabel={canEditProjects ? "Buat proyek pertama" : undefined}
          actionHref={canEditProjects ? "/workspace/new" : undefined}
          actionVariant="default"
          className="my-0"
        />
      ) : (
        <Tabs
          value={activeTab}
          onValueChange={(val) => handleTabChange(val as ReportsTab)}
          className="space-y-4"
        >
          {/* View Switcher 44px */}
          <div className="overflow-hidden rounded-lg border border-line bg-surface print:hidden">
            <TabsList variant="view-switcher" className="border-b-0">
              <TabsTrigger value="portfolio" className="gap-1.5">
                <BarChart3 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                <span>Portofolio dan anggaran</span>
              </TabsTrigger>
              <TabsTrigger value="wm-summary" className="gap-1.5">
                <TableProperties className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                <span>Ringkasan proyek WM</span>
                <span className="rounded-xs border border-line-subtle bg-sidebar px-1.5 py-0 font-mono text-[11px] font-semibold text-ink-secondary tabular-nums">
                  {wmSummaryReport.totalItems}
                </span>
              </TabsTrigger>
              <TabsTrigger value="weekly-outlook" className="gap-1.5">
                <CalendarRange className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                <span>Laporan mingguan</span>
                <span className="rounded-xs border border-line-subtle bg-sidebar px-1.5 py-0 font-mono text-[11px] font-semibold text-ink-secondary tabular-nums">
                  {weeklyOutlookReport.summary.totalProjects}
                </span>
              </TabsTrigger>
              <TabsTrigger value="weekly-matrix" className="gap-1.5">
                <Grid2x2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                <span>Matriks progres mingguan</span>
                <span className="rounded-xs border border-line-subtle bg-sidebar px-1.5 py-0 font-mono text-[11px] font-semibold text-ink-secondary tabular-nums">
                  {weeklyMatrixReport.totalRows}
                </span>
              </TabsTrigger>
            </TabsList>
          </div>

          {/* Panel Filter Multi-Dimensi Bersama */}
          <PortfolioFilterBar
            filters={filters}
            options={filterOptions}
            onChange={setFilters}
            filteredCount={reportRows.length}
            totalCount={activeProjectsCount}
          />

          {/* State Kosong 2: Filter tidak menghasilkan proyek */}
          {reportRows.length === 0 ? (
            <EmptyState
              title="Tidak ada proyek yang cocok dengan filter"
              description="Filter yang dipilih belum menampilkan proyek. Ubah kriteria atau atur ulang filter untuk melihat semua proyek aktif."
              icon={<RotateCcw className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />}
              actionLabel="Atur ulang filter"
              onAction={() => setFilters(DEFAULT_PORTFOLIO_FILTER)}
            />
          ) : (
            <>
              <TabsContent value="portfolio" className="mt-0 space-y-4">
                <PortfolioExecutiveSummary
                  summary={summary}
                  isDelayedFilterActive={filters.ewsStatus === "delayed"}
                  onToggleDelayedFilter={handleToggleDelayedFilter}
                />

                <PortfolioCharts
                  locationBreakdown={locationBreakdown}
                  summary={summary}
                />

                <PortfolioDetailTable rows={reportRows} summary={summary} />
              </TabsContent>

              <TabsContent value="wm-summary" className="mt-0 space-y-4">
                {wmSummaryReport.totalItems === 0 ? (
                  <EmptyState
                    title="Belum ada item pembelian pada proyek ini"
                    description="Proyek yang terfilter belum memiliki item pembelian material atau transaksi PR dan PO barang. Catat pengadaan di ruang kerja proyek terlebih dahulu."
                    icon={<PackageCheck className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />}
                  />
                ) : (
                  <WmSummaryTable
                    report={wmSummaryReport}
                    canEdit={canEditProjects}
                    canEditRow={(row) => {
                      const project = projects.find((p) => p.id === row.projectId);
                      return project ? canManageProject(project) : false;
                    }}
                    onEditRow={(row) => setEditingRowKey(row.rowKey)}
                  />
                )}
              </TabsContent>

              <TabsContent value="weekly-outlook" className="mt-0 space-y-4">
                <WeeklyOutlookSummary
                  report={weeklyOutlookReport}
                  targetYear={weeklyTargetYear}
                  availableYears={availableWeeklyYears}
                  cutOffDate={weeklyCutOffDate}
                  outlookFilter={weeklyOutlookFilter}
                  viewFormat={weeklyViewFormat}
                  onViewFormatChange={setWeeklyViewFormat}
                  onTargetYearChange={(yr) => {
                    setWeeklyTargetYear(yr);
                    setWeeklyOutlookFilter("all");
                  }}
                  onCutOffDateChange={setWeeklyCutOffDate}
                  onToggleOutlookFilter={(status) =>
                    setWeeklyOutlookFilter((prev) => (prev === status ? "all" : status))
                  }
                  chartsSlot={<WeeklyOutlookCharts summary={weeklyOutlookReport.summary} />}
                />

                {weeklyViewFormat === "slide-16x9" ? (
                  weeklySlideMeta ? (
                    <WeeklySlidePreview
                      report={weeklyOutlookReport}
                      meta={weeklySlideMeta}
                      activeSlideIndex={clampedWeeklySlideIndex}
                      onActiveSlideChange={setActiveWeeklySlideIndex}
                      onCopySlide={handleCopyWeeklySlidePng}
                      onDownloadSlidePng={handleDownloadWeeklySlidePng}
                      onDownloadAllPng={handleDownloadAllWeeklySlidesPng}
                      onDownloadPdf16x9={handlePrintPdf}
                      isCopyingSlide={isCopyingPng}
                      isDownloadingSlidePng={isDownloadingPng}
                      isDownloadingAllPng={isDownloadingAllSlidePng}
                      isDownloadingPdf16x9={isExportingPdf}
                      onResetYearFilter={() => {
                        setWeeklyTargetYear("all");
                        setWeeklyOutlookFilter("all");
                      }}
                    />
                  ) : (
                    <WeeklySlidePreviewSkeleton />
                  )
                ) : weeklyOutlookReport.summary.totalProjects === 0 ? (
                  <EmptyState
                    title="Tidak ada proyek pada tahun target ini"
                    description="Pilih Semua tahun atau ubah filter PT untuk menampilkan laporan mingguan."
                    icon={<CalendarRange className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />}
                    actionLabel="Tampilkan semua tahun"
                    onAction={() => {
                      setWeeklyTargetYear("all");
                      setWeeklyOutlookFilter("all");
                    }}
                  />
                ) : (
                  <>
                    <WeeklyOutlookTable
                      report={weeklyOutlookReport}
                      outlookFilter={weeklyOutlookFilter}
                      onResetOutlookFilter={() => setWeeklyOutlookFilter("all")}
                      canEdit={canEditProjects}
                      canEditRow={(row) => canManageProject(row.rawProject)}
                      onEditRow={(row) => setEditingWeeklyProjectId(row.projectId)}
                    />

                    <WeeklyAttentionTable
                      rows={weeklyOutlookReport.attentionRows}
                      canEdit={canEditProjects}
                      canEditRow={(row) => canManageProject(row.rawProject)}
                      onEditRow={(row) => setEditingWeeklyProjectId(row.projectId)}
                    />
                  </>
                )}
              </TabsContent>

              <TabsContent value="weekly-matrix" className="mt-0 space-y-4">
                <section
                  aria-label="Pengaturan periode matriks progres mingguan"
                  className="flex flex-col justify-between gap-3 rounded-lg border border-line bg-surface p-3.5 lg:flex-row lg:items-end print:hidden"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-sm font-bold tracking-tight text-ink-primary">
                        Periode matriks progres mingguan
                      </h2>
                      <span className="inline-flex items-center rounded-xs border border-line bg-sidebar px-2 py-0.5 text-[11px] font-medium text-ink-secondary">
                        Siklus minggu: {matrixCycleLabel}
                      </span>
                      {activeRole === "ADMIN" && (
                        <Link
                          href="/master-data/reporting-calendar"
                          className="text-xs font-medium text-brand hover:underline rounded-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                        >
                          Atur siklus minggu
                        </Link>
                      )}
                    </div>
                    <p className="text-xs text-ink-secondary tabular-nums">
                      Periode aktif{" "}
                      <strong className="font-semibold text-ink-primary">
                        {weeklyMatrixReport.monthLabel}
                      </strong>
                      {activeMatrixWeek ? (
                        <>
                          {" "}
                          dengan minggu terpilih{" "}
                          <strong className="font-semibold text-ink-primary">
                            {activeMatrixWeek.weekName}
                          </strong>{" "}
                          ({formatIDDate(activeMatrixWeek.startDate, true)} sampai{" "}
                          {formatIDDate(activeMatrixWeek.endDate, true)}).
                        </>
                      ) : (
                        "."
                      )}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3 lg:flex lg:shrink-0 lg:items-end">
                    <div className="space-y-1 lg:w-28">
                      <label
                        htmlFor="matrix-year-select"
                        className="block text-[11px] font-medium text-ink-secondary"
                      >
                        Tahun
                      </label>
                      <Select
                        value={String(matrixYear)}
                        onValueChange={(val) => {
                          const nextYear = Number(val);
                          if (Number.isInteger(nextYear)) {
                            hasManualMatrixPeriodRef.current = true;
                            setMatrixYear(nextYear);
                          }
                        }}
                      >
                        <SelectTrigger
                          id="matrix-year-select"
                          className="min-h-[44px] text-xs tabular-nums sm:min-h-0 sm:h-8"
                        >
                          <SelectValue placeholder="Pilih tahun" />
                        </SelectTrigger>
                        <SelectContent>
                          {availableMatrixYears.map((yr) => (
                            <SelectItem key={yr} value={String(yr)}>
                              {yr}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-1 lg:w-36">
                      <label
                        htmlFor="matrix-month-select"
                        className="block text-[11px] font-medium text-ink-secondary"
                      >
                        Bulan
                      </label>
                      <Select
                        value={String(matrixMonth)}
                        onValueChange={(val) => {
                          const nextMonth = Number(val);
                          if (Number.isInteger(nextMonth)) {
                            hasManualMatrixPeriodRef.current = true;
                            setMatrixMonth(nextMonth);
                          }
                        }}
                      >
                        <SelectTrigger
                          id="matrix-month-select"
                          className="min-h-[44px] text-xs sm:min-h-0 sm:h-8"
                        >
                          <SelectValue placeholder="Pilih bulan" />
                        </SelectTrigger>
                        <SelectContent>
                          {MATRIX_MONTH_OPTIONS.map((m) => (
                            <SelectItem key={m.value} value={String(m.value)}>
                              {m.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-1 lg:w-64">
                      <label
                        htmlFor="matrix-week-select"
                        className="block text-[11px] font-medium text-ink-secondary"
                      >
                        Minggu aktif (MI)
                      </label>
                      <Select
                        value={String(effectiveMatrixWeekOrder)}
                        onValueChange={(val) => {
                          const nextOrder = Number(val);
                          if (Number.isInteger(nextOrder)) {
                            hasManualMatrixPeriodRef.current = true;
                            setMatrixActiveWeekOrder(nextOrder);
                          }
                        }}
                        disabled={matrixWeeks.length === 0}
                      >
                        <SelectTrigger
                          id="matrix-week-select"
                          className="min-h-[44px] text-xs tabular-nums sm:min-h-0 sm:h-8"
                        >
                          <SelectValue placeholder="Pilih minggu" />
                        </SelectTrigger>
                        <SelectContent>
                          {matrixWeeks.map((wk) => (
                            <SelectItem key={wk.weekOrder} value={String(wk.weekOrder)}>
                              {wk.weekName} ({formatIDDate(wk.startDate, true)} sampai{" "}
                              {formatIDDate(wk.endDate, true)})
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                </section>

                <WeeklyMatrixTable
                  report={weeklyMatrixReport}
                  isLoading={isLoading}
                  error={loadError}
                  canEdit={canEditProjects}
                  canEditRow={(row) => canManageProject(row.rawProject)}
                  onEditRow={(row) =>
                    setEditingMatrixTarget({
                      projectId: row.projectId,
                      workItemId: row.workItemId,
                    })
                  }
                  quickFilters={{
                    onlyMyProjects: matrixOnlyMyProjects,
                    onToggleMyProjects: () =>
                      setMatrixOnlyMyProjects((prev) => !prev),
                    onlyInProgress: matrixOnlyInProgress,
                    onToggleInProgress: () =>
                      setMatrixOnlyInProgress((prev) => !prev),
                  }}
                  onResetFilters={() => {
                    setFilters(DEFAULT_PORTFOLIO_FILTER);
                    setMatrixOnlyMyProjects(false);
                    setMatrixOnlyInProgress(false);
                  }}
                />
              </TabsContent>
            </>
          )}
        </Tabs>
      )}

      <WmSummaryEditDrawer
        open={Boolean(editingRowKey && editingRow)}
        onOpenChange={(open) => {
          if (!open) setEditingRowKey(null);
        }}
        row={editingRow}
        onSaveRow={saveWmSummaryRow}
      />

      <WeeklyOutlookEditDrawer
        open={Boolean(editingWeeklyProjectId && editingWeeklyRow)}
        onOpenChange={(open) => {
          if (!open) setEditingWeeklyProjectId(null);
        }}
        row={editingWeeklyRow}
        onSaveRow={saveWeeklyOutlookRow}
      />

      <WeeklyMatrixEditDrawer
        open={Boolean(editingMatrixTarget && editingMatrixRow)}
        onOpenChange={(open) => {
          if (!open) setEditingMatrixTarget(null);
        }}
        row={editingMatrixRow}
        year={weeklyMatrixReport.year}
        month={weeklyMatrixReport.month}
        monthLabel={weeklyMatrixReport.monthLabel}
        locations={locations}
        onSaveRow={saveWeeklyMatrixRow}
      />
    </div>
  );
}

export default function ReportsPage() {
  return (
    <Suspense
      fallback={
        <div className="p-6 text-xs text-ink-muted">
          Memuat halaman laporan portofolio...
        </div>
      }
    >
      <ReportsPageContent />
    </Suspense>
  );
}
