"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Camera,
  ChevronLeft,
  ChevronRight,
  Copy,
  FileDown,
  Layers,
  Loader2,
  Presentation,
  RefreshCw,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { WeeklyOutlookReport } from "@/lib/report-weekly-outlook-utils";
import type { WeeklyCapturePngMeta } from "@/lib/report-weekly-image-capture";
import {
  SLIDE_HEIGHT,
  SLIDE_WIDTH,
  type WeeklySlideKind,
} from "@/lib/report-weekly-slide-utils";
import {
  renderWeeklySlidesToCanvases,
  type RenderedWeeklySlide,
} from "@/lib/report-weekly-slide-capture";

export interface WeeklySlidePreviewProps {
  report: WeeklyOutlookReport;
  meta: WeeklyCapturePngMeta;
  activeSlideIndex: number;
  onActiveSlideChange: (idx: number) => void;
  onCopySlide: (slideIndex: number) => Promise<void> | void;
  onDownloadSlidePng: (slideIndex: number) => Promise<void> | void;
  onDownloadAllPng: () => Promise<void> | void;
  onDownloadPdf16x9: () => Promise<void> | void;
  isBusy?: boolean;
  isLoading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  isCopyingSlide?: boolean;
  isDownloadingSlidePng?: boolean;
  isDownloadingAllPng?: boolean;
  isDownloadingPdf16x9?: boolean;
  onResetYearFilter?: () => void;
}

const SLIDE_KIND_LABEL: Record<WeeklySlideKind, string> = {
  "executive-one-pager": "Ringkasan Eksekutif",
  "summary-and-detail": "Ringkasan & Detail",
  "detail-continuation": "Detail Lanjutan",
  attention: "Perhatian Khusus",
};

export function WeeklySlidePreview({
  report,
  meta,
  activeSlideIndex,
  onActiveSlideChange,
  onCopySlide,
  onDownloadSlidePng,
  onDownloadAllPng,
  onDownloadPdf16x9,
  isBusy = false,
  isLoading = false,
  error = null,
  onRetry,
  isCopyingSlide = false,
  isDownloadingSlidePng = false,
  isDownloadingAllPng = false,
  isDownloadingPdf16x9 = false,
  onResetYearFilter,
}: WeeklySlidePreviewProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [renderedSlides, setRenderedSlides] = useState<RenderedWeeklySlide[]>([]);
  const [isRendering, setIsRendering] = useState<boolean>(false);
  const [renderError, setRenderError] = useState<string | null>(null);
  const [retryCounter, setRetryCounter] = useState<number>(0);

  const isEmpty = report.summary.totalProjects === 0;
  const anyActionBusy = Boolean(
    isBusy ||
      isCopyingSlide ||
      isDownloadingSlidePng ||
      isDownloadingAllPng ||
      isDownloadingPdf16x9
  );

  // Render ulang seluruh slide ke Canvas 2D saat data laporan atau filter berubah
  useEffect(() => {
    if (isLoading || isEmpty || error) {
      return;
    }

    let cancelled = false;
    setIsRendering(true);
    setRenderError(null);

    renderWeeklySlidesToCanvases(report, meta)
      .then((slides) => {
        if (cancelled) return;
        setRenderedSlides(slides);
      })
      .catch((err) => {
        if (cancelled) return;
        console.error("Gagal merender pratinjau Slide 16:9:", err);
        setRenderError(
          "Gagal merender pratinjau Slide 16:9. Silakan coba lagi."
        );
      })
      .finally(() => {
        if (!cancelled) {
          setIsRendering(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [report, meta, isLoading, isEmpty, error, retryCounter]);

  const totalSlides = renderedSlides.length;
  const safeIndex =
    totalSlides > 0
      ? Math.min(Math.max(0, activeSlideIndex), totalSlides - 1)
      : 0;
  const activeSlide = totalSlides > 0 ? renderedSlides[safeIndex] : null;

  // Pastikan indeks aktif tetap berada dalam rentang slide yang tersedia
  useEffect(() => {
    if (totalSlides > 0 && activeSlideIndex !== safeIndex) {
      onActiveSlideChange(safeIndex);
    }
  }, [activeSlideIndex, safeIndex, totalSlides, onActiveSlideChange]);

  // Salin buffer Canvas hasil renderer 1:1 ke elemen <canvas> panggung pratinjau
  useEffect(() => {
    const targetCanvas = canvasRef.current;
    if (!targetCanvas || !activeSlide) return;

    const sourceCanvas = activeSlide.canvas;
    targetCanvas.width = sourceCanvas.width || SLIDE_WIDTH;
    targetCanvas.height = sourceCanvas.height || SLIDE_HEIGHT;

    const ctx = targetCanvas.getContext("2d");
    if (!ctx) return;

    ctx.clearRect(0, 0, targetCanvas.width, targetCanvas.height);
    ctx.drawImage(sourceCanvas, 0, 0);
  }, [activeSlide]);

  const handleStageKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (totalSlides <= 1) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT")
      ) {
        return;
      }

      if (e.key === "ArrowLeft") {
        if (safeIndex > 0) {
          e.preventDefault();
          onActiveSlideChange(safeIndex - 1);
        }
      } else if (e.key === "ArrowRight") {
        if (safeIndex < totalSlides - 1) {
          e.preventDefault();
          onActiveSlideChange(safeIndex + 1);
        }
      } else if (e.key === "Home") {
        if (safeIndex !== 0) {
          e.preventDefault();
          onActiveSlideChange(0);
        }
      } else if (e.key === "End") {
        if (safeIndex !== totalSlides - 1) {
          e.preventDefault();
          onActiveSlideChange(totalSlides - 1);
        }
      }
    },
    [safeIndex, totalSlides, onActiveSlideChange]
  );

  const handleRetry = () => {
    setRetryCounter((prev) => prev + 1);
    onRetry?.();
  };

  if (isLoading || (isRendering && renderedSlides.length === 0 && !isEmpty && !error)) {
    return (
      <section
        aria-label="Memuat pratinjau Slide 16:9"
        className="overflow-hidden rounded-lg border border-line bg-surface print:hidden"
      >
        <div className="flex items-center justify-between border-b border-line bg-sidebar px-4 py-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-ink-primary">
            <Presentation className="h-4 w-4 text-brand" strokeWidth={1.75} aria-hidden="true" />
            <span>Pratinjau Slide 16:9</span>
          </div>
          <span className="font-mono text-xs text-ink-muted tabular-nums">
            1920x1080
          </span>
        </div>

        <div
          role="status"
          aria-live="polite"
          className="flex aspect-video w-full flex-col items-center justify-center gap-3 bg-canvas p-6 text-center"
        >
          <Loader2
            className="h-6 w-6 animate-spin text-brand"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <div className="space-y-1">
            <p className="text-sm font-semibold text-ink-primary">
              Menyiapkan pratinjau Slide 16:9...
            </p>
            <p className="text-xs text-ink-secondary">
              Menyusun tata letak presentasi beresolusi tinggi dari data laporan mingguan.
            </p>
          </div>
        </div>
      </section>
    );
  }

  const combinedError = error || renderError;
  if (combinedError) {
    return (
      <section
        role="alert"
        aria-label="Kesalahan pratinjau Slide 16:9"
        className="space-y-3 rounded-lg border border-status-danger-border bg-status-danger-bg p-5 text-status-danger-text print:hidden"
      >
        <div className="flex items-start gap-3">
          <AlertTriangle
            className="mt-0.5 h-5 w-5 shrink-0"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <div className="space-y-1">
            <h3 className="text-sm font-semibold">
              Gagal memuat pratinjau Slide 16:9
            </h3>
            <p className="text-xs">{combinedError}</p>
          </div>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={handleRetry}
          className="min-h-[44px] gap-1.5 sm:min-h-0 sm:h-8"
        >
          <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
          <span>Coba lagi</span>
        </Button>
      </section>
    );
  }

  if (isEmpty) {
    return (
      <section
        aria-label="Pratinjau Slide 16:9 kosong"
        className="flex flex-col items-center justify-center rounded-lg border border-dashed border-line bg-surface p-8 text-center print:hidden"
      >
        <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-lg border border-line-subtle bg-sidebar text-ink-muted">
          <Presentation className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
        </div>
        <h3 className="text-sm font-semibold tracking-tight text-ink-primary">
          Belum ada proyek untuk pratinjau Slide 16:9
        </h3>
        <p className="mt-1 max-w-md text-xs leading-relaxed text-ink-secondary">
          Filter PT, status outlook, atau tahun target yang dipilih menghasilkan 0 proyek. Ubah kriteria filter untuk menampilkan deck presentasi mingguan.
        </p>
        {onResetYearFilter && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onResetYearFilter}
            className="mt-4 min-h-[44px] gap-1.5 sm:min-h-0 sm:h-8"
          >
            <span>Tampilkan semua tahun</span>
          </Button>
        )}
      </section>
    );
  }

  return (
    <section
      aria-label="Pratinjau interaktif Slide 16:9 Weekly Outlook"
      tabIndex={0}
      onKeyDown={handleStageKeyDown}
      className="overflow-hidden rounded-lg border border-line bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] print:hidden"
    >
      {/* Header Panggung Slide */}
      <div className="flex flex-col gap-3 border-b border-line bg-sidebar px-4 py-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Presentation
              className="h-4 w-4 shrink-0 text-brand"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <h3 className="text-sm font-semibold text-ink-primary">
              {activeSlide?.spec.title || "Pratinjau Slide 16:9"}
            </h3>
            <span className="rounded-xs border border-brand-border bg-brand-subtle px-2 py-0.5 font-mono text-[11px] font-semibold text-brand-subtle-text tabular-nums">
              Slide {safeIndex + 1} dari {totalSlides}
            </span>
            {activeSlide && (
              <span className="rounded-xs border border-line bg-surface px-2 py-0.5 text-[11px] font-medium text-ink-secondary">
                {SLIDE_KIND_LABEL[activeSlide.spec.kind]}
              </span>
            )}
          </div>
          <p className="text-xs text-ink-secondary tabular-nums">
            {activeSlide?.spec.subtitle ||
              "Gunakan tombol navigasi atau tombol panah kiri/kanan pada keyboard untuk berpindah slide."}
          </p>
        </div>

        {/* Navigasi Sebelumnya / Berikutnya */}
        <div className="flex flex-wrap items-center gap-2">
          {isRendering && (
            <span
              role="status"
              aria-live="polite"
              className="inline-flex items-center gap-1.5 rounded-xs border border-line bg-surface px-2 py-1 text-[11px] text-ink-secondary"
            >
              <Loader2 className="h-3 w-3 animate-spin text-brand" strokeWidth={1.75} aria-hidden="true" />
              <span>Memperbarui...</span>
            </span>
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onActiveSlideChange(Math.max(0, safeIndex - 1))}
            disabled={safeIndex <= 0 || totalSlides <= 1}
            aria-label="Slide sebelumnya"
            className="min-h-[44px] gap-1 sm:min-h-0 sm:h-8"
          >
            <ChevronLeft className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            <span>Sebelumnya</span>
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() =>
              onActiveSlideChange(Math.min(totalSlides - 1, safeIndex + 1))
            }
            disabled={safeIndex >= totalSlides - 1 || totalSlides <= 1}
            aria-label="Slide berikutnya"
            className="min-h-[44px] gap-1 sm:min-h-0 sm:h-8"
          >
            <span>Berikutnya</span>
            <ChevronRight className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
          </Button>
        </div>
      </div>

      {/* Panggung Canvas 16:9 */}
      <div className="bg-canvas p-3 sm:p-4">
        <div className="relative mx-auto w-full max-w-[1280px] overflow-hidden rounded-md border border-line bg-surface">
          <div className="aspect-video w-full">
            <canvas
              ref={canvasRef}
              width={SLIDE_WIDTH}
              height={SLIDE_HEIGHT}
              role="img"
              aria-label={`Pratinjau Slide ${safeIndex + 1} dari ${totalSlides}: ${
                activeSlide?.spec.title || "Laporan Mingguan"
              }`}
              className={cn(
                "block h-full w-full transition-opacity duration-150",
                isRendering && "opacity-75"
              )}
            />
          </div>
        </div>
      </div>

      {/* Footer: Selector Pil Slide + Tombol Aksi Ekspor 16:9 */}
      <div className="flex flex-col gap-3 border-t border-line bg-sidebar px-4 py-3 xl:flex-row xl:items-center xl:justify-between">
        {/* Daftar Pil Selector Slide 1..N */}
        <nav
          aria-label="Pemilih slide presentasi"
          className="flex flex-wrap items-center gap-1.5"
        >
          {renderedSlides.map((slide, idx) => {
            const isActive = idx === safeIndex;
            return (
              <button
                key={`slide-pill-${slide.spec.index}-${slide.spec.kind}`}
                type="button"
                onClick={() => onActiveSlideChange(idx)}
                aria-current={isActive ? "true" : undefined}
                aria-label={`Pilih Slide ${slide.spec.index} dari ${totalSlides}: ${slide.spec.title}`}
                className={cn(
                  "inline-flex min-h-[44px] items-center gap-1.5 rounded-md border px-2.5 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] tabular-nums sm:min-h-0 sm:h-8",
                  isActive
                    ? "border-brand-border bg-brand-subtle font-semibold text-brand-subtle-text"
                    : "border-line bg-surface font-medium text-ink-secondary hover:bg-surface-hover hover:text-ink-primary"
                )}
              >
                <span className="font-mono">{slide.spec.index}</span>
                <span className="hidden sm:inline">
                  {SLIDE_KIND_LABEL[slide.spec.kind]}
                </span>
              </button>
            );
          })}
        </nav>

        {/* Tombol Aksi Slide */}
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onCopySlide(safeIndex)}
            disabled={anyActionBusy || !activeSlide}
            isLoading={isCopyingSlide}
            className="min-h-[44px] gap-1.5 sm:min-h-0 sm:h-8"
          >
            <Copy className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            <span>{isCopyingSlide ? "Menyalin..." : "Salin Slide"}</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onDownloadSlidePng(safeIndex)}
            disabled={anyActionBusy || !activeSlide}
            isLoading={isDownloadingSlidePng}
            className="min-h-[44px] gap-1.5 tabular-nums sm:min-h-0 sm:h-8"
          >
            <Camera className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            <span>
              {isDownloadingSlidePng
                ? "Merender..."
                : `Unduh PNG (Slide ${safeIndex + 1})`}
            </span>
          </Button>

          {totalSlides > 1 && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onDownloadAllPng()}
              disabled={anyActionBusy}
              isLoading={isDownloadingAllPng}
              className="min-h-[44px] gap-1.5 sm:min-h-0 sm:h-8"
            >
              <Layers className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>
                {isDownloadingAllPng ? "Mengunduh..." : "Unduh Semua PNG"}
              </span>
            </Button>
          )}

          <Button
            type="button"
            size="sm"
            onClick={() => onDownloadPdf16x9()}
            disabled={anyActionBusy}
            isLoading={isDownloadingPdf16x9}
            className="min-h-[44px] gap-1.5 sm:min-h-0 sm:h-8"
          >
            <FileDown className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            <span>
              {isDownloadingPdf16x9
                ? "Menyiapkan PDF..."
                : "Unduh PDF Slides 16:9"}
            </span>
          </Button>
        </div>
      </div>
    </section>
  );
}
