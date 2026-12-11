import { formatIDDate, formatWibDateStamp, formatWibTime } from "@/lib/utils";
import { triggerBlobDownload } from "@/lib/xlsx-writer";
import type { WeeklyCapturePngMeta } from "@/lib/report-weekly-image-capture";
import {
  formatProgressPercent,
  formatWorkVolumeNumber,
  type WeeklyDocFlag,
  type WeeklyExecutionStatus,
  type WeeklyOutlookReport,
  type WeeklyOutlookRow,
} from "@/lib/report-weekly-outlook-utils";
import {
  SLIDE_CONTENT_HEIGHT,
  SLIDE_CONTENT_TOP,
  SLIDE_CONTENT_WIDTH,
  SLIDE_FOOTER_HEIGHT,
  SLIDE_HEADER_HEIGHT,
  SLIDE_HEIGHT,
  SLIDE_PADDING_X,
  SLIDE_WIDTH,
  buildWeeklySlideDeckPlan,
  type WeeklySlideSpec,
} from "@/lib/report-weekly-slide-utils";
import type { WeeklyOutlookStatus } from "@/types";

export interface RenderedWeeklySlide {
  spec: WeeklySlideSpec;
  canvas: HTMLCanvasElement;
  dataUrl?: string;
  /** Lebar logis slide (1920px). Resolusi fisik kanvas adalah 3840px (skala 2x). */
  width: number;
  /** Tinggi logis slide (1080px). Resolusi fisik kanvas adalah 2160px (skala 2x). */
  height: number;
}

/**
 * Menghitung tinggi minimum (px logis) grup kategori pada tabel detail Slide 16:9
 * agar teks kategori multi-baris dan label jumlah proyek tidak meluap vertikal.
 */
export function computeMinCategoryGroupHeight(catLineCount: number): number {
  return Math.max(1, catLineCount) * 15 + 28;
}

/**
 * Membebaskan backing store GPU/RAM dari sebuah kanvas sementara.
 */
export function releaseSlideCanvas(
  canvas: HTMLCanvasElement | null | undefined
): void {
  if (!canvas) return;
  canvas.width = 0;
  canvas.height = 0;
}

const SLIDE_PIXEL_SCALE = 2;
const FONT_FAMILY = '"Plus Jakarta Sans", "Segoe UI", system-ui, sans-serif';
const FONT_MONO = '"IBM Plex Mono", "Consolas", ui-monospace, monospace';

const CELL_PAD_X = 8;
const CELL_PAD_Y = 7;
const LINE_HEIGHT = 16;
const MIN_DETAIL_ROW_HEIGHT = 40;
const MIN_ATTENTION_ROW_HEIGHT = 44;

const SUMMARY_SECTION_HEIGHT = 164;
const DETAIL_TITLE_HEIGHT = 34;
const DETAIL_HEADER_HEIGHT = 46;
const ATT_TITLE_HEIGHT = 32;
const ATT_HEADER_HEIGHT = 34;

const DETAIL_COLUMNS = [
  { label: "No", width: 44 },
  { label: "Kategori", width: 154 },
  { label: "ID proyek", width: 122 },
  { label: "Proyek", width: 278 },
  { label: "Satuan", width: 72 },
  { label: "Item kerja", width: 78 },
  { label: "Rilis AR", width: 70 },
  { label: "PO", width: 58 },
  { label: "SPK", width: 58 },
  { label: "Target selesai", width: 96 },
  { label: "Status", width: 78 },
  { label: "Minggu lalu", width: 80 },
  { label: "Minggu ini", width: 80 },
  { label: "Outlook", width: 148 },
  { label: "Keterangan singkat", width: 408 },
] as const;

const ATT_COLUMNS = [
  { label: "No", width: 46 },
  { label: "Proyek", width: 310 },
  { label: "Target", width: 100 },
  { label: "Progres", width: 100 },
  { label: "Outlook", width: 168 },
  { label: "Kendala (Issue)", width: 520 },
  { label: "Tindakan perbaikan", width: 580 },
] as const;

const CORP_NAVY = "#0f2942";
const CORP_EMERALD = "#0f7653";
const CORP_EMERALD_DARK = "#0b5e42";

const OUTLOOK_PALETTE: Record<
  WeeklyOutlookStatus,
  { bg: string; border: string; text: string; accent: string }
> = {
  Selesai: {
    bg: "#ecfdf5",
    border: "#a7f3d0",
    text: "#0f6a49",
    accent: "#059669",
  },
  "On Target": {
    bg: "#fff7ed",
    border: "#fed7aa",
    text: "#9a3412",
    accent: "#d97706",
  },
  "Potensi Carry Forward": {
    bg: "#fef2f2",
    border: "#fecaca",
    text: "#b91c1c",
    accent: "#dc2626",
  },
};

const EXEC_PALETTE: Record<
  WeeklyExecutionStatus,
  { bg: string; text: string; border: string }
> = {
  Done: { bg: "#ecfdf5", text: "#0f6a49", border: "#a7f3d0" },
  WIP: { bg: "#fff7ed", text: "#9a3412", border: "#fed7aa" },
  "Not Yet": { bg: "#f1f5f9", text: "#334155", border: "#cbd5e1" },
  Hold: { bg: "#fef2f2", text: "#b91c1c", border: "#fecaca" },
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

function truncateTextToWidth(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let trimmed = text;
  while (trimmed.length > 3 && ctx.measureText(`${trimmed}...`).width > maxWidth) {
    trimmed = trimmed.slice(0, -1);
  }
  return `${trimmed}...`;
}

function buildRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function fillRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fillStyle: string
) {
  ctx.save();
  buildRoundedRectPath(ctx, x, y, w, h, r);
  ctx.fillStyle = fillStyle;
  ctx.fill();
  ctx.restore();
}

function strokeRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  strokeStyle: string,
  lineWidth = 1
) {
  ctx.save();
  buildRoundedRectPath(ctx, x + 0.5, y + 0.5, w - 1, h - 1, r);
  ctx.strokeStyle = strokeStyle;
  ctx.lineWidth = lineWidth;
  ctx.stroke();
  ctx.restore();
}

function drawCheckVector(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  color = "#0f6a49"
) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.2;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(cx - 5.5, cy);
  ctx.lineTo(cx - 1.5, cy + 4.5);
  ctx.lineTo(cx + 6, cy - 4.5);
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
    const bw = 36;
    const bh = 19;
    fillRoundedRect(ctx, cx - bw / 2, cy - bh / 2, bw, bh, 4, "#fff7ed");
    strokeRoundedRect(ctx, cx - bw / 2, cy - bh / 2, bw, bh, 4, "#fed7aa", 1);
    ctx.fillStyle = "#9a3412";
    ctx.font = `700 10px ${FONT_FAMILY}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("WIP", cx, cy + 0.5);
    return;
  }
  ctx.fillStyle = "#64748b";
  ctx.font = `400 12px ${FONT_FAMILY}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("-", cx, cy);
}

function drawCalendarVector(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  color: string
) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.5;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeRect(x, y + 2, size, size - 2);
  ctx.beginPath();
  ctx.moveTo(x, y + 5.5);
  ctx.lineTo(x + size, y + 5.5);
  ctx.moveTo(x + 3.5, y);
  ctx.lineTo(x + 3.5, y + 3);
  ctx.moveTo(x + size - 3.5, y);
  ctx.lineTo(x + size - 3.5, y + 3);
  ctx.stroke();
  ctx.restore();
}

function drawKpiGlyphVector(
  ctx: CanvasRenderingContext2D,
  kind: "total" | "done" | "target" | "alert",
  cx: number,
  cy: number,
  color: string
) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 1.8;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  if (kind === "total") {
    // Ikon grid 2x2
    ctx.strokeRect(cx - 6, cy - 6, 5, 5);
    ctx.strokeRect(cx + 1, cy - 6, 5, 5);
    ctx.strokeRect(cx - 6, cy + 1, 5, 5);
    ctx.strokeRect(cx + 1, cy + 1, 5, 5);
  } else if (kind === "done") {
    ctx.beginPath();
    ctx.arc(cx, cy, 7, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - 3.2, cy);
    ctx.lineTo(cx - 0.8, cy + 2.5);
    ctx.lineTo(cx + 3.8, cy - 2.5);
    ctx.stroke();
  } else if (kind === "target") {
    ctx.beginPath();
    ctx.arc(cx, cy, 7, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, 3.2, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    // Segitiga peringatan
    ctx.beginPath();
    ctx.moveTo(cx, cy - 7);
    ctx.lineTo(cx + 7, cy + 5.5);
    ctx.lineTo(cx - 7, cy + 5.5);
    ctx.closePath();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx, cy - 2.5);
    ctx.lineTo(cx, cy + 1.5);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy + 3.6, 0.9, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

interface PreparedDetailRow {
  raw: WeeklyOutlookRow;
  projLines: string[];
  remLines: string[];
  height: number;
}

interface PreparedDetailGroup {
  categoryName: string;
  catLines: string[];
  projectCount: number;
  totalHeight: number;
  rows: PreparedDetailRow[];
}

interface PreparedAttentionRow {
  displayIndex: number;
  raw: WeeklyOutlookRow;
  projLines: string[];
  issueLines: string[];
  caLines: string[];
  height: number;
}

function drawSlideHeader(
  ctx: CanvasRenderingContext2D,
  report: WeeklyOutlookReport,
  spec: WeeklySlideSpec
) {
  // Banner korporat Navy + aksen bawah Emerald
  ctx.fillStyle = CORP_NAVY;
  ctx.fillRect(0, 0, SLIDE_WIDTH, SLIDE_HEADER_HEIGHT - 4);
  ctx.fillStyle = CORP_EMERALD;
  ctx.fillRect(0, SLIDE_HEADER_HEIGHT - 4, SLIDE_WIDTH, 4);

  // Kiri: Judul laporan & subjudul slide
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#ffffff";
  ctx.font = `700 22px ${FONT_FAMILY}`;
  const maxTitleW = SLIDE_CONTENT_WIDTH - 520;
  const safeTitle = truncateTextToWidth(ctx, report.reportTitle, maxTitleW);
  ctx.fillText(safeTitle, SLIDE_PADDING_X, 29);

  ctx.fillStyle = "#cbd5e1";
  ctx.font = `500 13.5px ${FONT_FAMILY}`;
  const subLine = `${spec.title} | ${spec.subtitle}`;
  ctx.fillText(
    truncateTextToWidth(ctx, subLine, maxTitleW),
    SLIDE_PADDING_X,
    59
  );

  // Kanan: Pill Tahun Target & Cut-off
  const rightEdge = SLIDE_WIDTH - SLIDE_PADDING_X;
  const cutOffLabel = `Cut-off: ${report.lastUpdateLabel}`;
  ctx.font = `600 12.5px ${FONT_FAMILY}`;
  const cutOffTextW = ctx.measureText(cutOffLabel).width;
  const cutOffPillW = cutOffTextW + 40;
  const cutOffPillX = rightEdge - cutOffPillW;
  const pillY = 24;
  const pillH = 36;

  fillRoundedRect(ctx, cutOffPillX, pillY, cutOffPillW, pillH, 6, CORP_EMERALD);
  drawCalendarVector(ctx, cutOffPillX + 12, pillY + 11, 13, "#ffffff");
  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "left";
  ctx.fillText(cutOffLabel, cutOffPillX + 30, pillY + pillH / 2 + 0.5);

  const yearLabel = `Tahun: ${report.targetYearLabel}`;
  ctx.font = `600 12.5px ${FONT_FAMILY}`;
  const yearTextW = ctx.measureText(yearLabel).width;
  const yearPillW = yearTextW + 28;
  const yearPillX = cutOffPillX - 12 - yearPillW;

  fillRoundedRect(
    ctx,
    yearPillX,
    pillY,
    yearPillW,
    pillH,
    6,
    "rgba(255, 255, 255, 0.12)"
  );
  strokeRoundedRect(
    ctx,
    yearPillX,
    pillY,
    yearPillW,
    pillH,
    6,
    "rgba(255, 255, 255, 0.25)",
    1
  );
  ctx.fillStyle = "#f8fafc";
  ctx.textAlign = "center";
  ctx.fillText(yearLabel, yearPillX + yearPillW / 2, pillY + pillH / 2 + 0.5);
}

function drawSlideFooter(
  ctx: CanvasRenderingContext2D,
  spec: WeeklySlideSpec,
  meta: WeeklyCapturePngMeta
) {
  const footerY = SLIDE_HEIGHT - SLIDE_FOOTER_HEIGHT;

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, footerY, SLIDE_WIDTH, SLIDE_FOOTER_HEIGHT);
  ctx.strokeStyle = "#cbd5e1";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, footerY + 0.5);
  ctx.lineTo(SLIDE_WIDTH, footerY + 0.5);
  ctx.stroke();

  const midY = footerY + SLIDE_FOOTER_HEIGHT / 2;
  const rightEdge = SLIDE_WIDTH - SLIDE_PADDING_X;

  // Pill nomor slide di paling kanan
  const slideCounter = `Slide ${spec.index} / ${spec.total}`;
  ctx.font = `700 12px ${FONT_MONO}`;
  const pillW = Math.max(96, ctx.measureText(slideCounter).width + 24);
  const pillH = 26;
  const pillX = rightEdge - pillW;
  const pillY = midY - pillH / 2;

  fillRoundedRect(ctx, pillX, pillY, pillW, pillH, 5, CORP_NAVY);
  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(slideCounter, pillX + pillW / 2, midY + 0.5);

  // Stempel waktu WIB di sebelah kiri pill slide
  const timeText = `Diambil pada ${formatIDDate(meta.generatedAt, true)} ${formatWibTime(
    meta.generatedAt
  )} WIB`;
  ctx.font = `500 11.5px ${FONT_FAMILY}`;
  ctx.fillStyle = "#475569";
  ctx.textAlign = "right";
  const timeRightX = pillX - 16;
  ctx.fillText(timeText, timeRightX, midY);

  // Kiri: Filter PT & metadata aplikasi
  const timeW = ctx.measureText(timeText).width;
  const filterNote =
    meta.filterLabels.length > 0
      ? meta.filterLabels.join(" | ")
      : "Semua Proyek Aktif";
  const leftRaw = `WM-Toolkit Laporan Mingguan | Filter: ${filterNote}`;
  const maxLeftW = Math.max(200, timeRightX - timeW - SLIDE_PADDING_X - 24);

  ctx.textAlign = "left";
  ctx.fillStyle = "#475569";
  ctx.font = `500 11.5px ${FONT_FAMILY}`;
  ctx.fillText(truncateTextToWidth(ctx, leftRaw, maxLeftW), SLIDE_PADDING_X, midY);
}

function drawSummarySection(
  ctx: CanvasRenderingContext2D,
  report: WeeklyOutlookReport,
  x: number,
  y: number,
  w: number
) {
  const { summary } = report;
  const kpiAreaW = 910;
  const cardGap = 14;
  const cardW = (kpiAreaW - cardGap * 3) / 4;

  const cards: Array<{
    label: string;
    value: string;
    subtext: string;
    accent: string;
    bg: string;
    border: string;
    valueColor: string;
    glyph: "total" | "done" | "target" | "alert";
  }> = [
    {
      label: "Total Proyek",
      value: String(summary.totalProjects),
      subtext: `Rata-rata ${formatProgressPercent(summary.avgThisWeekProgress)}`,
      accent: CORP_NAVY,
      bg: "#ffffff",
      border: "#cbd5e1",
      valueColor: CORP_NAVY,
      glyph: "total",
    },
    {
      label: "Selesai",
      value: String(summary.selesaiCount),
      subtext: `${summary.selesaiPercent}% dari total`,
      accent: OUTLOOK_PALETTE["Selesai"].accent,
      bg: "#ffffff",
      border: OUTLOOK_PALETTE["Selesai"].border,
      valueColor: OUTLOOK_PALETTE["Selesai"].text,
      glyph: "done",
    },
    {
      label: "On Target",
      value: String(summary.onTargetCount),
      subtext: `${summary.onTargetPercent}% dari total`,
      accent: OUTLOOK_PALETTE["On Target"].accent,
      bg: "#ffffff",
      border: OUTLOOK_PALETTE["On Target"].border,
      valueColor: OUTLOOK_PALETTE["On Target"].text,
      glyph: "target",
    },
    {
      label: "Potensi Carry Forward",
      value: String(summary.carryForwardCount),
      subtext: `${summary.carryForwardPercent}% dari total`,
      accent: OUTLOOK_PALETTE["Potensi Carry Forward"].accent,
      bg: "#ffffff",
      border: OUTLOOK_PALETTE["Potensi Carry Forward"].border,
      valueColor: OUTLOOK_PALETTE["Potensi Carry Forward"].text,
      glyph: "alert",
    },
  ];

  cards.forEach((card, idx) => {
    const cx = x + idx * (cardW + cardGap);
    fillRoundedRect(ctx, cx, y, cardW, SUMMARY_SECTION_HEIGHT, 8, card.bg);
    strokeRoundedRect(
      ctx,
      cx,
      y,
      cardW,
      SUMMARY_SECTION_HEIGHT,
      8,
      card.border,
      1.2
    );

    // Strip aksen atas tipis di dalam kartu
    fillRoundedRect(ctx, cx + 12, y + 12, 36, 4, 2, card.accent);

    // Ikon vektor di kanan atas kartu
    drawKpiGlyphVector(ctx, card.glyph, cx + cardW - 24, y + 24, card.accent);

    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#334155";
    ctx.font = `700 12px ${FONT_FAMILY}`;
    ctx.fillText(
      truncateTextToWidth(ctx, card.label, cardW - 44),
      cx + 14,
      y + 42
    );

    ctx.fillStyle = card.valueColor;
    ctx.font = `700 40px ${FONT_MONO}`;
    ctx.fillText(card.value, cx + 14, y + 96);

    ctx.fillStyle = "#475569";
    ctx.font = `500 12px ${FONT_FAMILY}`;
    ctx.fillText(
      truncateTextToWidth(ctx, card.subtext, cardW - 28),
      cx + 14,
      y + 138
    );
  });

  // Panel Grafik Distribusi di Kanan
  const chartX = x + kpiAreaW + 16;
  const chartW = w - kpiAreaW - 16;
  fillRoundedRect(ctx, chartX, y, chartW, SUMMARY_SECTION_HEIGHT, 8, "#ffffff");
  strokeRoundedRect(
    ctx,
    chartX,
    y,
    chartW,
    SUMMARY_SECTION_HEIGHT,
    8,
    "#cbd5e1",
    1.2
  );

  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillStyle = CORP_NAVY;
  ctx.font = `700 12.5px ${FONT_FAMILY}`;
  ctx.fillText(
    `Proporsi & Distribusi Outlook (${summary.totalProjects} proyek)`,
    chartX + 18,
    y + 22
  );

  // Donut chart
  const donutCx = chartX + 94;
  const donutCy = y + 98;
  const outerR = 46;
  const innerR = 27;

  const slices = [
    {
      label: "Selesai",
      val: summary.selesaiCount,
      pct: summary.selesaiPercent,
      color: "#059669",
    },
    {
      label: "On Target",
      val: summary.onTargetCount,
      pct: summary.onTargetPercent,
      color: "#d97706",
    },
    {
      label: "Carry Forward",
      val: summary.carryForwardCount,
      pct: summary.carryForwardPercent,
      color: "#dc2626",
    },
  ];

  if (summary.totalProjects === 0) {
    ctx.beginPath();
    ctx.arc(donutCx, donutCy, outerR, 0, Math.PI * 2);
    ctx.fillStyle = "#e2e8f0";
    ctx.fill();
  } else {
    let startAngle = -Math.PI / 2;
    for (const s of slices) {
      if (s.val <= 0) continue;
      const sweep = (s.val / summary.totalProjects) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(donutCx, donutCy);
      ctx.arc(donutCx, donutCy, outerR, startAngle, startAngle + sweep);
      ctx.closePath();
      ctx.fillStyle = s.color;
      ctx.fill();
      startAngle += sweep;
    }
  }

  ctx.beginPath();
  ctx.arc(donutCx, donutCy, innerR, 0, Math.PI * 2);
  ctx.fillStyle = "#ffffff";
  ctx.fill();

  ctx.fillStyle = CORP_NAVY;
  ctx.font = `700 15px ${FONT_MONO}`;
  ctx.textAlign = "center";
  ctx.fillText(String(summary.totalProjects), donutCx, donutCy + 1);

  // Legenda Donut
  slices.forEach((s, idx) => {
    const ly = y + 66 + idx * 28;
    const lx = donutCx + outerR + 22;
    fillRoundedRect(ctx, lx, ly - 5, 10, 10, 2, s.color);
    ctx.fillStyle = "#1e293b";
    ctx.font = `600 12px ${FONT_FAMILY}`;
    ctx.textAlign = "left";
    ctx.fillText(`${s.label}: ${s.val} (${s.pct}%)`, lx + 16, ly);
  });

  // Bar Chart Horizontal di sisi kanan panel grafik
  const barX = chartX + 430;
  const barAreaW = Math.max(180, chartW - 452);
  const barLabelW = 104;
  const barTrackW = Math.max(60, barAreaW - barLabelW - 56);
  const maxVal = Math.max(
    1,
    summary.selesaiCount,
    summary.onTargetCount,
    summary.carryForwardCount
  );

  slices.forEach((s, idx) => {
    const rowY = y + 58 + idx * 32;
    ctx.textAlign = "left";
    ctx.fillStyle = "#334155";
    ctx.font = `600 11.5px ${FONT_FAMILY}`;
    ctx.fillText(s.label, barX, rowY + 8);

    const trackX = barX + barLabelW;
    fillRoundedRect(ctx, trackX, rowY + 1, barTrackW, 14, 4, "#f1f5f9");
    const fillW = s.val > 0 ? Math.max(6, (s.val / maxVal) * barTrackW) : 0;
    if (fillW > 0) {
      fillRoundedRect(ctx, trackX, rowY + 1, fillW, 14, 4, s.color);
    }

    ctx.textAlign = "right";
    ctx.fillStyle = CORP_NAVY;
    ctx.font = `700 12px ${FONT_MONO}`;
    ctx.fillText(`${s.val}`, barX + barAreaW, rowY + 8);
  });
}

function drawDetailTableSection(
  ctx: CanvasRenderingContext2D,
  report: WeeklyOutlookReport,
  preparedGroups: PreparedDetailGroup[],
  x: number,
  startY: number
): number {
  let cy = startY;
  const tableWidth = SLIDE_CONTENT_WIDTH;
  const yearSuffix =
    report.targetYearLabel === "Semua Tahun" ? "" : ` ${report.targetYearLabel}`;
  const slideRowCount = preparedGroups.reduce((s, g) => s + g.rows.length, 0);

  // Header Section
  ctx.fillStyle = CORP_EMERALD;
  ctx.fillRect(x, cy, tableWidth, DETAIL_TITLE_HEIGHT);
  ctx.fillStyle = CORP_EMERALD_DARK;
  ctx.fillRect(x, cy, 6, DETAIL_TITLE_HEIGHT);

  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.fillStyle = "#ffffff";
  ctx.font = `700 13px ${FONT_FAMILY}`;
  ctx.fillText(
    `Detail Outlook Proyek Water Management${yearSuffix}`,
    x + 16,
    cy + DETAIL_TITLE_HEIGHT / 2
  );

  ctx.textAlign = "right";
  ctx.font = `600 12px ${FONT_FAMILY}`;
  ctx.fillStyle = "#ecfdf5";
  ctx.fillText(
    `${slideRowCount} proyek pada slide ini`,
    x + tableWidth - 14,
    cy + DETAIL_TITLE_HEIGHT / 2
  );
  cy += DETAIL_TITLE_HEIGHT;

  // Header Kolom 15 Kolom (2 baris pada Progres (%))
  ctx.fillStyle = CORP_NAVY;
  ctx.fillRect(x, cy, tableWidth, DETAIL_HEADER_HEIGHT);
  ctx.strokeStyle = "rgba(255, 255, 255, 0.22)";
  ctx.lineWidth = 1;

  let hx = x;
  for (let i = 0; i < DETAIL_COLUMNS.length; i++) {
    const col = DETAIL_COLUMNS[i];
    if (i === 11) {
      const progW = DETAIL_COLUMNS[11].width + DETAIL_COLUMNS[12].width;
      ctx.fillStyle = "#ffffff";
      ctx.font = `700 11px ${FONT_FAMILY}`;
      ctx.textAlign = "center";
      ctx.fillText("Progres (%)", hx + progW / 2, cy + 11.5);
      ctx.beginPath();
      ctx.moveTo(hx, cy + 23);
      ctx.lineTo(hx + progW, cy + 23);
      ctx.stroke();

      ctx.font = `600 10.5px ${FONT_FAMILY}`;
      ctx.fillText("Minggu lalu", hx + DETAIL_COLUMNS[11].width / 2, cy + 34.5);
      ctx.fillText(
        "Minggu ini",
        hx + DETAIL_COLUMNS[11].width + DETAIL_COLUMNS[12].width / 2,
        cy + 34.5
      );
      ctx.beginPath();
      ctx.moveTo(hx + DETAIL_COLUMNS[11].width + 0.5, cy + 23);
      ctx.lineTo(hx + DETAIL_COLUMNS[11].width + 0.5, cy + DETAIL_HEADER_HEIGHT);
      ctx.stroke();
    } else if (i !== 12) {
      ctx.fillStyle = "#ffffff";
      ctx.font = `700 11px ${FONT_FAMILY}`;
      ctx.textAlign = "center";
      const label = i === 13 ? `Outlook${yearSuffix}` : col.label;
      const lines = wrapTextLines(ctx, label, col.width - 10);
      if (lines.length === 1) {
        ctx.fillText(lines[0], hx + col.width / 2, cy + DETAIL_HEADER_HEIGHT / 2);
      } else {
        ctx.fillText(
          lines[0],
          hx + col.width / 2,
          cy + DETAIL_HEADER_HEIGHT / 2 - 7
        );
        ctx.fillText(
          lines[1],
          hx + col.width / 2,
          cy + DETAIL_HEADER_HEIGHT / 2 + 7
        );
      }
    }

    if (i > 0 && i !== 12) {
      ctx.beginPath();
      ctx.moveTo(hx + 0.5, cy);
      ctx.lineTo(hx + 0.5, cy + DETAIL_HEADER_HEIGHT);
      ctx.stroke();
    }
    hx += col.width;
  }
  ctx.strokeStyle = CORP_NAVY;
  ctx.strokeRect(x + 0.5, cy + 0.5, tableWidth - 1, DETAIL_HEADER_HEIGHT - 1);
  cy += DETAIL_HEADER_HEIGHT;

  // Baris Data
  for (const group of preparedGroups) {
    const groupStartY = cy;
    const catColX = x + DETAIL_COLUMNS[0].width;

    for (let rIdx = 0; rIdx < group.rows.length; rIdx++) {
      const pRow = group.rows[rIdx];
      const row = pRow.raw;
      const rh = pRow.height;

      ctx.fillStyle = rIdx % 2 === 1 ? "#f8fafc" : "#ffffff";
      ctx.fillRect(x, cy, tableWidth, rh);

      // Latar status pelaksanaan
      const execX =
        x + DETAIL_COLUMNS.slice(0, 10).reduce((s, c) => s + c.width, 0);
      const execPal = EXEC_PALETTE[row.executionStatus];
      ctx.fillStyle = execPal.bg;
      ctx.fillRect(execX, cy, DETAIL_COLUMNS[10].width, rh);

      const lwX = execX + DETAIL_COLUMNS[10].width;
      const twX = lwX + DETAIL_COLUMNS[11].width;

      // Data bar progres
      const drawBarFill = (bx: number, bw: number, pctVal: number) => {
        const clamped = Math.min(100, Math.max(0, pctVal));
        if (clamped > 0) {
          ctx.fillStyle = "#dcfce7";
          ctx.fillRect(bx + 3, cy + 4, ((bw - 6) * clamped) / 100, rh - 8);
        }
      };
      drawBarFill(lwX, DETAIL_COLUMNS[11].width, row.lastWeekProgress);
      drawBarFill(twX, DETAIL_COLUMNS[12].width, row.thisWeekProgress);

      const outX = twX + DETAIL_COLUMNS[12].width;
      const outPal = OUTLOOK_PALETTE[row.outlook];
      ctx.fillStyle = outPal.bg;
      ctx.fillRect(outX, cy, DETAIL_COLUMNS[13].width, rh);

      // Grid sel
      ctx.strokeStyle = "#cbd5e1";
      ctx.lineWidth = 1;
      let gx = x;
      for (let i = 0; i <= DETAIL_COLUMNS.length; i++) {
        ctx.beginPath();
        ctx.moveTo(gx + 0.5, cy);
        ctx.lineTo(gx + 0.5, cy + rh);
        ctx.stroke();
        if (i < DETAIL_COLUMNS.length) gx += DETAIL_COLUMNS[i].width;
      }
      ctx.beginPath();
      ctx.moveTo(x, cy + rh + 0.5);
      ctx.lineTo(x + DETAIL_COLUMNS[0].width, cy + rh + 0.5);
      ctx.moveTo(catColX + DETAIL_COLUMNS[1].width, cy + rh + 0.5);
      ctx.lineTo(x + tableWidth, cy + rh + 0.5);
      ctx.stroke();

      // Isi Teks Sel
      let cx = x;
      const midY = cy + rh / 2;

      ctx.textBaseline = "middle";
      ctx.textAlign = "center";
      ctx.fillStyle = "#475569";
      ctx.font = `500 12px ${FONT_MONO}`;
      ctx.fillText(String(row.rowNumber), cx + DETAIL_COLUMNS[0].width / 2, midY);
      cx += DETAIL_COLUMNS[0].width + DETAIL_COLUMNS[1].width;

      ctx.textAlign = "left";
      ctx.fillStyle = "#0f172a";
      ctx.font = `500 11.5px ${FONT_MONO}`;
      ctx.fillText(
        truncateTextToWidth(
          ctx,
          row.projectCode,
          DETAIL_COLUMNS[2].width - CELL_PAD_X * 2
        ),
        cx + CELL_PAD_X,
        midY
      );
      cx += DETAIL_COLUMNS[2].width;

      // Nama proyek (multi-line)
      {
        const totalH = pRow.projLines.length * LINE_HEIGHT;
        let ly = cy + (rh - totalH) / 2 + LINE_HEIGHT / 2;
        ctx.font = `600 12px ${FONT_FAMILY}`;
        ctx.fillStyle = "#0f172a";
        for (const line of pRow.projLines) {
          ctx.fillText(line, cx + CELL_PAD_X, ly);
          ly += LINE_HEIGHT;
        }
      }
      cx += DETAIL_COLUMNS[3].width;

      ctx.textAlign = "center";
      ctx.font = `400 11.5px ${FONT_FAMILY}`;
      ctx.fillStyle = "#1e293b";
      ctx.fillText(
        truncateTextToWidth(ctx, row.uom, DETAIL_COLUMNS[4].width - 8),
        cx + DETAIL_COLUMNS[4].width / 2,
        midY
      );
      cx += DETAIL_COLUMNS[4].width;

      ctx.font = `500 11.5px ${FONT_MONO}`;
      ctx.fillText(
        formatWorkVolumeNumber(row.workVolume),
        cx + DETAIL_COLUMNS[5].width / 2,
        midY
      );
      cx += DETAIL_COLUMNS[5].width;

      drawDocFlag(ctx, row.arStatus, cx, cy, DETAIL_COLUMNS[6].width, rh);
      cx += DETAIL_COLUMNS[6].width;

      drawDocFlag(ctx, row.poStatus, cx, cy, DETAIL_COLUMNS[7].width, rh);
      cx += DETAIL_COLUMNS[7].width;

      drawDocFlag(ctx, row.spkStatus, cx, cy, DETAIL_COLUMNS[8].width, rh);
      cx += DETAIL_COLUMNS[8].width;

      ctx.font = `500 11.5px ${FONT_MONO}`;
      ctx.fillStyle = "#0f172a";
      ctx.textAlign = "center";
      ctx.fillText(
        row.targetCompletionLabel,
        cx + DETAIL_COLUMNS[9].width / 2,
        midY
      );
      cx += DETAIL_COLUMNS[9].width;

      ctx.font = `700 11.5px ${FONT_FAMILY}`;
      ctx.fillStyle = execPal.text;
      ctx.fillText(
        row.executionStatus,
        cx + DETAIL_COLUMNS[10].width / 2,
        midY
      );
      cx += DETAIL_COLUMNS[10].width;

      ctx.font = `600 12px ${FONT_MONO}`;
      ctx.fillStyle = "#0f172a";
      ctx.fillText(
        formatProgressPercent(row.lastWeekProgress),
        cx + DETAIL_COLUMNS[11].width / 2,
        midY
      );
      cx += DETAIL_COLUMNS[11].width;

      ctx.fillText(
        formatProgressPercent(row.thisWeekProgress),
        cx + DETAIL_COLUMNS[12].width / 2,
        midY
      );
      cx += DETAIL_COLUMNS[12].width;

      ctx.font = `700 11.5px ${FONT_FAMILY}`;
      ctx.fillStyle = outPal.text;
      ctx.fillText(row.outlook, cx + DETAIL_COLUMNS[13].width / 2, midY);
      cx += DETAIL_COLUMNS[13].width;

      // Keterangan singkat (multi-line)
      {
        const totalH = pRow.remLines.length * LINE_HEIGHT;
        let ly = cy + (rh - totalH) / 2 + LINE_HEIGHT / 2;
        ctx.textAlign = "left";
        ctx.font = `400 11.5px ${FONT_FAMILY}`;
        ctx.fillStyle = row.shortRemarks ? "#1e293b" : "#64748b";
        for (const line of pRow.remLines) {
          ctx.fillText(line, cx + CELL_PAD_X, ly);
          ly += LINE_HEIGHT;
        }
      }

      cy += rh;
    }

    // Sel Kategori ter-merge vertikal
    ctx.fillStyle = "#ecfdf5";
    ctx.fillRect(catColX, groupStartY, DETAIL_COLUMNS[1].width, group.totalHeight);
    ctx.strokeStyle = "#cbd5e1";
    ctx.lineWidth = 1;
    ctx.strokeRect(
      catColX + 0.5,
      groupStartY + 0.5,
      DETAIL_COLUMNS[1].width - 1,
      group.totalHeight - 1
    );

    const catCenterY = groupStartY + group.totalHeight / 2;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = CORP_EMERALD_DARK;
    ctx.font = `700 11.5px ${FONT_FAMILY}`;
    const catLines =
      group.catLines.length > 0
        ? group.catLines
        : wrapTextLines(ctx, group.categoryName, DETAIL_COLUMNS[1].width - 14);
    const catStartY = catCenterY - (catLines.length * 15 + 16) / 2 + 7;
    catLines.forEach((line, i) => {
      ctx.fillText(line, catColX + DETAIL_COLUMNS[1].width / 2, catStartY + i * 15);
    });

    const countText =
      group.rows.length < group.projectCount
        ? `(${group.rows.length} dr ${group.projectCount} proyek)`
        : `(${group.projectCount} proyek)`;
    ctx.font = `500 10.5px ${FONT_FAMILY}`;
    ctx.fillStyle = "#475569";
    ctx.fillText(
      countText,
      catColX + DETAIL_COLUMNS[1].width / 2,
      catStartY + catLines.length * 15 + 3
    );
  }

  return cy;
}

function drawAttentionTableSection(
  ctx: CanvasRenderingContext2D,
  report: WeeklyOutlookReport,
  preparedAttention: PreparedAttentionRow[],
  x: number,
  startY: number
): number {
  let cy = startY;
  const tableWidth = SLIDE_CONTENT_WIDTH;

  ctx.fillStyle = "#b91c1c";
  ctx.fillRect(x, cy, tableWidth, ATT_TITLE_HEIGHT);
  ctx.fillStyle = "#7f1d1d";
  ctx.fillRect(x, cy, 6, ATT_TITLE_HEIGHT);

  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#ffffff";
  ctx.font = `700 13px ${FONT_FAMILY}`;
  ctx.fillText(
    `Proyek yang Perlu Perhatian Khusus (${preparedAttention.length} dari ${report.attentionRows.length} proyek)`,
    x + 16,
    cy + ATT_TITLE_HEIGHT / 2
  );
  cy += ATT_TITLE_HEIGHT;

  // Header Kolom Attention
  ctx.fillStyle = "#991b1b";
  ctx.fillRect(x, cy, tableWidth, ATT_HEADER_HEIGHT);
  let ax = x;
  ctx.fillStyle = "#ffffff";
  ctx.font = `700 11.5px ${FONT_FAMILY}`;
  ATT_COLUMNS.forEach((col, i) => {
    const isLeft = i === 1 || i === 5 || i === 6;
    ctx.textAlign = isLeft ? "left" : "center";
    ctx.fillText(
      col.label,
      isLeft ? ax + CELL_PAD_X : ax + col.width / 2,
      cy + ATT_HEADER_HEIGHT / 2
    );
    if (i > 0) {
      ctx.strokeStyle = "rgba(255, 255, 255, 0.25)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(ax + 0.5, cy);
      ctx.lineTo(ax + 0.5, cy + ATT_HEADER_HEIGHT);
      ctx.stroke();
    }
    ax += col.width;
  });
  cy += ATT_HEADER_HEIGHT;

  for (let idx = 0; idx < preparedAttention.length; idx++) {
    const item = preparedAttention[idx];
    const rh = item.height;

    ctx.fillStyle = idx % 2 === 1 ? "#f8fafc" : "#ffffff";
    ctx.fillRect(x, cy, tableWidth, rh);

    const outX =
      x +
      ATT_COLUMNS[0].width +
      ATT_COLUMNS[1].width +
      ATT_COLUMNS[2].width +
      ATT_COLUMNS[3].width;
    const outPal = OUTLOOK_PALETTE[item.raw.outlook];
    ctx.fillStyle = outPal.bg;
    ctx.fillRect(outX, cy, ATT_COLUMNS[4].width, rh);

    ctx.strokeStyle = "#cbd5e1";
    ctx.lineWidth = 1;
    let gx = x;
    for (let i = 0; i <= ATT_COLUMNS.length; i++) {
      ctx.beginPath();
      ctx.moveTo(gx + 0.5, cy);
      ctx.lineTo(gx + 0.5, cy + rh);
      ctx.stroke();
      if (i < ATT_COLUMNS.length) gx += ATT_COLUMNS[i].width;
    }
    ctx.beginPath();
    ctx.moveTo(x, cy + rh + 0.5);
    ctx.lineTo(x + tableWidth, cy + rh + 0.5);
    ctx.stroke();

    let cx = x;
    const midY = cy + rh / 2;

    ctx.textBaseline = "middle";
    ctx.textAlign = "center";
    ctx.fillStyle = "#475569";
    ctx.font = `500 12px ${FONT_MONO}`;
    ctx.fillText(String(item.displayIndex), cx + ATT_COLUMNS[0].width / 2, midY);
    cx += ATT_COLUMNS[0].width;

    // Nama proyek + kode
    {
      const totalH = item.projLines.length * LINE_HEIGHT;
      let ly = cy + (rh - totalH) / 2 + LINE_HEIGHT / 2;
      ctx.textAlign = "left";
      ctx.font = `600 12px ${FONT_FAMILY}`;
      ctx.fillStyle = "#0f172a";
      for (const line of item.projLines) {
        ctx.fillText(line, cx + CELL_PAD_X, ly);
        ly += LINE_HEIGHT;
      }
    }
    cx += ATT_COLUMNS[1].width;

    ctx.textAlign = "center";
    ctx.font = `500 11.5px ${FONT_MONO}`;
    ctx.fillStyle = "#0f172a";
    ctx.fillText(
      item.raw.targetCompletionLabel,
      cx + ATT_COLUMNS[2].width / 2,
      midY
    );
    cx += ATT_COLUMNS[2].width;

    ctx.font = `600 12px ${FONT_MONO}`;
    ctx.fillText(
      formatProgressPercent(item.raw.thisWeekProgress),
      cx + ATT_COLUMNS[3].width / 2,
      midY
    );
    cx += ATT_COLUMNS[3].width;

    ctx.font = `700 11.5px ${FONT_FAMILY}`;
    ctx.fillStyle = outPal.text;
    ctx.fillText(item.raw.outlook, cx + ATT_COLUMNS[4].width / 2, midY);
    cx += ATT_COLUMNS[4].width;

    // Kendala / Issue (multi-line)
    {
      const totalH = item.issueLines.length * LINE_HEIGHT;
      let ly = cy + (rh - totalH) / 2 + LINE_HEIGHT / 2;
      ctx.textAlign = "left";
      ctx.font = `400 11.5px ${FONT_FAMILY}`;
      ctx.fillStyle = item.raw.isIssueMissing ? "#64748b" : "#0f172a";
      for (const line of item.issueLines) {
        ctx.fillText(line, cx + CELL_PAD_X, ly);
        ly += LINE_HEIGHT;
      }
    }
    cx += ATT_COLUMNS[5].width;

    // Corrective Action (multi-line)
    {
      const totalH = item.caLines.length * LINE_HEIGHT;
      let ly = cy + (rh - totalH) / 2 + LINE_HEIGHT / 2;
      ctx.textAlign = "left";
      ctx.font = `400 11.5px ${FONT_FAMILY}`;
      ctx.fillStyle = "#0f172a";
      for (const line of item.caLines) {
        ctx.fillText(line, cx + CELL_PAD_X, ly);
        ly += LINE_HEIGHT;
      }
    }

    cy += rh;
  }

  return cy;
}

function drawEmptyStateCard(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number
) {
  fillRoundedRect(ctx, x, y, w, h, 10, "#ffffff");
  strokeRoundedRect(ctx, x, y, w, h, 10, "#cbd5e1", 1.2);

  const cx = x + w / 2;
  const cy = y + h / 2 - 12;

  // Ikon vektor slide kosong
  ctx.save();
  ctx.strokeStyle = "#64748b";
  ctx.lineWidth = 2;
  buildRoundedRectPath(ctx, cx - 22, cy - 42, 44, 32, 4);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx, cy - 10);
  ctx.lineTo(cx, cy - 2);
  ctx.moveTo(cx - 12, cy - 2);
  ctx.lineTo(cx + 12, cy - 2);
  ctx.moveTo(cx - 12, cy - 30);
  ctx.lineTo(cx + 12, cy - 30);
  ctx.moveTo(cx - 12, cy - 22);
  ctx.lineTo(cx + 6, cy - 22);
  ctx.stroke();
  ctx.restore();

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = CORP_NAVY;
  ctx.font = `700 18px ${FONT_FAMILY}`;
  ctx.fillText("Belum Ada Proyek pada Cakupan Filter Ini", cx, cy + 20);

  ctx.fillStyle = "#475569";
  ctx.font = `400 13.5px ${FONT_FAMILY}`;
  ctx.fillText(
    "Sesuaikan filter Perusahaan (PT), Tahun Target, atau Status Outlook untuk menampilkan detail proyek.",
    cx,
    cy + 48
  );
}

function renderSingleSlideCanvas(
  report: WeeklyOutlookReport,
  spec: WeeklySlideSpec,
  meta: WeeklyCapturePngMeta,
  measureCtx: CanvasRenderingContext2D
): HTMLCanvasElement {
  const projMaxW = DETAIL_COLUMNS[3].width - CELL_PAD_X * 2;
  const remMaxW = DETAIL_COLUMNS[14].width - CELL_PAD_X * 2;

  // Hitung dimensi detail groups
  const preparedGroups: PreparedDetailGroup[] = [];
  let detailBodyHeight = 0;

  for (const group of spec.detailGroups) {
    let groupH = 0;
    const pRows: PreparedDetailRow[] = [];
    for (const row of group.rows) {
      measureCtx.font = `600 12px ${FONT_FAMILY}`;
      const projLines = wrapTextLines(measureCtx, row.projectName, projMaxW);
      measureCtx.font = `400 11.5px ${FONT_FAMILY}`;
      const remLines = wrapTextLines(
        measureCtx,
        row.shortRemarks || "-",
        remMaxW
      );
      const rowH = Math.max(
        MIN_DETAIL_ROW_HEIGHT,
        Math.max(projLines.length, remLines.length) * LINE_HEIGHT + CELL_PAD_Y * 2
      );
      groupH += rowH;
      pRows.push({ raw: row, projLines, remLines, height: rowH });
    }

    measureCtx.font = `700 11.5px ${FONT_FAMILY}`;
    const catLines = wrapTextLines(
      measureCtx,
      group.categoryName,
      DETAIL_COLUMNS[1].width - 14
    );
    const minGroupH = computeMinCategoryGroupHeight(catLines.length);
    if (pRows.length > 0 && groupH < minGroupH) {
      const extra = minGroupH - groupH;
      const perRowExtra = Math.floor(extra / pRows.length);
      const remainder = extra - perRowExtra * pRows.length;
      for (let i = 0; i < pRows.length; i++) {
        pRows[i].height += perRowExtra + (i === pRows.length - 1 ? remainder : 0);
      }
      groupH = minGroupH;
    }

    detailBodyHeight += groupH;
    preparedGroups.push({
      categoryName: group.categoryName,
      catLines,
      projectCount: group.projectCount,
      totalHeight: groupH,
      rows: pRows,
    });
  }

  // Hitung dimensi attention rows
  const attProjMaxW = ATT_COLUMNS[1].width - CELL_PAD_X * 2;
  const attIssueMaxW = ATT_COLUMNS[5].width - CELL_PAD_X * 2;
  const attCaMaxW = ATT_COLUMNS[6].width - CELL_PAD_X * 2;

  const preparedAttention: PreparedAttentionRow[] = spec.includeAttention
    ? spec.attentionRows.map((row, localIdx) => {
        const globalPos = report.attentionRows.findIndex(
          (r) => r.projectId === row.projectId
        );
        const displayIndex = globalPos >= 0 ? globalPos + 1 : localIdx + 1;

        measureCtx.font = `600 12px ${FONT_FAMILY}`;
        const projLines = wrapTextLines(
          measureCtx,
          `${row.projectName} (${row.projectCode})`,
          attProjMaxW
        );
        measureCtx.font = `400 11.5px ${FONT_FAMILY}`;
        const issueLines = wrapTextLines(
          measureCtx,
          row.issueText || "-",
          attIssueMaxW
        );
        const caLines =
          row.correctiveActionItems.length > 0
            ? row.correctiveActionItems.flatMap((it) =>
                wrapTextLines(measureCtx, `- ${it}`, attCaMaxW)
              )
            : ["-"];
        const height = Math.max(
          MIN_ATTENTION_ROW_HEIGHT,
          Math.max(projLines.length, issueLines.length, caLines.length) *
            LINE_HEIGHT +
            CELL_PAD_Y * 2
        );
        return {
          displayIndex,
          raw: row,
          projLines,
          issueLines,
          caLines,
          height,
        };
      })
    : [];

  const hasDetail = preparedGroups.length > 0;
  const hasAttention = preparedAttention.length > 0;
  const showEmptyCard = !hasDetail && !hasAttention;

  let measuredContentHeight = 0;
  if (spec.includeSummary) {
    measuredContentHeight += SUMMARY_SECTION_HEIGHT;
    if (hasDetail || hasAttention || showEmptyCard) {
      measuredContentHeight += 16;
    }
  }
  if (hasDetail) {
    measuredContentHeight +=
      DETAIL_TITLE_HEIGHT + DETAIL_HEADER_HEIGHT + detailBodyHeight;
  }
  if (hasAttention) {
    if (hasDetail) measuredContentHeight += 16;
    measuredContentHeight +=
      ATT_TITLE_HEIGHT +
      ATT_HEADER_HEIGHT +
      preparedAttention.reduce((s, r) => s + r.height, 0);
  }
  const emptyCardHeight = showEmptyCard
    ? Math.max(240, SLIDE_CONTENT_HEIGHT - measuredContentHeight)
    : 0;
  if (showEmptyCard) {
    measuredContentHeight += emptyCardHeight;
  }

  // Siapkan kanvas 3840x2160 (skala 2x dari 1920x1080)
  const canvas = document.createElement("canvas");
  canvas.width = SLIDE_WIDTH * SLIDE_PIXEL_SCALE;
  canvas.height = SLIDE_HEIGHT * SLIDE_PIXEL_SCALE;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Gagal menginisialisasi Canvas 2D untuk slide 16:9.");
  }

  ctx.scale(SLIDE_PIXEL_SCALE, SLIDE_PIXEL_SCALE);

  // Latar slide bersih
  ctx.fillStyle = "#f8fafc";
  ctx.fillRect(0, 0, SLIDE_WIDTH, SLIDE_HEIGHT);

  drawSlideHeader(ctx, report, spec);
  drawSlideFooter(ctx, spec, meta);

  // Proteksi anti-clipping bila terdapat teks sangat panjang di satu baris
  const fitScale =
    measuredContentHeight > SLIDE_CONTENT_HEIGHT
      ? Math.max(0.5, SLIDE_CONTENT_HEIGHT / measuredContentHeight)
      : 1;
  const offsetX =
    SLIDE_PADDING_X + (SLIDE_CONTENT_WIDTH * (1 - fitScale)) / 2;

  ctx.save();
  ctx.translate(offsetX, SLIDE_CONTENT_TOP);
  if (fitScale < 1) {
    ctx.scale(fitScale, fitScale);
  }

  let cy = 0;
  if (spec.includeSummary) {
    drawSummarySection(ctx, report, 0, cy, SLIDE_CONTENT_WIDTH);
    cy += SUMMARY_SECTION_HEIGHT;
    if (hasDetail || hasAttention || showEmptyCard) {
      cy += 16;
    }
  }

  if (hasDetail) {
    cy = drawDetailTableSection(ctx, report, preparedGroups, 0, cy);
  }

  if (hasAttention) {
    if (hasDetail) cy += 16;
    cy = drawAttentionTableSection(ctx, report, preparedAttention, 0, cy);
  }

  if (showEmptyCard) {
    drawEmptyStateCard(ctx, 0, cy, SLIDE_CONTENT_WIDTH, emptyCardHeight);
  }

  ctx.restore();
  return canvas;
}

function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error("Gagal mengonversi slide menjadi berkas PNG."));
          return;
        }
        resolve(blob);
      },
      "image/png",
      1
    );
  });
}

function resolveSlideFileMeta(
  report: WeeklyOutlookReport,
  meta: WeeklyCapturePngMeta
): { yearSegment: string; stamp: string } {
  const yearSegment =
    report.targetYearLabel === "Semua Tahun"
      ? "semua-tahun"
      : report.targetYearLabel.replace(/[^a-zA-Z0-9_-]+/g, "-").toLowerCase();
  const stamp = formatWibDateStamp(meta.generatedAt);
  return { yearSegment, stamp };
}

async function prepareSlideMeasureContext(): Promise<{
  measureCanvas: HTMLCanvasElement;
  measureCtx: CanvasRenderingContext2D;
}> {
  if (typeof document === "undefined") {
    throw new Error("Fitur capture slide 16:9 hanya tersedia di browser.");
  }
  if (document.fonts?.ready) {
    await document.fonts.ready;
  }

  const measureCanvas = document.createElement("canvas");
  const measureCtx = measureCanvas.getContext("2d");
  if (!measureCtx) {
    throw new Error("Context Canvas 2D tidak tersedia.");
  }
  return { measureCanvas, measureCtx };
}

/**
 * Merender satu slide 16:9 spesifik (1920x1080 logis, 3840x2160 pixel fisik)
 * tanpa mengalokasikan kanvas untuk slide lain di dalam deck.
 */
export async function renderWeeklySlideToCanvas(
  report: WeeklyOutlookReport,
  meta: WeeklyCapturePngMeta,
  slideIndex = 0,
  options?: { prebuiltPlan?: WeeklySlideSpec[]; includeDataUrl?: boolean }
): Promise<RenderedWeeklySlide> {
  const { measureCanvas, measureCtx } = await prepareSlideMeasureContext();
  try {
    const plan = options?.prebuiltPlan ?? buildWeeklySlideDeckPlan(report);
    const clampedIdx = Math.max(
      0,
      Math.min(plan.length - 1, Math.floor(slideIndex))
    );
    const spec = plan[clampedIdx];
    const canvas = renderSingleSlideCanvas(report, spec, meta, measureCtx);
    return {
      spec,
      canvas,
      ...(options?.includeDataUrl
        ? { dataUrl: canvas.toDataURL("image/png") }
        : {}),
      width: SLIDE_WIDTH,
      height: SLIDE_HEIGHT,
    };
  } finally {
    releaseSlideCanvas(measureCanvas);
  }
}

/**
 * Merender seluruh slide 16:9 (1920x1080 logis, 3840x2160 pixel fisik) ke Canvas 2D.
 */
export async function renderWeeklySlidesToCanvases(
  report: WeeklyOutlookReport,
  meta: WeeklyCapturePngMeta,
  options?: { includeDataUrl?: boolean }
): Promise<RenderedWeeklySlide[]> {
  const { measureCanvas, measureCtx } = await prepareSlideMeasureContext();
  try {
    const plan = buildWeeklySlideDeckPlan(report);
    return plan.map((spec) => {
      const canvas = renderSingleSlideCanvas(report, spec, meta, measureCtx);
      return {
        spec,
        canvas,
        ...(options?.includeDataUrl
          ? { dataUrl: canvas.toDataURL("image/png") }
          : {}),
        width: SLIDE_WIDTH,
        height: SLIDE_HEIGHT,
      };
    });
  } finally {
    releaseSlideCanvas(measureCanvas);
  }
}

/**
 * Mengunduh satu slide 16:9 sebagai berkas PNG beresolusi tinggi (3840x2160).
 * @param slideIndex Indeks slide berbasis 0 (default 0).
 */
export async function downloadWeeklySlidePng(
  report: WeeklyOutlookReport,
  meta: WeeklyCapturePngMeta,
  slideIndex = 0
): Promise<string> {
  const target = await renderWeeklySlideToCanvas(report, meta, slideIndex);
  try {
    const blob = await canvasToPngBlob(target.canvas);
    const { yearSegment, stamp } = resolveSlideFileMeta(report, meta);
    const fileName = `weekly-outlook-slides-${yearSegment}-${stamp}-slide-${target.spec.index}.png`;
    triggerBlobDownload(blob, fileName);
    return fileName;
  } finally {
    releaseSlideCanvas(target.canvas);
  }
}

/**
 * Mengunduh seluruh slide 16:9 sebagai berkas PNG individual secara bertahap (per slide).
 */
export async function downloadAllWeeklySlidesPng(
  report: WeeklyOutlookReport,
  meta: WeeklyCapturePngMeta
): Promise<string[]> {
  const { measureCanvas, measureCtx } = await prepareSlideMeasureContext();
  const plan = buildWeeklySlideDeckPlan(report);
  const { yearSegment, stamp } = resolveSlideFileMeta(report, meta);
  const fileNames: string[] = [];

  try {
    for (let i = 0; i < plan.length; i++) {
      const spec = plan[i];
      const canvas = renderSingleSlideCanvas(report, spec, meta, measureCtx);
      try {
        const blob = await canvasToPngBlob(canvas);
        const fileName = `weekly-outlook-slides-${yearSegment}-${stamp}-slide-${spec.index}-dari-${spec.total}.png`;
        triggerBlobDownload(blob, fileName);
        fileNames.push(fileName);
      } finally {
        releaseSlideCanvas(canvas);
      }
      if (i < plan.length - 1) {
        await new Promise((resolve) => setTimeout(resolve, 120));
      }
    }
  } finally {
    releaseSlideCanvas(measureCanvas);
  }

  return fileNames;
}

/**
 * Menyalin gambar PNG slide 16:9 terpilih ke clipboard sistem.
 * @param slideIndex Indeks slide berbasis 0 (default 0).
 */
export async function copyWeeklySlidePngToClipboard(
  report: WeeklyOutlookReport,
  meta: WeeklyCapturePngMeta,
  slideIndex = 0
): Promise<{ copied: boolean; fallbackReason?: string }> {
  const target = await renderWeeklySlideToCanvas(report, meta, slideIndex);
  let blob: Blob;
  try {
    blob = await canvasToPngBlob(target.canvas);
  } finally {
    releaseSlideCanvas(target.canvas);
  }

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
    console.error("Gagal menyalin slide 16:9 ke clipboard:", err);
    return {
      copied: false,
      fallbackReason:
        "Izin clipboard gambar ditolak oleh browser. Gunakan tombol Unduh PNG sebagai alternatif.",
    };
  }
}

/**
 * Mengekspor seluruh slide 16:9 ke dalam dokumen PDF widescreen 16:9 (338.67 x 190.5 mm)
 * secara streaming per slide agar tidak menumpuk buffer kanvas/base64 di memori.
 */
export async function downloadWeeklySlidesPdf16x9(
  report: WeeklyOutlookReport,
  meta: WeeklyCapturePngMeta
): Promise<string> {
  const [{ measureCanvas, measureCtx }, { jsPDF }] = await Promise.all([
    prepareSlideMeasureContext(),
    import("jspdf"),
  ]);

  const plan = buildWeeklySlideDeckPlan(report);
  const pageFormat: [number, number] = [338.67, 190.5];
  const doc = new jsPDF({
    orientation: "landscape",
    unit: "mm",
    format: pageFormat,
    compress: true,
  });

  try {
    for (let idx = 0; idx < plan.length; idx++) {
      const spec = plan[idx];
      const canvas = renderSingleSlideCanvas(report, spec, meta, measureCtx);
      try {
        if (idx > 0) {
          doc.addPage(pageFormat, "landscape");
        }
        const dataUrl = canvas.toDataURL("image/png");
        doc.addImage(
          dataUrl,
          "PNG",
          0,
          0,
          pageFormat[0],
          pageFormat[1],
          undefined,
          "FAST"
        );
      } finally {
        releaseSlideCanvas(canvas);
      }
    }
  } finally {
    releaseSlideCanvas(measureCanvas);
  }

  const { yearSegment, stamp } = resolveSlideFileMeta(report, meta);
  const fileName = `weekly-outlook-slides-${yearSegment}-${stamp}.pdf`;
  const blob = doc.output("blob");
  triggerBlobDownload(blob, fileName);
  return fileName;
}
