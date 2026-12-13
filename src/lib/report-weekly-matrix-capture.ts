import { formatIDDate, formatWibDateStamp, formatWibTime } from "@/lib/utils";
import { triggerBlobDownload } from "@/lib/xlsx-writer";
import {
  exportCanvasToPdfFile,
  type RenderedReportCanvas,
} from "@/lib/report-pdf-utils";
import type {
  WeeklyMatrixReport,
  WeeklyMatrixRow,
  WeeklyMatrixStatus,
} from "@/lib/report-wm-weekly-matrix-utils";

export interface WeeklyMatrixCaptureMeta {
  generatedAt: Date;
  filterLabels: string[];
}

const CANVAS_WIDTH = 1600;
const PADDING_X = 24;
const PADDING_TOP = 20;
const PADDING_BOTTOM = 20;
const BANNER_HEIGHT = 54;
const TABLE_HEADER_HEIGHT = 48;
const GROUP_ROW_HEIGHT = 28;
const FOOTER_HEIGHT = 28;
const CELL_PAD_X = 6;
const LINE_HEIGHT = 14;
const MIN_ITEM_HEIGHT = 40;
const MAX_CANVAS_HEIGHT = 14000;

const FONT_FAMILY = '"Plus Jakarta Sans", "Segoe UI", system-ui, sans-serif';
const FONT_MONO = '"IBM Plex Mono", "Consolas", ui-monospace, monospace';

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

const STATUS_PALETTE: Record<
  WeeklyMatrixStatus,
  { bg: string; text: string }
> = {
  Done: { bg: "#dcfce7", text: "#166534" },
  WIP: { bg: "#fff7ed", text: "#9a3412" },
  Hold: { bg: "#fee2e2", text: "#b91c1c" },
  "Not yet": { bg: "#f1f5f9", text: "#374151" },
};

function formatMatrixNumber(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "-";
  }
  return new Intl.NumberFormat("id-ID", {
    maximumFractionDigits: 3,
  }).format(value);
}

function formatMatrixPercent(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "-";
  }
  return `${value}%`;
}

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
    if (currentLine) result.push(currentLine);
  }

  return result.length > 0 ? result : ["-"];
}

interface MatrixColumnLayout {
  tableWidth: number;
  noW: number;
  workW: number;
  uoW: number;
  uomW: number;
  planQtyW: number;
  planRealW: number;
  weekW: number;
  weekCount: number;
  monthTotalW: number;
  toDateW: number;
  achievW: number;
  statusW: number;
  targetW: number;
  remarksW: number;
}

function buildColumnLayout(weekCount: number): MatrixColumnLayout {
  const tableWidth = CANVAS_WIDTH - PADDING_X * 2;
  const noW = 36;
  const workW = 236;
  const uoW = 72;
  const uomW = 60;
  const planQtyW = 74;
  const planRealW = 64;
  const weekW = weekCount >= 5 ? 68 : 78;
  const monthTotalW = 70;
  const toDateW = 74;
  const achievW = 58;
  const statusW = 76;
  const targetW = 84;

  const fixedSum =
    noW +
    workW +
    uoW +
    uomW +
    planQtyW +
    planRealW +
    weekCount * weekW +
    monthTotalW +
    toDateW +
    achievW * 3 +
    statusW +
    targetW;

  const remarksW = Math.max(160, tableWidth - fixedSum);

  return {
    tableWidth: fixedSum + remarksW,
    noW,
    workW,
    uoW,
    uomW,
    planQtyW,
    planRealW,
    weekW,
    weekCount,
    monthTotalW,
    toDateW,
    achievW,
    statusW,
    targetW,
    remarksW,
  };
}

interface PreparedMatrixItem {
  row: WeeklyMatrixRow;
  workLines: string[];
  remarkLines: string[];
  height: number;
}

interface PreparedMatrixGroup {
  title: string;
  items: PreparedMatrixItem[];
}

export async function renderWeeklyMatrixToCanvas(
  report: WeeklyMatrixReport,
  meta: WeeklyMatrixCaptureMeta
): Promise<RenderedReportCanvas> {
  if (typeof document === "undefined") {
    throw new Error("Fitur tangkapan gambar hanya tersedia di browser.");
  }
  if (document.fonts?.ready) {
    await document.fonts.ready;
  }

  const measureCanvas = document.createElement("canvas");
  const mCtx = measureCanvas.getContext("2d");
  if (!mCtx) {
    throw new Error("Context Canvas 2D tidak tersedia.");
  }

  const weeks = report.weeks;
  const layout = buildColumnLayout(weeks.length);
  const workMaxW = layout.workW - CELL_PAD_X * 2;
  const remMaxW = layout.remarksW - CELL_PAD_X * 2;

  const preparedGroups: PreparedMatrixGroup[] = [];
  let bodyHeight = 0;

  for (const group of report.groups) {
    bodyHeight += GROUP_ROW_HEIGHT;
    const items: PreparedMatrixItem[] = [];
    for (const row of group.rows) {
      mCtx.font = `500 11px ${FONT_FAMILY}`;
      const workLines = wrapTextLines(mCtx, row.workItemName, workMaxW);
      mCtx.font = `400 10.5px ${FONT_FAMILY}`;
      const remarkLines = wrapTextLines(mCtx, row.remarks || "-", remMaxW);
      const rawH = Math.max(
        MIN_ITEM_HEIGHT,
        Math.max(workLines.length, remarkLines.length) * LINE_HEIGHT + 14
      );
      const evenH = rawH % 2 === 0 ? rawH : rawH + 1;
      bodyHeight += evenH;
      items.push({ row, workLines, remarkLines, height: evenH });
    }
    preparedGroups.push({ title: group.title, items });
  }

  if (preparedGroups.length === 0) {
    bodyHeight = 72;
  }

  const totalLogicalHeight =
    PADDING_TOP +
    BANNER_HEIGHT +
    12 +
    TABLE_HEADER_HEIGHT +
    bodyHeight +
    14 +
    FOOTER_HEIGHT +
    PADDING_BOTTOM;

  const logicalWidth = layout.tableWidth + PADDING_X * 2;
  const scale =
    totalLogicalHeight * 2 > MAX_CANVAS_HEIGHT
      ? Math.max(0.5, Math.min(2, MAX_CANVAS_HEIGHT / totalLogicalHeight))
      : 2;

  const canvas = document.createElement("canvas");
  canvas.width = Math.round(logicalWidth * scale);
  canvas.height = Math.min(
    MAX_CANVAS_HEIGHT,
    Math.round(totalLogicalHeight * scale)
  );
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Gagal menginisialisasi Canvas 2D.");
  }

  ctx.scale(scale, scale);

  // Latar putih bersih untuk ekspor dokumen
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, logicalWidth, totalLogicalHeight);

  let cy = PADDING_TOP;
  const safeBreakYs: number[] = [];

  // 1. Banner Header Utama
  ctx.fillStyle = "#0f7653";
  ctx.fillRect(PADDING_X, cy, layout.tableWidth, BANNER_HEIGHT);

  ctx.fillStyle = "#FFFFFF";
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.font = `700 16px ${FONT_FAMILY}`;
  ctx.fillText(
    `Project Water Management ${report.companyCode} :`,
    PADDING_X + 14,
    cy + 19
  );

  ctx.fillStyle = "#d1fae5";
  ctx.font = `500 11.5px ${FONT_FAMILY}`;
  ctx.fillText(
    `${report.companyName} | Periode ${report.monthLabel}`,
    PADDING_X + 14,
    cy + 38
  );

  ctx.textAlign = "right";
  ctx.fillStyle = "#FFFFFF";
  ctx.font = `600 12px ${FONT_FAMILY}`;
  ctx.fillText(
    `Last update : ${report.lastUpdateLabel}`,
    PADDING_X + layout.tableWidth - 14,
    cy + 19
  );
  if (report.activeWeek) {
    ctx.fillStyle = "#d1fae5";
    ctx.font = `500 11px ${FONT_FAMILY}`;
    ctx.fillText(
      `Minggu aktif: ${report.activeWeek.weekName} (${formatIDDate(
        report.activeWeek.startDate,
        true
      )} sampai ${formatIDDate(report.activeWeek.endDate, true)})`,
      PADDING_X + layout.tableWidth - 14,
      cy + 38
    );
  }

  cy += BANNER_HEIGHT + 12;

  // 2. Header Tabel 2 Tingkat
  const monthNameOnly =
    report.monthLabel.split(" ")[0] ||
    MATRIX_MONTHS_SHORT[report.month - 1] ||
    "Bulan";
  const monthShortLabel =
    MATRIX_MONTHS_SHORT[report.month - 1] ?? monthNameOnly.slice(0, 3);

  ctx.fillStyle = "#0f7653";
  ctx.fillRect(PADDING_X, cy, layout.tableWidth, TABLE_HEADER_HEIGHT);

  const halfHdrH = TABLE_HEADER_HEIGHT / 2;
  const weeksStartX =
    PADDING_X +
    layout.noW +
    layout.workW +
    layout.uoW +
    layout.uomW +
    layout.planQtyW +
    layout.planRealW;
  const weeksTotalW = layout.weekCount * layout.weekW;
  const monthTotalX = weeksStartX + weeksTotalW;
  const toDateX = monthTotalX + layout.monthTotalW;
  const achievStartX = toDateX + layout.toDateW;
  const achievTotalW = layout.achievW * 3;
  const statusX = achievStartX + achievTotalW;
  const targetX = statusX + layout.statusW;
  const remarksX = targetX + layout.targetW;

  // Sorot kolom minggu aktif dan kolom MI pada sub-header
  weeks.forEach((w, idx) => {
    if (w.weekOrder === report.activeWeekOrder) {
      ctx.fillStyle = "#1e3a5f";
      ctx.fillRect(
        weeksStartX + idx * layout.weekW,
        cy + halfHdrH,
        layout.weekW,
        halfHdrH
      );
    }
  });
  ctx.fillStyle = "#1e3a5f";
  ctx.fillRect(achievStartX, cy + halfHdrH, layout.achievW, halfHdrH);

  // Garis pemisah header
  ctx.strokeStyle = "rgba(255, 255, 255, 0.3)";
  ctx.lineWidth = 1;

  const drawVerticalHdrLine = (x: number, yStart = cy) => {
    ctx.beginPath();
    ctx.moveTo(x + 0.5, yStart);
    ctx.lineTo(x + 0.5, cy + TABLE_HEADER_HEIGHT);
    ctx.stroke();
  };

  let curX = PADDING_X;
  const singleCols: Array<{ label: string; width: number }> = [
    { label: "No", width: layout.noW },
    { label: "Pekerjaan", width: layout.workW },
    { label: "UO", width: layout.uoW },
    { label: "UoM", width: layout.uomW },
    { label: "Plan Qty", width: layout.planQtyW },
    { label: "Plan/Real", width: layout.planRealW },
  ];

  ctx.fillStyle = "#FFFFFF";
  ctx.textBaseline = "middle";
  ctx.textAlign = "center";

  for (const col of singleCols) {
    ctx.font = `600 11px ${FONT_FAMILY}`;
    ctx.fillText(col.label, curX + col.width / 2, cy + TABLE_HEADER_HEIGHT / 2);
    curX += col.width;
    drawVerticalHdrLine(curX);
  }

  // Grup kolom Minggu bulan terpilih
  if (layout.weekCount > 0) {
    ctx.font = `600 11px ${FONT_FAMILY}`;
    ctx.fillText(monthNameOnly, weeksStartX + weeksTotalW / 2, cy + halfHdrH / 2);
    ctx.beginPath();
    ctx.moveTo(weeksStartX, cy + halfHdrH + 0.5);
    ctx.lineTo(weeksStartX + weeksTotalW, cy + halfHdrH + 0.5);
    ctx.stroke();

    weeks.forEach((w, idx) => {
      const wx = weeksStartX + idx * layout.weekW;
      ctx.font = `600 10.5px ${FONT_FAMILY}`;
      ctx.fillText(w.weekName, wx + layout.weekW / 2, cy + halfHdrH + halfHdrH / 2);
      if (idx > 0) {
        drawVerticalHdrLine(wx, cy + halfHdrH);
      }
    });
  }
  drawVerticalHdrLine(monthTotalX);

  ctx.font = `600 11px ${FONT_FAMILY}`;
  ctx.fillText(
    monthShortLabel,
    monthTotalX + layout.monthTotalW / 2,
    cy + TABLE_HEADER_HEIGHT / 2
  );
  drawVerticalHdrLine(toDateX);

  ctx.fillText("To Date", toDateX + layout.toDateW / 2, cy + TABLE_HEADER_HEIGHT / 2);
  drawVerticalHdrLine(achievStartX);

  // Grup kolom Achiev. (%)
  ctx.fillText("Achiev. (%)", achievStartX + achievTotalW / 2, cy + halfHdrH / 2);
  ctx.beginPath();
  ctx.moveTo(achievStartX, cy + halfHdrH + 0.5);
  ctx.lineTo(achievStartX + achievTotalW, cy + halfHdrH + 0.5);
  ctx.stroke();

  const achievSubLabels = ["MI", "s.d MI", "YTD"];
  achievSubLabels.forEach((lbl, idx) => {
    const ax = achievStartX + idx * layout.achievW;
    ctx.font = `600 10.5px ${FONT_FAMILY}`;
    ctx.fillText(lbl, ax + layout.achievW / 2, cy + halfHdrH + halfHdrH / 2);
    if (idx > 0) {
      drawVerticalHdrLine(ax, cy + halfHdrH);
    }
  });
  drawVerticalHdrLine(statusX);

  ctx.font = `600 11px ${FONT_FAMILY}`;
  ctx.fillText("Status", statusX + layout.statusW / 2, cy + TABLE_HEADER_HEIGHT / 2);
  drawVerticalHdrLine(targetX);

  const targetLines = wrapTextLines(ctx, "Target selesai", layout.targetW - 8);
  if (targetLines.length <= 1) {
    ctx.fillText("Target selesai", targetX + layout.targetW / 2, cy + TABLE_HEADER_HEIGHT / 2);
  } else {
    ctx.fillText(targetLines[0], targetX + layout.targetW / 2, cy + TABLE_HEADER_HEIGHT / 2 - 7);
    ctx.fillText(targetLines[1], targetX + layout.targetW / 2, cy + TABLE_HEADER_HEIGHT / 2 + 7);
  }
  drawVerticalHdrLine(remarksX);

  ctx.fillText("Remarks", remarksX + layout.remarksW / 2, cy + TABLE_HEADER_HEIGHT / 2);

  ctx.strokeStyle = "#0b5e42";
  ctx.strokeRect(
    PADDING_X + 0.5,
    cy + 0.5,
    layout.tableWidth - 1,
    TABLE_HEADER_HEIGHT - 1
  );

  cy += TABLE_HEADER_HEIGHT;

  // 3. Isi Tabel
  const colEdges: number[] = [
    PADDING_X,
    PADDING_X + layout.noW,
    PADDING_X + layout.noW + layout.workW,
    PADDING_X + layout.noW + layout.workW + layout.uoW,
    PADDING_X + layout.noW + layout.workW + layout.uoW + layout.uomW,
    PADDING_X +
      layout.noW +
      layout.workW +
      layout.uoW +
      layout.uomW +
      layout.planQtyW,
    weeksStartX,
    ...weeks.map((_, idx) => weeksStartX + (idx + 1) * layout.weekW),
    toDateX,
    achievStartX,
    achievStartX + layout.achievW,
    achievStartX + layout.achievW * 2,
    statusX,
    targetX,
    remarksX,
    PADDING_X + layout.tableWidth,
  ];

  const colPlanRealX =
    PADDING_X +
    layout.noW +
    layout.workW +
    layout.uoW +
    layout.uomW +
    layout.planQtyW;

  if (preparedGroups.length === 0) {
    ctx.fillStyle = "#f8fafc";
    ctx.fillRect(PADDING_X, cy, layout.tableWidth, 72);
    ctx.strokeStyle = "#cbd5e1";
    ctx.strokeRect(PADDING_X + 0.5, cy + 0.5, layout.tableWidth - 1, 71);
    ctx.fillStyle = "#475569";
    ctx.font = `500 12px ${FONT_FAMILY}`;
    ctx.textAlign = "center";
    ctx.fillText(
      "Tidak ada data pekerjaan untuk periode dan filter yang dipilih.",
      PADDING_X + layout.tableWidth / 2,
      cy + 36
    );
    cy += 72;
    safeBreakYs.push(cy);
  } else {
    for (const group of preparedGroups) {
      // Baris header grup proyek
      ctx.fillStyle = "#dcebf7";
      ctx.fillRect(PADDING_X, cy, layout.tableWidth, GROUP_ROW_HEIGHT);
      ctx.strokeStyle = "#94a3b8";
      ctx.strokeRect(
        PADDING_X + 0.5,
        cy + 0.5,
        layout.tableWidth - 1,
        GROUP_ROW_HEIGHT - 1
      );
      ctx.fillStyle = "#1e3a5f";
      ctx.font = `700 11.5px ${FONT_FAMILY}`;
      ctx.textAlign = "left";
      ctx.fillText(group.title, PADDING_X + 10, cy + GROUP_ROW_HEIGHT / 2);
      cy += GROUP_ROW_HEIGHT;

      for (const item of group.items) {
        const { row, workLines, remarkLines, height: itemH } = item;
        const halfH = itemH / 2;
        const yPlan = cy;
        const yReal = cy + halfH;

        // Latar dasar baris
        ctx.fillStyle = "#FFFFFF";
        ctx.fillRect(PADDING_X, yPlan, layout.tableWidth, itemH);

        // Latar sub-kolom Plan/Real
        ctx.fillStyle = "#f8fafc";
        ctx.fillRect(colPlanRealX, yPlan, layout.planRealW, halfH);
        ctx.fillStyle = "#ecfdf5";
        ctx.fillRect(colPlanRealX, yReal, layout.planRealW, halfH);

        // Latar highlight minggu aktif (MI)
        weeks.forEach((w, idx) => {
          if (w.weekOrder === report.activeWeekOrder) {
            ctx.fillStyle = "#fef9c3";
            ctx.fillRect(
              weeksStartX + idx * layout.weekW,
              yPlan,
              layout.weekW,
              itemH
            );
          }
        });

        // Latar Status
        const statusPal = STATUS_PALETTE[row.status];
        ctx.fillStyle = statusPal.bg;
        ctx.fillRect(statusX, yPlan, layout.statusW, itemH);

        // Garis kisi vertikal penuh pada item
        ctx.strokeStyle = "#cbd5e1";
        ctx.lineWidth = 1;
        for (const gx of colEdges) {
          ctx.beginPath();
          ctx.moveTo(gx + 0.5, yPlan);
          ctx.lineTo(gx + 0.5, yPlan + itemH);
          ctx.stroke();
        }

        // Garis pemisah horizontal antara Plan dan Real (hanya pada kolom Plan/Real hingga To Date)
        ctx.strokeStyle = "#e2e8f0";
        ctx.beginPath();
        ctx.moveTo(colPlanRealX, yReal + 0.5);
        ctx.lineTo(achievStartX, yReal + 0.5);
        ctx.stroke();

        // Garis pembatas bawah item
        ctx.strokeStyle = "#94a3b8";
        ctx.beginPath();
        ctx.moveTo(PADDING_X, yPlan + itemH + 0.5);
        ctx.lineTo(PADDING_X + layout.tableWidth, yPlan + itemH + 0.5);
        ctx.stroke();

        // Teks kolom merge vertikal (No, Pekerjaan, UO, UoM, Plan Qty)
        const midItemY = yPlan + itemH / 2;
        let xCursor = PADDING_X;

        ctx.textAlign = "center";
        ctx.fillStyle = "#475569";
        ctx.font = `500 11px ${FONT_MONO}`;
        ctx.fillText(String(row.rowNumber), xCursor + layout.noW / 2, midItemY);
        xCursor += layout.noW;

        // Pekerjaan wrapped
        {
          const textH = workLines.length * LINE_HEIGHT;
          let ly = yPlan + (itemH - textH) / 2 + LINE_HEIGHT / 2;
          ctx.textAlign = "left";
          ctx.fillStyle = "#0f172a";
          ctx.font = `500 11px ${FONT_FAMILY}`;
          for (const line of workLines) {
            ctx.fillText(line, xCursor + CELL_PAD_X, ly);
            ly += LINE_HEIGHT;
          }
        }
        xCursor += layout.workW;

        ctx.textAlign = "center";
        ctx.fillStyle = "#334155";
        ctx.font = `500 10.5px ${FONT_MONO}`;
        ctx.fillText(row.uo || "-", xCursor + layout.uoW / 2, midItemY);
        xCursor += layout.uoW;

        ctx.fillStyle = "#475569";
        ctx.font = `400 10.5px ${FONT_FAMILY}`;
        ctx.fillText(row.uom || "-", xCursor + layout.uomW / 2, midItemY);
        xCursor += layout.uomW;

        ctx.textAlign = "right";
        ctx.fillStyle = "#0f172a";
        ctx.font = `600 11px ${FONT_MONO}`;
        ctx.fillText(
          formatMatrixNumber(row.planQty),
          xCursor + layout.planQtyW - CELL_PAD_X,
          midItemY
        );

        // Label Plan / Real
        ctx.textAlign = "center";
        ctx.fillStyle = "#475569";
        ctx.font = `600 10px ${FONT_FAMILY}`;
        ctx.fillText("Plan", colPlanRealX + layout.planRealW / 2, yPlan + halfH / 2);
        ctx.fillStyle = "#065f46";
        ctx.font = `700 10px ${FONT_FAMILY}`;
        ctx.fillText("Real", colPlanRealX + layout.planRealW / 2, yReal + halfH / 2);

        // Kolom minggu bulan terpilih
        weeks.forEach((w, idx) => {
          const cell = row.weeks[idx];
          const cellRightX = weeksStartX + (idx + 1) * layout.weekW - CELL_PAD_X;
          const isHighlight = w.weekOrder === report.activeWeekOrder;
          ctx.textAlign = "right";
          ctx.fillStyle = isHighlight ? "#111827" : "#334155";
          ctx.font = `${isHighlight ? 600 : 400} 10.5px ${FONT_MONO}`;
          ctx.fillText(
            formatMatrixNumber(cell?.plan),
            cellRightX,
            yPlan + halfH / 2
          );
          ctx.fillStyle = isHighlight ? "#065f46" : "#0f172a";
          ctx.font = `600 10.5px ${FONT_MONO}`;
          ctx.fillText(
            formatMatrixNumber(cell?.real),
            cellRightX,
            yReal + halfH / 2
          );
        });

        // Bulan total & To Date
        ctx.textAlign = "right";
        ctx.fillStyle = "#334155";
        ctx.font = `500 10.5px ${FONT_MONO}`;
        ctx.fillText(
          formatMatrixNumber(row.monthPlan),
          monthTotalX + layout.monthTotalW - CELL_PAD_X,
          yPlan + halfH / 2
        );
        ctx.fillText(
          formatMatrixNumber(row.toDatePlan),
          toDateX + layout.toDateW - CELL_PAD_X,
          yPlan + halfH / 2
        );
        ctx.fillStyle = "#0f172a";
        ctx.font = `700 10.5px ${FONT_MONO}`;
        ctx.fillText(
          formatMatrixNumber(row.monthReal),
          monthTotalX + layout.monthTotalW - CELL_PAD_X,
          yReal + halfH / 2
        );
        ctx.fillText(
          formatMatrixNumber(row.toDateReal),
          toDateX + layout.toDateW - CELL_PAD_X,
          yReal + halfH / 2
        );

        // Achiev. (%)
        const achievValues = [row.achievMi, row.achievSdMi, row.achievYtd];
        achievValues.forEach((val, idx) => {
          const ax = achievStartX + idx * layout.achievW;
          ctx.textAlign = "center";
          ctx.fillStyle = val === null ? "#64748b" : "#0f172a";
          ctx.font = `${val === null ? 400 : 600} 10.5px ${FONT_MONO}`;
          ctx.fillText(
            formatMatrixPercent(val),
            ax + layout.achievW / 2,
            midItemY
          );
        });

        // Status
        ctx.textAlign = "center";
        ctx.fillStyle = statusPal.text;
        ctx.font = `700 10.5px ${FONT_FAMILY}`;
        ctx.fillText(row.status, statusX + layout.statusW / 2, midItemY);

        // Target selesai
        ctx.fillStyle = "#334155";
        ctx.font = `500 10.5px ${FONT_MONO}`;
        ctx.fillText(
          row.targetEndDateLabel || "-",
          targetX + layout.targetW / 2,
          midItemY
        );

        // Remarks wrapped
        {
          const textH = remarkLines.length * LINE_HEIGHT;
          let ly = yPlan + (itemH - textH) / 2 + LINE_HEIGHT / 2;
          ctx.textAlign = "left";
          ctx.fillStyle = row.remarks ? "#0f172a" : "#64748b";
          ctx.font = `400 10.5px ${FONT_FAMILY}`;
          for (const line of remarkLines) {
            ctx.fillText(line, remarksX + CELL_PAD_X, ly);
            ly += LINE_HEIGHT;
          }
        }

        cy += itemH;
        safeBreakYs.push(cy);
      }
    }
  }

  cy += 14;

  // 4. Footer
  const filterNote =
    meta.filterLabels.length > 0
      ? meta.filterLabels.join(" | ")
      : "Semua Proyek Aktif";
  const timeLabel = `${formatIDDate(meta.generatedAt, true)} ${formatWibTime(
    meta.generatedAt
  )} WIB`;
  const rightText = `Diambil pada ${timeLabel}`;
  ctx.font = `400 11px ${FONT_FAMILY}`;
  ctx.fillStyle = "#596370";
  const rightW = ctx.measureText(rightText).width;
  const maxLeftW = Math.max(120, layout.tableWidth - rightW - 24);
  let leftText = `WM-Toolkit Matriks Mingguan | Filter: ${filterNote}`;
  if (ctx.measureText(leftText).width > maxLeftW) {
    while (
      leftText.length > 16 &&
      ctx.measureText(`${leftText}...`).width > maxLeftW
    ) {
      leftText = leftText.slice(0, -1);
    }
    leftText = `${leftText}...`;
  }
  ctx.textAlign = "left";
  ctx.fillText(leftText, PADDING_X, cy + FOOTER_HEIGHT / 2);
  ctx.textAlign = "right";
  ctx.fillText(rightText, PADDING_X + layout.tableWidth, cy + FOOTER_HEIGHT / 2);
  safeBreakYs.push(totalLogicalHeight);

  return {
    canvas,
    logicalWidth,
    logicalHeight: totalLogicalHeight,
    scale,
    safeBreakYs,
  };
}

export async function renderWeeklyMatrixToPngBlob(
  report: WeeklyMatrixReport,
  meta: WeeklyMatrixCaptureMeta
): Promise<Blob> {
  const { canvas } = await renderWeeklyMatrixToCanvas(report, meta);
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(
            new Error("Gagal mengonversi Matriks Mingguan menjadi gambar PNG.")
          );
          return;
        }
        resolve(blob);
      },
      "image/png",
      1
    );
  });
}

export async function downloadWeeklyMatrixPng(
  report: WeeklyMatrixReport,
  meta: WeeklyMatrixCaptureMeta
): Promise<string> {
  const blob = await renderWeeklyMatrixToPngBlob(report, meta);
  const fileName = `Matriks-Mingguan-WM-${formatWibDateStamp(meta.generatedAt)}.png`;
  triggerBlobDownload(blob, fileName);
  return fileName;
}

export async function copyWeeklyMatrixPng(
  report: WeeklyMatrixReport,
  meta: WeeklyMatrixCaptureMeta
): Promise<void> {
  const blob = await renderWeeklyMatrixToPngBlob(report, meta);
  if (
    typeof navigator === "undefined" ||
    !navigator.clipboard ||
    typeof navigator.clipboard.write !== "function" ||
    typeof ClipboardItem === "undefined"
  ) {
    throw new Error(
      "Browser ini tidak mendukung salin gambar ke clipboard. Gunakan tombol Unduh PNG sebagai alternatif."
    );
  }

  try {
    await navigator.clipboard.write([
      new ClipboardItem({ "image/png": blob }),
    ]);
  } catch (err) {
    console.error("Gagal menyalin PNG Matriks Mingguan ke clipboard:", err);
    throw new Error(
      "Izin clipboard gambar ditolak oleh browser. Gunakan tombol Unduh PNG sebagai alternatif."
    );
  }
}

export async function downloadWeeklyMatrixPdf(
  report: WeeklyMatrixReport,
  meta: WeeklyMatrixCaptureMeta
): Promise<string> {
  const rendered = await renderWeeklyMatrixToCanvas(report, meta);
  const fileName = `Matriks-Mingguan-WM-${formatWibDateStamp(meta.generatedAt)}.pdf`;
  return exportCanvasToPdfFile({ rendered, fileName });
}
