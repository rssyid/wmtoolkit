import { formatIDDate, formatIDR, formatWibTime } from "@/lib/utils";
import { triggerBlobDownload } from "@/lib/xlsx-writer";
import type { AFCEApprovalLevelItem, AFCEDocument } from "@/types";

export interface AfceTimelineCaptureMeta {
  projectCode?: string;
  projectName?: string;
  generatedAt: Date;
}

const CANVAS_WIDTH = 920;
const PADDING_X = 28;
const PADDING_Y = 24;
const RAIL_COL_WIDTH = 24;
const RAIL_GAP = 14;
const HEADER_BOTTOM_GAP = 20;
const HEADER_BORDER_OFFSET = 14;
const FOOTER_HEIGHT = 28;
const MAX_CANVAS_HEIGHT = 14000;

const FONT_FAMILY = '"Plus Jakarta Sans", "Segoe UI", system-ui, sans-serif';
const FONT_MONO = '"IBM Plex Mono", "Consolas", ui-monospace, monospace';

interface LevelVisualStyle {
  badgeLabel: string;
  badgeBg: string;
  badgeText: string;
  badgeBorder: string | null;
  isMuted: boolean;
}

function getLevelVisualStyle(status: AFCEApprovalLevelItem["status"]): LevelVisualStyle {
  switch (status) {
    case "Approved":
      return {
        badgeLabel: "Disetujui",
        badgeBg: "#ecfdf5",
        badgeText: "#0f6a49",
        badgeBorder: "#a7f3d0",
        isMuted: false,
      };
    case "Pending":
      return {
        badgeLabel: "Sedang diproses",
        badgeBg: "#111827",
        badgeText: "#ffffff",
        badgeBorder: null,
        isMuted: false,
      };
    case "Need Revision":
      return {
        badgeLabel: "Perlu revisi",
        badgeBg: "#fff7ed",
        badgeText: "#9a3412",
        badgeBorder: "#fed7aa",
        isMuted: false,
      };
    case "Rejected":
      return {
        badgeLabel: "Ditolak",
        badgeBg: "#fef2f2",
        badgeText: "#b91c1c",
        badgeBorder: "#fecaca",
        isMuted: false,
      };
    default:
      return {
        badgeLabel: "Menunggu giliran",
        badgeBg: "#ffffff",
        badgeText: "#596370",
        badgeBorder: "#d1d5db",
        isMuted: true,
      };
  }
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const clean = (text || "").trim();
  if (!clean) return [];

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
    if (currentLine) {
      result.push(currentLine);
    }
  }

  return result;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number
) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + r);
  ctx.lineTo(x + width, y + height - r);
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  ctx.lineTo(x + r, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function formatDateStamp(date: Date): string {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  return `${yyyy}${mm}${dd}`;
}

interface PreparedNode {
  item: AFCEApprovalLevelItem;
  style: LevelVisualStyle;
  levelLabel: string;
  metaLines: string[];
  noteLines: string[];
  height: number;
}

/**
 * Merender seluruh tahapan alur persetujuan AFCE (Level 1..N) menjadi gambar PNG resolusi tinggi
 * terlepas dari kondisi scroll container pada antarmuka web.
 */
export async function renderAfceTimelineToPngBlob(
  afce: AFCEDocument,
  meta: AfceTimelineCaptureMeta
): Promise<Blob> {
  if (typeof document === "undefined") {
    throw new Error("Render gambar hanya dapat dijalankan di browser.");
  }

  const levels = afce.approvalMatrixLevels || [];
  if (levels.length === 0) {
    throw new Error("Belum ada tahapan persetujuan pada dokumen AFCE ini.");
  }

  if (document.fonts && document.fonts.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // Abaikan kegagalan font loading dan lanjutkan dengan fallback sistem
    }
  }

  const measureCanvas = document.createElement("canvas");
  const mCtx = measureCanvas.getContext("2d");
  if (!mCtx) {
    throw new Error("Gagal menginisialisasi Canvas 2D.");
  }

  const contentX = PADDING_X + RAIL_COL_WIDTH + RAIL_GAP;
  const contentMaxWidth = CANVAS_WIDTH - contentX - PADDING_X;

  const approvedCount = levels.filter((lvl) => lvl.status === "Approved").length;
  const summaryBadgeText = `${approvedCount}/${levels.length} tingkat disetujui`;
  const subTitleParts = [
    meta.projectCode || null,
    afce.afceNumber,
    formatIDR(afce.value),
    afce.sapDocNumber ? `SAP Ref: ${afce.sapDocNumber}` : null,
  ].filter(Boolean);
  const subtitleText = meta.projectName
    ? `${subTitleParts.join("  |  ")}  |  ${meta.projectName}`
    : subTitleParts.join("  |  ");

  mCtx.font = `400 12px ${FONT_FAMILY}`;
  const subtitleLines = wrapTextLines(mCtx, subtitleText, CANVAS_WIDTH - PADDING_X * 2 - 180);
  const headerBlockHeight = 26 + Math.max(1, subtitleLines.length) * 16 + HEADER_BORDER_OFFSET;

  const preparedNodes: PreparedNode[] = [];
  let timelineHeight = 0;

  for (let idx = 0; idx < levels.length; idx++) {
    const item = levels[idx];
    const style = getLevelVisualStyle(item.status);
    const hasDecision =
      item.status === "Approved" ||
      item.status === "Need Revision" ||
      item.status === "Rejected";

    const metaSegments: string[] = [];
    if (hasDecision) {
      if (item.decidedAt) metaSegments.push(formatIDDate(item.decidedAt));
      if (item.approverName) metaSegments.push(item.approverName);
      if (item.sapDocNumber) metaSegments.push(item.sapDocNumber);
    } else {
      metaSegments.push(item.approverJabatan || item.label);
    }

    const metaText = metaSegments.join("  |  ");
    mCtx.font = `400 12px ${FONT_FAMILY}`;
    const metaLines = metaText ? wrapTextLines(mCtx, metaText, contentMaxWidth) : [];

    let descriptionText = "";
    if (hasDecision && item.note) {
      descriptionText = `"${item.note}"`;
    } else if (item.status === "Pending") {
      descriptionText = "Menunggu pencatatan hasil persetujuan SAP.";
    } else if (item.status === "Waiting") {
      descriptionText = "Akan aktif setelah level sebelumnya disetujui.";
    }

    mCtx.font = `400 12px ${FONT_FAMILY}`;
    const noteLines = descriptionText
      ? wrapTextLines(mCtx, descriptionText, contentMaxWidth)
      : [];

    const titleHeight = 22;
    const metaHeight = metaLines.length > 0 ? 4 + metaLines.length * 17 : 0;
    const noteHeight = noteLines.length > 0 ? 6 + noteLines.length * 17 : 0;
    const bottomSpacing = idx === levels.length - 1 ? 8 : 24;
    const nodeHeight = titleHeight + metaHeight + noteHeight + bottomSpacing;

    timelineHeight += nodeHeight;
    preparedNodes.push({
      item,
      style,
      levelLabel: `Level ${item.level}`,
      metaLines,
      noteLines,
      height: nodeHeight,
    });
  }

  const totalLogicalHeight =
    PADDING_Y +
    headerBlockHeight +
    HEADER_BOTTOM_GAP +
    timelineHeight +
    FOOTER_HEIGHT +
    PADDING_Y;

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

  // Latar kanvas putih bersih dengan batas tepi tipis
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, CANVAS_WIDTH, totalLogicalHeight);
  ctx.strokeStyle = "#e5e7eb";
  ctx.lineWidth = 1;
  ctx.strokeRect(0.5, 0.5, CANVAS_WIDTH - 1, totalLogicalHeight - 1);

  // Header
  let cursorY = PADDING_Y;
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.fillStyle = "#111827";
  ctx.font = `700 16px ${FONT_FAMILY}`;
  ctx.fillText("Alur persetujuan berjenjang SAP", PADDING_X, cursorY + 12);

  // Pil progres di kanan header
  ctx.font = `600 11.5px ${FONT_MONO}`;
  const summaryTextW = ctx.measureText(summaryBadgeText).width;
  const summaryPillW = summaryTextW + 20;
  const summaryPillH = 24;
  const summaryPillX = CANVAS_WIDTH - PADDING_X - summaryPillW;
  const summaryPillY = cursorY + 1;

  drawRoundedRect(ctx, summaryPillX, summaryPillY, summaryPillW, summaryPillH, 6);
  ctx.fillStyle = "#f1f3f5";
  ctx.fill();
  ctx.strokeStyle = "#d1d5db";
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = "#111827";
  ctx.textAlign = "center";
  ctx.fillText(summaryBadgeText, summaryPillX + summaryPillW / 2, summaryPillY + summaryPillH / 2);

  // Subjudul proyek & nilai AFCE
  ctx.textAlign = "left";
  ctx.font = `400 12px ${FONT_FAMILY}`;
  ctx.fillStyle = "#4b5563";
  let subY = cursorY + 32;
  for (const line of subtitleLines) {
    ctx.fillText(line, PADDING_X, subY);
    subY += 16;
  }

  const headerDividerY = PADDING_Y + headerBlockHeight;
  ctx.strokeStyle = "#e5e7eb";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(PADDING_X, headerDividerY + 0.5);
  ctx.lineTo(CANVAS_WIDTH - PADDING_X, headerDividerY + 0.5);
  ctx.stroke();

  cursorY = headerDividerY + HEADER_BOTTOM_GAP;

  // Render daftar timeline vertikal penuh
  const railCenterX = PADDING_X + RAIL_COL_WIDTH / 2;

  for (let idx = 0; idx < preparedNodes.length; idx++) {
    const node = preparedNodes[idx];
    const isLast = idx === preparedNodes.length - 1;
    const nodeCenterY = cursorY + 11;

    // Garis konektor vertikal ke tahap berikutnya
    if (!isLast) {
      const nextCenterY = cursorY + node.height + 11;
      ctx.strokeStyle = "#d1d5db";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(railCenterX, nodeCenterY + 10);
      ctx.lineTo(railCenterX, nextCenterY - 10);
      ctx.stroke();
    }

    // Lingkaran indikator status
    const status = node.item.status;
    if (status === "Approved") {
      ctx.beginPath();
      ctx.arc(railCenterX, nodeCenterY, 7, 0, Math.PI * 2);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
      ctx.strokeStyle = "#059669";
      ctx.lineWidth = 3;
      ctx.stroke();
    } else if (status === "Pending") {
      ctx.beginPath();
      ctx.arc(railCenterX, nodeCenterY, 10.5, 0, Math.PI * 2);
      ctx.fillStyle = "#e5e7eb";
      ctx.fill();

      ctx.beginPath();
      ctx.arc(railCenterX, nodeCenterY, 6.5, 0, Math.PI * 2);
      ctx.fillStyle = "#111827";
      ctx.fill();
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 2;
      ctx.stroke();
    } else if (status === "Need Revision") {
      ctx.beginPath();
      ctx.arc(railCenterX, nodeCenterY, 7, 0, Math.PI * 2);
      ctx.fillStyle = "#fff7ed";
      ctx.fill();
      ctx.strokeStyle = "#d97706";
      ctx.lineWidth = 3;
      ctx.stroke();
    } else if (status === "Rejected") {
      ctx.beginPath();
      ctx.arc(railCenterX, nodeCenterY, 7, 0, Math.PI * 2);
      ctx.fillStyle = "#fef2f2";
      ctx.fill();
      ctx.strokeStyle = "#dc2626";
      ctx.lineWidth = 3;
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(railCenterX, nodeCenterY, 7, 0, Math.PI * 2);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
      ctx.strokeStyle = "#d1d5db";
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    // Baris Judul: Level X + Nama Peran + Pil Status
    let titleX = contentX;
    ctx.textAlign = "left";
    ctx.font = `500 12px ${FONT_MONO}`;
    ctx.fillStyle = node.style.isMuted ? "#596370" : "#4b5563";
    ctx.fillText(node.levelLabel, titleX, nodeCenterY);
    titleX += ctx.measureText(node.levelLabel).width + 8;

    ctx.font = `600 14px ${FONT_FAMILY}`;
    ctx.fillStyle = node.style.isMuted ? "#596370" : "#111827";
    ctx.fillText(node.item.label, titleX, nodeCenterY);
    titleX += ctx.measureText(node.item.label).width + 10;

    // Pil status inline
    ctx.font = `600 11px ${FONT_FAMILY}`;
    const pillTextW = ctx.measureText(node.style.badgeLabel).width;
    const pillW = pillTextW + 18;
    const pillH = 20;
    const pillY = nodeCenterY - pillH / 2;

    drawRoundedRect(ctx, titleX, pillY, pillW, pillH, pillH / 2);
    ctx.fillStyle = node.style.badgeBg;
    ctx.fill();
    if (node.style.badgeBorder) {
      ctx.strokeStyle = node.style.badgeBorder;
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    ctx.fillStyle = node.style.badgeText;
    ctx.textAlign = "center";
    ctx.fillText(node.style.badgeLabel, titleX + pillW / 2, nodeCenterY);

    // Metadata
    let textY = cursorY + 26;
    ctx.textAlign = "left";
    if (node.metaLines.length > 0) {
      ctx.font = `500 12px ${FONT_FAMILY}`;
      ctx.fillStyle = node.style.isMuted ? "#596370" : "#4b5563";
      for (const line of node.metaLines) {
        ctx.fillText(line, contentX, textY + 6);
        textY += 17;
      }
      textY += 2;
    }

    // Deskripsi / Catatan
    if (node.noteLines.length > 0) {
      ctx.font = `400 12px ${FONT_FAMILY}`;
      ctx.fillStyle = node.style.isMuted ? "#596370" : "#4b5563";
      for (const line of node.noteLines) {
        ctx.fillText(line, contentX, textY + 6);
        textY += 17;
      }
    }

    cursorY += node.height;
  }

  // Footer
  const footerDividerY = cursorY + 4;
  ctx.strokeStyle = "#e5e7eb";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(PADDING_X, footerDividerY + 0.5);
  ctx.lineTo(CANVAS_WIDTH - PADDING_X, footerDividerY + 0.5);
  ctx.stroke();

  const timeLabel = `${formatIDDate(meta.generatedAt, true)} ${formatWibTime(
    meta.generatedAt
  )} WIB`;
  ctx.font = `400 11px ${FONT_FAMILY}`;
  ctx.fillStyle = "#596370";
  ctx.textAlign = "left";
  ctx.fillText(`WM-Toolkit | ${afce.afceNumber}`, PADDING_X, footerDividerY + 18);
  ctx.textAlign = "right";
  ctx.fillText(
    `Diambil pada ${timeLabel}`,
    CANVAS_WIDTH - PADDING_X,
    footerDividerY + 18
  );

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error("Gagal mengonversi timeline AFCE menjadi gambar PNG."));
          return;
        }
        resolve(blob);
      },
      "image/png",
      1
    );
  });
}

export async function copyAfceTimelinePngToClipboard(
  afce: AFCEDocument,
  meta: AfceTimelineCaptureMeta
): Promise<{
  copied: boolean;
  downloadedFileName?: string;
  fallbackReason?: string;
}> {
  const blob = await renderAfceTimelineToPngBlob(afce, meta);
  const safeCode = (meta.projectCode || afce.afceNumber || "AFCE").replace(
    /[^a-zA-Z0-9_-]/g,
    "-"
  );
  const fileName = `Timeline-AFCE-${safeCode}-${formatDateStamp(meta.generatedAt)}.png`;

  if (
    typeof navigator === "undefined" ||
    !navigator.clipboard ||
    typeof navigator.clipboard.write !== "function" ||
    typeof ClipboardItem === "undefined"
  ) {
    triggerBlobDownload(blob, fileName);
    return {
      copied: false,
      downloadedFileName: fileName,
      fallbackReason: "Peramban tidak mendukung penyalinan gambar ke papan klip. Berkas PNG diunduh otomatis.",
    };
  }

  try {
    await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
    return { copied: true };
  } catch (err) {
    console.error("Gagal menyalin gambar timeline AFCE ke clipboard:", err);
    triggerBlobDownload(blob, fileName);
    return {
      copied: false,
      downloadedFileName: fileName,
      fallbackReason: "Izin papan klip dibatasi peramban. Berkas PNG diunduh otomatis.",
    };
  }
}
