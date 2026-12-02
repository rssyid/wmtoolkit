"use client";

import React from "react";
import { AlertTriangle, CheckCircle2, Clock, Wallet } from "lucide-react";
import { cn, formatIDR } from "@/lib/utils";
import {
  formatCompactIDR,
  type PortfolioSummary,
} from "@/lib/report-portfolio-utils";

interface PortfolioExecutiveSummaryProps {
  summary: PortfolioSummary;
  isDelayedFilterActive: boolean;
  onToggleDelayedFilter: () => void;
}

export function PortfolioExecutiveSummary({
  summary,
  isDelayedFilterActive,
  onToggleDelayedFilter,
}: PortfolioExecutiveSummaryProps) {
  const poSharePct =
    summary.totalAfceValue > 0
      ? Math.min(100, (summary.totalPoValue / summary.totalAfceValue) * 100)
      : 0;
  const spkSharePct =
    summary.totalAfceValue > 0
      ? Math.min(
          Math.max(0, 100 - poSharePct),
          (summary.totalSpkValue / summary.totalAfceValue) * 100
        )
      : 0;
  const isOverBudget =
    summary.totalCommittedValue > summary.totalAfceValue &&
    summary.totalAfceValue > 0;

  return (
    <section
      aria-label="Ringkasan eksekutif portofolio"
      className="grid grid-cols-1 gap-4 lg:grid-cols-12 print-avoid-break"
    >
      {/* Blok Kiri (7 kolom): Komitmen Anggaran AFCE vs PO (Barang) & SPK (Jasa) */}
      <div className="flex flex-col justify-between gap-4 rounded-lg border border-line bg-surface p-4 lg:col-span-7">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-ink-secondary">
              <Wallet className="h-4 w-4 text-brand" strokeWidth={1.75} aria-hidden="true" />
              <span>Komitmen Anggaran AFCE terhadap Realisasi PO &amp; SPK</span>
            </div>
            <p className="mt-1 text-2xl font-bold tracking-tight text-ink-primary tabular-nums sm:text-3xl">
              {formatIDR(summary.totalAfceValue)}
            </p>
            <p className="mt-0.5 text-xs text-ink-secondary tabular-nums">
              Total plafon AFCE dari {summary.totalProjects} proyek pada cakupan laporan
            </p>
          </div>

          <div
            className={cn(
              "inline-flex shrink-0 flex-col items-start rounded-md border px-3 py-1.5 sm:items-end",
              isOverBudget
                ? "border-status-danger-border bg-status-danger-bg text-status-danger-text"
                : "border-status-success-border bg-status-success-bg text-status-success-text"
            )}
          >
            <span className="text-[11px] font-medium">Serapan Komitmen</span>
            <span className="text-lg font-bold leading-tight tabular-nums">
              {summary.overallAbsorptionPercent}%
            </span>
          </div>
        </div>

        {/* Proporsi Visual PO vs SPK terhadap AFCE */}
        <div className="space-y-2">
          <div
            className="flex h-2.5 w-full overflow-hidden rounded-full bg-surface-active"
            role="img"
            aria-label={`Proporsi serapan PO ${Math.round(poSharePct)} persen dan SPK ${Math.round(spkSharePct)} persen dari plafon AFCE`}
          >
            {poSharePct > 0 && (
              <div
                className="h-full bg-status-info-dot transition-[width] duration-150"
                style={{ width: `${poSharePct}%` }}
                title={`Komitmen PO Barang: ${formatIDR(summary.totalPoValue)}`}
              />
            )}
            {spkSharePct > 0 && (
              <div
                className="h-full bg-status-warning-dot transition-[width] duration-150"
                style={{ width: `${spkSharePct}%` }}
                title={`Komitmen SPK Jasa: ${formatIDR(summary.totalSpkValue)}`}
              />
            )}
          </div>

          <div className="grid grid-cols-1 gap-2 pt-1 sm:grid-cols-3">
            <div className="rounded-md border border-line-subtle bg-sidebar px-3 py-2">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-ink-secondary">
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-xs bg-status-info-dot"
                  aria-hidden="true"
                />
                <span>Komitmen PO (Barang)</span>
              </div>
              <p className="mt-1 text-sm font-bold text-ink-primary tabular-nums">
                {formatCompactIDR(summary.totalPoValue)}
              </p>
              <p className="truncate text-[11px] text-ink-muted tabular-nums">
                {formatIDR(summary.totalPoValue)}
              </p>
            </div>

            <div className="rounded-md border border-line-subtle bg-sidebar px-3 py-2">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-ink-secondary">
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-xs bg-status-warning-dot"
                  aria-hidden="true"
                />
                <span>Komitmen SPK (Jasa)</span>
              </div>
              <p className="mt-1 text-sm font-bold text-ink-primary tabular-nums">
                {formatCompactIDR(summary.totalSpkValue)}
              </p>
              <p className="truncate text-[11px] text-ink-muted tabular-nums">
                {formatIDR(summary.totalSpkValue)}
              </p>
            </div>

            <div className="rounded-md border border-line-subtle bg-sidebar px-3 py-2">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-ink-secondary">
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-xs bg-status-neutral-dot"
                  aria-hidden="true"
                />
                <span>Sisa Plafon AFCE</span>
              </div>
              <p
                className={cn(
                  "mt-1 text-sm font-bold tabular-nums",
                  summary.totalRemainingAfceValue < 0
                    ? "text-status-danger-text"
                    : "text-ink-primary"
                )}
              >
                {formatCompactIDR(summary.totalRemainingAfceValue)}
              </p>
              <p className="truncate text-[11px] text-ink-muted tabular-nums">
                {formatIDR(summary.totalRemainingAfceValue)}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Blok Kanan (5 kolom): Kesehatan Eksekusi, Progres & Peringatan EWS */}
      <div className="flex flex-col justify-between gap-4 rounded-lg border border-line bg-surface p-4 lg:col-span-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-ink-secondary">
              Kesehatan Eksekusi &amp; Risiko Jadwal
            </p>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-2xl font-bold tracking-tight text-ink-primary tabular-nums sm:text-3xl">
                {summary.avgProgress}%
              </span>
              <span className="text-xs text-ink-secondary">
                rata-rata progres fisik
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onToggleDelayedFilter}
            aria-pressed={isDelayedFilterActive}
            className={cn(
              "inline-flex items-center gap-2 rounded-md border px-3 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] print:pointer-events-none",
              summary.delayedCount > 0
                ? isDelayedFilterActive
                  ? "border-status-danger-dot bg-status-danger-bg text-status-danger-text ring-1 ring-status-danger-dot"
                  : "border-status-danger-border bg-status-danger-bg text-status-danger-text hover:bg-surface-hover"
                : "border-status-success-border bg-status-success-bg text-status-success-text"
            )}
            title="Klik untuk memfilter proyek dengan peringatan EWS atau terlambat"
          >
            {summary.delayedCount > 0 ? (
              <AlertTriangle className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            ) : (
              <CheckCircle2 className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            )}
            <div className="leading-tight">
              <div className="text-xs font-bold tabular-nums">
                {summary.delayedCount} Proyek EWS
              </div>
              <div className="text-[10px] opacity-90">
                {summary.delayedCount > 0
                  ? isDelayedFilterActive
                    ? "Filter aktif (klik batal)"
                    : "Klik untuk fokus"
                  : "Jadwal terkendali"}
              </div>
            </div>
          </button>
        </div>

        {/* Breakdown Status Proyek */}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-md border border-line-subtle bg-sidebar px-2.5 py-2">
            <span className="block text-[11px] text-ink-secondary">Berjalan</span>
            <span className="text-base font-bold text-status-info-text tabular-nums">
              {summary.inProgressCount}
            </span>
          </div>
          <div className="rounded-md border border-line-subtle bg-sidebar px-2.5 py-2">
            <span className="block text-[11px] text-ink-secondary">Selesai</span>
            <span className="text-base font-bold text-status-success-text tabular-nums">
              {summary.completedCount}
            </span>
          </div>
          <div className="rounded-md border border-line-subtle bg-sidebar px-2.5 py-2">
            <span className="block text-[11px] text-ink-secondary">Rencana</span>
            <span className="text-base font-bold text-ink-primary tabular-nums">
              {summary.plannedCount}
            </span>
          </div>
          <div className="rounded-md border border-line-subtle bg-sidebar px-2.5 py-2">
            <span className="block text-[11px] text-ink-secondary">Ditunda</span>
            <span className="text-base font-bold text-status-warning-text tabular-nums">
              {summary.onHoldCount}
            </span>
          </div>
        </div>

        {/* Catatan Revisi Jadwal */}
        <div className="flex items-center justify-between border-t border-line-subtle pt-2.5 text-xs text-ink-secondary">
          <span className="inline-flex items-center gap-1.5">
            <Clock className="h-3.5 w-3.5 shrink-0 text-ink-muted" strokeWidth={1.75} aria-hidden="true" />
            <span>Total revisi jadwal tercatat</span>
          </span>
          <span className="font-semibold text-ink-primary tabular-nums">
            {summary.totalRevisions} kali revisi
          </span>
        </div>
      </div>
    </section>
  );
}
