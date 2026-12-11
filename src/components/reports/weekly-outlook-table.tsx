"use client";

import React from "react";
import Link from "next/link";
import { AlertTriangle, Check, CheckCircle2, Pencil, RotateCcw, Target } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
import { StatusPill } from "@/components/shared/status-pill";
import { cn, type StatusTone } from "@/lib/utils";
import {
  formatProgressPercent,
  formatWorkVolumeNumber,
  type WeeklyDocFlag,
  type WeeklyExecutionStatus,
  type WeeklyOutlookReport,
  type WeeklyOutlookRow,
} from "@/lib/report-weekly-outlook-utils";
import type { WeeklyOutlookStatus } from "@/types";

interface WeeklyOutlookTableProps {
  report: WeeklyOutlookReport;
  outlookFilter: WeeklyOutlookStatus | "all";
  onResetOutlookFilter: () => void;
  canEdit: boolean;
  canEditRow?: (row: WeeklyOutlookRow) => boolean;
  onEditRow: (row: WeeklyOutlookRow) => void;
}

const EXEC_STATUS_TONE: Record<WeeklyExecutionStatus, StatusTone> = {
  Done: "success",
  WIP: "warning",
  "Not Yet": "neutral",
  Hold: "danger",
};

const OUTLOOK_TONE: Record<WeeklyOutlookStatus, StatusTone> = {
  Selesai: "success",
  "On Target": "warning",
  "Potensi Carry Forward": "danger",
};

function DocFlagCell({ flag, label }: { flag: WeeklyDocFlag; label: string }) {
  if (flag === "done") {
    return (
      <span className="relative inline-flex items-center justify-center text-status-success-text" title={`${label}: selesai atau rilis`}>
        <Check className="h-3.5 w-3.5" strokeWidth={2.25} aria-hidden="true" />
        <span className="sr-only">Selesai</span>
      </span>
    );
  }
  if (flag === "wip") {
    return (
      <span
        className="inline-flex items-center rounded-xs border border-status-warning-border bg-status-warning-bg px-1.5 py-0.5 text-[10px] font-semibold leading-none text-status-warning-text"
        title={`${label}: sedang diproses (WIP)`}
      >
        WIP
      </span>
    );
  }
  return <span className="text-ink-muted">-</span>;
}

function ProgressBarCell({ value }: { value: number }) {
  const clamped = Math.min(100, Math.max(0, value));
  return (
    <div className="relative flex h-6 w-full min-w-[54px] items-center justify-center overflow-hidden rounded-xs border border-line-subtle bg-sidebar/50 px-1">
      {clamped > 0 && (
        <div
          className="absolute inset-y-0 left-0 border-r border-status-success-border bg-status-success-bg transition-[width] duration-150"
          style={{ width: `${clamped}%` }}
          aria-hidden="true"
        />
      )}
      <span className="relative z-10 font-mono text-[11px] font-semibold text-ink-primary tabular-nums">
        {formatProgressPercent(clamped)}
      </span>
    </div>
  );
}

function OutlookBadge({ outlook }: { outlook: WeeklyOutlookStatus }) {
  const Icon =
    outlook === "Selesai"
      ? CheckCircle2
      : outlook === "On Target"
      ? Target
      : AlertTriangle;

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-xs border px-1.5 py-0.5 text-[11px] font-medium whitespace-nowrap",
        OUTLOOK_TONE[outlook] === "success" &&
          "border-status-success-border bg-status-success-bg text-status-success-text",
        OUTLOOK_TONE[outlook] === "warning" &&
          "border-status-warning-border bg-status-warning-bg text-status-warning-text",
        OUTLOOK_TONE[outlook] === "danger" &&
          "border-status-danger-border bg-status-danger-bg text-status-danger-text"
      )}
    >
      <Icon className="h-3 w-3 shrink-0" strokeWidth={1.75} aria-hidden="true" />
      <span>{outlook}</span>
    </span>
  );
}

export const WeeklyOutlookTable = React.memo(function WeeklyOutlookTable({
  report,
  outlookFilter,
  onResetOutlookFilter,
  canEdit,
  canEditRow,
  onEditRow,
}: WeeklyOutlookTableProps) {
  const yearBadge =
    report.targetYearLabel === "Semua Tahun" ? "" : ` ${report.targetYearLabel}`;
  const displayTitle = report.reportTitle.replace(
    /^Laporan outlook proyek WM\b/i,
    "Laporan mingguan proyek WM"
  );

  return (
    <section
      aria-label="Tabel detail laporan mingguan proyek Water Management"
      className="overflow-hidden rounded-lg border border-line bg-surface print:border-0 print:rounded-none"
    >
      {/* Header Panel */}
      <div className="flex flex-col gap-2 border-b border-line bg-sidebar px-4 py-3 sm:flex-row sm:items-center sm:justify-between print:hidden">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-ink-primary">
            Detail laporan mingguan proyek Water Management{yearBadge}
          </h3>
          <p className="mt-0.5 text-xs text-ink-secondary tabular-nums">
            Menampilkan {report.totalFilteredRows} dari {report.summary.totalProjects} proyek dalam{" "}
            {report.filteredGroups.length} kategori.
          </p>
        </div>

        {outlookFilter !== "all" && (
          <div className="flex items-center gap-2">
            <span className="rounded-xs border border-brand-border bg-brand-subtle px-2 py-1 text-[11px] font-medium text-brand-subtle-text">
              Filter status: {outlookFilter}
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onResetOutlookFilter}
              className="h-8 gap-1.5 text-xs"
            >
              <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>Tampilkan semua</span>
            </Button>
          </div>
        )}
      </div>

      {report.totalFilteredRows === 0 ? (
        <div className="p-4 print:hidden">
          <EmptyState
            title={`Tidak ada proyek berstatus ${outlookFilter}`}
            description="Pilih status lain pada kartu ringkasan atau tampilkan semua proyek."
            icon={<RotateCcw className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />}
            actionLabel="Tampilkan semua proyek"
            onAction={onResetOutlookFilter}
            className="my-0"
          />
        </div>
      ) : (
        <>
          {/* Tabel Desktop & Tablet */}
          <div className="relative hidden overflow-x-auto md:block print:hidden">
            <table className="w-full border-collapse text-left text-xs">
              <caption className="sr-only">
                Detail laporan mingguan proyek Water Management{yearBadge} per {report.lastUpdateLabel}
              </caption>
              <thead>
                <tr className="border-b border-line bg-sidebar text-[11px] font-semibold text-ink-primary">
                  <th scope="col" rowSpan={2} className="w-10 border-r border-line-subtle px-2 py-2 text-center">
                    No
                  </th>
                  <th scope="col" rowSpan={2} className="min-w-[126px] border-r border-line-subtle px-2.5 py-2 text-center">
                    Kategori
                  </th>
                  <th scope="col" rowSpan={2} className="min-w-[110px] border-r border-line-subtle px-2.5 py-2">
                    ID proyek
                  </th>
                  <th scope="col" rowSpan={2} className="min-w-[190px] border-r border-line-subtle px-2.5 py-2">
                    Proyek
                  </th>
                  <th scope="col" rowSpan={2} className="w-16 border-r border-line-subtle px-2 py-2 text-center">
                    Satuan
                  </th>
                  <th scope="col" rowSpan={2} className="w-20 border-r border-line-subtle px-2 py-2 text-center">
                    Item kerja
                  </th>
                  <th scope="col" rowSpan={2} className="w-16 border-r border-line-subtle px-2 py-2 text-center">
                    Rilis AR
                  </th>
                  <th scope="col" rowSpan={2} className="w-14 border-r border-line-subtle px-2 py-2 text-center">
                    PO
                  </th>
                  <th scope="col" rowSpan={2} className="w-14 border-r border-line-subtle px-2 py-2 text-center">
                    SPK
                  </th>
                  <th scope="col" rowSpan={2} className="w-24 border-r border-line-subtle px-2 py-2 text-center">
                    Target selesai
                  </th>
                  <th scope="col" rowSpan={2} className="w-20 border-r border-line-subtle px-2 py-2 text-center">
                    Status
                  </th>
                  <th scope="colgroup" colSpan={2} className="border-b border-r border-line-subtle px-2 py-1 text-center">
                    Progres (%)
                  </th>
                  <th scope="col" rowSpan={2} className="min-w-[120px] border-r border-line-subtle px-2.5 py-2 text-center">
                    Outlook{yearBadge}
                  </th>
                  <th scope="col" rowSpan={2} className="min-w-[220px] border-r border-line-subtle px-3 py-2">
                    Keterangan singkat
                  </th>
                  {canEdit && (
                    <th scope="col" rowSpan={2} className="w-14 px-2 py-2 text-center">
                      Aksi
                    </th>
                  )}
                </tr>
                <tr className="border-b border-line bg-sidebar text-[11px] font-semibold text-ink-secondary">
                  <th scope="col" className="w-20 border-r border-line-subtle px-2 py-1.5 text-center">
                    Minggu lalu
                  </th>
                  <th scope="col" className="w-20 border-r border-line-subtle px-2 py-1.5 text-center">
                    Minggu ini
                  </th>
                </tr>
              </thead>

              <tbody>
                {report.filteredGroups.map((group) =>
                  group.rows.map((row, idx) => {
                    const editable = canEdit && (!canEditRow || canEditRow(row));
                    return (
                      <tr
                        key={row.projectId}
                        className="min-h-[38px] border-b border-line-subtle transition-colors hover:bg-surface-hover"
                      >
                        <td className="border-r border-line-subtle px-2 py-2 text-center text-xs text-ink-secondary tabular-nums">
                          {row.rowNumber}
                        </td>

                        {idx === 0 && (
                          <td
                            rowSpan={group.rows.length}
                            className="border-r border-line bg-sidebar/60 px-2.5 py-2 text-center align-middle"
                          >
                            <div className="text-[11px] font-bold uppercase tracking-wide text-ink-primary">
                              {group.categoryName}
                            </div>
                            <div className="mt-0.5 text-[11px] font-medium text-ink-secondary tabular-nums">
                              ({group.projectCount} proyek)
                            </div>
                          </td>
                        )}

                        <td className="border-r border-line-subtle px-2.5 py-2 font-mono text-[11px] font-medium text-ink-primary tabular-nums whitespace-nowrap">
                          <Link
                            href={`/workspace/${row.projectId}`}
                            className="rounded-xs hover:text-brand hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                          >
                            {row.projectCode}
                          </Link>
                        </td>

                        <td className="border-r border-line-subtle px-2.5 py-2">
                          <Link
                            href={`/workspace/${row.projectId}`}
                            className="font-medium text-ink-primary hover:text-brand hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] rounded-xs"
                          >
                            {row.projectName}
                          </Link>
                          <div className="mt-0.5 text-[11px] text-ink-muted truncate">
                            {row.companyName} - {row.locationName}
                          </div>
                        </td>

                        <td className="border-r border-line-subtle px-2 py-2 text-center text-xs text-ink-primary">
                          {row.uom}
                        </td>

                        <td className="border-r border-line-subtle px-2 py-2 text-center font-mono text-xs font-medium text-ink-primary tabular-nums">
                          {formatWorkVolumeNumber(row.workVolume)}
                        </td>

                        <td className="border-r border-line-subtle px-2 py-2 text-center">
                          <DocFlagCell flag={row.arStatus} label="Rilis AR" />
                        </td>

                        <td className="border-r border-line-subtle px-2 py-2 text-center">
                          <DocFlagCell flag={row.poStatus} label="PO" />
                        </td>

                        <td className="border-r border-line-subtle px-2 py-2 text-center">
                          <DocFlagCell flag={row.spkStatus} label="SPK" />
                        </td>

                        <td className="border-r border-line-subtle px-2 py-2 text-center font-mono text-xs text-ink-primary tabular-nums whitespace-nowrap">
                          {row.targetCompletionLabel}
                        </td>

                        <td className="border-r border-line-subtle px-2 py-2 text-center whitespace-nowrap">
                          <StatusPill
                            tone={EXEC_STATUS_TONE[row.executionStatus]}
                            label={row.executionStatus}
                            size="sm"
                            showDot={false}
                          />
                        </td>

                        <td className="border-r border-line-subtle px-1.5 py-1.5">
                          <ProgressBarCell value={row.lastWeekProgress} />
                        </td>

                        <td className="border-r border-line-subtle px-1.5 py-1.5">
                          <ProgressBarCell value={row.thisWeekProgress} />
                        </td>

                        <td className="border-r border-line-subtle px-2 py-2 text-center whitespace-nowrap">
                          <OutlookBadge outlook={row.outlook} />
                        </td>

                        <td className="border-r border-line-subtle px-3 py-2 text-xs leading-relaxed text-ink-secondary">
                          {row.shortRemarks ? (
                            <span>{row.shortRemarks}</span>
                          ) : (
                            <span className="text-ink-muted">-</span>
                          )}
                        </td>

                        {canEdit && (
                          <td className="px-2 py-1.5 text-center">
                            {editable ? (
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon-sm"
                                onClick={() => onEditRow(row)}
                                aria-label={`Sunting laporan mingguan ${row.projectName}`}
                                title="Sunting satuan, item kerja, status proyeksi, kendala, dan tindakan perbaikan"
                                className="min-h-11 min-w-11 focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] sm:min-h-0 sm:min-w-0 sm:h-7 sm:w-7"
                              >
                                <Pencil className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                              </Button>
                            ) : (
                              <span
                                className="text-[11px] text-ink-muted"
                                title="Hanya PIC pemilik proyek atau Admin yang dapat menyunting baris ini."
                              >
                                -
                              </span>
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Tata Letak Kartu Responsif Mobile */}
          <div className="divide-y divide-line md:hidden print:hidden">
            {report.filteredGroups.map((group) => (
              <div key={`mob-${group.categoryName}`} className="divide-y divide-line-subtle">
                <div className="flex items-center justify-between bg-sidebar px-3.5 py-2">
                  <span className="text-xs font-bold uppercase tracking-wide text-ink-primary">
                    {group.categoryName}
                  </span>
                  <span className="rounded-xs border border-line bg-surface px-1.5 py-0.5 text-[11px] font-medium text-ink-secondary tabular-nums">
                    {group.projectCount} proyek
                  </span>
                </div>

                {group.rows.map((row) => {
                  const editable = canEdit && (!canEditRow || canEditRow(row));
                  return (
                    <div key={`mob-row-${row.projectId}`} className="space-y-2.5 p-3.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 text-[11px] text-ink-muted tabular-nums">
                            <span>#{row.rowNumber}</span>
                            <span className="font-mono font-medium text-ink-secondary">
                              {row.projectCode}
                            </span>
                          </div>
                          <Link
                            href={`/workspace/${row.projectId}`}
                            className="mt-0.5 block rounded-xs text-sm font-semibold text-ink-primary hover:text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                          >
                            {row.projectName}
                          </Link>
                          <p className="text-[11px] text-ink-secondary">
                            {row.companyName} - {row.locationName}
                          </p>
                        </div>
                        <OutlookBadge outlook={row.outlook} />
                      </div>

                      <div className="grid grid-cols-2 gap-2 text-xs">
                        <div className="space-y-1">
                          <span className="block text-[11px] text-ink-muted">Minggu lalu</span>
                          <ProgressBarCell value={row.lastWeekProgress} />
                        </div>
                        <div className="space-y-1">
                          <span className="block text-[11px] text-ink-muted">Minggu ini</span>
                          <ProgressBarCell value={row.thisWeekProgress} />
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11px] text-ink-secondary tabular-nums">
                        <span>
                          Item: <strong className="text-ink-primary">{formatWorkVolumeNumber(row.workVolume)} {row.uom}</strong>
                        </span>
                        <span>
                          Target: <strong className="font-mono text-ink-primary">{row.targetCompletionLabel}</strong>
                        </span>
                        <span className="inline-flex items-center gap-1">
                          AR: <DocFlagCell flag={row.arStatus} label="Rilis AR" />
                        </span>
                        <span className="inline-flex items-center gap-1">
                          PO: <DocFlagCell flag={row.poStatus} label="PO" />
                        </span>
                        <span className="inline-flex items-center gap-1">
                          SPK: <DocFlagCell flag={row.spkStatus} label="SPK" />
                        </span>
                      </div>

                      {row.shortRemarks && (
                        <p className="rounded-md border border-line-subtle bg-sidebar/50 px-2.5 py-1.5 text-xs text-ink-secondary">
                          {row.shortRemarks}
                        </p>
                      )}

                      {editable && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => onEditRow(row)}
                          className="min-h-[44px] w-full gap-1.5 text-xs"
                        >
                          <Pencil className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                          <span>Sunting data laporan mingguan</span>
                        </Button>
                      )}
                    </div>
                  );
                })}
              </div>
            ))}
          </div>

          {/* Blok Khusus Cetak A4 Landscape */}
          <div className="hidden print:block space-y-3">
            <div className="print-weekly-banner flex items-center justify-between px-3 py-2">
              <span className="text-sm font-bold">{displayTitle}</span>
              <span className="text-xs tabular-nums">Pembaruan terakhir: {report.lastUpdateLabel}</span>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center text-xs tabular-nums">
              <div className="border border-line px-2 py-1.5 print-wm-done">
                Selesai: {report.summary.selesaiCount} proyek ({report.summary.selesaiPercent}%)
              </div>
              <div className="border border-line px-2 py-1.5 print-wm-warning">
                On Target: {report.summary.onTargetCount} proyek ({report.summary.onTargetPercent}%)
              </div>
              <div className="border border-line px-2 py-1.5 print-wm-danger">
                Potensi Carry Forward: {report.summary.carryForwardCount} proyek ({report.summary.carryForwardPercent}%)
              </div>
            </div>

            <table className="print-wm-table w-full border-collapse text-left text-[9.5px]">
              <thead>
                <tr className="print-weekly-header">
                  <th rowSpan={2} className="px-1 py-1 text-center">No</th>
                  <th rowSpan={2} className="px-1.5 py-1 text-center">Kategori</th>
                  <th rowSpan={2} className="px-1.5 py-1">ID proyek</th>
                  <th rowSpan={2} className="px-1.5 py-1">Proyek</th>
                  <th rowSpan={2} className="px-1 py-1 text-center">Satuan</th>
                  <th rowSpan={2} className="px-1 py-1 text-center">Item kerja</th>
                  <th rowSpan={2} className="px-1 py-1 text-center">AR</th>
                  <th rowSpan={2} className="px-1 py-1 text-center">PO</th>
                  <th rowSpan={2} className="px-1 py-1 text-center">SPK</th>
                  <th rowSpan={2} className="px-1 py-1 text-center">Target</th>
                  <th rowSpan={2} className="px-1 py-1 text-center">Status</th>
                  <th colSpan={2} className="px-1 py-0.5 text-center">Progres (%)</th>
                  <th rowSpan={2} className="px-1.5 py-1 text-center">Outlook{yearBadge}</th>
                  <th rowSpan={2} className="px-1.5 py-1">Keterangan singkat</th>
                </tr>
                <tr className="print-weekly-header">
                  <th className="px-1 py-0.5 text-center">Minggu lalu</th>
                  <th className="px-1 py-0.5 text-center">Minggu ini</th>
                </tr>
              </thead>
              <tbody>
                {report.filteredGroups.map((group) =>
                  group.rows.map((row, idx) => (
                    <tr key={`print-wk-${row.projectId}`}>
                      <td className="px-1 py-1 text-center tabular-nums">{row.rowNumber}</td>
                      {idx === 0 && (
                        <td
                          rowSpan={group.rows.length}
                          className="print-weekly-cat px-1.5 py-1 text-center align-middle font-bold uppercase"
                        >
                          {group.categoryName} ({group.projectCount})
                        </td>
                      )}
                      <td className="px-1.5 py-1 font-mono tabular-nums whitespace-nowrap">
                        {row.projectCode}
                      </td>
                      <td className="px-1.5 py-1 font-medium">{row.projectName}</td>
                      <td className="px-1 py-1 text-center">{row.uom}</td>
                      <td className="px-1 py-1 text-center tabular-nums">
                        {formatWorkVolumeNumber(row.workVolume)}
                      </td>
                      <td className="px-1 py-1 text-center">
                        {row.arStatus === "done" ? "OK" : row.arStatus === "wip" ? "WIP" : "-"}
                      </td>
                      <td className="px-1 py-1 text-center">
                        {row.poStatus === "done" ? "OK" : row.poStatus === "wip" ? "WIP" : "-"}
                      </td>
                      <td className="px-1 py-1 text-center">
                        {row.spkStatus === "done" ? "OK" : row.spkStatus === "wip" ? "WIP" : "-"}
                      </td>
                      <td className="px-1 py-1 text-center tabular-nums whitespace-nowrap">
                        {row.targetCompletionLabel}
                      </td>
                      <td className="px-1 py-1 text-center whitespace-nowrap">
                        {row.executionStatus}
                      </td>
                      <td className="px-1 py-1 text-center tabular-nums">
                        {formatProgressPercent(row.lastWeekProgress)}
                      </td>
                      <td className="px-1 py-1 text-center tabular-nums">
                        {formatProgressPercent(row.thisWeekProgress)}
                      </td>
                      <td
                        className={cn(
                          "px-1 py-1 text-center whitespace-nowrap",
                          row.outlook === "Selesai"
                            ? "print-wm-done"
                            : row.outlook === "Potensi Carry Forward"
                            ? "print-wm-danger"
                            : "print-wm-warning"
                        )}
                      >
                        {row.outlook}
                      </td>
                      <td className="px-1.5 py-1">{row.shortRemarks || "-"}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
});
