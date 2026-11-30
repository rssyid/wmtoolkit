"use client";

import React, { Suspense, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Download,
  FileSpreadsheet,
  FolderGit2,
  Printer,
  RefreshCw,
  RotateCcw,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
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
  type PortfolioReportFilter,
} from "@/lib/report-portfolio-utils";
import {
  exportPortfolioToCsv,
  exportPortfolioToExcel,
} from "@/lib/report-export-utils";
import { PortfolioFilterBar } from "@/components/reports/portfolio-filter-bar";
import { PortfolioExecutiveSummary } from "@/components/reports/portfolio-executive-summary";
import { PortfolioCharts } from "@/components/reports/portfolio-charts";
import { PortfolioDetailTable } from "@/components/reports/portfolio-detail-table";

function ReportsPageContent() {
  const {
    isLoading,
    loadError,
    projects,
    pos,
    spkContracts,
    userProfile,
    activeRole,
  } = useAppState();

  const [filters, setFilters] = useState<PortfolioReportFilter>(
    DEFAULT_PORTFOLIO_FILTER
  );
  const [isExportingExcel, setIsExportingExcel] = useState(false);

  const activeProjectsCount = useMemo(
    () => projects.filter((p) => !p.deletedAt).length,
    [projects]
  );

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

  const activeFilterLabels = useMemo(
    () => describeActiveFilters(filters),
    [filters]
  );

  const now = new Date();
  const generatedByName = userProfile?.fullName || "Pengguna WM-Toolkit";

  const handleExportExcel = () => {
    if (reportRows.length === 0) {
      toast.error("Tidak ada data proyek untuk diekspor ke Excel.");
      return;
    }
    try {
      setIsExportingExcel(true);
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

  const handlePrintPdf = () => {
    if (reportRows.length === 0) {
      toast.error("Tidak ada data proyek untuk dicetak.");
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
              Gagal Memuat Data Laporan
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
          <span>Muat Ulang Halaman</span>
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Header Formal Khusus Cetak / PDF */}
      <div className="mb-4 hidden border-b-2 border-line-strong pb-3 print:block">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-brand">
              WM-Toolkit: Estate Technical &amp; Civil Monitoring
            </p>
            <h2 className="mt-0.5 text-xl font-bold text-ink-primary">
              Laporan Rekap Portofolio &amp; Status Proyek
            </h2>
          </div>
          <div className="text-right text-[11px] text-ink-secondary tabular-nums">
            <p>
              Tanggal Cetak: {formatIDDate(now, true)} {formatWibTime(now)} WIB
            </p>
            <p>
              Dicetak oleh: {generatedByName} ({activeRole})
            </p>
          </div>
        </div>
        <p className="mt-2 text-[11px] text-ink-secondary">
          <strong>Cakupan Filter:</strong>{" "}
          {activeFilterLabels.length > 0
            ? activeFilterLabels.join(" | ")
            : "Seluruh Proyek Aktif"}
        </p>
      </div>

      {/* Header Layar + Aksi Ekspor */}
      <header className="flex flex-col justify-between gap-3 md:flex-row md:items-center print:hidden">
        <div className="min-w-0">
          <h1 className="text-[18px] font-semibold leading-6 tracking-tight text-ink-primary">
            Laporan Portofolio &amp; Status Proyek
          </h1>
          <p className="mt-0.5 text-xs text-ink-secondary">
            Rekap progres fisik, peringatan jadwal (EWS), dan serapan komitmen AFCE terhadap PO Barang serta SPK Jasa.
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            onClick={handleExportExcel}
            disabled={reportRows.length === 0}
            isLoading={isExportingExcel}
            className="h-9 gap-1.5 sm:h-8"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            <span>{isExportingExcel ? "Menyiapkan..." : "Ekspor Excel (.xlsx)"}</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleExportCsv}
            disabled={reportRows.length === 0}
            className="h-9 gap-1.5 sm:h-8"
          >
            <Download className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            <span>Ekspor CSV</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handlePrintPdf}
            disabled={reportRows.length === 0}
            className="h-9 gap-1.5 sm:h-8"
          >
            <Printer className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            <span>Cetak / PDF</span>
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
              Belum Ada Data Proyek untuk Dilaporkan
            </h2>
            <p className="text-xs text-ink-secondary">
              Laporan portofolio akan otomatis terisi setelah minimal satu proyek teknis dicatat di Workspace.
            </p>
          </div>
          <Button asChild size="sm">
            <Link href="/workspace/new">Buat Proyek Pertama</Link>
          </Button>
        </section>
      ) : (
        <>
          {/* Panel Filter Multi-Dimensi */}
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
              title="Tidak Ada Proyek yang Cocok dengan Filter"
              description="Kombinasi filter yang dipilih menghasilkan 0 proyek. Ubah kriteria atau reset filter untuk melihat seluruh portofolio aktif."
              icon={<RotateCcw className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />}
              actionLabel="Reset Semua Filter"
              onAction={() => setFilters(DEFAULT_PORTFOLIO_FILTER)}
            />
          ) : (
            <>
              {/* Ringkasan Eksekutif */}
              <PortfolioExecutiveSummary
                summary={summary}
                isDelayedFilterActive={filters.ewsStatus === "delayed"}
                onToggleDelayedFilter={handleToggleDelayedFilter}
              />

              {/* Visualisasi Analitik */}
              <PortfolioCharts
                locationBreakdown={locationBreakdown}
                summary={summary}
              />

              {/* Tabel Detail Portofolio */}
              <PortfolioDetailTable rows={reportRows} summary={summary} />
            </>
          )}
        </>
      )}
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
