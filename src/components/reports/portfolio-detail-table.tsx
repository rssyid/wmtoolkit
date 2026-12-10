"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { StatusPill } from "@/components/shared/status-pill";
import { CompactTable, type CompactColumn } from "@/components/shared/compact-table";
import { CurrencyText } from "@/components/shared/currency-text";
import { cn, formatIDDate, formatIDR } from "@/lib/utils";
import type {
  PortfolioProjectRow,
  PortfolioSummary,
} from "@/lib/report-portfolio-utils";

type SortKey =
  | "code"
  | "locationName"
  | "progress"
  | "afceValue"
  | "totalCommittedValue"
  | "budgetAbsorptionPercent"
  | "scheduleVarianceDays";

interface PortfolioDetailTableProps {
  rows: PortfolioProjectRow[];
  summary: PortfolioSummary;
}

export const PortfolioDetailTable = React.memo(function PortfolioDetailTable({
  rows,
  summary,
}: PortfolioDetailTableProps) {
  const [sortKey, setSortKey] = useState<SortKey>("afceValue");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir(key === "code" || key === "locationName" ? "asc" : "desc");
    }
    setPage(1);
  };

  const sortedRows = useMemo(() => {
    const copy = [...rows];
    copy.sort((a, b) => {
      const av = a[sortKey];
      const bv = b[sortKey];
      let cmp = 0;
      if (typeof av === "number" && typeof bv === "number") {
        cmp = av - bv;
      } else {
        cmp = String(av).localeCompare(String(bv), "id");
      }
      return sortDir === "asc" ? cmp : -cmp;
    });
    return copy;
  }, [rows, sortKey, sortDir]);

  const totalPages = Math.max(1, Math.ceil(sortedRows.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * pageSize;
  const paginatedRows = sortedRows.slice(startIdx, startIdx + pageSize);

  const columns: CompactColumn<PortfolioProjectRow>[] = [
    {
      key: "code",
      header: "Proyek dan AFCE",
      sortable: true,
      onSort: () => handleSort("code"),
      sortActive: sortKey === "code",
      sortDirection: sortDir,
      accessor: (row) => (
        <div className="min-w-[210px] py-1">
          <Link
            href={`/workspace/${row.id}`}
            className="group inline-flex items-start gap-1 text-xs font-semibold text-ink-primary transition-colors hover:text-brand"
          >
            <span className="leading-snug">{row.name}</span>
            <ExternalLink
              className="mt-0.5 h-3 w-3 shrink-0 opacity-0 transition-opacity group-hover:opacity-100 print:hidden"
              strokeWidth={1.75}
              aria-hidden="true"
            />
          </Link>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-ink-muted">
            <span className="font-mono font-medium tabular-nums">{row.code}</span>
            <span>/</span>
            <span className="font-mono tabular-nums">AFCE: {row.afceNumber}</span>
          </div>
        </div>
      ),
    },
    {
      key: "locationName",
      header: "Kebun dan PIC",
      sortable: true,
      onSort: () => handleSort("locationName"),
      sortActive: sortKey === "locationName",
      sortDirection: sortDir,
      accessor: (row) => (
        <div className="min-w-[140px] py-1 text-xs">
          <div className="font-medium text-ink-primary">{row.locationName}</div>
          <div className="text-[11px] text-ink-secondary">PIC: {row.picName}</div>
        </div>
      ),
    },
    {
      key: "status",
      header: "Status dan EWS",
      accessor: (row) => (
        <div className="flex flex-col items-start gap-1 whitespace-nowrap py-1">
          <StatusPill status={row.status} size="sm" />
          {row.isDelayed && (
            <StatusPill
              tone="danger"
              label={`EWS: ${row.ewsStatus}`}
              size="sm"
              showDot={false}
            />
          )}
        </div>
      ),
    },
    {
      key: "progress",
      header: "Progres",
      sortable: true,
      numeric: true,
      onSort: () => handleSort("progress"),
      sortActive: sortKey === "progress",
      sortDirection: sortDir,
      accessor: (row) => (
        <div className="min-w-[96px] py-1 text-xs tabular-nums">
          <div className="mb-1 flex items-center justify-between gap-2">
            <span className="font-semibold text-ink-primary">{row.progress}%</span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-active">
            <div
              className="h-full bg-brand"
              style={{ width: `${Math.min(100, Math.max(0, row.progress))}%` }}
            />
          </div>
        </div>
      ),
    },
    {
      key: "afceValue",
      header: "Nilai AFCE",
      align: "right",
      numeric: true,
      sortable: true,
      onSort: () => handleSort("afceValue"),
      sortActive: sortKey === "afceValue",
      sortDirection: sortDir,
      accessor: (row) => (
        <CurrencyText
          value={row.afceValue}
          className="whitespace-nowrap text-xs font-medium text-ink-primary"
        />
      ),
    },
    {
      key: "poCommittedValue",
      header: "Komitmen PO",
      align: "right",
      numeric: true,
      accessor: (row) => (
        <div className="whitespace-nowrap py-1 text-xs tabular-nums">
          <div className="font-medium text-ink-primary">
            <CurrencyText value={row.poCommittedValue} />
          </div>
          <div className="text-[11px] text-ink-muted">{row.poCount} PO</div>
        </div>
      ),
    },
    {
      key: "spkCommittedValue",
      header: "Komitmen SPK",
      align: "right",
      numeric: true,
      accessor: (row) => (
        <div className="whitespace-nowrap py-1 text-xs tabular-nums">
          <div className="font-medium text-ink-primary">
            <CurrencyText value={row.spkCommittedValue} />
          </div>
          <div className="text-[11px] text-ink-muted">{row.spkCount} SPK</div>
        </div>
      ),
    },
    {
      key: "budgetAbsorptionPercent",
      header: "Serapan",
      align: "right",
      numeric: true,
      sortable: true,
      onSort: () => handleSort("budgetAbsorptionPercent"),
      sortActive: sortKey === "budgetAbsorptionPercent",
      sortDirection: sortDir,
      accessor: (row) => (
        <StatusPill
          tone={
            row.budgetAbsorptionPercent > 100
              ? "danger"
              : row.budgetAbsorptionPercent >= 75
              ? "success"
              : "neutral"
          }
          label={`${row.budgetAbsorptionPercent}%`}
          size="sm"
          showDot={false}
          className="tabular-nums"
        />
      ),
    },
    {
      key: "scheduleVarianceDays",
      header: "Target dan deviasi",
      sortable: true,
      numeric: true,
      onSort: () => handleSort("scheduleVarianceDays"),
      sortActive: sortKey === "scheduleVarianceDays",
      sortDirection: sortDir,
      accessor: (row) => (
        <div className="whitespace-nowrap py-1 text-xs tabular-nums">
          <div className="font-medium text-ink-primary">
            {formatIDDate(row.targetEndDate)}
          </div>
          <div
            className={cn(
              "text-[11px]",
              row.scheduleVarianceDays > 7
                ? "font-semibold text-status-danger-text"
                : row.scheduleVarianceDays > 0
                ? "text-status-warning-text"
                : "text-ink-muted"
            )}
          >
            {row.scheduleVarianceDays > 0
              ? `+${row.scheduleVarianceDays} hari terlambat`
              : "Sesuai jadwal"}
          </div>
        </div>
      ),
    },
    {
      key: "revisionCount",
      header: "Revisi",
      align: "center",
      numeric: true,
      accessor: (row) => (
        <span className="text-xs text-ink-secondary tabular-nums">
          {row.revisionCount}x
        </span>
      ),
    },
  ];

  const renderPrintRowCells = (row: PortfolioProjectRow, indexNumber: number) => (
    <tr
      key={row.id}
      className="border-b border-line-subtle last:border-b-0"
    >
      <td className="px-2 py-1.5 text-center text-[10px] text-ink-secondary tabular-nums">
        {indexNumber}
      </td>
      <td className="px-2 py-1.5">
        <div className="font-semibold text-ink-primary">{row.name}</div>
        <div className="font-mono text-[10px] text-ink-muted tabular-nums">
          {row.code} / AFCE: {row.afceNumber}
        </div>
      </td>
      <td className="px-2 py-1.5">
        <div className="font-medium text-ink-primary">{row.locationName}</div>
        <div className="text-[10px] text-ink-secondary">PIC: {row.picName}</div>
      </td>
      <td className="px-2 py-1.5 whitespace-nowrap">
        <StatusPill status={row.status} size="sm" />
        {row.isDelayed && (
          <div className="mt-1 inline-flex items-center gap-1 text-[10px] font-semibold text-status-danger-text">
            <AlertTriangle className="h-2.5 w-2.5" strokeWidth={1.75} aria-hidden="true" />
            <span>EWS: {row.ewsStatus}</span>
          </div>
        )}
      </td>
      <td className="px-2 py-1.5 tabular-nums">{row.progress}%</td>
      <td className="px-2 py-1.5 text-right tabular-nums whitespace-nowrap">
        {formatIDR(row.afceValue)}
      </td>
      <td className="px-2 py-1.5 text-right tabular-nums whitespace-nowrap">
        {formatIDR(row.poCommittedValue)} ({row.poCount})
      </td>
      <td className="px-2 py-1.5 text-right tabular-nums whitespace-nowrap">
        {formatIDR(row.spkCommittedValue)} ({row.spkCount})
      </td>
      <td className="px-2 py-1.5 text-right tabular-nums">
        {row.budgetAbsorptionPercent}%
      </td>
      <td className="px-2 py-1.5 whitespace-nowrap tabular-nums">
        <div>{formatIDDate(row.targetEndDate)}</div>
        <div className="text-[10px] text-ink-secondary">
          {row.scheduleVarianceDays > 0
            ? `+${row.scheduleVarianceDays} hari`
            : "Sesuai jadwal"}
        </div>
      </td>
      <td className="px-2 py-1.5 text-center tabular-nums">
        {row.revisionCount}x
      </td>
    </tr>
  );

  return (
    <section
      aria-label="Tabel detail portofolio proyek"
      className="overflow-hidden rounded-lg border border-line bg-surface"
    >
      <div className="flex flex-col gap-2 border-b border-line bg-sidebar px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-sm font-semibold text-ink-primary">
            Detail rekap portofolio proyek
          </h2>
          <p className="text-xs text-ink-secondary">
            Klik judul kolom untuk mengurutkan data. Klik nama proyek untuk membuka rinciannya.
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs text-ink-secondary print:hidden">
          <label htmlFor="report-page-size" className="whitespace-nowrap">
            Baris per halaman:
          </label>
          <Select
            value={String(pageSize)}
            onValueChange={(val) => {
              setPageSize(Number(val));
              setPage(1);
            }}
          >
            <SelectTrigger id="report-page-size" className="h-8 w-20 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="10">10</SelectItem>
              <SelectItem value="15">15</SelectItem>
              <SelectItem value="25">25</SelectItem>
              <SelectItem value="50">50</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Tabel Layar Menggunakan CompactTable */}
      <div className="print:hidden">
        <CompactTable
          columns={columns}
          data={paginatedRows}
          keyExtractor={(row) => row.id}
          density="comfortable"
          className="rounded-none border-0"
          caption="Detail rekap portofolio proyek"
        />

        {/* Bar Ringkasan Total / Rata-rata */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-sidebar px-4 py-2.5 text-xs">
          <span className="font-semibold text-ink-primary tabular-nums">
            Total / Rata-rata ({summary.totalProjects} proyek terfilter)
          </span>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs tabular-nums">
            <span className="text-ink-secondary">
              Progres: <strong className="text-ink-primary">{summary.avgProgress}%</strong>
            </span>
            <span className="text-ink-secondary">
              AFCE:{" "}
              <strong className="text-ink-primary">
                <CurrencyText value={summary.totalAfceValue} />
              </strong>
            </span>
            <span className="text-ink-secondary">
              PO:{" "}
              <strong className="text-ink-primary">
                <CurrencyText value={summary.totalPoValue} />
              </strong>
            </span>
            <span className="text-ink-secondary">
              SPK:{" "}
              <strong className="text-ink-primary">
                <CurrencyText value={summary.totalSpkValue} />
              </strong>
            </span>
            <span className="text-ink-secondary">
              Serapan:{" "}
              <strong className="text-ink-primary">
                {summary.overallAbsorptionPercent}%
              </strong>
            </span>
            <span className="font-semibold text-status-danger-text">
              {summary.delayedCount} EWS
            </span>
            <span className="text-ink-secondary">
              Revisi: <strong className="text-ink-primary">{summary.totalRevisions}x</strong>
            </span>
          </div>
        </div>
      </div>

      {/* Tabel Khusus Cetak PDF (Menampilkan Seluruh Baris Terfilter Tanpa Pagination) */}
      <div className="hidden print:block">
        <table className="w-full border-collapse text-left text-[10px]">
          <thead>
            <tr className="border-b border-line bg-sidebar font-semibold text-ink-primary">
              <th className="px-2 py-1.5 text-center">No</th>
              <th className="px-2 py-1.5">Proyek dan AFCE</th>
              <th className="px-2 py-1.5">Kebun dan PIC</th>
              <th className="px-2 py-1.5">Status</th>
              <th className="px-2 py-1.5">Progres</th>
              <th className="px-2 py-1.5 text-right">Nilai AFCE</th>
              <th className="px-2 py-1.5 text-right">PO barang</th>
              <th className="px-2 py-1.5 text-right">SPK jasa</th>
              <th className="px-2 py-1.5 text-right">Serapan</th>
              <th className="px-2 py-1.5">Target dan deviasi</th>
              <th className="px-2 py-1.5 text-center">Revisi</th>
            </tr>
          </thead>
          <tbody>
            {sortedRows.map((row, idx) => renderPrintRowCells(row, idx + 1))}
          </tbody>
          <tfoot>
            <tr className="border-t-2 border-line bg-sidebar font-bold text-ink-primary">
              <td colSpan={4} className="px-2 py-2">
                Total / Rata-rata ({summary.totalProjects} proyek)
              </td>
              <td className="px-2 py-2 tabular-nums">{summary.avgProgress}%</td>
              <td className="px-2 py-2 text-right tabular-nums">
                {formatIDR(summary.totalAfceValue)}
              </td>
              <td className="px-2 py-2 text-right tabular-nums">
                {formatIDR(summary.totalPoValue)}
              </td>
              <td className="px-2 py-2 text-right tabular-nums">
                {formatIDR(summary.totalSpkValue)}
              </td>
              <td className="px-2 py-2 text-right tabular-nums">
                {summary.overallAbsorptionPercent}%
              </td>
              <td className="px-2 py-2 tabular-nums">{summary.delayedCount} EWS</td>
              <td className="px-2 py-2 text-center tabular-nums">
                {summary.totalRevisions}x
              </td>
            </tr>
          </tfoot>
        </table>
      </div>

      {/* Kontrol Pagination Layar */}
      {totalPages > 1 && (
        <div className="flex flex-col gap-2 border-t border-line bg-surface px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between print:hidden">
          <p className="text-xs text-ink-secondary tabular-nums">
            Menampilkan baris {startIdx + 1} sampai{" "}
            {Math.min(startIdx + pageSize, sortedRows.length)} dari {sortedRows.length} proyek
          </p>
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={safePage <= 1}
              className="h-9 gap-1 px-2.5 text-xs sm:h-8"
            >
              <ChevronLeft className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>Sebelumnya</span>
            </Button>
            <span className="px-2 font-mono text-xs font-medium text-ink-primary tabular-nums">
              Halaman {safePage} / {totalPages}
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={safePage >= totalPages}
              className="h-9 gap-1 px-2.5 text-xs sm:h-8"
            >
              <span>Berikutnya</span>
              <ChevronRight className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            </Button>
          </div>
        </div>
      )}
    </section>
  );
});
