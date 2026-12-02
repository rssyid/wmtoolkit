import { formatIDDate, formatWibTime } from "@/lib/utils";
import { triggerBlobDownload } from "@/lib/xlsx-writer";
import {
  formatShortDayMonth,
  type WmSummaryReport,
} from "@/lib/report-wm-summary-utils";
import type { MonthlyRiskStatus } from "@/types";

export interface CapturePngMeta {
  generatedAt: Date;
  filterLabels: string[];
}

interface ColumnSpec {
  lines: string[];
  width: number;
  align: "left" | "center";
}

const COLUMNS: ColumnSpec[] = [
  { lines: ["No"], width: 40, align: "center" },
  { lines: ["Item Pembelian", "/ No. PO"], width: 245, align: "left" },
  { lines: ["Qty /", "Satuan"], width: 112, align: "center" },
  { lines: ["AFCE/AR", "(Tgl Full Rilis)"], width: 86, align: "center" },
  { lines: ["PR", "(Tgl Create)"], width: 82, align: "center" },
  { lines: ["PO/SPK", "(Tgl)"], width: 82, align: "center" },
  { lines: ["Material", "Onsite (%)"], width: 92, align: "center" },
  { lines: ["Deadline", "PO"], width: 82, align: "center" },
  { lines: ["Deadline", "Material"], width: 92, align: "center" },
  { lines: ["Target", "Selesai"], width: 82, align: "center" },
  { lines: ["Status Risiko", "(Bulan ini)"], width: 102, align: "center" },
  { lines: ["Keterangan"], width: 341, align: "left" },
];

const CANVAS_WIDTH = 1480;
const PADDING_X = 24;
const PADDING_TOP = 24;
const PADDING_BOTTOM = 20;
const TITLE_HEIGHT = 34;
const HEADER_HEIGHT = 44;
const GROUP_HEIGHT = 30;
const TOTAL_HEIGHT = 34;
const FOOTER_HEIGHT = 26;
const MIN_ROW_HEIGHT = 34;
const LINE_HEIGHT = 16;
const CELL_PAD_X = 8;
const CELL_PAD_Y = 8;

const FONT_FAMILY = '"Plus Jakarta Sans", "Segoe UI", system-ui, sans-serif';
const FONT_MONO = '"IBM Plex Mono", "Consolas", ui-monospace, monospace';
const MAX_CANVAS_HEIGHT = 14000;

const RISK_STYLE_MAP: Record<
  MonthlyRiskStatus,
  { bg: string; text: string }
> = {
  Done: { bg: "#ecfdf5", text: "#0f6a49" },
  "On Track": { bg: "#eff6ff", text: "#1d4ed8" },
  WIP: { bg: "#fff7ed", text: "#9a3412" },
  Delay: { bg: "#fef2f2", text: "#b91c1c" },
  Postpone: { bg: "#f1f5f9", text: "#334155" },
};

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const clean = (text || "").trim();
  if (!clean) return ["-"];

  const paragraphs = clean.split(/\r?\n/);
  const result: string[] = [];

  for (const para of paragraphs) {
    const words = para.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) continue;

    let currentLine = "";
    for (const word of words) {
      const candidate = currentLine ? `${currentLine} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxWidth) {
        currentLine = candidate;
      } else {
        if (currentLine) {
          result.push(currentLine);
          currentLine = "";
        }
        if (ctx.measureText(word).width <= maxWidth) {
          currentLine = word;
        } else {
          // Pecah kata yang lebih lebar dari kolom agar tidak keluar batas sel
          let chunk = "";
          for (const ch of word) {
            if (ctx.measureText(chunk + ch).width <= maxWidth) {
              chunk += ch;
            } else {
              if (chunk) result.push(chunk);
              chunk = ch;
            }
          }
          currentLine = chunk;
        }
      }
    }
    if (currentLine) {
      result.push(currentLine);
    }
  }

  return result.length > 0 ? result : ["-"];
}

function formatDateStamp(date: Date): string {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  return `${yyyy}${mm}${dd}`;
}

export async function renderWmSummaryToPngBlob(
  report: WmSummaryReport,
  meta: CapturePngMeta
): Promise<Blob> {
  if (typeof document === "undefined") {
    throw new Error("Fitur capture gambar hanya tersedia di browser.");
  }

  if (document.fonts?.ready) {
    await document.fonts.ready;
  }

  const measureCanvas = document.createElement("canvas");
  const mCtx = measureCanvas.getContext("2d");
  if (!mCtx) {
    throw new Error("Context Canvas 2D tidak tersedia di browser ini.");
  }

  mCtx.font = `400 12px ${FONT_FAMILY}`;
  const nameMaxWidth = COLUMNS[1].width - CELL_PAD_X * 2;
  const unitMaxWidth = COLUMNS[2].width - CELL_PAD_X * 2;
  const remarkMaxWidth = COLUMNS[11].width - CELL_PAD_X * 2;

  interface PreparedRow {
    rowNumber: number;
    itemLines: string[];
    subLines: string[];
    unitLines: string[];
    afceText: string;
    prText: string;
    poSpkText: string;
    onsiteText: string;
    isOnsiteWarn: boolean;
    poDeadlineText: string;
    matDeadlineText: string;
    targetText: string;
    riskStatus: MonthlyRiskStatus;
    remarkLines: string[];
    height: number;
  }

  interface PreparedGroup {
    categoryName: string;
    subtotalLines: string[];
    hasSubtotal: boolean;
    groupHeight: number;
    rows: PreparedRow[];
  }

  let bodyHeight = 0;
  const preparedGroups: PreparedGroup[] = [];

  for (const group of report.groups) {
    mCtx.font = `700 11.5px ${FONT_FAMILY}`;
    const hasSubtotal = group.subtotalUnitsDisplay !== "-";
    const subtotalLines = hasSubtotal
      ? wrapTextLines(mCtx, group.subtotalUnitsDisplay, unitMaxWidth)
      : [];
    const groupHeight = Math.max(GROUP_HEIGHT, subtotalLines.length * 15 + 10);
    bodyHeight += groupHeight;
    const pRows: PreparedRow[] = [];

    for (const row of group.rows) {
      mCtx.font = `600 12px ${FONT_FAMILY}`;
      const itemLines = wrapTextLines(mCtx, row.itemName, nameMaxWidth);
      mCtx.font = `400 10.5px ${FONT_MONO}`;
      const docPrefix = row.poNumber
        ? `${row.poNumber} | `
        : row.rowKind === "pr" && row.prNumber
        ? `${row.prNumber} (Pra-PO) | `
        : "";
      const subLines = wrapTextLines(
        mCtx,
        `${docPrefix}${row.projectCode} - ${row.workItemName || row.projectName}`,
        nameMaxWidth
      );
      mCtx.font = `500 11.5px ${FONT_FAMILY}`;
      const unitLines = wrapTextLines(mCtx, row.unitDisplay, unitMaxWidth);
      mCtx.font = `400 12px ${FONT_FAMILY}`;
      const remarkLines = wrapTextLines(mCtx, row.remarks || "-", remarkMaxWidth);

      const leftColHeight =
        itemLines.length * LINE_HEIGHT + subLines.length * 14 + 2;
      const unitColHeight = unitLines.length * 15;
      const rightColHeight = remarkLines.length * LINE_HEIGHT;
      const rowHeight = Math.max(
        MIN_ROW_HEIGHT,
        Math.max(leftColHeight, unitColHeight, rightColHeight) + CELL_PAD_Y * 2
      );
      bodyHeight += rowHeight;

      pRows.push({
        rowNumber: row.rowNumber,
        itemLines,
        subLines,
        unitLines,
        afceText: formatShortDayMonth(row.afceReleaseDate),
        prText: formatShortDayMonth(row.prCreateDate),
        poSpkText: formatShortDayMonth(row.poSpkDate),
        onsiteText:
          row.materialOnsitePercent !== null ? `${row.materialOnsitePercent}%` : "-",
        isOnsiteWarn:
          row.materialOnsitePercent !== null && row.materialOnsitePercent < 100,
        poDeadlineText: formatShortDayMonth(row.poDeadlineDate),
        matDeadlineText: formatShortDayMonth(row.materialDeadlineDate),
        targetText: formatShortDayMonth(row.targetEndDate),
        riskStatus: row.riskStatus,
        remarkLines,
        height: rowHeight,
      });
    }

    preparedGroups.push({
      categoryName: group.categoryName,
      subtotalLines,
      hasSubtotal,
      groupHeight,
      rows: pRows,
    });
  }

  mCtx.font = `700 11.5px ${FONT_FAMILY}`;
  const grandTotalLines = wrapTextLines(
    mCtx,
    report.grandTotalUnitsDisplay,
    unitMaxWidth
  );
  const actualTotalHeight = Math.max(
    TOTAL_HEIGHT,
    grandTotalLines.length * 15 + 12
  );

  const totalLogicalHeight =
    PADDING_TOP +
    TITLE_HEIGHT +
    HEADER_HEIGHT +
    bodyHeight +
    actualTotalHeight +
    FOOTER_HEIGHT +
    PADDING_BOTTOM;

  const scale =
    totalLogicalHeight * 2 > MAX_CANVAS_HEIGHT
      ? Math.max(1, MAX_CANVAS_HEIGHT / totalLogicalHeight)
      : 2;
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(CANVAS_WIDTH * scale);
  canvas.height = Math.round(totalLogicalHeight * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Gagal menginisialisasi Canvas 2D.");
  }

  ctx.scale(scale, scale);

  // Latar putih bersih
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, CANVAS_WIDTH, totalLogicalHeight);

  // Judul Laporan
  let cursorY = PADDING_TOP;
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.fillStyle = "#111827";
  ctx.font = `700 18px ${FONT_FAMILY}`;
  const titleText = `${report.reportTitle} `;
  ctx.fillText(titleText, PADDING_X, cursorY + 14);
  const titleWidth = ctx.measureText(titleText).width;

  ctx.font = `italic 400 15px ${FONT_FAMILY}`;
  ctx.fillStyle = "#4b5563";
  ctx.fillText(
    `(Last update ${report.lastUpdateLabel})`,
    PADDING_X + titleWidth,
    cursorY + 14
  );

  cursorY += TITLE_HEIGHT;

  // Header Tabel 12 Kolom
  const tableWidth = COLUMNS.reduce((sum, c) => sum + c.width, 0);
  ctx.fillStyle = "#0f7653";
  ctx.fillRect(PADDING_X, cursorY, tableWidth, HEADER_HEIGHT);

  let colX = PADDING_X;
  ctx.font = `600 11.5px ${FONT_FAMILY}`;
  ctx.fillStyle = "#FFFFFF";
  ctx.textAlign = "center";

  for (let i = 0; i < COLUMNS.length; i++) {
    const col = COLUMNS[i];
    const centerX = colX + col.width / 2;
    if (col.lines.length === 1) {
      ctx.fillText(col.lines[0], centerX, cursorY + HEADER_HEIGHT / 2);
    } else {
      ctx.fillText(col.lines[0], centerX, cursorY + HEADER_HEIGHT / 2 - 7);
      ctx.fillText(col.lines[1], centerX, cursorY + HEADER_HEIGHT / 2 + 7);
    }
    if (i > 0) {
      ctx.strokeStyle = "rgba(255, 255, 255, 0.28)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(colX + 0.5, cursorY);
      ctx.lineTo(colX + 0.5, cursorY + HEADER_HEIGHT);
      ctx.stroke();
    }
    colX += col.width;
  }

  ctx.strokeStyle = "#0b5e42";
  ctx.lineWidth = 1;
  ctx.strokeRect(PADDING_X + 0.5, cursorY + 0.5, tableWidth - 1, HEADER_HEIGHT - 1);

  cursorY += HEADER_HEIGHT;

  // Grup Kategori & Baris Data
  for (const group of preparedGroups) {
    const gh = group.groupHeight;
    ctx.fillStyle = "#e8f5f0";
    ctx.fillRect(PADDING_X, cursorY, tableWidth, gh);

    ctx.strokeStyle = "#d1d5db";
    ctx.lineWidth = 1;
    ctx.strokeRect(PADDING_X + 0.5, cursorY + 0.5, tableWidth - 1, gh - 1);

    ctx.fillStyle = "#0b5e42";
    ctx.font = `700 12px ${FONT_FAMILY}`;
    ctx.textAlign = "left";
    ctx.fillText(
      group.categoryName.toUpperCase(),
      PADDING_X + CELL_PAD_X,
      cursorY + gh / 2
    );

    if (group.hasSubtotal) {
      const unitColX = PADDING_X + COLUMNS[0].width + COLUMNS[1].width;
      ctx.font = `700 11.5px ${FONT_FAMILY}`;
      ctx.textAlign = "center";
      const totalSubH = group.subtotalLines.length * 15;
      let sy = cursorY + (gh - totalSubH) / 2 + 7.5;
      for (const line of group.subtotalLines) {
        ctx.fillText(line, unitColX + COLUMNS[2].width / 2, sy);
        sy += 15;
      }
    }

    cursorY += gh;

    for (const row of group.rows) {
      const rh = row.height;
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(PADDING_X, cursorY, tableWidth, rh);

      // Highlight Material Onsite < 100%
      const onsiteX =
        PADDING_X +
        COLUMNS[0].width +
        COLUMNS[1].width +
        COLUMNS[2].width +
        COLUMNS[3].width +
        COLUMNS[4].width +
        COLUMNS[5].width;
      if (row.isOnsiteWarn) {
        ctx.fillStyle = "#fff7ed";
        ctx.fillRect(onsiteX, cursorY, COLUMNS[6].width, rh);
      }

      // Highlight Status Risiko
      const riskX = tableWidth + PADDING_X - COLUMNS[11].width - COLUMNS[10].width;
      const riskPalette = RISK_STYLE_MAP[row.riskStatus];
      ctx.fillStyle = riskPalette.bg;
      ctx.fillRect(riskX, cursorY, COLUMNS[10].width, rh);

      // Border grid sel
      ctx.strokeStyle = "#d1d5db";
      ctx.lineWidth = 1;
      let gx = PADDING_X;
      for (let i = 0; i <= COLUMNS.length; i++) {
        ctx.beginPath();
        ctx.moveTo(gx + 0.5, cursorY);
        ctx.lineTo(gx + 0.5, cursorY + rh);
        ctx.stroke();
        if (i < COLUMNS.length) gx += COLUMNS[i].width;
      }
      ctx.beginPath();
      ctx.moveTo(PADDING_X, cursorY + rh + 0.5);
      ctx.lineTo(PADDING_X + tableWidth, cursorY + rh + 0.5);
      ctx.stroke();

      // Isi teks tiap kolom
      const centerY = cursorY + rh / 2;
      let cx = PADDING_X;

      const drawCentered = (text: string, width: number, color = "#111827", weight = "400") => {
        ctx.font = `${weight} 12px ${FONT_MONO}`;
        ctx.fillStyle = color;
        ctx.textAlign = "center";
        ctx.fillText(text, cx + width / 2, centerY);
      };

      const drawWrappedLeft = (
        lines: string[],
        width: number,
        color = "#111827",
        weight = "400"
      ) => {
        ctx.font = `${weight} 12px ${FONT_FAMILY}`;
        ctx.fillStyle = color;
        ctx.textAlign = "left";
        const totalTextHeight = lines.length * LINE_HEIGHT;
        let ly = cursorY + (rh - totalTextHeight) / 2 + LINE_HEIGHT / 2;
        for (const line of lines) {
          ctx.fillText(line, cx + CELL_PAD_X, ly);
          ly += LINE_HEIGHT;
        }
      };

      drawCentered(String(row.rowNumber), COLUMNS[0].width);
      cx += COLUMNS[0].width;

      // Gambar item pembelian + subteks proyek induk
      {
        const totalLeftH =
          row.itemLines.length * LINE_HEIGHT + row.subLines.length * 14 + 2;
        let ly = cursorY + (rh - totalLeftH) / 2 + LINE_HEIGHT / 2;
        ctx.textAlign = "left";
        ctx.font = `600 12px ${FONT_FAMILY}`;
        ctx.fillStyle = "#111827";
        for (const line of row.itemLines) {
          ctx.fillText(line, cx + CELL_PAD_X, ly);
          ly += LINE_HEIGHT;
        }
        ly += 1;
        ctx.font = `400 10.5px ${FONT_MONO}`;
        ctx.fillStyle = "#4b5563";
        for (const sLine of row.subLines) {
          ctx.fillText(sLine, cx + CELL_PAD_X, ly);
          ly += 14;
        }
      }
      cx += COLUMNS[1].width;

      {
        const totalUnitH = row.unitLines.length * 15;
        let uy = cursorY + (rh - totalUnitH) / 2 + 7.5;
        ctx.font = `500 11.5px ${FONT_FAMILY}`;
        ctx.fillStyle = row.unitLines[0] === "-" ? "#596370" : "#111827";
        ctx.textAlign = "center";
        for (const uLine of row.unitLines) {
          ctx.fillText(uLine, cx + COLUMNS[2].width / 2, uy);
          uy += 15;
        }
      }
      cx += COLUMNS[2].width;

      drawCentered(row.afceText, COLUMNS[3].width);
      cx += COLUMNS[3].width;

      drawCentered(row.prText, COLUMNS[4].width);
      cx += COLUMNS[4].width;

      drawCentered(row.poSpkText, COLUMNS[5].width);
      cx += COLUMNS[5].width;

      drawCentered(
        row.onsiteText,
        COLUMNS[6].width,
        row.isOnsiteWarn ? "#9a3412" : "#111827",
        row.isOnsiteWarn ? "700" : "500"
      );
      cx += COLUMNS[6].width;

      drawCentered(row.poDeadlineText, COLUMNS[7].width);
      cx += COLUMNS[7].width;

      drawCentered(row.matDeadlineText, COLUMNS[8].width);
      cx += COLUMNS[8].width;

      drawCentered(row.targetText, COLUMNS[9].width);
      cx += COLUMNS[9].width;

      drawCentered(row.riskStatus, COLUMNS[10].width, riskPalette.text, "700");
      cx += COLUMNS[10].width;

      drawWrappedLeft(row.remarkLines, COLUMNS[11].width, "#111827", "400");

      cursorY += rh;
    }
  }

  // Baris TOTAL
  ctx.fillStyle = "#f1f3f5";
  ctx.fillRect(PADDING_X, cursorY, tableWidth, actualTotalHeight);
  ctx.strokeStyle = "#76808f";
  ctx.lineWidth = 1;
  ctx.strokeRect(
    PADDING_X + 0.5,
    cursorY + 0.5,
    tableWidth - 1,
    actualTotalHeight - 1
  );

  const unitStartX = PADDING_X + COLUMNS[0].width + COLUMNS[1].width;
  const unitEndX = unitStartX + COLUMNS[2].width;
  ctx.beginPath();
  ctx.moveTo(unitStartX + 0.5, cursorY);
  ctx.lineTo(unitStartX + 0.5, cursorY + actualTotalHeight);
  ctx.moveTo(unitEndX + 0.5, cursorY);
  ctx.lineTo(unitEndX + 0.5, cursorY + actualTotalHeight);
  ctx.stroke();

  ctx.fillStyle = "#111827";
  ctx.font = `700 13px ${FONT_FAMILY}`;
  ctx.textAlign = "left";
  ctx.fillText("TOTAL", PADDING_X + CELL_PAD_X, cursorY + actualTotalHeight / 2);

  ctx.font = `700 11.5px ${FONT_FAMILY}`;
  ctx.textAlign = "center";
  {
    const totalValH = grandTotalLines.length * 15;
    let ty = cursorY + (actualTotalHeight - totalValH) / 2 + 7.5;
    for (const tLine of grandTotalLines) {
      ctx.fillText(tLine, unitStartX + COLUMNS[2].width / 2, ty);
      ty += 15;
    }
  }

  cursorY += actualTotalHeight;

  // Footer Metadata
  const filterNote =
    meta.filterLabels.length > 0 ? meta.filterLabels.join(" | ") : "Semua Proyek Aktif";
  const timeLabel = `${formatIDDate(meta.generatedAt, true)} ${formatWibTime(
    meta.generatedAt
  )} WIB`;
  ctx.font = `400 11px ${FONT_FAMILY}`;
  ctx.fillStyle = "#596370";
  ctx.textAlign = "left";
  ctx.fillText(
    `WM-Toolkit | Filter: ${filterNote}`,
    PADDING_X,
    cursorY + FOOTER_HEIGHT / 2 + 2
  );
  ctx.textAlign = "right";
  ctx.fillText(
    `Diambil pada ${timeLabel}`,
    PADDING_X + tableWidth,
    cursorY + FOOTER_HEIGHT / 2 + 2
  );

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error("Gagal mengonversi tabel menjadi gambar PNG."));
          return;
        }
        resolve(blob);
      },
      "image/png",
      1
    );
  });
}

export async function downloadWmSummaryPng(
  report: WmSummaryReport,
  meta: CapturePngMeta
): Promise<string> {
  const blob = await renderWmSummaryToPngBlob(report, meta);
  const fileName = `Summary-Project-WM-${formatDateStamp(meta.generatedAt)}.png`;
  triggerBlobDownload(blob, fileName);
  return fileName;
}

export async function copyWmSummaryPngToClipboard(
  report: WmSummaryReport,
  meta: CapturePngMeta
): Promise<{ copied: boolean; fallbackReason?: string }> {
  const blob = await renderWmSummaryToPngBlob(report, meta);
  if (
    typeof navigator === "undefined" ||
    !navigator.clipboard ||
    typeof navigator.clipboard.write !== "function" ||
    typeof ClipboardItem === "undefined"
  ) {
    return {
      copied: false,
      fallbackReason:
        "Browser ini tidak mendukung salin gambar ke clipboard. Gunakan tombol Unduh PNG.",
    };
  }

  try {
    await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
    return { copied: true };
  } catch (err) {
    console.error("Gagal menyalin PNG ke clipboard:", err);
    return {
      copied: false,
      fallbackReason:
        "Izin clipboard gambar ditolak oleh browser. Gunakan tombol Unduh PNG sebagai alternatif.",
    };
  }
}
