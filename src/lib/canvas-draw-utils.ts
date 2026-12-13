import type { WeeklyDocFlag } from "@/lib/report-weekly-outlook-utils";

const DEFAULT_CANVAS_FONT_FAMILY =
  '"Plus Jakarta Sans", "Segoe UI", system-ui, sans-serif';

export interface WrapTextLinesOptions {
  /** Nilai kembalian saat teks kosong. Default `["-"]`. */
  emptyFallback?: string[];
}

/**
 * Memecah teks panjang menjadi baris-baris yang muat dalam lebar maksimum kanvas,
 * termasuk pemecahan per karakter untuk kata tunggal yang melebihi `maxWidth`.
 */
export function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  options?: WrapTextLinesOptions
): string[] {
  const emptyFallback = options?.emptyFallback ?? ["-"];
  const clean = (text || "").trim();
  if (!clean) return emptyFallback;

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

  return result.length > 0 ? result : emptyFallback;
}

function drawRoundedRectPath(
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

export interface DrawCheckVectorOptions {
  color?: string;
  variant?: "compact" | "slide";
}

/**
 * Menggambar ikon centang vektor pada kanvas dengan koordinat pusat `(cx, cy)`.
 */
export function drawCheckVector(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  options?: DrawCheckVectorOptions
): void {
  const color = options?.color ?? "#0f6a49";
  const isSlide = options?.variant === "slide";

  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = isSlide ? 2.2 : 2.1;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  if (isSlide) {
    ctx.moveTo(cx - 5.5, cy);
    ctx.lineTo(cx - 1.5, cy + 4.5);
    ctx.lineTo(cx + 6, cy - 4.5);
  } else {
    ctx.moveTo(cx - 5, cy);
    ctx.lineTo(cx - 1.5, cy + 4);
    ctx.lineTo(cx + 5.5, cy - 4);
  }
  ctx.stroke();
  ctx.restore();
}

export interface DrawDocFlagOptions {
  variant?: "compact" | "slide";
  fontFamily?: string;
}

/**
 * Menggambar indikator status kelengkapan dokumen (`done`, `wip`, atau kosong `-`) pada sel kanvas.
 */
export function drawDocFlag(
  ctx: CanvasRenderingContext2D,
  flag: WeeklyDocFlag,
  x: number,
  y: number,
  w: number,
  h: number,
  options?: DrawDocFlagOptions
): void {
  const variant = options?.variant ?? "compact";
  const isSlide = variant === "slide";
  const fontFamily = options?.fontFamily ?? DEFAULT_CANVAS_FONT_FAMILY;
  const cx = x + w / 2;
  const cy = y + h / 2;

  if (flag === "done") {
    drawCheckVector(ctx, cx, cy, { variant });
    return;
  }

  if (flag === "wip") {
    if (isSlide) {
      const bw = 36;
      const bh = 19;
      ctx.save();
      drawRoundedRectPath(ctx, cx - bw / 2, cy - bh / 2, bw, bh, 4);
      ctx.fillStyle = "#fff7ed";
      ctx.fill();
      ctx.restore();

      ctx.save();
      drawRoundedRectPath(
        ctx,
        cx - bw / 2 + 0.5,
        cy - bh / 2 + 0.5,
        bw - 1,
        bh - 1,
        4
      );
      ctx.strokeStyle = "#fed7aa";
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();
    } else {
      const bw = 34;
      const bh = 18;
      ctx.fillStyle = "#fff7ed";
      ctx.fillRect(cx - bw / 2, cy - bh / 2, bw, bh);
      ctx.strokeStyle = "#fed7aa";
      ctx.lineWidth = 1;
      ctx.strokeRect(cx - bw / 2 + 0.5, cy - bh / 2 + 0.5, bw - 1, bh - 1);
    }

    ctx.fillStyle = "#9a3412";
    ctx.font = `700 10px ${fontFamily}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("WIP", cx, isSlide ? cy + 0.5 : cy);
    return;
  }

  ctx.fillStyle = isSlide ? "#64748b" : "#596370";
  ctx.font = `400 12px ${fontFamily}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("-", cx, cy);
}
