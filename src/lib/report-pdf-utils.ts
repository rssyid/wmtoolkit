import { triggerBlobDownload } from "@/lib/xlsx-writer";

export interface RenderedReportCanvas {
  canvas: HTMLCanvasElement;
  logicalWidth: number;
  logicalHeight: number;
  scale: number;
  safeBreakYs: number[];
}

export interface CanvasPdfSlice {
  startY: number;
  endY: number;
  drawWidthMm: number;
  drawHeightMm: number;
  offsetXMm: number;
  offsetYMm: number;
}

export interface ComputeCanvasPdfSlicesParams {
  logicalWidth: number;
  logicalHeight: number;
  safeBreakYs: number[];
  pageWidthMm?: number;
  pageHeightMm?: number;
  marginMm?: number;
  singlePageTolerance?: number;
}

/**
 * Menghitung irisan halaman PDF A4 Landscape dari sebuah kanvas laporan:
 * - Muat 1 halaman penuh jika tinggi kanvas masih dalam batas toleransi rasio halaman.
 * - Jika panjang, memotong tepat pada titik batas aman (safeBreakYs) agar baris tabel tidak terbelah.
 */
export function computeCanvasPdfSlices({
  logicalWidth,
  logicalHeight,
  safeBreakYs,
  pageWidthMm = 297,
  pageHeightMm = 210,
  marginMm = 8,
  singlePageTolerance = 1.25,
}: ComputeCanvasPdfSlicesParams): CanvasPdfSlice[] {
  if (
    !Number.isFinite(logicalWidth) ||
    !Number.isFinite(logicalHeight) ||
    logicalWidth <= 0 ||
    logicalHeight <= 0
  ) {
    return [];
  }

  const contentWidthMm = pageWidthMm - marginMm * 2;
  const contentHeightMm = pageHeightMm - marginMm * 2;
  const maxSinglePageLogicalH = logicalWidth * (contentHeightMm / contentWidthMm);

  if (logicalHeight <= maxSinglePageLogicalH * singlePageTolerance) {
    const mmPerPx = Math.min(
      contentWidthMm / logicalWidth,
      contentHeightMm / logicalHeight
    );
    const drawWidthMm = logicalWidth * mmPerPx;
    const drawHeightMm = logicalHeight * mmPerPx;
    return [
      {
        startY: 0,
        endY: logicalHeight,
        drawWidthMm,
        drawHeightMm,
        offsetXMm: marginMm + (contentWidthMm - drawWidthMm) / 2,
        offsetYMm: marginMm,
      },
    ];
  }

  const footerReserveMm = 5;
  const usableHeightMm = contentHeightMm - footerReserveMm;
  const pageMaxLogicalH = logicalWidth * (usableHeightMm / contentWidthMm);
  const mmPerPx = contentWidthMm / logicalWidth;

  const sortedBreaks = Array.from(
    new Set(
      safeBreakYs
        .filter((y) => Number.isFinite(y) && y > 0 && y < logicalHeight)
        .map((y) => Math.round(y))
    )
  ).sort((a, b) => a - b);
  sortedBreaks.push(logicalHeight);

  const slices: CanvasPdfSlice[] = [];
  let cursorY = 0;

  while (cursorY < logicalHeight - 0.5) {
    const limitY = cursorY + pageMaxLogicalH;
    let nextY: number;

    if (logicalHeight <= limitY) {
      nextY = logicalHeight;
    } else {
      const candidate = sortedBreaks
        .filter((y) => y > cursorY + 24 && y <= limitY)
        .pop();
      nextY = candidate ?? Math.min(logicalHeight, limitY);
    }

    const sliceH = Math.max(1, nextY - cursorY);
    slices.push({
      startY: cursorY,
      endY: nextY,
      drawWidthMm: contentWidthMm,
      drawHeightMm: sliceH * mmPerPx,
      offsetXMm: marginMm,
      offsetYMm: marginMm,
    });

    if (nextY <= cursorY) {
      break;
    }
    cursorY = nextY;
  }

  return slices;
}

export async function exportCanvasToPdfFile(params: {
  rendered: RenderedReportCanvas;
  fileName: string;
}): Promise<string> {
  const { rendered, fileName } = params;
  const { canvas, logicalWidth, logicalHeight, scale, safeBreakYs } = rendered;

  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({
    orientation: "landscape",
    unit: "mm",
    format: "a4",
    compress: true,
  });

  const slices = computeCanvasPdfSlices({
    logicalWidth,
    logicalHeight,
    safeBreakYs,
  });

  if (slices.length <= 1) {
    const slice = slices[0] || {
      startY: 0,
      endY: logicalHeight,
      drawWidthMm: 281,
      drawHeightMm: 194,
      offsetXMm: 8,
      offsetYMm: 8,
    };
    const dataUrl = canvas.toDataURL("image/png");
    doc.addImage(
      dataUrl,
      "PNG",
      slice.offsetXMm,
      slice.offsetYMm,
      slice.drawWidthMm,
      slice.drawHeightMm,
      undefined,
      "FAST"
    );
  } else {
    for (let idx = 0; idx < slices.length; idx++) {
      const slice = slices[idx];
      if (idx > 0) {
        doc.addPage("a4", "landscape");
      }

      const srcY = Math.max(0, Math.round(slice.startY * scale));
      const srcH = Math.max(
        1,
        Math.min(
          canvas.height - srcY,
          Math.round((slice.endY - slice.startY) * scale)
        )
      );

      const sliceCanvas = document.createElement("canvas");
      sliceCanvas.width = canvas.width;
      sliceCanvas.height = srcH;
      const sCtx = sliceCanvas.getContext("2d");
      if (!sCtx) {
        throw new Error("Gagal menyiapkan potongan halaman PDF.");
      }

      sCtx.fillStyle = "#FFFFFF";
      sCtx.fillRect(0, 0, sliceCanvas.width, sliceCanvas.height);
      sCtx.drawImage(
        canvas,
        0,
        srcY,
        canvas.width,
        srcH,
        0,
        0,
        canvas.width,
        srcH
      );

      doc.addImage(
        sliceCanvas.toDataURL("image/png"),
        "PNG",
        slice.offsetXMm,
        slice.offsetYMm,
        slice.drawWidthMm,
        slice.drawHeightMm,
        undefined,
        "FAST"
      );

      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      doc.setTextColor(107, 114, 128);
      doc.text(
        `Halaman ${idx + 1} / ${slices.length}`,
        297 - 8,
        210 - 4,
        { align: "right" }
      );
    }
  }

  const blob = doc.output("blob");
  triggerBlobDownload(blob, fileName);
  return fileName;
}
