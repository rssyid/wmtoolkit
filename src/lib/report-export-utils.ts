import {
  formatIDDate,
  formatWibDateStamp,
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
import {
  formatProgressPercent,
  type WeeklyOutlookReport,
} from "@/lib/report-weekly-outlook-utils";
import type { MonthlyRiskStatus, WeeklyOutlookStatus } from "@/types";

export interface ReportExportMeta {
  generatedBy: string;
  generatedRole: string;
  generatedAt: Date;
  filterLabels: string[];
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

  const fileName = `Laporan-Portofolio-WM-Toolkit-${formatWibDateStamp(meta.generatedAt)}.xlsx`;
  triggerBlobDownload(blob, fileName);
  return fileName;
}

export function escapeCsvCell(value: string | number | null | undefined): string {
  const raw = String(value ?? "");
  const isPureNumber = typeof value === "number" && Number.isFinite(value);
  const needsFormulaGuard =
    !isPureNumber && (/^[\s]*[=+\-@]/.test(raw) || /^[\t\r]/.test(raw));
  const neutralized = needsFormulaGuard ? `'${raw}` : raw;
  if (
    needsFormulaGuard ||
    neutralized.includes(",") ||
    neutralized.includes('"') ||
    neutralized.includes("\n") ||
    neutralized.includes("\r")
  ) {
    return `"${neutralized.replace(/"/g, '""')}"`;
  }
  return neutralized;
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
  const fileName = `Laporan-Portofolio-WM-Toolkit-${formatWibDateStamp(generatedAt)}.csv`;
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
    merges.push({ startRow: groupRowIdx, startCol: 0, endRow: groupRowIdx, endCol: 11 });
    for (let c = 0; c < 12; c++) {
      cellStyles[`${groupRowIdx}:${c}`] = XLSX_STYLES.GROUP_ROW;
    }
    rowHeights[groupRowIdx] = 22;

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

  const infoSheetRows: XlsxCellValue[][] = [
    ["WM-TOOLKIT - INFO EKSPOR SUMMARY PROJECT WM"],
    ["Judul Laporan", report.reportTitle],
    ["Pembaruan Data Terakhir", report.lastUpdateLabel],
    ["Jumlah Item Pembelian", report.totalItems],
    ["Jumlah Proyek Induk", report.totalProjects],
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

  const fileName = `Summary-Project-WM-${formatWibDateStamp(meta.generatedAt)}.xlsx`;
  triggerBlobDownload(blob, fileName);
  return fileName;
}

function resolveWeeklyOutlookXlsxStyle(outlook: WeeklyOutlookStatus): number {
  if (outlook === "Selesai") return XLSX_STYLES.KPI_DONE;
  if (outlook === "Potensi Carry Forward") return XLSX_STYLES.KPI_CARRY;
  return XLSX_STYLES.KPI_TARGET;
}

function formatDocFlagExcel(flag: "done" | "wip" | "none"): string {
  if (flag === "done") return "OK";
  if (flag === "wip") return "WIP";
  return "-";
}

export function exportWeeklyOutlookToExcel(
  report: WeeklyOutlookReport,
  meta: ReportExportMeta
): string {
  const printedDate = `${formatIDDate(meta.generatedAt, true)} ${formatWibTime(meta.generatedAt)} WIB`;
  const filterText =
    meta.filterLabels.length > 0 ? meta.filterLabels.join(" | ") : "Semua Data Aktif";

  const rows: XlsxCellValue[][] = [];
  const cellStyles: Record<string, number> = {};
  const merges: XlsxMergeRange[] = [];
  const rowHeights: Record<number, number> = {};

  // Baris 0: Judul Utama + Last Update
  rows.push([
    `${report.reportTitle} (Last Update: ${report.lastUpdateLabel})`,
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
    "",
    "",
    "",
  ]);
  merges.push({ startRow: 0, startCol: 0, endRow: 0, endCol: 14 });
  cellStyles["0:0"] = XLSX_STYLES.TITLE;
  rowHeights[0] = 26;

  // Baris 1: Ringkasan KPI Outlook
  rows.push([
    "RINGKASAN OUTLOOK",
    `Selesai: ${report.summary.selesaiCount} project (${report.summary.selesaiPercent}%)`,
    "",
    "",
    `On Target: ${report.summary.onTargetCount} project (${report.summary.onTargetPercent}%)`,
    "",
    "",
    `Potensi Carry Forward: ${report.summary.carryForwardCount} project (${report.summary.carryForwardPercent}%)`,
    "",
    "",
    `Total: ${report.summary.totalProjects} project`,
    "",
    `Filter: ${filterText}`,
    "",
    "",
  ]);
  merges.push({ startRow: 1, startCol: 1, endRow: 1, endCol: 3 });
  merges.push({ startRow: 1, startCol: 4, endRow: 1, endCol: 6 });
  merges.push({ startRow: 1, startCol: 7, endRow: 1, endCol: 9 });
  merges.push({ startRow: 1, startCol: 10, endRow: 1, endCol: 11 });
  merges.push({ startRow: 1, startCol: 12, endRow: 1, endCol: 14 });
  cellStyles["1:0"] = XLSX_STYLES.BOLD;
  for (let c = 1; c <= 3; c++) cellStyles[`1:${c}`] = XLSX_STYLES.KPI_DONE;
  for (let c = 4; c <= 6; c++) cellStyles[`1:${c}`] = XLSX_STYLES.KPI_TARGET;
  for (let c = 7; c <= 9; c++) cellStyles[`1:${c}`] = XLSX_STYLES.KPI_CARRY;
  for (let c = 10; c <= 14; c++) cellStyles[`1:${c}`] = XLSX_STYLES.CELL_LEFT;
  rowHeights[1] = 24;

  // Baris 2: Kosong pemisah
  rows.push([]);

  // Baris 3 & 4: Header 15 kolom (Progress (%) di-merge 2 kolom)
  const yearSuffix =
    report.targetYearLabel === "Semua Tahun" ? "" : ` ${report.targetYearLabel}`;
  const headerRowTop = rows.length;
  rows.push([
    "No",
    "Kategori",
    "Project ID",
    "Project",
    "UoM",
    "Item Kerja",
    "Release AR",
    "PO",
    "SPK",
    "Target Completion",
    "Status",
    "Progress (%)",
    "",
    `Outlook${yearSuffix}`,
    "Keterangan Singkat",
  ]);
  const headerRowSub = rows.length;
  rows.push([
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
    "Last Week",
    "This Week",
    "",
    "",
  ]);

  for (let c = 0; c < 15; c++) {
    cellStyles[`${headerRowTop}:${c}`] = XLSX_STYLES.WEEKLY_HEADER;
    cellStyles[`${headerRowSub}:${c}`] = XLSX_STYLES.WEEKLY_HEADER;
    if (c !== 11 && c !== 12) {
      merges.push({
        startRow: headerRowTop,
        startCol: c,
        endRow: headerRowSub,
        endCol: c,
      });
    }
  }
  merges.push({
    startRow: headerRowTop,
    startCol: 11,
    endRow: headerRowTop,
    endCol: 12,
  });
  rowHeights[headerRowTop] = 20;
  rowHeights[headerRowSub] = 20;

  // Baris Data per Kategori (kolom Kategori merge vertikal)
  for (const group of report.filteredGroups) {
    const startIdx = rows.length;
    for (const row of group.rows) {
      const rIdx = rows.length;
      const remarkText = row.shortRemarks || "-";
      rows.push([
        row.rowNumber,
        `${group.categoryName.toUpperCase()} (${group.projectCount} project)`,
        row.projectCode,
        row.projectName,
        row.uom,
        row.workVolume,
        formatDocFlagExcel(row.arStatus),
        formatDocFlagExcel(row.poStatus),
        formatDocFlagExcel(row.spkStatus),
        row.targetCompletionLabel,
        row.executionStatus,
        formatProgressPercent(row.lastWeekProgress),
        formatProgressPercent(row.thisWeekProgress),
        row.outlook,
        remarkText,
      ]);

      for (let c = 0; c < 15; c++) {
        if (c === 1) {
          cellStyles[`${rIdx}:${c}`] = XLSX_STYLES.GROUP_ROW;
        } else if (c === 2 || c === 3 || c === 14) {
          cellStyles[`${rIdx}:${c}`] = XLSX_STYLES.CELL_LEFT;
        } else {
          cellStyles[`${rIdx}:${c}`] = XLSX_STYLES.CELL_CENTER;
        }
      }
      cellStyles[`${rIdx}:13`] = resolveWeeklyOutlookXlsxStyle(row.outlook);

      const nameLines = Math.max(1, Math.ceil(row.projectName.length / 28));
      const remarkLines = Math.max(1, Math.ceil(remarkText.length / 40));
      rowHeights[rIdx] = Math.max(22, Math.max(nameLines, remarkLines) * 15 + 6);
    }
    const endIdx = rows.length - 1;
    if (endIdx > startIdx) {
      merges.push({ startRow: startIdx, startCol: 1, endRow: endIdx, endCol: 1 });
    }
  }

  // Blok Project yang Perlu Perhatian Khusus
  if (report.attentionRows.length > 0) {
    rows.push([]);
    const bannerRowIdx = rows.length;
    rows.push([
      `PROJECT YANG PERLU PERHATIAN KHUSUS (${report.attentionRows.length} project)`,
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
      "",
      "",
      "",
    ]);
    merges.push({ startRow: bannerRowIdx, startCol: 0, endRow: bannerRowIdx, endCol: 14 });
    for (let c = 0; c < 15; c++) {
      cellStyles[`${bannerRowIdx}:${c}`] = XLSX_STYLES.ATTENTION_HEADER;
    }
    rowHeights[bannerRowIdx] = 24;

    const attHeaderIdx = rows.length;
    rows.push([
      "No",
      "Project",
      "",
      "",
      "Target",
      "Progress",
      "Outlook",
      "",
      "Issue",
      "",
      "",
      "Corrective Action",
      "",
      "",
      "",
    ]);
    merges.push({ startRow: attHeaderIdx, startCol: 1, endRow: attHeaderIdx, endCol: 3 });
    merges.push({ startRow: attHeaderIdx, startCol: 6, endRow: attHeaderIdx, endCol: 7 });
    merges.push({ startRow: attHeaderIdx, startCol: 8, endRow: attHeaderIdx, endCol: 10 });
    merges.push({ startRow: attHeaderIdx, startCol: 11, endRow: attHeaderIdx, endCol: 14 });
    for (let c = 0; c < 15; c++) {
      cellStyles[`${attHeaderIdx}:${c}`] = XLSX_STYLES.ATTENTION_HEADER;
    }
    rowHeights[attHeaderIdx] = 22;

    report.attentionRows.forEach((row, idx) => {
      const rIdx = rows.length;
      const caText =
        row.correctiveActionItems.length > 0
          ? row.correctiveActionItems.map((item) => `- ${item}`).join("\n")
          : "-";
      rows.push([
        idx + 1,
        `${row.projectName} (${row.projectCode})`,
        "",
        "",
        row.targetCompletionLabel,
        formatProgressPercent(row.thisWeekProgress),
        row.outlook,
        "",
        row.issueText || "-",
        "",
        "",
        caText,
        "",
        "",
        "",
      ]);
      merges.push({ startRow: rIdx, startCol: 1, endRow: rIdx, endCol: 3 });
      merges.push({ startRow: rIdx, startCol: 6, endRow: rIdx, endCol: 7 });
      merges.push({ startRow: rIdx, startCol: 8, endRow: rIdx, endCol: 10 });
      merges.push({ startRow: rIdx, startCol: 11, endRow: rIdx, endCol: 14 });

      for (let c = 0; c < 15; c++) {
        cellStyles[`${rIdx}:${c}`] =
          c === 0 || c === 4 || c === 5
            ? XLSX_STYLES.CELL_CENTER
            : XLSX_STYLES.CELL_LEFT;
      }
      cellStyles[`${rIdx}:6`] = resolveWeeklyOutlookXlsxStyle(row.outlook);
      cellStyles[`${rIdx}:7`] = resolveWeeklyOutlookXlsxStyle(row.outlook);

      const issueLines = Math.max(1, Math.ceil((row.issueText || "-").length / 32));
      const caLines = Math.max(
        1,
        row.correctiveActionItems.length,
        Math.ceil(caText.length / 42)
      );
      rowHeights[rIdx] = Math.max(24, Math.max(issueLines, caLines) * 15 + 8);
    });
  }

  // Sheet 2: Rekap Kategori & Info Ekspor
  const catHeaders: XlsxCellValue[] = [
    "No",
    "Kategori",
    "Total Proyek",
    "Selesai",
    "On Target",
    "Potensi Carry Forward",
    "Rata-rata Progres (%)",
  ];
  const catBody: XlsxCellValue[][] = report.categorySummaries.map((c, idx) => [
    idx + 1,
    c.categoryName,
    c.total,
    c.selesaiCount,
    c.onTargetCount,
    c.carryForwardCount,
    c.avgProgress,
  ]);
  const infoTail: XlsxCellValue[][] = [
    [],
    ["METADATA EKSPOR"],
    ["Judul Laporan", report.reportTitle],
    ["Last Update", report.lastUpdateLabel],
    ["Dicetak pada", printedDate],
    ["Dicetak oleh", `${meta.generatedBy} (${meta.generatedRole})`],
    ["Filter Aktif", filterText],
  ];

  const blob = buildXlsxBlob([
    {
      name: "Weekly Outlook",
      rows,
      colWidths: [5, 22, 16, 30, 10, 12, 11, 10, 10, 14, 10, 12, 12, 20, 44],
      cellStyles,
      merges,
      rowHeights,
    },
    {
      name: "Rekap Kategori",
      rows: [catHeaders, ...catBody, ...infoTail],
      colWidths: [5, 28, 14, 12, 12, 22, 20],
      boldRows: [0, catBody.length + 2],
    },
  ]);

  const fileName = `Weekly-Outlook-WM-${formatWibDateStamp(meta.generatedAt)}.xlsx`;
  triggerBlobDownload(blob, fileName);
  return fileName;
}
