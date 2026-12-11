"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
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
  PackageCheck,
  Printer,
  RefreshCw,
  RotateCcw,
  TableProperties,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { EmptyState } from "@/components/shared/empty-state";
import { useAppState } from "@/context/app-state-context";
import { formatIDDate, formatWibTime } from "@/lib/utils";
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
import {
  exportPortfolioToCsv,
  exportPortfolioToExcel,
  exportWeeklyOutlookToExcel,
  exportWmSummaryToExcel,
} from "@/lib/report-export-utils";
import {
  copyWmSummaryPngToClipboard,
  downloadWmSummaryPdf,
  downloadWmSummaryPng,
} from "@/lib/report-image-capture";
import {
  copyWeeklyOutlookPngToClipboard,
  downloadWeeklyOutlookPdf,
  downloadWeeklyOutlookPng,
} from "@/lib/report-weekly-image-capture";
import {
  copyWeeklySlidePngToClipboard,
  downloadAllWeeklySlidesPng,
  downloadWeeklySlidePng,
  downloadWeeklySlidesPdf16x9,
} from "@/lib/report-weekly-slide-capture";
import { buildWeeklySlideDeckPlan } from "@/lib/report-weekly-slide-utils";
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
import { WeeklySlidePreview } from "@/components/reports/weekly-slide-preview";
import type { WeeklyOutlookStatus } from "@/types";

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

type ReportsTab = "portfolio" | "wm-summary" | "weekly-outlook";

function ReportsPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const tabParam = searchParams.get("tab");
  const initialTab: ReportsTab =
    tabParam === "wm-summary"
      ? "wm-summary"
      : tabParam === "weekly-outlook"
      ? "weekly-outlook"
      : "portfolio";

  const {
    isLoading,
    loadError,
    projects,
    afces,
    prs,
    pos,
    grs,
    uspks,
    spkContracts,
    dailyProgress,
    weeklyProgress,
    userProfile,
    activeRole,
    canEditProjects,
    canManageProject,
    saveWmSummaryRow,
    saveWeeklyOutlookRow,
  } = useAppState();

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

  const activeFilterLabels = useMemo(
    () => describeActiveFilters(filters),
    [filters]
  );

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
    () => ({
      generatedAt: printTimestamp ?? new Date(0),
      filterLabels: activeFilterLabels,
    }),
    [printTimestamp, activeFilterLabels]
  );

  const generatedByName = userProfile?.fullName || "Pengguna WM-Toolkit";

  const handleExportExcel = async () => {
    if (activeTab === "weekly-outlook") {
      if (weeklyOutlookReport.summary.totalProjects === 0) {
        toast.error("Tidak ada data proyek untuk diekspor ke Excel Weekly Outlook.");
        return;
      }
      try {
        setIsExportingExcel(true);
        await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
        const fileName = exportWeeklyOutlookToExcel(weeklyOutlookReport, {
          generatedBy: generatedByName,
          generatedRole: activeRole,
          generatedAt: new Date(),
          filterLabels: activeFilterLabels,
        });
        toast.success(`Berhasil mengunduh ${fileName}`);
      } catch (err) {
        console.error("Gagal ekspor Excel Weekly Outlook:", err);
        toast.error("Gagal membuat file Excel Weekly Outlook. Silakan coba lagi.");
      } finally {
        setIsExportingExcel(false);
      }
      return;
    }

    if (activeTab === "wm-summary") {
      if (wmSummaryReport.totalItems === 0) {
        toast.error("Tidak ada item pembelian untuk diekspor ke Excel.");
        return;
      }
      try {
        setIsExportingExcel(true);
        await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
        const fileName = exportWmSummaryToExcel(wmSummaryReport, {
          generatedBy: generatedByName,
          generatedRole: activeRole,
          generatedAt: new Date(),
          filterLabels: activeFilterLabels,
        });
        toast.success(`Berhasil mengunduh ${fileName}`);
      } catch (err) {
        console.error("Gagal ekspor Excel Summary WM:", err);
        toast.error("Gagal membuat file Excel Summary WM. Silakan coba lagi.");
      } finally {
        setIsExportingExcel(false);
      }
      return;
    }

    if (reportRows.length === 0) {
      toast.error("Tidak ada data proyek untuk diekspor ke Excel.");
      return;
    }
    try {
      setIsExportingExcel(true);
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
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
      toast.error("Gagal membuat file Excel. Silakan coba lagi.");
    } finally {
      setIsExportingExcel(false);
    }
  };

  const handleExportCsv = () => {
    if (reportRows.length === 0) {
      toast.error("Tidak ada data proyek untuk diekspor ke CSV.");
      return;
    }
    try {
      const fileName = exportPortfolioToCsv(reportRows, new Date());
      toast.success(`Berhasil mengunduh ${fileName}`);
    } catch (err) {
      console.error("Gagal ekspor CSV:", err);
      toast.error("Gagal membuat file CSV. Silakan coba lagi.");
    }
  };

  const handleDownloadWeeklySlidePng = async (slideIndex?: number) => {
    if (weeklyOutlookReport.summary.totalProjects === 0) {
      toast.error("Tidak ada proyek untuk diunduh sebagai slide PNG.");
      return;
    }
    try {
      setIsDownloadingPng(true);
      const targetIndex = slideIndex ?? clampedWeeklySlideIndex;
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
      console.error("Gagal mengunduh PNG Slide 16:9:", err);
      toast.error("Gagal membuat gambar PNG Slide 16:9.");
    } finally {
      setIsDownloadingPng(false);
    }
  };

  const handleDownloadAllWeeklySlidesPng = async () => {
    if (weeklyOutlookReport.summary.totalProjects === 0) {
      toast.error("Tidak ada proyek untuk diunduh sebagai slide PNG.");
      return;
    }
    try {
      setIsDownloadingAllSlidePng(true);
      const files = await downloadAllWeeklySlidesPng(weeklyOutlookReport, {
        generatedAt: new Date(),
        filterLabels: activeFilterLabels,
      });
      toast.success(`Berhasil mengunduh ${files.length} file PNG Slide 16:9.`);
    } catch (err) {
      console.error("Gagal mengunduh seluruh PNG Slide 16:9:", err);
      toast.error("Gagal mengunduh seluruh slide PNG 16:9.");
    } finally {
      setIsDownloadingAllSlidePng(false);
    }
  };

  const handleCopyWeeklySlidePng = async (slideIndex?: number) => {
    if (weeklyOutlookReport.summary.totalProjects === 0) {
      toast.error("Tidak ada proyek untuk disalin.");
      return;
    }
    try {
      setIsCopyingPng(true);
      const targetIndex = slideIndex ?? clampedWeeklySlideIndex;
      const result = await copyWeeklySlidePngToClipboard(
        weeklyOutlookReport,
        {
          generatedAt: new Date(),
          filterLabels: activeFilterLabels,
        },
        targetIndex
      );
      if (result.copied) {
        toast.success(`Slide ${targetIndex + 1} disalin ke clipboard.`);
      } else {
        toast.error(
          result.fallbackReason ||
            "Gagal menyalin slide ke clipboard. Gunakan tombol Unduh PNG."
        );
      }
    } catch (err) {
      console.error("Gagal menyalin PNG Slide 16:9:", err);
      toast.error("Gagal menyalin slide ke clipboard. Gunakan tombol Unduh PNG.");
    } finally {
      setIsCopyingPng(false);
    }
  };

  const handleDownloadWmPng = async () => {
    if (activeTab === "weekly-outlook") {
      if (weeklyViewFormat === "slide-16x9") {
        await handleDownloadWeeklySlidePng(clampedWeeklySlideIndex);
        return;
      }
      if (weeklyOutlookReport.summary.totalProjects === 0) {
        toast.error("Tidak ada proyek untuk diambil gambarnya.");
        return;
      }
      try {
        setIsDownloadingPng(true);
        const fileName = await downloadWeeklyOutlookPng(weeklyOutlookReport, {
          generatedAt: new Date(),
          filterLabels: activeFilterLabels,
        });
        toast.success(`Berhasil mengunduh gambar ${fileName}`);
      } catch (err) {
        console.error("Gagal mengunduh PNG Weekly Outlook:", err);
        toast.error("Gagal membuat gambar PNG Weekly Outlook.");
      } finally {
        setIsDownloadingPng(false);
      }
      return;
    }

    if (wmSummaryReport.totalItems === 0) {
      toast.error("Tidak ada item pembelian untuk diambil gambarnya.");
      return;
    }
    try {
      setIsDownloadingPng(true);
      const fileName = await downloadWmSummaryPng(wmSummaryReport, {
        generatedAt: new Date(),
        filterLabels: activeFilterLabels,
      });
      toast.success(`Berhasil mengunduh gambar ${fileName}`);
    } catch (err) {
      console.error("Gagal mengunduh PNG Summary WM:", err);
      toast.error("Gagal membuat gambar PNG tabel laporan.");
    } finally {
      setIsDownloadingPng(false);
    }
  };

  const handleCopyWmPng = async () => {
    if (activeTab === "weekly-outlook") {
      if (weeklyViewFormat === "slide-16x9") {
        await handleCopyWeeklySlidePng(clampedWeeklySlideIndex);
        return;
      }
      if (weeklyOutlookReport.summary.totalProjects === 0) {
        toast.error("Tidak ada proyek untuk disalin.");
        return;
      }
      try {
        setIsCopyingPng(true);
        const result = await copyWeeklyOutlookPngToClipboard(weeklyOutlookReport, {
          generatedAt: new Date(),
          filterLabels: activeFilterLabels,
        });
        if (result.copied) {
          toast.success("Gambar Weekly Outlook disalin ke clipboard.");
        } else {
          toast.error(
            result.fallbackReason ||
              "Gagal menyalin gambar ke clipboard. Gunakan tombol Unduh PNG."
          );
        }
      } catch (err) {
        console.error("Gagal menyalin PNG Weekly Outlook:", err);
        toast.error("Gagal menyalin gambar ke clipboard. Gunakan tombol Unduh PNG.");
      } finally {
        setIsCopyingPng(false);
      }
      return;
    }

    if (wmSummaryReport.totalItems === 0) {
      toast.error("Tidak ada item pembelian untuk disalin.");
      return;
    }
    try {
      setIsCopyingPng(true);
      const result = await copyWmSummaryPngToClipboard(wmSummaryReport, {
        generatedAt: new Date(),
        filterLabels: activeFilterLabels,
      });
      if (result.copied) {
        toast.success("Gambar tabel Summary Project WM disalin ke clipboard.");
      } else {
        toast.error(
          result.fallbackReason ||
            "Gagal menyalin gambar ke clipboard. Gunakan tombol Unduh PNG."
        );
      }
    } catch (err) {
      console.error("Gagal menyalin PNG:", err);
      toast.error("Gagal menyalin gambar ke clipboard. Gunakan tombol Unduh PNG.");
    } finally {
      setIsCopyingPng(false);
    }
  };

  const handlePrintPdf = async () => {
    if (activeTab === "weekly-outlook") {
      if (weeklyOutlookReport.summary.totalProjects === 0) {
        toast.error("Tidak ada data proyek untuk diekspor ke PDF.");
        return;
      }
      try {
        setIsExportingPdf(true);
        const fileName =
          weeklyViewFormat === "slide-16x9"
            ? await downloadWeeklySlidesPdf16x9(weeklyOutlookReport, {
                generatedAt: new Date(),
                filterLabels: activeFilterLabels,
              })
            : await downloadWeeklyOutlookPdf(weeklyOutlookReport, {
                generatedAt: new Date(),
                filterLabels: activeFilterLabels,
              });
        toast.success(`Berhasil mengunduh ${fileName}`);
      } catch (err) {
        console.error("Gagal ekspor PDF Weekly Outlook:", err);
        toast.error("Gagal membuat file PDF Weekly Outlook. Silakan coba lagi.");
      } finally {
        setIsExportingPdf(false);
      }
      return;
    }

    if (activeTab === "wm-summary") {
      if (wmSummaryReport.totalItems === 0) {
        toast.error("Tidak ada item pembelian untuk diekspor ke PDF.");
        return;
      }
      try {
        setIsExportingPdf(true);
        const fileName = await downloadWmSummaryPdf(wmSummaryReport, {
          generatedAt: new Date(),
          filterLabels: activeFilterLabels,
        });
        toast.success(`Berhasil mengunduh ${fileName}`);
      } catch (err) {
        console.error("Gagal ekspor PDF Summary WM:", err);
        toast.error("Gagal membuat file PDF Summary Project WM. Silakan coba lagi.");
      } finally {
        setIsExportingPdf(false);
      }
      return;
    }

    if (reportRows.length === 0) {
      toast.error("Tidak ada data untuk dicetak.");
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
    activeTab === "weekly-outlook"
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
                  ? wmSummaryReport.reportTitle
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

          {activeTab === "portfolio" ? (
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
          ) : (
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
                    ? "Salin Slide 16:9"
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
        <section className="space-y-3 rounded-lg border border-dashed border-line bg-surface p-8 text-center">
          <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-lg bg-brand-subtle text-brand-subtle-text">
            <FolderGit2 className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
          </div>
          <div className="mx-auto max-w-md space-y-1">
            <h2 className="text-sm font-semibold text-ink-primary">
              Belum ada data proyek untuk dilaporkan
            </h2>
            <p className="text-xs text-ink-secondary">
              Laporan akan terisi otomatis setelah Anda mencatat minimal satu proyek di Workspace.
            </p>
          </div>
          {canEditProjects && (
            <Button asChild size="sm">
              <Link href="/workspace/new">Buat proyek pertama</Link>
            </Button>
          )}
        </section>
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
                <span>Summary Project WM</span>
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
              description="Kombinasi filter yang dipilih menghasilkan 0 proyek. Ubah kriteria atau reset filter untuk melihat semua proyek aktif."
              icon={<RotateCcw className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />}
              actionLabel="Reset semua filter"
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
                    title="Belum ada item pembelian pada proyek terfilter"
                    description="Proyek yang dipilih belum memiliki item pembelian material atau transaksi PR dan PO barang."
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
                ) : weeklyOutlookReport.summary.totalProjects === 0 ? (
                  <EmptyState
                    title="Tidak ada proyek pada tahun target dan filter ini"
                    description="Ubah tahun target menjadi Semua tahun atau sesuaikan filter PT untuk menampilkan laporan mingguan."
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
