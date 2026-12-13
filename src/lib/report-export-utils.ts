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
  type XlsxSheetInput,
} from "@/lib/xlsx-writer";
import type {
  WeeklyMatrixReport,
  WeeklyMatrixStatus,
} from "@/lib/report-wm-weekly-matrix-utils";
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

  // Sheet 1: Ringkasan eksekutif
  const summarySheetRows: Array<Array<string | number>> = [
    ["WM-Toolkit - Laporan portofolio dan status proyek"],
    ["Dicetak pada", printedDate],
    ["Dicetak oleh", `${meta.generatedBy} (${meta.generatedRole})`],
    ["Filter aktif", filterText],
    [],
    ["Ringkasan eksekutif", "Nilai"],
    ["Total proyek terfilter", summary.totalProjects],
    ["Status: Berjalan", summary.inProgressCount],
    ["Status: Selesai", summary.completedCount],
    ["Status: Direncanakan", summary.plannedCount],
    ["Status: Ditunda", summary.onHoldCount],
    ["Status: Dibatalkan", summary.cancelledCount],
    ["Rata-rata progres fisik (%)", summary.avgProgress],
    ["Proyek peringatan EWS atau terlambat", summary.delayedCount],
    ["Total revisi jadwal", summary.totalRevisions],
    [],
    ["Ringkasan komitmen anggaran", "Nominal (IDR)"],
    ["Total nilai AFCE", summary.totalAfceValue],
    ["Total komitmen PO (jalur barang)", summary.totalPoValue],
    ["Total komitmen SPK (jalur jasa)", summary.totalSpkValue],
    ["Total komitmen (PO + SPK)", summary.totalCommittedValue],
    ["Sisa plafon AFCE", summary.totalRemainingAfceValue],
    ["Rasio serapan anggaran (%)", summary.overallAbsorptionPercent],
  ];

  // Sheet 2: Detail portofolio proyek
  const detailHeaders = [
    "No",
    "Kode proyek",
    "Nama proyek",
    "Nomor AFCE",
    "Status AFCE",
    "Region",
    "Perusahaan",
    "Kebun atau lokasi",
    "Kategori proyek",
    "PIC",
    "Status proyek",
    "Status EWS",
    "Progres fisik (%)",
    "Nilai AFCE (IDR)",
    "Komitmen PO barang (IDR)",
    "Jumlah PO",
    "Komitmen SPK jasa (IDR)",
    "Jumlah SPK",
    "Total komitmen (IDR)",
    "Sisa AFCE (IDR)",
    "Serapan (%)",
    "Target selesai",
    "Deviasi jadwal (hari)",
    "Jumlah revisi jadwal",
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
    "Total / Rata-rata",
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

  // Sheet 3: Rekap per kebun
  const locHeaders = [
    "No",
    "Kebun atau lokasi",
    "Jumlah proyek",
    "Nilai AFCE (IDR)",
    "Komitmen PO (IDR)",
    "Komitmen SPK (IDR)",
    "Total komitmen (IDR)",
    "Serapan (%)",
    "Rata-rata progres (%)",
    "Proyek EWS atau terlambat",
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
      name: "Ringkasan eksekutif",
      rows: summarySheetRows,
      colWidths: [36, 44],
      boldRows: [0, 5, 16],
    },
    {
      name: "Detail portofolio proyek",
      rows: detailAllRows,
      colWidths: [
        5, 16, 34, 18, 18, 16, 18, 22, 20, 20, 15, 12, 14, 18, 20, 10, 20, 10,
        20, 18, 12, 15, 16, 16,
      ],
      boldRows: [0, detailAllRows.length - 1],
    },
    {
      name: "Rekap per kebun",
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
    "Kode proyek",
    "Nama proyek",
    "Nomor AFCE",
    "Status AFCE",
    "Region",
    "Perusahaan",
    "Kebun",
    "Kategori proyek",
    "PIC",
    "Status proyek",
    "Status EWS",
    "Progres fisik (%)",
    "Nilai AFCE (IDR)",
    "Komitmen PO (IDR)",
    "Komitmen SPK (IDR)",
    "Total komitmen (IDR)",
    "Sisa AFCE (IDR)",
    "Serapan (%)",
    "Target selesai",
    "Deviasi jadwal (hari)",
    "Revisi jadwal",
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
    `${report.reportTitle} (Pembaruan terakhir ${report.lastUpdateLabel})`,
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
    "Item pembelian / No. PO",
    "Jumlah / Satuan",
    "AFCE/AR (Tgl rilis penuh)",
    "PR (Tgl buat)",
    "PO/SPK (Tgl)",
    "Material di lokasi (%)",
    "Tenggat PO",
    "Tenggat material",
    "Target selesai",
    "Status risiko (bulan ini)",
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
      group.categoryName,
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
    ["WM-Toolkit - Info ekspor Summary Project WM"],
    ["Judul laporan", report.reportTitle],
    ["Pembaruan data terakhir", report.lastUpdateLabel],
    ["Jumlah item pembelian", report.totalItems],
    ["Jumlah proyek induk", report.totalProjects],
    ["Dicetak pada", printedDate],
    ["Dicetak oleh", `${meta.generatedBy} (${meta.generatedRole})`],
    ["Filter aktif", filterText],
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
      name: "Info laporan",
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

  // Baris 0: Judul Utama + Pembaruan Terakhir
  rows.push([
    `${report.reportTitle} (Pembaruan terakhir: ${report.lastUpdateLabel})`,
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
    "Ringkasan outlook",
    `Selesai: ${report.summary.selesaiCount} proyek (${report.summary.selesaiPercent}%)`,
    "",
    "",
    `On Target: ${report.summary.onTargetCount} proyek (${report.summary.onTargetPercent}%)`,
    "",
    "",
    `Potensi Carry Forward: ${report.summary.carryForwardCount} proyek (${report.summary.carryForwardPercent}%)`,
    "",
    "",
    `Total: ${report.summary.totalProjects} proyek`,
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

  // Baris 3 & 4: Header 15 kolom (Progres (%) di-merge 2 kolom)
  const yearSuffix =
    report.targetYearLabel === "Semua Tahun" ? "" : ` ${report.targetYearLabel}`;
  const headerRowTop = rows.length;
  rows.push([
    "No",
    "Kategori",
    "ID proyek",
    "Proyek",
    "Satuan",
    "Item kerja",
    "Rilis AR",
    "PO",
    "SPK",
    "Target selesai",
    "Status",
    "Progres (%)",
    "",
    `Outlook${yearSuffix}`,
    "Keterangan singkat",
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
    "Minggu lalu",
    "Minggu ini",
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
        `${group.categoryName} (${group.projectCount} proyek)`,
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
      `Proyek yang perlu perhatian khusus (${report.attentionRows.length} proyek)`,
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
      "Proyek",
      "",
      "",
      "Target",
      "Progres",
      "Outlook",
      "",
      "Kendala",
      "",
      "",
      "Tindakan perbaikan",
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

  // Sheet 2: Rekap kategori dan info ekspor
  const catHeaders: XlsxCellValue[] = [
    "No",
    "Kategori",
    "Total proyek",
    "Selesai",
    "On Target",
    "Potensi Carry Forward",
    "Rata-rata progres (%)",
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
    ["Metadata ekspor"],
    ["Judul laporan", report.reportTitle],
    ["Pembaruan terakhir", report.lastUpdateLabel],
    ["Dicetak pada", printedDate],
    ["Dicetak oleh", `${meta.generatedBy} (${meta.generatedRole})`],
    ["Filter aktif", filterText],
  ];

  const blob = buildXlsxBlob([
    {
      name: "Laporan mingguan",
      rows,
      colWidths: [5, 22, 16, 30, 10, 12, 11, 10, 10, 14, 10, 12, 12, 20, 44],
      cellStyles,
      merges,
      rowHeights,
    },
    {
      name: "Rekap kategori",
      rows: [catHeaders, ...catBody, ...infoTail],
      colWidths: [5, 28, 14, 12, 12, 22, 20],
      boldRows: [0, catBody.length + 2],
    },
  ]);

  const fileName = `Weekly-Outlook-WM-${formatWibDateStamp(meta.generatedAt)}.xlsx`;
  triggerBlobDownload(blob, fileName);
  return fileName;
}

const MATRIX_MONTHS_SHORT = [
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

function formatMatrixNumericValue(
  value: number | null | undefined
): string | number {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "-";
  }
  return value;
}

function formatMatrixPercentValue(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "-";
  }
  return `${value}%`;
}

function resolveWeeklyMatrixStatusStyle(status: WeeklyMatrixStatus): number {
  switch (status) {
    case "Done":
      return XLSX_STYLES.STATUS_DONE;
    case "WIP":
      return XLSX_STYLES.STATUS_WIP;
    case "Hold":
      return XLSX_STYLES.STATUS_DELAY;
    case "Not yet":
    default:
      return XLSX_STYLES.STATUS_NOT_YET;
  }
}

function resolveMatrixMonthLabels(report: WeeklyMatrixReport): {
  monthNameOnly: string;
  monthShortLabel: string;
} {
  const monthNameOnly =
    report.monthLabel.split(" ")[0] ||
    MATRIX_MONTHS_SHORT[report.month - 1] ||
    "Bulan";
  const monthShortLabel =
    MATRIX_MONTHS_SHORT[report.month - 1] ?? monthNameOnly.slice(0, 3);
  return { monthNameOnly, monthShortLabel };
}

export function buildWeeklyMatrixXlsxSheets(
  report: WeeklyMatrixReport,
  meta?: Partial<ReportExportMeta>
): XlsxSheetInput[] {
  const generatedAt = meta?.generatedAt ?? new Date();
  const printedDate = `${formatIDDate(generatedAt, true)} ${formatWibTime(generatedAt)} WIB`;
  const filterLabels = meta?.filterLabels ?? [];
  const filterText =
    filterLabels.length > 0 ? filterLabels.join(" | ") : "Semua Data Aktif";

  const weeks = report.weeks;
  const weekCount = weeks.length;
  const { monthNameOnly, monthShortLabel } = resolveMatrixMonthLabels(report);

  const monthTotalCol = 6 + weekCount;
  const toDateCol = monthTotalCol + 1;
  const achievMiCol = toDateCol + 1;
  const achievSdMiCol = achievMiCol + 1;
  const achievYtdCol = achievSdMiCol + 1;
  const statusCol = achievYtdCol + 1;
  const targetCol = statusCol + 1;
  const remarksCol = targetCol + 1;
  const totalCols = remarksCol + 1;

  const emptyRow = (): XlsxCellValue[] => Array(totalCols).fill("");
  const rows: XlsxCellValue[][] = [];
  const cellStyles: Record<string, number> = {};
  const merges: XlsxMergeRange[] = [];
  const rowHeights: Record<number, number> = {};

  // Baris 0: Judul utama
  const titleRow = emptyRow();
  titleRow[0] = `Project Water Management ${report.companyCode} :`;
  rows.push(titleRow);
  merges.push({ startRow: 0, startCol: 0, endRow: 0, endCol: totalCols - 1 });
  cellStyles["0:0"] = XLSX_STYLES.TITLE;
  rowHeights[0] = 26;

  // Baris 1: Last update
  const updateRow = emptyRow();
  updateRow[0] = `Last update : ${report.lastUpdateLabel}`;
  rows.push(updateRow);
  merges.push({ startRow: 1, startCol: 0, endRow: 1, endCol: totalCols - 1 });
  cellStyles["1:0"] = XLSX_STYLES.BOLD;
  rowHeights[1] = 20;

  // Baris 2: Pemisah
  rows.push([]);
  rowHeights[2] = 8;

  // Baris 3 & 4: Header 2 tingkat
  const headerTopIdx = rows.length;
  const headerTopRow = emptyRow();
  headerTopRow[0] = "No";
  headerTopRow[1] = "Pekerjaan";
  headerTopRow[2] = "UO";
  headerTopRow[3] = "UoM";
  headerTopRow[4] = "Plan Qty";
  headerTopRow[5] = "Plan/Real";
  if (weekCount > 0) {
    headerTopRow[6] = monthNameOnly;
  }
  headerTopRow[monthTotalCol] = monthShortLabel;
  headerTopRow[toDateCol] = "To Date";
  headerTopRow[achievMiCol] = "Achiev. (%)";
  headerTopRow[statusCol] = "Status";
  headerTopRow[targetCol] = "Target selesai";
  headerTopRow[remarksCol] = "Remarks";
  rows.push(headerTopRow);

  const headerSubIdx = rows.length;
  const headerSubRow = emptyRow();
  weeks.forEach((w, idx) => {
    headerSubRow[6 + idx] = w.weekName;
  });
  headerSubRow[achievMiCol] = "MI";
  headerSubRow[achievSdMiCol] = "s.d MI";
  headerSubRow[achievYtdCol] = "YTD";
  rows.push(headerSubRow);

  for (let c = 0; c < totalCols; c += 1) {
    cellStyles[`${headerTopIdx}:${c}`] = XLSX_STYLES.WEEKLY_HEADER;
    cellStyles[`${headerSubIdx}:${c}`] = XLSX_STYLES.WEEKLY_HEADER;
  }

  // Highlight kolom minggu aktif pada sub-header
  weeks.forEach((w, idx) => {
    if (w.weekOrder === report.activeWeekOrder) {
      cellStyles[`${headerSubIdx}:${6 + idx}`] =
        XLSX_STYLES.HIGHLIGHT_MI_HEADER;
    }
  });
  cellStyles[`${headerSubIdx}:${achievMiCol}`] =
    XLSX_STYLES.HIGHLIGHT_MI_HEADER;

  const singleHeaderCols = [
    0,
    1,
    2,
    3,
    4,
    5,
    monthTotalCol,
    toDateCol,
    statusCol,
    targetCol,
    remarksCol,
  ];
  for (const colIdx of singleHeaderCols) {
    merges.push({
      startRow: headerTopIdx,
      startCol: colIdx,
      endRow: headerSubIdx,
      endCol: colIdx,
    });
  }
  if (weekCount > 1) {
    merges.push({
      startRow: headerTopIdx,
      startCol: 6,
      endRow: headerTopIdx,
      endCol: 6 + weekCount - 1,
    });
  }
  merges.push({
    startRow: headerTopIdx,
    startCol: achievMiCol,
    endRow: headerTopIdx,
    endCol: achievYtdCol,
  });

  rowHeights[headerTopIdx] = 22;
  rowHeights[headerSubIdx] = 22;

  const mergedVerticalCols = [
    0,
    1,
    2,
    3,
    4,
    achievMiCol,
    achievSdMiCol,
    achievYtdCol,
    statusCol,
    targetCol,
    remarksCol,
  ];

  // Grup proyek & pasangan baris Plan / Real
  for (const group of report.groups) {
    const groupRowIdx = rows.length;
    const gRow = emptyRow();
    gRow[0] = group.title;
    rows.push(gRow);
    merges.push({
      startRow: groupRowIdx,
      startCol: 0,
      endRow: groupRowIdx,
      endCol: totalCols - 1,
    });
    for (let c = 0; c < totalCols; c += 1) {
      cellStyles[`${groupRowIdx}:${c}`] = XLSX_STYLES.GROUP_ROW;
    }
    rowHeights[groupRowIdx] = 22;

    for (const row of group.rows) {
      const rPlan = rows.length;
      const planRow = emptyRow();
      planRow[0] = row.rowNumber;
      planRow[1] = row.workItemName;
      planRow[2] = row.uo || "-";
      planRow[3] = row.uom || "-";
      planRow[4] = formatMatrixNumericValue(row.planQty);
      planRow[5] = "Plan";
      weeks.forEach((w, idx) => {
        const cell = row.weeks[idx];
        planRow[6 + idx] = formatMatrixNumericValue(cell?.plan);
      });
      planRow[monthTotalCol] = formatMatrixNumericValue(row.monthPlan);
      planRow[toDateCol] = formatMatrixNumericValue(row.toDatePlan);
      planRow[achievMiCol] = formatMatrixPercentValue(row.achievMi);
      planRow[achievSdMiCol] = formatMatrixPercentValue(row.achievSdMi);
      planRow[achievYtdCol] = formatMatrixPercentValue(row.achievYtd);
      planRow[statusCol] = row.status;
      planRow[targetCol] = row.targetEndDateLabel || "-";
      planRow[remarksCol] = row.remarks || "-";
      rows.push(planRow);

      const rReal = rows.length;
      const realRow = emptyRow();
      realRow[5] = "Real";
      weeks.forEach((w, idx) => {
        const cell = row.weeks[idx];
        realRow[6 + idx] = formatMatrixNumericValue(cell?.real);
      });
      realRow[monthTotalCol] = formatMatrixNumericValue(row.monthReal);
      realRow[toDateCol] = formatMatrixNumericValue(row.toDateReal);
      rows.push(realRow);

      for (const colIdx of mergedVerticalCols) {
        merges.push({
          startRow: rPlan,
          startCol: colIdx,
          endRow: rReal,
          endCol: colIdx,
        });
      }

      const resolveBaseStyle = (colIdx: number, isRealRow: boolean): number => {
        if (colIdx === 1 || colIdx === remarksCol) return XLSX_STYLES.CELL_LEFT;
        if (colIdx === 0 || colIdx === 2 || colIdx === 3 || colIdx === targetCol) {
          return XLSX_STYLES.CELL_CENTER;
        }
        if (colIdx === 4 || colIdx === monthTotalCol || colIdx === toDateCol) {
          return XLSX_STYLES.CELL_RIGHT;
        }
        if (colIdx === 5) {
          return isRealRow ? XLSX_STYLES.SUBROW_REAL : XLSX_STYLES.SUBROW_PLAN;
        }
        if (colIdx >= 6 && colIdx < 6 + weekCount) {
          const wk = weeks[colIdx - 6];
          if (wk && wk.weekOrder === report.activeWeekOrder) {
            return XLSX_STYLES.HIGHLIGHT_MI_CELL;
          }
          return XLSX_STYLES.CELL_RIGHT;
        }
        if (
          colIdx === achievMiCol ||
          colIdx === achievSdMiCol ||
          colIdx === achievYtdCol
        ) {
          return XLSX_STYLES.CELL_CENTER;
        }
        if (colIdx === statusCol) {
          return resolveWeeklyMatrixStatusStyle(row.status);
        }
        return XLSX_STYLES.CELL_CENTER;
      };

      for (let c = 0; c < totalCols; c += 1) {
        cellStyles[`${rPlan}:${c}`] = resolveBaseStyle(c, false);
        cellStyles[`${rReal}:${c}`] = resolveBaseStyle(c, true);
      }

      const workLines = Math.max(1, Math.ceil(row.workItemName.length / 28));
      const remarkLines = Math.max(
        1,
        Math.ceil((row.remarks || "-").length / 34)
      );
      const halfHeight = Math.max(
        19,
        Math.ceil((Math.max(workLines, remarkLines) * 14 + 8) / 2)
      );
      rowHeights[rPlan] = halfHeight;
      rowHeights[rReal] = halfHeight;
    }
  }

  const colWidths = [
    5, // No
    32, // Pekerjaan
    10, // UO
    9, // UoM
    11, // Plan Qty
    10, // Plan/Real
    ...weeks.map(() => 10),
    11, // Bulan singkat
    11, // To Date
    10, // MI
    10, // s.d MI
    10, // YTD
    12, // Status
    14, // Target selesai
    36, // Remarks
  ];

  const infoSheetRows: XlsxCellValue[][] = [
    ["WM-Toolkit - Info ekspor Matriks Mingguan Proyek"],
    ["Judul laporan", report.reportTitle],
    ["Perusahaan", `${report.companyName} (${report.companyCode})`],
    ["Periode bulan", report.monthLabel],
    [
      "Minggu aktif",
      report.activeWeek
        ? `${report.activeWeek.weekName} (${report.activeWeek.startDate} sampai ${report.activeWeek.endDate})`
        : "-",
    ],
    ["Pembaruan terakhir", report.lastUpdateLabel],
    ["Total proyek", report.totalProjects],
    ["Total item pekerjaan", report.totalRows],
    ["Dicetak pada", printedDate],
    [
      "Dicetak oleh",
      meta?.generatedBy
        ? `${meta.generatedBy}${meta.generatedRole ? ` (${meta.generatedRole})` : ""}`
        : "-",
    ],
    ["Filter aktif", filterText],
  ];

  return [
    {
      name: "Matriks Mingguan",
      rows,
      colWidths,
      cellStyles,
      merges,
      rowHeights,
    },
    {
      name: "Info laporan",
      rows: infoSheetRows,
      colWidths: [28, 52],
      boldRows: [0],
    },
  ];
}

export function exportWeeklyMatrixToExcel(
  report: WeeklyMatrixReport,
  meta: ReportExportMeta
): string {
  const sheets = buildWeeklyMatrixXlsxSheets(report, meta);
  const blob = buildXlsxBlob(sheets);
  const fileName = `Matriks-Mingguan-WM-${formatWibDateStamp(meta.generatedAt)}.xlsx`;
  triggerBlobDownload(blob, fileName);
  return fileName;
}

export function buildWeeklyMatrixCsvContent(
  report: WeeklyMatrixReport
): string {
  const { monthShortLabel } = resolveMatrixMonthLabels(report);
  const headers = [
    "No",
    "Proyek",
    "Pekerjaan",
    "UO",
    "UoM",
    "Plan Qty",
    "Plan/Real",
    ...report.weeks.map((w) => w.weekName),
    monthShortLabel,
    "To Date",
    "Achiev. MI (%)",
    "Achiev. s.d MI (%)",
    "Achiev. YTD (%)",
    "Status",
    "Target selesai",
    "Remarks",
  ];

  const lines: string[] = [headers.map(escapeCsvCell).join(",")];

  for (const group of report.groups) {
    for (const row of group.rows) {
      const planLine = [
        row.rowNumber,
        group.title,
        row.workItemName,
        row.uo || "-",
        row.uom || "-",
        formatMatrixNumericValue(row.planQty),
        "Plan",
        ...report.weeks.map((_, idx) =>
          formatMatrixNumericValue(row.weeks[idx]?.plan)
        ),
        formatMatrixNumericValue(row.monthPlan),
        formatMatrixNumericValue(row.toDatePlan),
        formatMatrixPercentValue(row.achievMi),
        formatMatrixPercentValue(row.achievSdMi),
        formatMatrixPercentValue(row.achievYtd),
        row.status,
        row.targetEndDateLabel || "-",
        row.remarks || "-",
      ];
      lines.push(planLine.map(escapeCsvCell).join(","));

      const realLine = [
        row.rowNumber,
        group.title,
        row.workItemName,
        row.uo || "-",
        row.uom || "-",
        formatMatrixNumericValue(row.planQty),
        "Real",
        ...report.weeks.map((_, idx) =>
          formatMatrixNumericValue(row.weeks[idx]?.real)
        ),
        formatMatrixNumericValue(row.monthReal),
        formatMatrixNumericValue(row.toDateReal),
        formatMatrixPercentValue(row.achievMi),
        formatMatrixPercentValue(row.achievSdMi),
        formatMatrixPercentValue(row.achievYtd),
        row.status,
        row.targetEndDateLabel || "-",
        row.remarks || "-",
      ];
      lines.push(realLine.map(escapeCsvCell).join(","));
    }
  }

  return `\uFEFF${lines.join("\r\n")}`;
}

export function exportWeeklyMatrixToCsv(
  report: WeeklyMatrixReport,
  meta: ReportExportMeta
): string {
  const csvContent = buildWeeklyMatrixCsvContent(report);
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const fileName = `Matriks-Mingguan-WM-${formatWibDateStamp(meta.generatedAt)}.csv`;
  triggerBlobDownload(blob, fileName);
  return fileName;
}
