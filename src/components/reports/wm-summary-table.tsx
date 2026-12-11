"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { ChevronDown, ChevronsDownUp, ChevronsUpDown, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StatusPill } from "@/components/shared/status-pill";
import { cn, type StatusTone } from "@/lib/utils";
import {
  formatQuantityNumber,
  formatShortDayMonth,
  type WmSummaryReport,
  type WmSummaryRow,
} from "@/lib/report-wm-summary-utils";
import type { MonthlyRiskStatus } from "@/types";

interface WmSummaryTableProps {
  report: WmSummaryReport;
  canEdit: boolean;
  canEditRow?: (row: WmSummaryRow) => boolean;
  onEditRow: (row: WmSummaryRow) => void;
}

const RISK_TONE_MAP: Record<MonthlyRiskStatus, StatusTone> = {
  Done: "success",
  "On Track": "info",
  WIP: "warning",
  Delay: "danger",
  Postpone: "neutral",
};

const RISK_PRINT_CLASS_MAP: Record<MonthlyRiskStatus, string> = {
  Done: "print-wm-done",
  "On Track": "print-wm-info",
  WIP: "print-wm-warning",
  Delay: "print-wm-danger",
  Postpone: "print-wm-postpone",
};

export const WmSummaryTable = React.memo(function WmSummaryTable({
  report,
  canEdit,
  canEditRow,
  onEditRow,
}: WmSummaryTableProps) {
  const [collapsedMap, setCollapsedMap] = useState<Record<string, boolean>>({});

  const allExpanded = useMemo(
    () => report.groups.every((g) => !collapsedMap[g.categoryName]),
    [report.groups, collapsedMap]
  );

  const toggleGroup = (categoryName: string) => {
    setCollapsedMap((prev) => ({
      ...prev,
      [categoryName]: !prev[categoryName],
    }));
  };

  const handleToggleAll = () => {
    if (allExpanded) {
      const next: Record<string, boolean> = {};
      for (const g of report.groups) {
        next[g.categoryName] = true;
      }
      setCollapsedMap(next);
    } else {
      setCollapsedMap({});
    }
  };

  const colSpanAll = canEdit ? 13 : 12;
  const displayTitle = report.reportTitle.replace(
    /^Summary Project WM\b/,
    "Ringkasan proyek WM"
  );

  return (
    <section
      aria-label="Tabel ringkasan proyek WM"
      className="overflow-hidden rounded-lg border border-line bg-surface"
    >
      {/* Header Panel Layar */}
      <div className="flex flex-col gap-2.5 border-b border-line bg-sidebar px-4 py-3 sm:flex-row sm:items-center sm:justify-between print:hidden">
        <div className="min-w-0">
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <h2 className="text-sm font-semibold text-ink-primary">
              {displayTitle}
            </h2>
            <span className="text-xs text-ink-secondary tabular-nums">
              (Pembaruan terakhir {report.lastUpdateLabel})
            </span>
          </div>
          <p className="mt-0.5 text-xs text-ink-secondary tabular-nums">
            {report.totalItems} item pembelian dari {report.totalProjects} proyek dalam{" "}
            {report.groups.length} kategori
            {report.grandTotalUnitsDisplay !== "-" ? (
              <>
                , total{" "}
                <strong className="font-semibold text-ink-primary">
                  {report.grandTotalUnitsDisplay}
                </strong>
              </>
            ) : null}
            . Klik judul kategori untuk melipat atau membuka baris.
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleToggleAll}
            className="h-9 gap-1.5 text-xs sm:h-8"
          >
            {allExpanded ? (
              <>
                <ChevronsDownUp className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                <span>Lipat semua</span>
              </>
            ) : (
              <>
                <ChevronsUpDown className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                <span>Buka semua</span>
              </>
            )}
          </Button>
        </div>
      </div>

      {/* Tabel Interaktif Layar (100% Semantic Tokens) */}
      <div className="relative overflow-x-auto print:hidden">
        <table className="w-full border-collapse text-left text-xs">
          <caption className="sr-only">
            {displayTitle} (Pembaruan terakhir {report.lastUpdateLabel})
          </caption>
          <thead>
            <tr className="border-b border-line bg-sidebar text-[11px] font-semibold text-ink-primary">
              <th scope="col" className="w-10 px-2.5 py-2.5 text-center">
                No
              </th>
              <th scope="col" className="min-w-[240px] px-3 py-2.5">
                Item pembelian / No. PO
              </th>
              <th scope="col" className="min-w-[116px] px-2.5 py-2.5 text-center">
                Jumlah / Satuan
              </th>
              <th scope="col" className="w-24 px-2 py-2.5 text-center leading-tight">
                AFCE/AR
                <span className="block text-[10px] font-normal text-ink-secondary">
                  (Tgl rilis penuh)
                </span>
              </th>
              <th scope="col" className="w-24 px-2 py-2.5 text-center leading-tight">
                PR
                <span className="block text-[10px] font-normal text-ink-secondary">
                  (Tgl buat)
                </span>
              </th>
              <th scope="col" className="w-24 px-2 py-2.5 text-center leading-tight">
                PO/SPK
                <span className="block text-[10px] font-normal text-ink-secondary">
                  (Tgl)
                </span>
              </th>
              <th scope="col" className="w-24 px-2 py-2.5 text-center leading-tight">
                Material di lokasi (%)
              </th>
              <th scope="col" className="w-20 px-2 py-2.5 text-center leading-tight">
                Tenggat PO
              </th>
              <th scope="col" className="w-24 px-2 py-2.5 text-center leading-tight">
                Tenggat material
              </th>
              <th scope="col" className="w-20 px-2 py-2.5 text-center leading-tight">
                Target selesai
              </th>
              <th scope="col" className="w-28 px-2.5 py-2.5 text-center leading-tight">
                Status risiko
                <span className="block text-[10px] font-normal text-ink-secondary">
                  (Bulan ini)
                </span>
              </th>
              <th scope="col" className="min-w-[240px] px-3 py-2.5">
                Keterangan
              </th>
              {canEdit && (
                <th scope="col" className="w-16 px-2.5 py-2.5 text-center">
                  Aksi
                </th>
              )}
            </tr>
          </thead>

          <tbody>
            {report.groups.map((group) => {
              const isCollapsed = Boolean(collapsedMap[group.categoryName]);
              return (
                <React.Fragment key={group.categoryName}>
                  <tr className="border-b border-line bg-brand-subtle/60">
                    <td colSpan={colSpanAll} className="px-3 py-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => toggleGroup(group.categoryName)}
                          aria-expanded={!isCollapsed}
                          className="inline-flex items-center gap-2 text-left text-xs font-bold uppercase tracking-wide text-brand-subtle-text hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] rounded-xs"
                        >
                          <ChevronDown
                            className={cn(
                              "h-3.5 w-3.5 shrink-0 transition-transform duration-150",
                              isCollapsed && "-rotate-90"
                            )}
                            strokeWidth={1.75}
                            aria-hidden="true"
                          />
                          <span>{group.categoryName}</span>
                          <span className="rounded-xs border border-line bg-surface px-1.5 py-0.5 text-[10px] font-medium normal-case text-ink-secondary tabular-nums">
                            {group.rows.length} item
                          </span>
                        </button>
                        {isCollapsed && (
                          <span className="text-[11px] text-ink-muted">
                            Klik untuk menampilkan daftar item pembelian
                          </span>
                        )}
                      </div>
                    </td>
                  </tr>

                  {!isCollapsed &&
                    group.rows.map((row) => {
                      const isOnsiteWarning =
                        row.materialOnsitePercent !== null &&
                        row.materialOnsitePercent < 100;

                      return (
                        <tr
                          key={row.rowKey}
                          className="min-h-[38px] border-b border-line-subtle transition-colors hover:bg-surface-hover"
                        >
                          <td className="px-2.5 py-2 text-center text-xs text-ink-secondary tabular-nums">
                            {row.rowNumber}
                          </td>

                          <td className="px-3 py-2 align-middle">
                            <Link
                              href={`/workspace/${row.projectId}/procurement`}
                              className="font-semibold text-ink-primary transition-colors hover:text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] rounded-xs"
                            >
                              {row.itemName}
                            </Link>
                            {row.rowKind === "po" && row.poItemDetails.length > 1 && (
                              <p className="mt-0.5 text-[11px] text-ink-secondary tabular-nums">
                                {row.poItemDetails
                                  .map(
                                    (d) =>
                                      `${d.materialName} (${formatQuantityNumber(d.quantity)} ${d.unit})`
                                  )
                                  .join(", ")}
                              </p>
                            )}
                            <div
                              className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-ink-muted"
                              title={`${row.projectCode} - ${row.projectName}`}
                            >
                              {row.poNumber ? (
                                <span className="rounded-xs border border-line bg-sidebar px-1.5 py-0.5 font-mono text-[10px] font-medium text-ink-primary tabular-nums">
                                  {row.poNumber}
                                </span>
                              ) : row.rowKind === "pr" && row.prNumber ? (
                                <span className="rounded-xs border border-status-warning-border bg-status-warning-bg px-1.5 py-0.5 font-mono text-[10px] font-medium text-status-warning-text tabular-nums">
                                  {row.prNumber} (Pra-PO)
                                </span>
                              ) : null}
                              <span className="font-mono font-medium tabular-nums">
                                {row.projectCode}
                              </span>
                              <span>-</span>
                              <span className="line-clamp-1">
                                {row.workItemName || row.projectName}
                              </span>
                            </div>
                          </td>

                          <td
                            className={cn(
                              "px-2.5 py-2 text-center text-xs tabular-nums",
                              row.unitDisplay !== "-"
                                ? "font-medium text-ink-primary"
                                : "text-ink-muted"
                            )}
                            title={
                              row.unitSource === "manual"
                                ? "Diisi manual pada item pembelian"
                                : row.unitSource === "po"
                                ? "Otomatis dari total volume dan satuan item PO"
                                : row.unitSource === "spk"
                                ? "Otomatis dari volume target SPK"
                                : undefined
                            }
                          >
                            {row.unitDisplay}
                          </td>

                          <td className="px-2 py-2 text-center font-mono text-xs text-ink-primary tabular-nums whitespace-nowrap">
                            {formatShortDayMonth(row.afceReleaseDate)}
                          </td>

                          <td
                            className="px-2 py-2 text-center font-mono text-xs text-ink-primary tabular-nums whitespace-nowrap"
                            title={row.prNumbersSummary || undefined}
                          >
                            <span>{formatShortDayMonth(row.prCreateDate)}</span>
                            {row.prNumber && (
                              <span className="block text-[10px] text-ink-muted">
                                {row.prNumber}
                              </span>
                            )}
                          </td>

                          <td
                            className="px-2 py-2 text-center font-mono text-xs text-ink-primary tabular-nums whitespace-nowrap"
                            title={row.poSpkDocsSummary || undefined}
                          >
                            <span>{formatShortDayMonth(row.poSpkDate)}</span>
                          </td>

                          <td
                            className={cn(
                              "px-2 py-2 text-center text-xs tabular-nums whitespace-nowrap",
                              isOnsiteWarning
                                ? "bg-status-warning-bg font-semibold text-status-warning-text"
                                : row.materialOnsitePercent !== null
                                ? "font-medium text-ink-primary"
                                : "text-ink-muted"
                            )}
                          >
                            {row.materialOnsitePercent !== null
                              ? `${row.materialOnsitePercent}%`
                              : "-"}
                          </td>

                          <td
                            className="px-2 py-2 text-center font-mono text-xs text-ink-primary tabular-nums whitespace-nowrap"
                            title={
                              row.poDeadlineSource === "manual"
                                ? "Diisi manual pada item pembelian"
                                : row.poDeadlineSource === "pr"
                                ? "Otomatis dari tenggat PO pada dokumen PR"
                                : row.poDeadlineSource !== "none"
                                ? "Otomatis dari jadwal proyek / WBS"
                                : undefined
                            }
                          >
                            {formatShortDayMonth(row.poDeadlineDate)}
                          </td>

                          <td
                            className="px-2 py-2 text-center font-mono text-xs text-ink-primary tabular-nums whitespace-nowrap"
                            title={
                              row.materialDeadlineSource === "manual"
                                ? "Diisi manual pada item pembelian"
                                : row.materialDeadlineSource === "po"
                                ? "Otomatis dari tenggat material pada dokumen PO"
                                : row.materialDeadlineSource === "work_item"
                                ? "Otomatis dari tanggal selesai item WBS"
                                : undefined
                            }
                          >
                            {formatShortDayMonth(row.materialDeadlineDate)}
                          </td>

                          <td className="px-2 py-2 text-center font-mono text-xs text-ink-primary tabular-nums whitespace-nowrap">
                            {formatShortDayMonth(row.targetEndDate)}
                          </td>

                          <td className="px-2.5 py-2 text-center whitespace-nowrap">
                            <StatusPill
                              tone={RISK_TONE_MAP[row.riskStatus]}
                              label={row.riskStatus}
                              size="sm"
                            />
                          </td>

                          <td className="px-3 py-2 text-xs leading-relaxed text-ink-secondary">
                            {row.remarks ? (
                              <span>{row.remarks}</span>
                            ) : (
                              <span className="text-ink-muted">-</span>
                            )}
                          </td>

                          {canEdit && (
                            <td className="px-2 py-1.5 text-center">
                              {!canEditRow || canEditRow(row) ? (
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon-sm"
                                  onClick={() => onEditRow(row)}
                                  aria-label={`Sunting ringkasan pembelian ${row.itemName}`}
                                  title="Sunting jumlah, satuan, tenggat, status risiko, dan keterangan"
                                  className="min-h-11 min-w-11 focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] sm:min-h-0 sm:min-w-0 sm:h-7 sm:w-7"
                                >
                                  <Pencil className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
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
                      );
                    })}
                </React.Fragment>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Blok Khusus Cetak / PDF A4 Landscape */}
      <div className="hidden print:block">
        <div className="mb-2 flex items-baseline gap-2">
          <h3 className="text-sm font-bold text-ink-primary">
            {displayTitle}
          </h3>
          <span className="text-xs text-ink-secondary tabular-nums">
            (Pembaruan terakhir {report.lastUpdateLabel})
          </span>
        </div>

        <table className="print-wm-table w-full border-collapse text-left text-[10px]">
          <thead>
            <tr className="print-wm-header">
              <th className="px-1.5 py-1.5 text-center">No</th>
              <th className="px-2 py-1.5">Item pembelian / No. PO</th>
              <th className="px-1.5 py-1.5 text-center">Jumlah / Satuan</th>
              <th className="px-1.5 py-1.5 text-center">
                AFCE/AR (Tgl rilis penuh)
              </th>
              <th className="px-1.5 py-1.5 text-center">PR (Tgl buat)</th>
              <th className="px-1.5 py-1.5 text-center">PO/SPK (Tgl)</th>
              <th className="px-1.5 py-1.5 text-center">Material di lokasi (%)</th>
              <th className="px-1.5 py-1.5 text-center">Tenggat PO</th>
              <th className="px-1.5 py-1.5 text-center">Tenggat material</th>
              <th className="px-1.5 py-1.5 text-center">Target selesai</th>
              <th className="px-1.5 py-1.5 text-center">
                Status risiko (bulan ini)
              </th>
              <th className="px-2 py-1.5">Keterangan</th>
            </tr>
          </thead>

          <tbody>
            {report.groups.map((group) => (
              <React.Fragment key={`print-${group.categoryName}`}>
                <tr className="print-wm-group">
                  <td colSpan={12} className="px-2 py-1 uppercase">
                    {group.categoryName}
                  </td>
                </tr>

                {group.rows.map((row) => {
                  const isOnsiteWarning =
                    row.materialOnsitePercent !== null &&
                    row.materialOnsitePercent < 100;
                  return (
                    <tr key={`print-${row.rowKey}`}>
                      <td className="px-1.5 py-1 text-center tabular-nums">
                        {row.rowNumber}
                      </td>
                      <td className="px-2 py-1">
                        <div className="font-medium">{row.itemName}</div>
                        <div className="text-[9px] text-ink-secondary">
                          {row.poNumber ? (
                            <>
                              <span className="font-mono tabular-nums">{row.poNumber}</span>
                              <span> | </span>
                            </>
                          ) : row.rowKind === "pr" && row.prNumber ? (
                            <>
                              <span className="font-mono tabular-nums">{row.prNumber}</span>
                              <span> (Pra-PO) | </span>
                            </>
                          ) : null}
                          <span className="font-mono tabular-nums">{row.projectCode}</span>
                          <span> - {row.workItemName || row.projectName}</span>
                        </div>
                      </td>
                      <td className="px-1.5 py-1 text-center tabular-nums">
                        {row.unitDisplay}
                      </td>
                      <td className="px-1.5 py-1 text-center font-mono tabular-nums whitespace-nowrap">
                        {formatShortDayMonth(row.afceReleaseDate)}
                      </td>
                      <td className="px-1.5 py-1 text-center font-mono tabular-nums whitespace-nowrap">
                        <span>{formatShortDayMonth(row.prCreateDate)}</span>
                        {row.prNumber && (
                          <span className="block text-[8px] font-mono tabular-nums text-ink-muted">
                            {row.prNumber}
                          </span>
                        )}
                      </td>
                      <td className="px-1.5 py-1 text-center font-mono tabular-nums whitespace-nowrap">
                        {formatShortDayMonth(row.poSpkDate)}
                      </td>
                      <td
                        className={cn(
                          "px-1.5 py-1 text-center tabular-nums whitespace-nowrap",
                          isOnsiteWarning && "print-wm-warning"
                        )}
                      >
                        {row.materialOnsitePercent !== null
                          ? `${row.materialOnsitePercent}%`
                          : "-"}
                      </td>
                      <td className="px-1.5 py-1 text-center font-mono tabular-nums whitespace-nowrap">
                        {formatShortDayMonth(row.poDeadlineDate)}
                      </td>
                      <td className="px-1.5 py-1 text-center font-mono tabular-nums whitespace-nowrap">
                        {formatShortDayMonth(row.materialDeadlineDate)}
                      </td>
                      <td className="px-1.5 py-1 text-center font-mono tabular-nums whitespace-nowrap">
                        {formatShortDayMonth(row.targetEndDate)}
                      </td>
                      <td
                        className={cn(
                          "px-1.5 py-1 text-center whitespace-nowrap",
                          RISK_PRINT_CLASS_MAP[row.riskStatus]
                        )}
                      >
                        {row.riskStatus}
                      </td>
                      <td className="px-2 py-1">{row.remarks || "-"}</td>
                    </tr>
                  );
                })}
              </React.Fragment>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
});
