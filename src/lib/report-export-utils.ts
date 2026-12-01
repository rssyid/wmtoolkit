import {
  formatIDDate,
  formatWibTime,
  getStatusSemanticClass,
} from "@/lib/utils";
import type {
  LocationBreakdownRow,
  PortfolioProjectRow,
  PortfolioSummary,
} from "@/lib/report-portfolio-utils";
import {
  buildXlsxBlob,
  triggerBlobDownload,
  XLSX_STYLES,
  type XlsxCellValue,
  type XlsxMergeRange,
} from "@/lib/xlsx-writer";
import {
  formatShortDayMonth,
  type WmSummaryReport,
} from "@/lib/report-wm-summary-utils";
import type { MonthlyRiskStatus } from "@/types";

export interface ReportExportMeta {
  generatedBy: string;
  generatedRole: string;
  generatedAt: Date;
  filterLabels: string[];
}

function formatDateStamp(date: Date): string {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  return `${yyyy}${mm}${dd}`;
}

export function exportPortfolioToExcel(
  rows: PortfolioProjectRow[],
  summary: PortfolioSummary,
  locationBreakdown: LocationBreakdownRow[],
  meta: ReportExportMeta
): string {
  const printedDate = `${formatIDDate(meta.generatedAt, true)} ${formatWibTime(meta.generatedAt)} WIB`;
  const filterText =
    meta.filterLabels.length > 0 ? meta.filterLabels.join(" | ") : "Semua Data Aktif";

  // Sheet 1: Ringkasan Eksekutif
  const summarySheetRows: Array<Array<string | number>> = [
    ["WM-TOOLKIT - LAPORAN PORTOFOLIO & STATUS PROYEK"],
    ["Dicetak pada", printedDate],
    ["Dicetak oleh", `${meta.generatedBy} (${meta.generatedRole})`],
    ["Filter Aktif", filterText],
    [],
    ["RINGKASAN EKSEKUTIF", "NILAI"],
    ["Total Proyek Terfilter", summary.totalProjects],
    ["Status: Berjalan", summary.inProgressCount],
    ["Status: Selesai", summary.completedCount],
    ["Status: Direncanakan", summary.plannedCount],
    ["Status: Ditunda", summary.onHoldCount],
    ["Status: Dibatalkan", summary.cancelledCount],
    ["Rata-rata Progres Fisik (%)", summary.avgProgress],
    ["Proyek Peringatan EWS / Terlambat", summary.delayedCount],
    ["Total Revisi Jadwal", summary.totalRevisions],
    [],
    ["RINGKASAN KOMITMEN ANGGARAN", "NOMINAL (IDR)"],
    ["Total Nilai AFCE", summary.totalAfceValue],
    ["Total Komitmen PO (Jalur Barang)", summary.totalPoValue],
    ["Total Komitmen SPK (Jalur Jasa)", summary.totalSpkValue],
    ["Total Komitmen (PO + SPK)", summary.totalCommittedValue],
    ["Sisa Plafon AFCE", summary.totalRemainingAfceValue],
    ["Rasio Serapan Anggaran (%)", summary.overallAbsorptionPercent],
  ];

  // Sheet 2: Detail Portofolio Proyek
  const detailHeaders = [
    "No",
    "Kode Proyek",
    "Nama Proyek",
    "Nomor AFCE",
    "Status AFCE",
    "Region",
    "Perusahaan",
    "Kebun / Lokasi",
    "Kategori Proyek",
    "PIC",
    "Status Proyek",
    "Status EWS",
    "Progres Fisik (%)",
    "Nilai AFCE (IDR)",
    "Komitmen PO Barang (IDR)",
    "Jumlah PO",
    "Komitmen SPK Jasa (IDR)",
    "Jumlah SPK",
    "Total Komitmen (IDR)",
    "Sisa AFCE (IDR)",
    "Serapan (%)",
    "Target Selesai",
    "Deviasi Jadwal (Hari)",
    "Jumlah Revisi Jadwal",
  ];

  const detailBody: Array<Array<string | number>> = rows.map((row, idx) => [
    idx + 1,
    row.code,
    row.name,
    row.afceNumber,
    getStatusSemanticClass(row.afceStatus).label,
    row.regionName,
    row.companyName,
    row.locationName,
    row.categoryName,
    row.picName,
    getStatusSemanticClass(row.status).label,
    row.ewsStatus,
    row.progress,
    row.afceValue,
    row.poCommittedValue,
    row.poCount,
    row.spkCommittedValue,
    row.spkCount,
    row.totalCommittedValue,
    row.remainingAfceValue,
    row.budgetAbsorptionPercent,
    formatIDDate(row.targetEndDate),
    row.scheduleVarianceDays,
    row.revisionCount,
  ]);

  const detailTotalRow: Array<string | number> = [
    "",
    "TOTAL / RATA-RATA",
    `${summary.totalProjects} Proyek`,
    "",
    "",
    "",
    "",
    "",
    "",
    "",
    "",
    `${summary.delayedCount} EWS`,
    summary.avgProgress,
    summary.totalAfceValue,
    summary.totalPoValue,
    rows.reduce((sum, r) => sum + r.poCount, 0),
    summary.totalSpkValue,
    rows.reduce((sum, r) => sum + r.spkCount, 0),
    summary.totalCommittedValue,
    summary.totalRemainingAfceValue,
    summary.overallAbsorptionPercent,
    "",
    "",
    summary.totalRevisions,
  ];

  const detailAllRows = [detailHeaders, ...detailBody, detailTotalRow];

  // Sheet 3: Rekap per Kebun
  const locHeaders = [
    "No",
    "Kebun / Lokasi",
    "Jumlah Proyek",
    "Nilai AFCE (IDR)",
    "Komitmen PO (IDR)",
    "Komitmen SPK (IDR)",
    "Total Komitmen (IDR)",
    "Serapan (%)",
    "Rata-rata Progres (%)",
    "Proyek EWS / Terlambat",
  ];
  const locBody: Array<Array<string | number>> = locationBreakdown.map(
    (loc, idx) => [
      idx + 1,
      loc.locationName,
      loc.projectCount,
      loc.afceValue,
      loc.poValue,
      loc.spkValue,
      loc.totalCommittedValue,
      loc.absorptionPercent,
      loc.avgProgress,
      loc.delayedCount,
    ]
  );

  const blob = buildXlsxBlob([
    {
      name: "Ringkasan Eksekutif",
      rows: summarySheetRows,
      colWidths: [36, 44],
      boldRows: [0, 5, 16],
    },
    {
      name: "Detail Portofolio Proyek",
      rows: detailAllRows,
      colWidths: [
        5, 16, 34, 18, 18, 16, 18, 22, 20, 20, 15, 12, 14, 18, 20, 10, 20, 10,
        20, 18, 12, 15, 16, 16,
      ],
      boldRows: [0, detailAllRows.length - 1],
    },
    {
      name: "Rekap per Kebun",
      rows: [locHeaders, ...locBody],
      colWidths: [5, 26, 14, 18, 18, 18, 18, 12, 18, 18],
      boldRows: [0],
    },
  ]);

  const fileName = `Laporan-Portofolio-WM-Toolkit-${formatDateStamp(meta.generatedAt)}.xlsx`;
  triggerBlobDownload(blob, fileName);
  return fileName;
}

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? "");
  if (str.includes(",") || str.includes('"') || str.includes("\n") || str.includes("\r")) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportPortfolioToCsv(
  rows: PortfolioProjectRow[],
  generatedAt: Date
): string {
  const headers = [
    "No",
    "Kode Proyek",
    "Nama Proyek",
    "Nomor AFCE",
    "Status AFCE",
    "Region",
    "Perusahaan",
    "Kebun",
    "Kategori Proyek",
    "PIC",
    "Status Proyek",
    "Status EWS",
    "Progres Fisik (%)",
    "Nilai AFCE (IDR)",
    "Komitmen PO (IDR)",
    "Komitmen SPK (IDR)",
    "Total Komitmen (IDR)",
    "Sisa AFCE (IDR)",
    "Serapan (%)",
    "Target Selesai",
    "Deviasi Jadwal (Hari)",
    "Revisi Jadwal",
  ];

  const lines = [
    headers.map(escapeCsvCell).join(","),
    ...rows.map((row, idx) =>
      [
        idx + 1,
        row.code,
        row.name,
        row.afceNumber,
        getStatusSemanticClass(row.afceStatus).label,
        row.regionName,
        row.companyName,
        row.locationName,
        row.categoryName,
        row.picName,
        getStatusSemanticClass(row.status).label,
        row.ewsStatus,
        row.progress,
        row.afceValue,
        row.poCommittedValue,
        row.spkCommittedValue,
        row.totalCommittedValue,
        row.remainingAfceValue,
        row.budgetAbsorptionPercent,
        formatIDDate(row.targetEndDate),
        row.scheduleVarianceDays,
        row.revisionCount,
      ]
        .map(escapeCsvCell)
        .join(",")
    ),
  ];

  const csvContent = `\uFEFF${lines.join("\r\n")}`;
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const fileName = `Laporan-Portofolio-WM-Toolkit-${formatDateStamp(generatedAt)}.csv`;
  triggerBlobDownload(blob, fileName);
  return fileName;
}

function resolveRiskXlsxStyle(status: MonthlyRiskStatus): number {
  switch (status) {
    case "Done":
      return XLSX_STYLES.STATUS_DONE;
    case "On Track":
      return XLSX_STYLES.STATUS_ON_TRACK;
    case "Delay":
      return XLSX_STYLES.STATUS_DELAY;
    case "Postpone":
      return XLSX_STYLES.STATUS_POSTPONE;
    default:
      return XLSX_STYLES.WARN_YELLOW;
  }
}

export function exportWmSummaryToExcel(
  report: WmSummaryReport,
  meta: ReportExportMeta
): string {
  const printedDate = `${formatIDDate(meta.generatedAt, true)} ${formatWibTime(meta.generatedAt)} WIB`;
  const filterText =
    meta.filterLabels.length > 0 ? meta.filterLabels.join(" | ") : "Semua Data Aktif";

  const rows: XlsxCellValue[][] = [];
  const cellStyles: Record<string, number> = {};
  const merges: XlsxMergeRange[] = [];
  const rowHeights: Record<number, number> = {};

  // Baris 0: Judul Laporan
  rows.push([
    `${report.reportTitle} (Last update ${report.lastUpdateLabel})`,
    "",
    "",
    "",
    "",
    "",
    "",
    "",
    "",
    "",
    "",
    "",
  ]);
  merges.push({ startRow: 0, startCol: 0, endRow: 0, endCol: 11 });
  cellStyles["0:0"] = XLSX_STYLES.TITLE;
  rowHeights[0] = 26;

  // Baris 1: Header 12 Kolom
  const headers = [
    "No",
    "Item Pembelian / No. PO",
    "Qty / Satuan",
    "AFCE/AR (Tgl Full Rilis)",
    "PR (Tgl Create)",
    "PO/SPK (Tgl)",
    "Material Onsite (%)",
    "Deadline PO",
    "Deadline Material",
    "Target Selesai",
    "Status Risiko (Bulan ini)",
    "Keterangan",
  ];
  rows.push(headers);
  for (let c = 0; c < 12; c++) {
    cellStyles[`1:${c}`] = XLSX_STYLES.CORP_HEADER;
  }
  rowHeights[1] = 32;

  // Baris Grup & Data Proyek
  for (const group of report.groups) {
    const groupRowIdx = rows.length;
    rows.push([
      group.categoryName.toUpperCase(),
      "",
      group.subtotalUnitsDisplay !== "-" ? group.subtotalUnitsDisplay : "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
    ]);
    merges.push({ startRow: groupRowIdx, startCol: 0, endRow: groupRowIdx, endCol: 1 });
    merges.push({ startRow: groupRowIdx, startCol: 3, endRow: groupRowIdx, endCol: 11 });
    for (let c = 0; c < 12; c++) {
      cellStyles[`${groupRowIdx}:${c}`] = XLSX_STYLES.GROUP_ROW;
    }
    const groupUnitLines = Math.max(1, Math.ceil(group.subtotalUnitsDisplay.length / 16));
    rowHeights[groupRowIdx] = Math.max(22, groupUnitLines * 15 + 6);

    for (const row of group.rows) {
      const rIdx = rows.length;
      const onsiteDisplay =
        row.materialOnsitePercent !== null ? `${row.materialOnsitePercent}%` : "-";
      const remarksDisplay = row.remarks || "-";
      const docMetaPrefix = row.poNumber
        ? `${row.poNumber} | `
        : row.rowKind === "pr" && row.prNumber
        ? `${row.prNumber} (Pra-PO) | `
        : "";
      const multiPoDetailLine =
        row.rowKind === "po" && row.poItemDetails.length > 1
          ? `\n${row.poItemDetails.map((d) => `${d.materialName} (${d.quantity} ${d.unit})`).join(", ")}`
          : "";
      const itemTitleDisplay = `${row.itemName}${multiPoDetailLine}\n(${docMetaPrefix}${row.projectCode} - ${row.workItemName || row.projectName})`;
      rows.push([
        row.rowNumber,
        itemTitleDisplay,
        row.unitDisplay,
        formatShortDayMonth(row.afceReleaseDate),
        row.prNumber
          ? `${formatShortDayMonth(row.prCreateDate)} (${row.prNumber})`
          : formatShortDayMonth(row.prCreateDate),
        formatShortDayMonth(row.poSpkDate),
        onsiteDisplay,
        formatShortDayMonth(row.poDeadlineDate),
        formatShortDayMonth(row.materialDeadlineDate),
        formatShortDayMonth(row.targetEndDate),
        row.riskStatus,
        remarksDisplay,
      ]);

      for (let c = 0; c < 12; c++) {
        cellStyles[`${rIdx}:${c}`] =
          c === 1 || c === 11 ? XLSX_STYLES.CELL_LEFT : XLSX_STYLES.CELL_CENTER;
      }

      if (row.materialOnsitePercent !== null && row.materialOnsitePercent < 100) {
        cellStyles[`${rIdx}:6`] = XLSX_STYLES.WARN_YELLOW;
      }
      cellStyles[`${rIdx}:10`] = resolveRiskXlsxStyle(row.riskStatus);

      const nameLines = Math.max(2, Math.ceil(itemTitleDisplay.length / 30));
      const unitLines = Math.max(1, Math.ceil(row.unitDisplay.length / 16));
      const remarkLines = Math.max(1, Math.ceil(remarksDisplay.length / 44));
      rowHeights[rIdx] = Math.max(
        28,
        Math.max(nameLines, unitLines, remarkLines) * 15 + 8
      );
    }
  }

  // Baris TOTAL
  const totalRowIdx = rows.length;
  rows.push([
    "TOTAL",
    "",
    report.grandTotalUnitsDisplay,
    "",
    "",
    "",
    "",
    "",
    "",
    "",
    "",
    "",
  ]);
  merges.push({ startRow: totalRowIdx, startCol: 0, endRow: totalRowIdx, endCol: 1 });
  merges.push({ startRow: totalRowIdx, startCol: 3, endRow: totalRowIdx, endCol: 11 });
  for (let c = 0; c < 12; c++) {
    cellStyles[`${totalRowIdx}:${c}`] =
      c <= 1 || c === 11 ? XLSX_STYLES.TOTAL_LEFT : XLSX_STYLES.TOTAL_CENTER;
  }
  const totalUnitLines = Math.max(1, Math.ceil(report.grandTotalUnitsDisplay.length / 16));
  rowHeights[totalRowIdx] = Math.max(24, totalUnitLines * 15 + 8);

  const infoSheetRows: XlsxCellValue[][] = [
    ["WM-TOOLKIT - INFO EKSPOR SUMMARY PROJECT WM"],
    ["Judul Laporan", report.reportTitle],
    ["Pembaruan Data Terakhir", report.lastUpdateLabel],
    ["Jumlah Item Pembelian", report.totalItems],
    ["Jumlah Proyek Induk", report.totalProjects],
    ["Total Qty / Satuan", report.grandTotalUnitsDisplay],
    ["Dicetak pada", printedDate],
    ["Dicetak oleh", `${meta.generatedBy} (${meta.generatedRole})`],
    ["Filter Aktif", filterText],
  ];

  const blob = buildXlsxBlob([
    {
      name: "Summary Project WM",
      rows,
      colWidths: [6, 38, 20, 16, 18, 15, 16, 13, 15, 14, 17, 48],
      cellStyles,
      merges,
      rowHeights,
    },
    {
      name: "Info Laporan",
      rows: infoSheetRows,
      colWidths: [28, 52],
      boldRows: [0],
    },
  ]);

  const fileName = `Summary-Project-WM-${formatDateStamp(meta.generatedAt)}.xlsx`;
  triggerBlobDownload(blob, fileName);
  return fileName;
}
