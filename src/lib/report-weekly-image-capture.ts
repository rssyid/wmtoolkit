import { formatIDDate, formatWibDateStamp, formatWibTime } from "@/lib/utils";
import { triggerBlobDownload } from "@/lib/xlsx-writer";
import {
  exportCanvasToPdfFile,
  type RenderedReportCanvas,
} from "@/lib/report-pdf-utils";
import {
  formatProgressPercent,
  formatWorkVolumeNumber,
  type WeeklyDocFlag,
  type WeeklyExecutionStatus,
  type WeeklyOutlookReport,
} from "@/lib/report-weekly-outlook-utils";
import type { WeeklyOutlookStatus } from "@/types";

export interface WeeklyCapturePngMeta {
  generatedAt: Date;
  filterLabels: string[];
}

const CANVAS_WIDTH = 1600;
const PADDING_X = 24;
const PADDING_TOP = 20;
const PADDING_BOTTOM = 20;
const BANNER_HEIGHT = 44;
const KPI_SECTION_HEIGHT = 178;
const SECTION_TITLE_HEIGHT = 30;
const TABLE_HEADER_HEIGHT = 46;
const FOOTER_HEIGHT = 28;
const CELL_PAD_X = 7;
const CELL_PAD_Y = 7;
const LINE_HEIGHT = 15;
const MIN_ROW_HEIGHT = 32;
const MAX_CANVAS_HEIGHT = 14000;

const FONT_FAMILY = '"Plus Jakarta Sans", "Segoe UI", system-ui, sans-serif';
const FONT_MONO = '"IBM Plex Mono", "Consolas", ui-monospace, monospace';

const COLUMNS = [
  { label: "No", width: 38 },
  { label: "Kategori", width: 132 },
  { label: "Project ID", width: 108 },
  { label: "Project", width: 230 },
  { label: "UoM", width: 66 },
  { label: "Item Kerja", width: 72 },
  { label: "Release AR", width: 66 },
  { label: "PO", width: 54 },
  { label: "SPK", width: 54 },
  { label: "Target Completion", width: 92 },
  { label: "Status", width: 68 },
  { label: "Last Week", width: 72 },
  { label: "This Week", width: 72 },
  { label: "Outlook", width: 130 },
  { label: "Keterangan Singkat", width: 298 },
] as const;

const ATT_COLUMNS = [
  { label: "No", width: 42 },
  { label: "Project", width: 260 },
  { label: "Target", width: 94 },
  { label: "Progress", width: 94 },
  { label: "Outlook", width: 150 },
  { label: "Issue", width: 410 },
  { label: "Corrective Action", width: 502 },
] as const;

const OUTLOOK_PALETTE: Record<
  WeeklyOutlookStatus,
  { bg: string; border: string; text: string; dot: string }
> = {
  Selesai: { bg: "#ecfdf5", border: "#a7f3d0", text: "#0f6a49", dot: "#059669" },
  "On Target": { bg: "#fff7ed", border: "#fed7aa", text: "#9a3412", dot: "#d97706" },
  "Potensi Carry Forward": {
    bg: "#fef2f2",
    border: "#fecaca",
    text: "#b91c1c",
    dot: "#dc2626",
  },
};

const EXEC_PALETTE: Record<WeeklyExecutionStatus, { bg: string; text: string }> = {
  Done: { bg: "#ecfdf5", text: "#0f6a49" },
  WIP: { bg: "#fff7ed", text: "#9a3412" },
  "Not Yet": { bg: "#f1f5f9", text: "#334155" },
  Hold: { bg: "#fef2f2", text: "#b91c1c" },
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

function drawCheckVector(ctx: CanvasRenderingContext2D, cx: number, cy: number) {
  ctx.save();
  ctx.strokeStyle = "#0f6a49";
  ctx.lineWidth = 2.1;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(cx - 5, cy);
  ctx.lineTo(cx - 1.5, cy + 4);
  ctx.lineTo(cx + 5.5, cy - 4);
  ctx.stroke();
  ctx.restore();
}

function drawDocFlag(
  ctx: CanvasRenderingContext2D,
  flag: WeeklyDocFlag,
  x: number,
  y: number,
  w: number,
  h: number
) {
  const cx = x + w / 2;
  const cy = y + h / 2;
  if (flag === "done") {
    drawCheckVector(ctx, cx, cy);
    return;
  }
  if (flag === "wip") {
    const bw = 34;
    const bh = 18;
    ctx.fillStyle = "#fff7ed";
    ctx.fillRect(cx - bw / 2, cy - bh / 2, bw, bh);
    ctx.strokeStyle = "#fed7aa";
    ctx.lineWidth = 1;
    ctx.strokeRect(cx - bw / 2 + 0.5, cy - bh / 2 + 0.5, bw - 1, bh - 1);
    ctx.fillStyle = "#9a3412";
    ctx.font = `700 10px ${FONT_FAMILY}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("WIP", cx, cy);
    return;
  }
  ctx.fillStyle = "#596370";
  ctx.font = `400 12px ${FONT_FAMILY}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("-", cx, cy);
}

export async function renderWeeklyOutlookToCanvas(
  report: WeeklyOutlookReport,
  meta: WeeklyCapturePngMeta
): Promise<RenderedReportCanvas> {
  if (typeof document === "undefined") {
    throw new Error("Fitur capture gambar hanya tersedia di browser.");
  }
  if (document.fonts?.ready) {
    await document.fonts.ready;
  }

  const measureCanvas = document.createElement("canvas");
  const mCtx = measureCanvas.getContext("2d");
  if (!mCtx) {
    throw new Error("Context Canvas 2D tidak tersedia.");
  }

  // Hitung tinggi tiap baris tabel detail
  const projMaxW = COLUMNS[3].width - CELL_PAD_X * 2;
  const remMaxW = COLUMNS[14].width - CELL_PAD_X * 2;

  interface PreparedGroup {
    categoryName: string;
    projectCount: number;
    totalHeight: number;
    rows: Array<{
      raw: WeeklyOutlookReport["filteredGroups"][number]["rows"][number];
      projLines: string[];
      remLines: string[];
      height: number;
    }>;
  }

  let detailBodyHeight = 0;
  const preparedGroups: PreparedGroup[] = [];

  for (const group of report.filteredGroups) {
    let groupH = 0;
    const pRows: PreparedGroup["rows"] = [];
    for (const row of group.rows) {
      mCtx.font = `500 11.5px ${FONT_FAMILY}`;
      const projLines = wrapTextLines(mCtx, row.projectName, projMaxW);
      mCtx.font = `400 11px ${FONT_FAMILY}`;
      const remLines = wrapTextLines(mCtx, row.shortRemarks || "-", remMaxW);
      const rowH = Math.max(
        MIN_ROW_HEIGHT,
        Math.max(projLines.length, remLines.length) * LINE_HEIGHT + CELL_PAD_Y * 2
      );
      groupH += rowH;
      pRows.push({ raw: row, projLines, remLines, height: rowH });
    }
    detailBodyHeight += groupH;
    preparedGroups.push({
      categoryName: group.categoryName,
      projectCount: group.projectCount,
      totalHeight: groupH,
      rows: pRows,
    });
  }

  // Hitung tinggi tabel Perhatian Khusus
  const attProjMaxW = ATT_COLUMNS[1].width - CELL_PAD_X * 2;
  const attIssueMaxW = ATT_COLUMNS[5].width - CELL_PAD_X * 2;
  const attCaMaxW = ATT_COLUMNS[6].width - CELL_PAD_X * 2;

  const preparedAttention = report.attentionRows.map((row, idx) => {
    mCtx.font = `600 11.5px ${FONT_FAMILY}`;
    const projLines = wrapTextLines(mCtx, `${row.projectName} (${row.projectCode})`, attProjMaxW);
    mCtx.font = `400 11px ${FONT_FAMILY}`;
    const issueLines = wrapTextLines(mCtx, row.issueText || "-", attIssueMaxW);
    const caLines =
      row.correctiveActionItems.length > 0
        ? row.correctiveActionItems.flatMap((it) =>
            wrapTextLines(mCtx, `- ${it}`, attCaMaxW)
          )
        : ["-"];
    const height = Math.max(
      MIN_ROW_HEIGHT,
      Math.max(projLines.length, issueLines.length, caLines.length) * LINE_HEIGHT +
        CELL_PAD_Y * 2
    );
    return { idx: idx + 1, row, projLines, issueLines, caLines, height };
  });

  const attentionSectionHeight =
    preparedAttention.length > 0
      ? 16 +
        30 +
        28 +
        preparedAttention.reduce((sum, r) => sum + r.height, 0)
      : 0;

  const totalLogicalHeight =
    PADDING_TOP +
    BANNER_HEIGHT +
    12 +
    KPI_SECTION_HEIGHT +
    14 +
    SECTION_TITLE_HEIGHT +
    TABLE_HEADER_HEIGHT +
    detailBodyHeight +
    attentionSectionHeight +
    14 +
    FOOTER_HEIGHT +
    PADDING_BOTTOM;

  const scale =
    totalLogicalHeight * 2 > MAX_CANVAS_HEIGHT
      ? Math.max(0.5, Math.min(2, MAX_CANVAS_HEIGHT / totalLogicalHeight))
      : 2;

  const canvas = document.createElement("canvas");
  canvas.width = Math.round(CANVAS_WIDTH * scale);
  canvas.height = Math.min(MAX_CANVAS_HEIGHT, Math.round(totalLogicalHeight * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Gagal menginisialisasi Canvas 2D.");
  }

  ctx.scale(scale, scale);

  const tableWidth = COLUMNS.reduce((s, c) => s + c.width, 0);

  // Background putih
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, CANVAS_WIDTH, totalLogicalHeight);

  let cy = PADDING_TOP;
  const safeBreakYs: number[] = [];

  // 1. Banner Utama
  ctx.fillStyle = "#0f7653";
  ctx.fillRect(PADDING_X, cy, tableWidth, BANNER_HEIGHT);
  ctx.fillStyle = "#FFFFFF";
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.font = `700 17px ${FONT_FAMILY}`;
  ctx.fillText(report.reportTitle, PADDING_X + 14, cy + BANNER_HEIGHT / 2);
  ctx.textAlign = "right";
  ctx.font = `500 12px ${FONT_FAMILY}`;
  ctx.fillText(
    `Last Update: ${report.lastUpdateLabel}`,
    PADDING_X + tableWidth - 14,
    cy + BANNER_HEIGHT / 2
  );

  cy += BANNER_HEIGHT + 12;

  // 2. Blok KPI + Donut Chart + Bar Chart
  const kpiBlockW = 630;
  const cardGap = 10;
  const cardW = (kpiBlockW - cardGap * 2) / 3;
  const kpiCards: Array<{
    label: string;
    count: number;
    pct: number;
    pal: { bg: string; border: string; text: string; dot: string };
  }> = [
    {
      label: "Selesai",
      count: report.summary.selesaiCount,
      pct: report.summary.selesaiPercent,
      pal: OUTLOOK_PALETTE["Selesai"],
    },
    {
      label: "On Target",
      count: report.summary.onTargetCount,
      pct: report.summary.onTargetPercent,
      pal: OUTLOOK_PALETTE["On Target"],
    },
    {
      label: "Potensi Carry Forward",
      count: report.summary.carryForwardCount,
      pct: report.summary.carryForwardPercent,
      pal: OUTLOOK_PALETTE["Potensi Carry Forward"],
    },
  ];

  // Sub-header Ringkasan
  ctx.fillStyle = "#111827";
  ctx.font = `700 12px ${FONT_FAMILY}`;
  ctx.textAlign = "left";
  ctx.fillText("RINGKASAN OUTLOOK", PADDING_X, cy + 10);

  const cardsTop = cy + 22;
  const cardsH = KPI_SECTION_HEIGHT - 22;
  kpiCards.forEach((k, i) => {
    const x = PADDING_X + i * (cardW + cardGap);
    ctx.fillStyle = k.pal.bg;
    ctx.fillRect(x, cardsTop, cardW, cardsH);
    ctx.fillStyle = k.pal.dot;
    ctx.fillRect(x, cardsTop, cardW, 38);
    ctx.strokeStyle = k.pal.border;
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, cardsTop + 0.5, cardW - 1, cardsH - 1);

    ctx.fillStyle = "#FFFFFF";
    ctx.font = `700 12px ${FONT_FAMILY}`;
    ctx.textAlign = "center";
    ctx.fillText(k.label, x + cardW / 2, cardsTop + 19);

    ctx.fillStyle = k.pal.text;
    ctx.font = `700 34px ${FONT_FAMILY}`;
    ctx.fillText(String(k.count), x + cardW / 2, cardsTop + 92);

    ctx.fillStyle = "#4b5563";
    ctx.font = `500 11.5px ${FONT_FAMILY}`;
    ctx.fillText(`project (${k.pct}%)`, x + cardW / 2, cardsTop + 130);
  });

  // Panel Charts di kanan KPI
  const chartsX = PADDING_X + kpiBlockW + 14;
  const chartsW = tableWidth - kpiBlockW - 14;
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(chartsX, cy, chartsW, KPI_SECTION_HEIGHT);
  ctx.strokeStyle = "#d1d5db";
  ctx.lineWidth = 1;
  ctx.strokeRect(chartsX + 0.5, cy + 0.5, chartsW - 1, KPI_SECTION_HEIGHT - 1);

  ctx.fillStyle = "#111827";
  ctx.font = `700 12px ${FONT_FAMILY}`;
  ctx.textAlign = "left";
  ctx.fillText(
    `PROPORSI OUTLOOK & JUMLAH PROJECT (Total ${report.summary.totalProjects})`,
    chartsX + 14,
    cy + 16
  );

  // Donut Chart
  const donutCx = chartsX + 115;
  const donutCy = cy + 102;
  const outerR = 54;
  const innerR = 30;
  const total = Math.max(1, report.summary.totalProjects);
  const slices = [
    { val: report.summary.selesaiCount, color: "#059669", label: "Selesai", pct: report.summary.selesaiPercent },
    { val: report.summary.onTargetCount, color: "#d97706", label: "On Target", pct: report.summary.onTargetPercent },
    { val: report.summary.carryForwardCount, color: "#dc2626", label: "Carry Forward", pct: report.summary.carryForwardPercent },
  ];

  let startAngle = -Math.PI / 2;
  for (const s of slices) {
    if (s.val <= 0) continue;
    const sweep = (s.val / total) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(donutCx, donutCy);
    ctx.arc(donutCx, donutCy, outerR, startAngle, startAngle + sweep);
    ctx.closePath();
    ctx.fillStyle = s.color;
    ctx.fill();
    startAngle += sweep;
  }
  ctx.beginPath();
  ctx.arc(donutCx, donutCy, innerR, 0, Math.PI * 2);
  ctx.fillStyle = "#FFFFFF";
  ctx.fill();

  // Legenda Donut
  slices.forEach((s, idx) => {
    const ly = cy + 68 + idx * 28;
    const lx = donutCx + outerR + 18;
    ctx.fillStyle = s.color;
    ctx.fillRect(lx, ly - 5, 10, 10);
    ctx.fillStyle = "#111827";
    ctx.font = `500 11.5px ${FONT_FAMILY}`;
    ctx.textAlign = "left";
    ctx.fillText(`${s.label}: ${s.val} (${s.pct}%)`, lx + 16, ly);
  });

  // Bar Chart mini di kanan
  const barAreaX = chartsX + 430;
  const barAreaW = chartsW - 446;
  const barBaseY = cy + 144;
  const maxBarH = 84;
  const maxVal = Math.max(
    1,
    report.summary.selesaiCount,
    report.summary.onTargetCount,
    report.summary.carryForwardCount
  );
  const barSlotW = barAreaW / 3;
  const barW = Math.min(54, barSlotW * 0.56);

  ctx.strokeStyle = "#e5e7eb";
  ctx.beginPath();
  ctx.moveTo(barAreaX, barBaseY);
  ctx.lineTo(barAreaX + barAreaW, barBaseY);
  ctx.stroke();

  slices.forEach((s, idx) => {
    const bx = barAreaX + idx * barSlotW + (barSlotW - barW) / 2;
    const bh = (s.val / maxVal) * maxBarH;
    const by = barBaseY - bh;
    ctx.fillStyle = s.color;
    ctx.fillRect(bx, by, barW, bh);

    ctx.fillStyle = "#111827";
    ctx.font = `700 12px ${FONT_MONO}`;
    ctx.textAlign = "center";
    ctx.fillText(String(s.val), bx + barW / 2, by - 10);

    ctx.fillStyle = "#4b5563";
    ctx.font = `500 10.5px ${FONT_FAMILY}`;
    ctx.fillText(s.label, bx + barW / 2, barBaseY + 14);
  });

  cy += KPI_SECTION_HEIGHT + 14;
  safeBreakYs.push(cy - 6);

  // 3. Judul Tabel Detail
  const yearSuffix =
    report.targetYearLabel === "Semua Tahun" ? "" : ` ${report.targetYearLabel}`;
  ctx.fillStyle = "#0b5e42";
  ctx.fillRect(PADDING_X, cy, tableWidth, SECTION_TITLE_HEIGHT);
  ctx.fillStyle = "#FFFFFF";
  ctx.font = `700 12.5px ${FONT_FAMILY}`;
  ctx.textAlign = "left";
  ctx.fillText(
    `DETAIL OUTLOOK PROJECT WATER MANAGEMENT${yearSuffix}`,
    PADDING_X + 10,
    cy + SECTION_TITLE_HEIGHT / 2
  );
  cy += SECTION_TITLE_HEIGHT;

  // Header Tabel 15 Kolom (2 baris pada Progress (%))
  ctx.fillStyle = "#0f7653";
  ctx.fillRect(PADDING_X, cy, tableWidth, TABLE_HEADER_HEIGHT);
  ctx.strokeStyle = "rgba(255, 255, 255, 0.28)";
  ctx.lineWidth = 1;

  let hx = PADDING_X;
  for (let i = 0; i < COLUMNS.length; i++) {
    const col = COLUMNS[i];
    if (i === 11) {
      const progW = COLUMNS[11].width + COLUMNS[12].width;
      ctx.fillStyle = "#FFFFFF";
      ctx.font = `600 11px ${FONT_FAMILY}`;
      ctx.textAlign = "center";
      ctx.fillText("Progress (%)", hx + progW / 2, cy + 11);
      ctx.beginPath();
      ctx.moveTo(hx, cy + 23);
      ctx.lineTo(hx + progW, cy + 23);
      ctx.stroke();
      ctx.font = `600 10.5px ${FONT_FAMILY}`;
      ctx.fillText("Last Week", hx + COLUMNS[11].width / 2, cy + 34);
      ctx.fillText(
        "This Week",
        hx + COLUMNS[11].width + COLUMNS[12].width / 2,
        cy + 34
      );
      ctx.beginPath();
      ctx.moveTo(hx + COLUMNS[11].width + 0.5, cy + 23);
      ctx.lineTo(hx + COLUMNS[11].width + 0.5, cy + TABLE_HEADER_HEIGHT);
      ctx.stroke();
    } else if (i !== 12) {
      ctx.fillStyle = "#FFFFFF";
      ctx.font = `600 11px ${FONT_FAMILY}`;
      ctx.textAlign = "center";
      const label = i === 13 ? `Outlook${yearSuffix}` : col.label;
      const lines = wrapTextLines(ctx, label, col.width - 8);
      if (lines.length === 1) {
        ctx.fillText(lines[0], hx + col.width / 2, cy + TABLE_HEADER_HEIGHT / 2);
      } else {
        ctx.fillText(lines[0], hx + col.width / 2, cy + TABLE_HEADER_HEIGHT / 2 - 7);
        ctx.fillText(lines[1], hx + col.width / 2, cy + TABLE_HEADER_HEIGHT / 2 + 7);
      }
    }
    if (i > 0 && i !== 12) {
      ctx.beginPath();
      ctx.moveTo(hx + 0.5, cy);
      ctx.lineTo(hx + 0.5, cy + TABLE_HEADER_HEIGHT);
      ctx.stroke();
    }
    hx += col.width;
  }
  ctx.strokeStyle = "#0b5e42";
  ctx.strokeRect(PADDING_X + 0.5, cy + 0.5, tableWidth - 1, TABLE_HEADER_HEIGHT - 1);

  cy += TABLE_HEADER_HEIGHT;

  // Baris Data Detail
  for (const group of preparedGroups) {
    const groupStartY = cy;
    const catColX = PADDING_X + COLUMNS[0].width;
    const allowIntraGroupBreak = group.totalHeight > 520;

    for (const pRow of group.rows) {
      const row = pRow.raw;
      const rh = pRow.height;

      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(PADDING_X, cy, tableWidth, rh);

      // Latar status & outlook
      const execX =
        PADDING_X +
        COLUMNS.slice(0, 10).reduce((s, c) => s + c.width, 0);
      const execPal = EXEC_PALETTE[row.executionStatus];
      ctx.fillStyle = execPal.bg;
      ctx.fillRect(execX, cy, COLUMNS[10].width, rh);

      const lwX = execX + COLUMNS[10].width;
      const twX = lwX + COLUMNS[11].width;

      // Data bar Last Week & This Week
      const drawBarFill = (bx: number, bw: number, pctVal: number) => {
        const clamped = Math.min(100, Math.max(0, pctVal));
        if (clamped > 0) {
          ctx.fillStyle = "#dcfce7";
          ctx.fillRect(bx + 2, cy + 3, ((bw - 4) * clamped) / 100, rh - 6);
        }
      };
      drawBarFill(lwX, COLUMNS[11].width, row.lastWeekProgress);
      drawBarFill(twX, COLUMNS[12].width, row.thisWeekProgress);

      const outX = twX + COLUMNS[12].width;
      const outPal = OUTLOOK_PALETTE[row.outlook];
      ctx.fillStyle = outPal.bg;
      ctx.fillRect(outX, cy, COLUMNS[13].width, rh);

      // Grid sel (skip garis atas di kolom Kategori kecuali baris pertama)
      ctx.strokeStyle = "#d1d5db";
      ctx.lineWidth = 1;
      let gx = PADDING_X;
      for (let i = 0; i <= COLUMNS.length; i++) {
        ctx.beginPath();
        ctx.moveTo(gx + 0.5, cy);
        ctx.lineTo(gx + 0.5, cy + rh);
        ctx.stroke();
        if (i < COLUMNS.length) gx += COLUMNS[i].width;
      }
      ctx.beginPath();
      ctx.moveTo(PADDING_X, cy + rh + 0.5);
      ctx.lineTo(PADDING_X + COLUMNS[0].width, cy + rh + 0.5);
      ctx.moveTo(catColX + COLUMNS[1].width, cy + rh + 0.5);
      ctx.lineTo(PADDING_X + tableWidth, cy + rh + 0.5);
      ctx.stroke();

      // Isi Teks
      let cx = PADDING_X;
      const midY = cy + rh / 2;

      ctx.textBaseline = "middle";
      ctx.textAlign = "center";
      ctx.fillStyle = "#4b5563";
      ctx.font = `400 11.5px ${FONT_MONO}`;
      ctx.fillText(String(row.rowNumber), cx + COLUMNS[0].width / 2, midY);
      cx += COLUMNS[0].width + COLUMNS[1].width;

      ctx.textAlign = "left";
      ctx.fillStyle = "#111827";
      ctx.font = `500 11px ${FONT_MONO}`;
      ctx.fillText(row.projectCode, cx + CELL_PAD_X, midY);
      cx += COLUMNS[2].width;

      // Project Name wrapped
      {
        const totalH = pRow.projLines.length * LINE_HEIGHT;
        let ly = cy + (rh - totalH) / 2 + LINE_HEIGHT / 2;
        ctx.font = `500 11.5px ${FONT_FAMILY}`;
        ctx.fillStyle = "#111827";
        for (const line of pRow.projLines) {
          ctx.fillText(line, cx + CELL_PAD_X, ly);
          ly += LINE_HEIGHT;
        }
      }
      cx += COLUMNS[3].width;

      ctx.textAlign = "center";
      ctx.font = `400 11.5px ${FONT_FAMILY}`;
      ctx.fillStyle = "#111827";
      ctx.fillText(row.uom, cx + COLUMNS[4].width / 2, midY);
      cx += COLUMNS[4].width;

      ctx.font = `500 11.5px ${FONT_MONO}`;
      ctx.fillText(
        formatWorkVolumeNumber(row.workVolume),
        cx + COLUMNS[5].width / 2,
        midY
      );
      cx += COLUMNS[5].width;

      drawDocFlag(ctx, row.arStatus, cx, cy, COLUMNS[6].width, rh);
      cx += COLUMNS[6].width;

      drawDocFlag(ctx, row.poStatus, cx, cy, COLUMNS[7].width, rh);
      cx += COLUMNS[7].width;

      drawDocFlag(ctx, row.spkStatus, cx, cy, COLUMNS[8].width, rh);
      cx += COLUMNS[8].width;

      ctx.font = `400 11.5px ${FONT_MONO}`;
      ctx.fillStyle = "#111827";
      ctx.textAlign = "center";
      ctx.fillText(row.targetCompletionLabel, cx + COLUMNS[9].width / 2, midY);
      cx += COLUMNS[9].width;

      ctx.font = `700 11px ${FONT_FAMILY}`;
      ctx.fillStyle = execPal.text;
      ctx.fillText(row.executionStatus, cx + COLUMNS[10].width / 2, midY);
      cx += COLUMNS[10].width;

      ctx.font = `600 11.5px ${FONT_MONO}`;
      ctx.fillStyle = "#111827";
      ctx.fillText(
        formatProgressPercent(row.lastWeekProgress),
        cx + COLUMNS[11].width / 2,
        midY
      );
      cx += COLUMNS[11].width;

      ctx.fillText(
        formatProgressPercent(row.thisWeekProgress),
        cx + COLUMNS[12].width / 2,
        midY
      );
      cx += COLUMNS[12].width;

      ctx.font = `700 11px ${FONT_FAMILY}`;
      ctx.fillStyle = outPal.text;
      ctx.fillText(row.outlook, cx + COLUMNS[13].width / 2, midY);
      cx += COLUMNS[13].width;

      // Remarks wrapped
      {
        const totalH = pRow.remLines.length * LINE_HEIGHT;
        let ly = cy + (rh - totalH) / 2 + LINE_HEIGHT / 2;
        ctx.textAlign = "left";
        ctx.font = `400 11px ${FONT_FAMILY}`;
        ctx.fillStyle = row.shortRemarks ? "#374151" : "#596370";
        for (const line of pRow.remLines) {
          ctx.fillText(line, cx + CELL_PAD_X, ly);
          ly += LINE_HEIGHT;
        }
      }

      cy += rh;
      if (allowIntraGroupBreak) {
        safeBreakYs.push(cy);
      }
    }

    // Gambar sel Kategori ter-merge vertikal
    ctx.fillStyle = "#e8f5f0";
    ctx.fillRect(catColX, groupStartY, COLUMNS[1].width, group.totalHeight);
    ctx.strokeStyle = "#d1d5db";
    ctx.strokeRect(
      catColX + 0.5,
      groupStartY + 0.5,
      COLUMNS[1].width - 1,
      group.totalHeight - 1
    );

    const catCenterY = groupStartY + group.totalHeight / 2;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#0b5e42";
    ctx.font = `700 11px ${FONT_FAMILY}`;
    const catLines = wrapTextLines(
      ctx,
      group.categoryName.toUpperCase(),
      COLUMNS[1].width - 12
    );
    const catStartY = catCenterY - (catLines.length * 14 + 14) / 2 + 7;
    catLines.forEach((line, i) => {
      ctx.fillText(line, catColX + COLUMNS[1].width / 2, catStartY + i * 14);
    });
    ctx.font = `500 10.5px ${FONT_FAMILY}`;
    ctx.fillStyle = "#4b5563";
    ctx.fillText(
      `(${group.projectCount} project)`,
      catColX + COLUMNS[1].width / 2,
      catStartY + catLines.length * 14 + 2
    );
    safeBreakYs.push(cy);
  }

  // 4. Blok Project yang Perlu Perhatian Khusus
  if (preparedAttention.length > 0) {
    safeBreakYs.push(cy + 8);
    cy += 16;
    ctx.fillStyle = "#b91c1c";
    ctx.fillRect(PADDING_X, cy, tableWidth, 30);
    ctx.fillStyle = "#FFFFFF";
    ctx.font = `700 12.5px ${FONT_FAMILY}`;
    ctx.textAlign = "left";
    ctx.fillText(
      `PROJECT YANG PERLU PERHATIAN KHUSUS (${preparedAttention.length} project)`,
      PADDING_X + 10,
      cy + 15
    );
    cy += 30;

    // Header Attention Table
    ctx.fillStyle = "#991b1b";
    ctx.fillRect(PADDING_X, cy, tableWidth, 28);
    let ax = PADDING_X;
    ctx.fillStyle = "#FFFFFF";
    ctx.font = `600 11px ${FONT_FAMILY}`;
    ATT_COLUMNS.forEach((col, i) => {
      ctx.textAlign = i === 1 || i === 5 || i === 6 ? "left" : "center";
      ctx.fillText(
        col.label,
        i === 1 || i === 5 || i === 6 ? ax + CELL_PAD_X : ax + col.width / 2,
        cy + 14
      );
      if (i > 0) {
        ctx.strokeStyle = "rgba(255, 255, 255, 0.25)";
        ctx.beginPath();
        ctx.moveTo(ax + 0.5, cy);
        ctx.lineTo(ax + 0.5, cy + 28);
        ctx.stroke();
      }
      ax += col.width;
    });
    cy += 28;

    for (const item of preparedAttention) {
      const rh = item.height;
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(PADDING_X, cy, tableWidth, rh);

      const outX =
        PADDING_X +
        ATT_COLUMNS[0].width +
        ATT_COLUMNS[1].width +
        ATT_COLUMNS[2].width +
        ATT_COLUMNS[3].width;
      const outPal = OUTLOOK_PALETTE[item.row.outlook];
      ctx.fillStyle = outPal.bg;
      ctx.fillRect(outX, cy, ATT_COLUMNS[4].width, rh);

      ctx.strokeStyle = "#d1d5db";
      let gx = PADDING_X;
      for (let i = 0; i <= ATT_COLUMNS.length; i++) {
        ctx.beginPath();
        ctx.moveTo(gx + 0.5, cy);
        ctx.lineTo(gx + 0.5, cy + rh);
        ctx.stroke();
        if (i < ATT_COLUMNS.length) gx += ATT_COLUMNS[i].width;
      }
      ctx.beginPath();
      ctx.moveTo(PADDING_X, cy + rh + 0.5);
      ctx.lineTo(PADDING_X + tableWidth, cy + rh + 0.5);
      ctx.stroke();

      let cx = PADDING_X;
      const midY = cy + rh / 2;

      ctx.textAlign = "center";
      ctx.fillStyle = "#4b5563";
      ctx.font = `400 11.5px ${FONT_MONO}`;
      ctx.fillText(String(item.idx), cx + ATT_COLUMNS[0].width / 2, midY);
      cx += ATT_COLUMNS[0].width;

      // Project wrapped
      {
        const totalH = item.projLines.length * LINE_HEIGHT;
        let ly = cy + (rh - totalH) / 2 + LINE_HEIGHT / 2;
        ctx.textAlign = "left";
        ctx.font = `600 11.5px ${FONT_FAMILY}`;
        ctx.fillStyle = "#111827";
        for (const line of item.projLines) {
          ctx.fillText(line, cx + CELL_PAD_X, ly);
          ly += LINE_HEIGHT;
        }
      }
      cx += ATT_COLUMNS[1].width;

      ctx.textAlign = "center";
      ctx.font = `400 11.5px ${FONT_MONO}`;
      ctx.fillStyle = "#111827";
      ctx.fillText(item.row.targetCompletionLabel, cx + ATT_COLUMNS[2].width / 2, midY);
      cx += ATT_COLUMNS[2].width;

      ctx.font = `600 11.5px ${FONT_MONO}`;
      ctx.fillText(
        formatProgressPercent(item.row.thisWeekProgress),
        cx + ATT_COLUMNS[3].width / 2,
        midY
      );
      cx += ATT_COLUMNS[3].width;

      ctx.font = `700 11px ${FONT_FAMILY}`;
      ctx.fillStyle = outPal.text;
      ctx.fillText(item.row.outlook, cx + ATT_COLUMNS[4].width / 2, midY);
      cx += ATT_COLUMNS[4].width;

      // Issue wrapped
      {
        const totalH = item.issueLines.length * LINE_HEIGHT;
        let ly = cy + (rh - totalH) / 2 + LINE_HEIGHT / 2;
        ctx.textAlign = "left";
        ctx.font = `400 11px ${FONT_FAMILY}`;
        ctx.fillStyle = item.row.isIssueMissing ? "#596370" : "#111827";
        for (const line of item.issueLines) {
          ctx.fillText(line, cx + CELL_PAD_X, ly);
          ly += LINE_HEIGHT;
        }
      }
      cx += ATT_COLUMNS[5].width;

      // Corrective Action wrapped
      {
        const totalH = item.caLines.length * LINE_HEIGHT;
        let ly = cy + (rh - totalH) / 2 + LINE_HEIGHT / 2;
        ctx.textAlign = "left";
        ctx.font = `400 11px ${FONT_FAMILY}`;
        ctx.fillStyle = "#111827";
        for (const line of item.caLines) {
          ctx.fillText(line, cx + CELL_PAD_X, ly);
          ly += LINE_HEIGHT;
        }
      }

      cy += rh;
      safeBreakYs.push(cy);
    }
  }

  cy += 14;

  // 5. Footer
  const filterNote =
    meta.filterLabels.length > 0 ? meta.filterLabels.join(" | ") : "Semua Proyek Aktif";
  const timeLabel = `${formatIDDate(meta.generatedAt, true)} ${formatWibTime(
    meta.generatedAt
  )} WIB`;
  const rightText = `Diambil pada ${timeLabel}`;
  ctx.font = `400 11px ${FONT_FAMILY}`;
  ctx.fillStyle = "#596370";
  const rightW = ctx.measureText(rightText).width;
  const maxLeftW = Math.max(120, tableWidth - rightW - 24);
  let leftText = `WM-Toolkit Weekly Outlook | Filter: ${filterNote}`;
  if (ctx.measureText(leftText).width > maxLeftW) {
    while (leftText.length > 16 && ctx.measureText(`${leftText}...`).width > maxLeftW) {
      leftText = leftText.slice(0, -1);
    }
    leftText = `${leftText}...`;
  }
  ctx.textAlign = "left";
  ctx.fillText(leftText, PADDING_X, cy + FOOTER_HEIGHT / 2);
  ctx.textAlign = "right";
  ctx.fillText(rightText, PADDING_X + tableWidth, cy + FOOTER_HEIGHT / 2);
  safeBreakYs.push(totalLogicalHeight);

  return {
    canvas,
    logicalWidth: CANVAS_WIDTH,
    logicalHeight: totalLogicalHeight,
    scale,
    safeBreakYs,
  };
}

export async function renderWeeklyOutlookToPngBlob(
  report: WeeklyOutlookReport,
  meta: WeeklyCapturePngMeta
): Promise<Blob> {
  const { canvas } = await renderWeeklyOutlookToCanvas(report, meta);
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error("Gagal mengonversi Weekly Report menjadi PNG."));
          return;
        }
        resolve(blob);
      },
      "image/png",
      1
    );
  });
}

export async function downloadWeeklyOutlookPdf(
  report: WeeklyOutlookReport,
  meta: WeeklyCapturePngMeta
): Promise<string> {
  const rendered = await renderWeeklyOutlookToCanvas(report, meta);
  const fileName = `Weekly-Outlook-WM-${formatWibDateStamp(meta.generatedAt)}.pdf`;
  return exportCanvasToPdfFile({ rendered, fileName });
}

export async function downloadWeeklyOutlookPng(
  report: WeeklyOutlookReport,
  meta: WeeklyCapturePngMeta
): Promise<string> {
  const blob = await renderWeeklyOutlookToPngBlob(report, meta);
  const fileName = `Weekly-Outlook-WM-${formatWibDateStamp(meta.generatedAt)}.png`;
  triggerBlobDownload(blob, fileName);
  return fileName;
}

export async function copyWeeklyOutlookPngToClipboard(
  report: WeeklyOutlookReport,
  meta: WeeklyCapturePngMeta
): Promise<{ copied: boolean; fallbackReason?: string }> {
  const blob = await renderWeeklyOutlookToPngBlob(report, meta);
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
    console.error("Gagal menyalin PNG Weekly Outlook ke clipboard:", err);
    return {
      copied: false,
      fallbackReason:
        "Izin clipboard gambar ditolak oleh browser. Gunakan tombol Unduh PNG sebagai alternatif.",
    };
  }
}
