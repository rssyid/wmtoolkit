"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  ChevronDown,
  ChevronsDownUp,
  ChevronsUpDown,
  Pencil,
  PlayCircle,
  RotateCcw,
  UserCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
import { StatusPill } from "@/components/shared/status-pill";
import { cn, formatIDDate, type StatusTone } from "@/lib/utils";
import {
  formatMatrixNumber,
  formatWeeklyMatrixStatusLabel,
  type WeeklyMatrixReport,
  type WeeklyMatrixRow,
  type WeeklyMatrixStatus,
} from "@/lib/report-wm-weekly-matrix-utils";

export interface WeeklyMatrixQuickFilters {
  onlyMyProjects: boolean;
  onToggleMyProjects: () => void;
  onlyInProgress: boolean;
  onToggleInProgress: () => void;
}

export interface WeeklyMatrixTableProps {
  report: WeeklyMatrixReport;
  isLoading?: boolean;
  error?: string | null;
  canEdit: boolean;
  canEditRow?: (row: WeeklyMatrixRow) => boolean;
  onEditRow: (row: WeeklyMatrixRow) => void;
  onResetFilters?: () => void;
  quickFilters?: WeeklyMatrixQuickFilters;
}

const MATRIX_STATUS_TONE: Record<WeeklyMatrixStatus, StatusTone> = {
  Done: "success",
  WIP: "warning",
  "Not yet": "neutral",
  Hold: "danger",
};

const SHORT_MONTHS_ID = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Ags",
  "Sep",
  "Okt",
  "Nov",
  "Des",
];

function formatQtyOrDash(value: number, forceShowZero = false): string {
  if (!Number.isFinite(value)) return "-";
  if (value === 0 && !forceShowZero) return "-";
  return formatMatrixNumber(value);
}

function formatAchievementCell(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return "-";
  return formatMatrixNumber(value);
}

function formatShortDateDdMm(dateStr?: string | null): string {
  if (!dateStr) return "-";
  const match = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return dateStr;
  return `${match[3]}/${match[2]}`;
}

function formatWeekRangeLabel(startDate: string, endDate: string): string {
  return `${formatIDDate(startDate, true)} sampai ${formatIDDate(endDate, true)}`;
}

function WeeklyMatrixTableSkeleton() {
  return (
    <section
      role="status"
      aria-live="polite"
      aria-label="Memuat tabel matriks progres mingguan"
      className="overflow-hidden rounded-lg border border-line bg-surface"
    >
      <div className="flex flex-col gap-2 border-b border-line bg-sidebar px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1.5">
          <div className="h-4 w-64 animate-pulse rounded-xs bg-surface-active" />
          <div className="h-3 w-80 animate-pulse rounded-xs bg-surface-hover" />
        </div>
        <div className="h-8 w-28 animate-pulse rounded-md bg-surface-active" />
      </div>

      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-line bg-sidebar">
              <th className="w-10 px-2.5 py-2.5">
                <div className="mx-auto h-3 w-5 animate-pulse rounded-xs bg-surface-active" />
              </th>
              <th className="min-w-[220px] px-3 py-2.5">
                <div className="h-3 w-32 animate-pulse rounded-xs bg-surface-active" />
              </th>
              <th className="w-16 px-2 py-2.5">
                <div className="mx-auto h-3 w-8 animate-pulse rounded-xs bg-surface-active" />
              </th>
              <th className="w-16 px-2 py-2.5">
                <div className="mx-auto h-3 w-8 animate-pulse rounded-xs bg-surface-active" />
              </th>
              <th className="w-20 px-2 py-2.5">
                <div className="mx-auto h-3 w-12 animate-pulse rounded-xs bg-surface-active" />
              </th>
              <th className="w-20 px-2 py-2.5">
                <div className="mx-auto h-3 w-14 animate-pulse rounded-xs bg-surface-active" />
              </th>
              <th className="w-16 px-2 py-2.5">
                <div className="mx-auto h-3 w-8 animate-pulse rounded-xs bg-surface-active" />
              </th>
              <th className="w-16 px-2 py-2.5">
                <div className="mx-auto h-3 w-8 animate-pulse rounded-xs bg-surface-active" />
              </th>
              <th className="w-16 px-2 py-2.5">
                <div className="mx-auto h-3 w-8 animate-pulse rounded-xs bg-surface-active" />
              </th>
              <th className="w-16 px-2 py-2.5">
                <div className="mx-auto h-3 w-8 animate-pulse rounded-xs bg-surface-active" />
              </th>
              <th className="w-24 px-2 py-2.5">
                <div className="mx-auto h-3 w-14 animate-pulse rounded-xs bg-surface-active" />
              </th>
              <th className="min-w-[160px] px-3 py-2.5">
                <div className="h-3 w-24 animate-pulse rounded-xs bg-surface-active" />
              </th>
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: 4 }).map((_, idx) => (
              <React.Fragment key={idx}>
                <tr className="border-b border-line-subtle">
                  <td rowSpan={2} className="px-2.5 py-2">
                    <div className="mx-auto h-3 w-4 animate-pulse rounded-xs bg-surface-active" />
                  </td>
                  <td rowSpan={2} className="px-3 py-2">
                    <div className="h-3.5 w-44 animate-pulse rounded-xs bg-surface-active" />
                  </td>
                  <td rowSpan={2} className="px-2 py-2">
                    <div className="mx-auto h-3 w-10 animate-pulse rounded-xs bg-surface-hover" />
                  </td>
                  <td rowSpan={2} className="px-2 py-2">
                    <div className="mx-auto h-3 w-8 animate-pulse rounded-xs bg-surface-hover" />
                  </td>
                  <td rowSpan={2} className="px-2 py-2">
                    <div className="ml-auto h-3 w-12 animate-pulse rounded-xs bg-surface-active" />
                  </td>
                  <td className="px-2 py-1.5">
                    <div className="mx-auto h-3 w-9 animate-pulse rounded-xs bg-surface-hover" />
                  </td>
                  <td className="px-2 py-1.5">
                    <div className="ml-auto h-3 w-10 animate-pulse rounded-xs bg-surface-hover" />
                  </td>
                  <td className="px-2 py-1.5">
                    <div className="ml-auto h-3 w-10 animate-pulse rounded-xs bg-surface-hover" />
                  </td>
                  <td className="px-2 py-1.5">
                    <div className="ml-auto h-3 w-10 animate-pulse rounded-xs bg-surface-hover" />
                  </td>
                  <td className="px-2 py-1.5">
                    <div className="ml-auto h-3 w-10 animate-pulse rounded-xs bg-surface-hover" />
                  </td>
                  <td rowSpan={2} className="px-2 py-2">
                    <div className="mx-auto h-5 w-16 animate-pulse rounded-xs bg-surface-active" />
                  </td>
                  <td rowSpan={2} className="px-3 py-2">
                    <div className="h-3 w-28 animate-pulse rounded-xs bg-surface-hover" />
                  </td>
                </tr>
                <tr className="border-b border-line">
                  <td className="px-2 py-1.5">
                    <div className="mx-auto h-3 w-9 animate-pulse rounded-xs bg-surface-active" />
                  </td>
                  <td className="px-2 py-1.5">
                    <div className="ml-auto h-3 w-10 animate-pulse rounded-xs bg-surface-active" />
                  </td>
                  <td className="px-2 py-1.5">
                    <div className="ml-auto h-3 w-10 animate-pulse rounded-xs bg-surface-active" />
                  </td>
                  <td className="px-2 py-1.5">
                    <div className="ml-auto h-3 w-10 animate-pulse rounded-xs bg-surface-active" />
                  </td>
                  <td className="px-2 py-1.5">
                    <div className="ml-auto h-3 w-10 animate-pulse rounded-xs bg-surface-active" />
                  </td>
                </tr>
              </React.Fragment>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export const WeeklyMatrixTable = React.memo(function WeeklyMatrixTable({
  report,
  isLoading = false,
  error = null,
  canEdit,
  canEditRow,
  onEditRow,
  onResetFilters,
  quickFilters,
}: WeeklyMatrixTableProps) {
  const defaultCollapsed = report.groups.length > 5;
  const projectIdsSignature = useMemo(
    () => report.groups.map((g) => g.projectId).join("|"),
    [report.groups]
  );
  const [collapsedMap, setCollapsedMap] = useState<Record<string, boolean>>({});

  useEffect(() => {
    setCollapsedMap({});
  }, [projectIdsSignature]);

  const isGroupCollapsed = (projectId: string) =>
    collapsedMap[projectId] ?? defaultCollapsed;

  const allExpanded = useMemo(
    () =>
      report.groups.length > 0 &&
      report.groups.every((g) => !(collapsedMap[g.projectId] ?? defaultCollapsed)),
    [report.groups, collapsedMap, defaultCollapsed]
  );

  const toggleGroup = (projectId: string) => {
    setCollapsedMap((prev) => ({
      ...prev,
      [projectId]: !(prev[projectId] ?? defaultCollapsed),
    }));
  };

  const handleToggleAll = () => {
    const nextValue = allExpanded;
    const next: Record<string, boolean> = {};
    for (const g of report.groups) {
      next[g.projectId] = nextValue;
    }
    setCollapsedMap(next);
  };

  const renderQuickFilterButtons = () => {
    if (!quickFilters) return null;
    return (
      <>
        <Button
          type="button"
          variant={quickFilters.onlyMyProjects ? "default" : "outline"}
          size="sm"
          aria-pressed={quickFilters.onlyMyProjects}
          onClick={quickFilters.onToggleMyProjects}
          className="min-h-[44px] gap-1.5 text-xs sm:min-h-0 sm:h-8"
        >
          <UserCheck className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
          <span>Proyek saya</span>
        </Button>
        <Button
          type="button"
          variant={quickFilters.onlyInProgress ? "default" : "outline"}
          size="sm"
          aria-pressed={quickFilters.onlyInProgress}
          onClick={quickFilters.onToggleInProgress}
          className="min-h-[44px] gap-1.5 text-xs sm:min-h-0 sm:h-8"
        >
          <PlayCircle className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
          <span>Hanya berjalan</span>
        </Button>
      </>
    );
  };

  if (isLoading) {
    return <WeeklyMatrixTableSkeleton />;
  }

  if (error) {
    return (
      <section
        role="alert"
        aria-label="Kesalahan saat memuat matriks progres mingguan"
        className="flex flex-col items-center justify-center rounded-lg border border-status-danger-border bg-status-danger-bg px-4 py-8 text-center"
      >
        <AlertCircle
          className="mb-2 h-6 w-6 text-status-danger-dot"
          strokeWidth={1.75}
          aria-hidden="true"
        />
        <h2 className="text-sm font-semibold text-status-danger-text">
          Gagal memuat matriks progres mingguan
        </h2>
        <p className="mt-1 max-w-md text-xs leading-relaxed text-status-danger-text">
          {error}
        </p>
        <p className="mt-1 max-w-md text-xs leading-relaxed text-status-danger-text">
          Periksa pilihan filter periode atau atur ulang filter untuk mencoba kembali.
        </p>
        {onResetFilters && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onResetFilters}
            className="mt-3 min-h-[44px] gap-1.5 text-xs sm:min-h-0 sm:h-8"
          >
            <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            <span>Atur ulang filter</span>
          </Button>
        )}
      </section>
    );
  }

  if (report.groups.length === 0) {
    return (
      <div className="space-y-3">
        {quickFilters && (
          <div className="flex flex-wrap items-center justify-end gap-2 print:hidden">
            {renderQuickFilterButtons()}
          </div>
        )}
        <EmptyState
          title="Belum ada item pekerjaan pada periode ini"
          description="Belum ada proyek atau item pekerjaan yang cocok dengan filter perusahaan, filter cepat, dan bulan yang dipilih. Ubah filter atau atur ulang untuk melihat seluruh data."
          actionLabel={onResetFilters ? "Atur ulang filter" : undefined}
          onAction={onResetFilters}
        />
      </div>
    );
  }

  const weekCount = Math.max(report.weeks.length, 1);
  const monthHeading = report.monthLabel.split(" ")[0] || report.monthLabel;
  const shortMonthLabel =
    report.month >= 1 && report.month <= 12
      ? SHORT_MONTHS_ID[report.month - 1]
      : monthHeading.slice(0, 3);
  const colSpanAll = 12 + weekCount + (canEdit ? 1 : 0);

  return (
    <section
      aria-label="Tabel matriks progres mingguan proyek Water Management"
      className="overflow-hidden rounded-lg border border-line bg-surface"
    >
      {/* Header Laporan */}
      <div className="flex flex-col gap-3 border-b border-line bg-sidebar px-4 py-3">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
              <h2 className="text-sm font-semibold text-ink-primary">
                Proyek Water Management {report.companyCode}
              </h2>
              <span className="text-xs text-ink-secondary tabular-nums">
                Pembaruan terakhir: {report.lastUpdateLabel}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-secondary tabular-nums">
              <span>
                <strong className="font-semibold text-ink-primary">
                  {report.totalProjects}
                </strong>{" "}
                proyek
              </span>
              <span aria-hidden="true" className="text-ink-muted">
                |
              </span>
              <span>
                <strong className="font-semibold text-ink-primary">
                  {report.totalRows}
                </strong>{" "}
                item pekerjaan
              </span>
              <span aria-hidden="true" className="text-ink-muted">
                |
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="rounded-xs border border-brand-border bg-brand-subtle px-1.5 py-0.5 text-[11px] font-semibold text-brand-subtle-text">
                  MI: {report.activeWeek?.weekName || "-"}
                </span>
                {report.activeWeek && (
                  <span className="text-[11px] text-ink-secondary">
                    ({formatWeekRangeLabel(report.activeWeek.startDate, report.activeWeek.endDate)})
                  </span>
                )}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap shrink-0 items-center gap-2 print:hidden">
            {renderQuickFilterButtons()}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleToggleAll}
              className="min-h-[44px] gap-1.5 text-xs sm:min-h-0 sm:h-8"
            >
              {allExpanded ? (
                <>
                  <ChevronsDownUp
                    className="h-3.5 w-3.5"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <span>Tutup semua</span>
                </>
              ) : (
                <>
                  <ChevronsUpDown
                    className="h-3.5 w-3.5"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <span>Buka semua</span>
                </>
              )}
            </Button>
          </div>
        </div>

        {/* Keterangan kolom dan rumus singkat dalam Bahasa Indonesia */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line-subtle pt-2 text-[11px] text-ink-secondary">
          <span>
            <strong className="font-semibold text-ink-primary">UO</strong>: unit operasional / kode kebun
          </span>
          <span>
            <strong className="font-semibold text-ink-primary">Satuan</strong>: satuan volume pekerjaan (UoM)
          </span>
          <span>
            <strong className="font-semibold text-ink-primary">MI</strong>: capaian terhadap rencana minggu aktif
          </span>
          <span>
            <strong className="font-semibold text-ink-primary">s.d MI</strong>: capaian kumulatif terhadap rencana sampai minggu aktif
          </span>
          <span>
            <strong className="font-semibold text-ink-primary">YTD</strong>: capaian kumulatif terhadap total volume rencana
          </span>
        </div>
      </div>

      {/* Tabel Matriks Kepadatan Tinggi */}
      <div className="relative w-full overflow-x-auto">
        <table className="w-full border-collapse text-left text-xs">
          <caption className="sr-only">
            Proyek Water Management {report.companyCode}, {report.monthLabel}, pembaruan terakhir{" "}
            {report.lastUpdateLabel}
          </caption>

          <thead>
            <tr className="border-b border-line bg-sidebar text-[11px] font-semibold text-ink-primary">
              <th scope="col" rowSpan={2} className="w-10 border-r border-line-subtle px-2 py-2 text-center">
                No
              </th>
              <th scope="col" rowSpan={2} className="min-w-[220px] border-r border-line-subtle px-3 py-2">
                Pekerjaan
              </th>
              <th
                scope="col"
                rowSpan={2}
                title="Unit Operasional / Kode Kebun"
                className="w-20 border-r border-line-subtle px-2 py-2 text-center"
              >
                UO
              </th>
              <th
                scope="col"
                rowSpan={2}
                title="Satuan volume pekerjaan (UoM)"
                className="w-16 border-r border-line-subtle px-2 py-2 text-center"
              >
                Satuan
              </th>
              <th
                scope="col"
                rowSpan={2}
                title="Total volume rencana item pekerjaan"
                className="w-24 border-r border-line-subtle px-2.5 py-2 text-right"
              >
                Volume rencana
              </th>
              <th
                scope="col"
                rowSpan={2}
                title="Baris perbandingan volume Rencana dan Realisasi mingguan"
                className="w-24 border-r border-line px-2 py-2 text-center"
              >
                Rencana / Realisasi
              </th>
              <th
                scope="colgroup"
                colSpan={weekCount}
                className="border-b border-r border-line px-2 py-1.5 text-center"
              >
                {monthHeading}
              </th>
              <th
                scope="col"
                rowSpan={2}
                title="Total rencana dan realisasi pada bulan berjalan"
                className="w-20 border-r border-line-subtle px-2.5 py-2 text-right"
              >
                Total {shortMonthLabel}
              </th>
              <th
                scope="col"
                rowSpan={2}
                title="Akumulasi volume rencana dan realisasi sampai minggu aktif"
                className="w-24 border-r border-line px-2.5 py-2 text-right"
              >
                Kumulatif
              </th>
              <th
                scope="colgroup"
                colSpan={3}
                className="border-b border-r border-line px-2 py-1.5 text-center"
              >
                Capaian (%)
              </th>
              <th scope="col" rowSpan={2} className="w-28 border-r border-line-subtle px-2.5 py-2 text-center">
                Status
              </th>
              <th scope="col" rowSpan={2} className="w-24 border-r border-line-subtle px-2 py-2 text-center">
                Target selesai
              </th>
              <th
                scope="col"
                rowSpan={2}
                title="Catatan atau keterangan progres pekerjaan"
                className="min-w-[200px] border-r border-line-subtle px-3 py-2"
              >
                Keterangan
              </th>
              {canEdit && (
                <th scope="col" rowSpan={2} className="w-16 px-2 py-2 text-center print:hidden">
                  Aksi
                </th>
              )}
            </tr>

            <tr className="border-b border-line bg-sidebar text-[11px] font-semibold text-ink-primary">
              {report.weeks.length > 0 ? (
                report.weeks.map((week) => {
                  const isActiveWeek = week.weekOrder === report.activeWeekOrder;
                  return (
                    <th
                      key={`${week.year}-${week.month}-${week.weekOrder}`}
                      scope="col"
                      title={formatWeekRangeLabel(week.startDate, week.endDate)}
                      className={cn(
                        "min-w-[68px] border-r border-line-subtle px-2 py-1.5 text-center tabular-nums",
                        isActiveWeek && "bg-brand-subtle text-brand-subtle-text"
                      )}
                    >
                      <span className="block leading-tight">{week.weekName}</span>
                      <span
                        className={cn(
                          "mt-0.5 block text-[10px] font-normal leading-tight",
                          isActiveWeek ? "text-brand-subtle-text" : "text-ink-muted"
                        )}
                      >
                        {formatShortDateDdMm(week.startDate)} - {formatShortDateDdMm(week.endDate)}
                      </span>
                    </th>
                  );
                })
              ) : (
                <th scope="col" className="min-w-[68px] border-r border-line-subtle px-2 py-1.5 text-center">
                  -
                </th>
              )}

              <th
                scope="col"
                title="Persentase realisasi terhadap rencana minggu aktif"
                className="w-16 border-r border-line-subtle px-2 py-1.5 text-right tabular-nums"
              >
                MI
              </th>
              <th
                scope="col"
                title="Persentase realisasi kumulatif terhadap rencana sampai minggu aktif"
                className="w-16 border-r border-line-subtle px-2 py-1.5 text-right tabular-nums"
              >
                s.d MI
              </th>
              <th
                scope="col"
                title="Persentase realisasi kumulatif terhadap total volume rencana"
                className="w-16 border-r border-line px-2 py-1.5 text-right tabular-nums"
              >
                YTD
              </th>
            </tr>
          </thead>

          <tbody>
            {report.groups.map((group) => {
              const isCollapsed = isGroupCollapsed(group.projectId);
              return (
                <React.Fragment key={group.projectId}>
                  <tr className="border-b border-line bg-brand-subtle/60">
                    <td colSpan={colSpanAll} className="px-3 py-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => toggleGroup(group.projectId)}
                          aria-expanded={!isCollapsed}
                          className="inline-flex min-h-[44px] items-center gap-2 rounded-xs py-1 text-left text-xs font-semibold text-brand-subtle-text hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] sm:min-h-0 sm:py-0"
                        >
                          <ChevronDown
                            className={cn(
                              "h-3.5 w-3.5 shrink-0 transition-transform duration-150",
                              isCollapsed && "-rotate-90"
                            )}
                            strokeWidth={1.75}
                            aria-hidden="true"
                          />
                          <span className="font-mono tabular-nums">{group.projectCode}</span>
                          <span>{group.projectName}</span>
                          <span className="rounded-xs border border-line bg-surface px-1.5 py-0.5 text-[10px] font-medium text-ink-secondary tabular-nums">
                            {group.rows.length} item
                          </span>
                        </button>
                        {isCollapsed && (
                          <span className="text-[11px] text-ink-muted">
                            Klik judul proyek untuk menampilkan item pekerjaan
                          </span>
                        )}
                      </div>
                    </td>
                  </tr>

                  {!isCollapsed &&
                    group.rows.map((row) => {
                      const rowEditable = canEdit && (canEditRow ? canEditRow(row) : true);
                      const hasAnyManualRealInMonth = row.weeks.some((w) => w.hasManualReal);

                      return (
                        <React.Fragment key={row.workItemId}>
                          {/* Sub-baris Plan */}
                          <tr className="group border-b border-line-subtle bg-surface transition-colors hover:bg-surface-hover">
                            <td
                              rowSpan={2}
                              className="border-b border-line border-r border-line-subtle px-2 py-2 text-center align-middle text-xs text-ink-secondary tabular-nums"
                            >
                              {row.rowNumber}
                            </td>
                            <td
                              rowSpan={2}
                              className="border-b border-line border-r border-line-subtle px-3 py-2 align-middle"
                            >
                              <div className="font-medium leading-snug text-ink-primary">
                                {row.workItemName}
                              </div>
                              <div className="mt-0.5 text-[11px] text-ink-muted">
                                {row.workItemType === "Material" ? "Material" : "Pekerjaan fisik"}
                              </div>
                            </td>
                            <td
                              rowSpan={2}
                              className="border-b border-line border-r border-line-subtle px-2 py-2 text-center align-middle font-mono text-xs text-ink-primary tabular-nums whitespace-nowrap"
                            >
                              {row.uo || "-"}
                            </td>
                            <td
                              rowSpan={2}
                              className="border-b border-line border-r border-line-subtle px-2 py-2 text-center align-middle text-xs text-ink-primary whitespace-nowrap"
                            >
                              {row.uom || "-"}
                            </td>
                            <td
                              rowSpan={2}
                              className="border-b border-line border-r border-line-subtle px-2.5 py-2 text-right align-middle font-semibold text-xs text-ink-primary tabular-nums whitespace-nowrap"
                            >
                              {formatQtyOrDash(row.planQty)}
                            </td>

                            <td className="border-r border-line px-2 py-1.5 text-center text-[11px] font-medium text-ink-secondary">
                              Rencana
                            </td>

                            {row.weeks.length > 0 ? (
                              row.weeks.map((cell) => {
                                const isActiveWeek = cell.weekOrder === report.activeWeekOrder;
                                return (
                                  <td
                                    key={`plan-${row.workItemId}-${cell.weekOrder}`}
                                    className={cn(
                                      "border-r border-line-subtle px-2 py-1.5 text-right text-xs text-ink-secondary tabular-nums whitespace-nowrap",
                                      isActiveWeek && "bg-brand-subtle/40"
                                    )}
                                  >
                                    {formatQtyOrDash(cell.plan)}
                                  </td>
                                );
                              })
                            ) : (
                              <td className="border-r border-line-subtle px-2 py-1.5 text-right text-xs text-ink-muted tabular-nums">
                                -
                              </td>
                            )}

                            <td className="border-r border-line-subtle px-2.5 py-1.5 text-right text-xs font-medium text-ink-secondary tabular-nums whitespace-nowrap">
                              {formatQtyOrDash(row.monthPlan)}
                            </td>
                            <td className="border-r border-line px-2.5 py-1.5 text-right text-xs font-medium text-ink-secondary tabular-nums whitespace-nowrap">
                              {formatQtyOrDash(row.toDatePlan)}
                            </td>

                            <td
                              rowSpan={2}
                              className="border-b border-line border-r border-line-subtle px-2 py-2 text-right align-middle text-xs font-medium text-ink-primary tabular-nums whitespace-nowrap"
                            >
                              {formatAchievementCell(row.achievMi)}
                            </td>
                            <td
                              rowSpan={2}
                              className="border-b border-line border-r border-line-subtle px-2 py-2 text-right align-middle text-xs font-medium text-ink-primary tabular-nums whitespace-nowrap"
                            >
                              {formatAchievementCell(row.achievSdMi)}
                            </td>
                            <td
                              rowSpan={2}
                              className="border-b border-line border-r border-line px-2 py-2 text-right align-middle text-xs font-semibold text-ink-primary tabular-nums whitespace-nowrap"
                            >
                              {formatAchievementCell(row.achievYtd)}
                            </td>
                            <td
                              rowSpan={2}
                              className="border-b border-line border-r border-line-subtle px-2.5 py-2 text-center align-middle whitespace-nowrap"
                            >
                              <StatusPill
                                tone={MATRIX_STATUS_TONE[row.status]}
                                label={formatWeeklyMatrixStatusLabel(row.status)}
                                size="sm"
                              />
                            </td>
                            <td
                              rowSpan={2}
                              className="border-b border-line border-r border-line-subtle px-2 py-2 text-center align-middle font-mono text-xs text-ink-primary tabular-nums whitespace-nowrap"
                            >
                              {row.targetEndDateLabel || "-"}
                            </td>
                            <td
                              rowSpan={2}
                              className="border-b border-line border-r border-line-subtle px-3 py-2 align-middle text-xs leading-relaxed text-ink-secondary"
                            >
                              {row.remarks ? (
                                <span>{row.remarks}</span>
                              ) : (
                                <span className="text-ink-muted">-</span>
                              )}
                            </td>
                            {canEdit && (
                              <td
                                rowSpan={2}
                                className="border-b border-line px-2 py-1.5 text-center align-middle print:hidden"
                              >
                                {rowEditable ? (
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon-sm"
                                    onClick={() => onEditRow(row)}
                                    aria-label={`Ubah matriks ${row.workItemName}`}
                                    title={`Ubah matriks ${row.workItemName}`}
                                    className="min-h-11 min-w-11 focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] sm:min-h-0 sm:min-w-0 sm:h-7 sm:w-7"
                                  >
                                    <Pencil
                                      className="h-3.5 w-3.5"
                                      strokeWidth={1.75}
                                      aria-hidden="true"
                                    />
                                  </Button>
                                ) : (
                                  <span
                                    className="text-[11px] text-ink-muted"
                                    title="Hanya PIC pemilik proyek atau Admin yang dapat mengubah baris ini."
                                  >
                                    -
                                  </span>
                                )}
                              </td>
                            )}
                          </tr>

                          {/* Sub-baris Real */}
                          <tr className="border-b border-line bg-sidebar/30 transition-colors hover:bg-surface-hover">
                            <td className="border-r border-line px-2 py-1.5 text-center text-[11px] font-semibold text-ink-primary">
                              Realisasi
                            </td>

                            {row.weeks.length > 0 ? (
                              row.weeks.map((cell) => {
                                const isActiveWeek = cell.weekOrder === report.activeWeekOrder;
                                const displayValue = formatQtyOrDash(
                                  cell.real,
                                  cell.hasManualReal
                                );
                                return (
                                  <td
                                    key={`real-${row.workItemId}-${cell.weekOrder}`}
                                    title={
                                      cell.hasManualReal
                                        ? `Realisasi manual (Real otomatis: ${formatMatrixNumber(cell.autoReal)})`
                                        : cell.autoReal > 0
                                        ? "Realisasi otomatis dari progres lapangan atau penerimaan barang"
                                        : undefined
                                    }
                                    className={cn(
                                      "border-r border-line-subtle px-2 py-1.5 text-right text-xs text-ink-primary tabular-nums whitespace-nowrap",
                                      cell.hasManualReal ? "font-semibold" : "font-medium",
                                      isActiveWeek && "bg-brand-subtle/40"
                                    )}
                                  >
                                    {displayValue}
                                  </td>
                                );
                              })
                            ) : (
                              <td className="border-r border-line-subtle px-2 py-1.5 text-right text-xs text-ink-muted tabular-nums">
                                -
                              </td>
                            )}

                            <td className="border-r border-line-subtle px-2.5 py-1.5 text-right text-xs font-semibold text-ink-primary tabular-nums whitespace-nowrap">
                              {formatQtyOrDash(row.monthReal, hasAnyManualRealInMonth)}
                            </td>
                            <td className="border-r border-line px-2.5 py-1.5 text-right text-xs font-semibold text-ink-primary tabular-nums whitespace-nowrap">
                              {formatQtyOrDash(row.toDateReal, hasAnyManualRealInMonth)}
                            </td>
                          </tr>
                        </React.Fragment>
                      );
                    })}
                </React.Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
});
