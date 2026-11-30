"use client";

import React from "react";
import Link from "next/link";
import {
  Boxes,
  FileCheck2,
  FileSpreadsheet,
  PackageCheck,
  Hammer,
  ClipboardList,
  CheckCircle2,
  TrendingUp,
  ChevronRight,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";

interface PipelineStatusBarProps {
  // Jalur Barang Metrics
  afceApprovedCount: number;
  prReleasedCount: number;
  poReleasedCount: number;
  grReceivedCount: number;

  // Jalur Jasa Metrics
  uspkCount: number;
  techEvalCompletedCount: number;
  spkActiveCount: number;
  inProgressProjectsCount: number;
}

export function PipelineStatusBar({
  afceApprovedCount,
  prReleasedCount,
  poReleasedCount,
  grReceivedCount,
  uspkCount,
  techEvalCompletedCount,
  spkActiveCount,
  inProgressProjectsCount,
}: PipelineStatusBarProps) {
  return (
    <Card className="overflow-hidden border-line bg-surface">
      <CardContent className="space-y-3 p-3.5">
        {/* Header Strip */}
        <div className="flex items-center justify-between gap-2 border-b border-line-subtle pb-2.5">
          <h2 className="text-xs font-semibold uppercase tracking-[0.04em] text-ink-secondary">
            Alur Dua Jalur Pelaksanaan Operasional
          </h2>
          <span className="hidden text-[11px] text-ink-muted sm:inline">
            Setelah AFCE disetujui, alur bercabang paralel ke Pengadaan Barang dan Pekerjaan Jasa
          </span>
        </div>

        {/* Dual Pipelines Container */}
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {/* Jalur 1: Pengadaan Barang */}
          <div className="rounded-lg border border-line-subtle bg-sidebar p-3">
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <Boxes
                  className="h-3.5 w-3.5 shrink-0 text-status-info-text"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <span className="truncate text-xs font-semibold text-ink-primary">
                  Jalur Barang (Material &amp; Pengadaan)
                </span>
              </div>
              <Link
                href="/workspace?procurement=released_pr"
                className="inline-flex shrink-0 items-center gap-0.5 text-[11px] font-medium text-brand hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] rounded-xs"
              >
                <span>Buka Logistik</span>
                <ChevronRight className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
              </Link>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <div className="flex flex-col justify-between rounded-md border border-line-subtle bg-surface p-2">
                <span className="text-[11px] leading-tight text-ink-secondary">
                  1. AFCE Setuju
                </span>
                <div className="mt-1.5 flex items-baseline justify-between gap-1">
                  <span className="text-sm font-bold text-ink-primary tabular-nums">
                    {afceApprovedCount}
                  </span>
                  <CheckCircle2
                    className="h-3.5 w-3.5 shrink-0 text-status-success-text"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                </div>
              </div>

              <div className="flex flex-col justify-between rounded-md border border-line-subtle bg-surface p-2">
                <span className="text-[11px] leading-tight text-ink-secondary">
                  2. PR Released
                </span>
                <div className="mt-1.5 flex items-baseline justify-between gap-1">
                  <span className="text-sm font-bold text-ink-primary tabular-nums">
                    {prReleasedCount}
                  </span>
                  <FileSpreadsheet
                    className="h-3.5 w-3.5 shrink-0 text-status-info-text"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                </div>
              </div>

              <div className="flex flex-col justify-between rounded-md border border-line-subtle bg-surface p-2">
                <span className="text-[11px] leading-tight text-ink-secondary">
                  3. PO Terbit
                </span>
                <div className="mt-1.5 flex items-baseline justify-between gap-1">
                  <span className="text-sm font-bold text-ink-primary tabular-nums">
                    {poReleasedCount}
                  </span>
                  <FileCheck2
                    className="h-3.5 w-3.5 shrink-0 text-status-info-text"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                </div>
              </div>

              <div className="flex flex-col justify-between rounded-md border border-line-subtle bg-surface p-2">
                <span className="text-[11px] leading-tight text-ink-secondary">
                  4. GR Diterima
                </span>
                <div className="mt-1.5 flex items-baseline justify-between gap-1">
                  <span className="text-sm font-bold text-ink-primary tabular-nums">
                    {grReceivedCount}
                  </span>
                  <PackageCheck
                    className="h-3.5 w-3.5 shrink-0 text-status-success-text"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Jalur 2: Pekerjaan Jasa */}
          <div className="rounded-lg border border-line-subtle bg-sidebar p-3">
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <Hammer
                  className="h-3.5 w-3.5 shrink-0 text-brand"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <span className="truncate text-xs font-semibold text-ink-primary">
                  Jalur Jasa (Kontrak &amp; Konstruksi Fisik)
                </span>
              </div>
              <Link
                href="/workspace"
                className="inline-flex shrink-0 items-center gap-0.5 text-[11px] font-medium text-brand hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] rounded-xs"
              >
                <span>Buka Kontrak</span>
                <ChevronRight className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
              </Link>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <div className="flex flex-col justify-between rounded-md border border-line-subtle bg-surface p-2">
                <span className="text-[11px] leading-tight text-ink-secondary">
                  1. Usulan USPK
                </span>
                <div className="mt-1.5 flex items-baseline justify-between gap-1">
                  <span className="text-sm font-bold text-ink-primary tabular-nums">
                    {uspkCount}
                  </span>
                  <ClipboardList
                    className="h-3.5 w-3.5 shrink-0 text-status-warning-text"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                </div>
              </div>

              <div className="flex flex-col justify-between rounded-md border border-line-subtle bg-surface p-2">
                <span className="text-[11px] leading-tight text-ink-secondary">
                  2. Eval Teknis
                </span>
                <div className="mt-1.5 flex items-baseline justify-between gap-1">
                  <span className="text-sm font-bold text-ink-primary tabular-nums">
                    {techEvalCompletedCount}
                  </span>
                  <CheckCircle2
                    className="h-3.5 w-3.5 shrink-0 text-status-info-text"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                </div>
              </div>

              <div className="flex flex-col justify-between rounded-md border border-line-subtle bg-surface p-2">
                <span className="text-[11px] leading-tight text-ink-secondary">
                  3. SPK Aktif
                </span>
                <div className="mt-1.5 flex items-baseline justify-between gap-1">
                  <span className="text-sm font-bold text-ink-primary tabular-nums">
                    {spkActiveCount}
                  </span>
                  <Hammer
                    className="h-3.5 w-3.5 shrink-0 text-brand"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                </div>
              </div>

              <div className="flex flex-col justify-between rounded-md border border-line-subtle bg-surface p-2">
                <span className="text-[11px] leading-tight text-ink-secondary">
                  4. Fisik Lapangan
                </span>
                <div className="mt-1.5 flex items-baseline justify-between gap-1">
                  <span className="text-sm font-bold text-ink-primary tabular-nums">
                    {inProgressProjectsCount}
                  </span>
                  <TrendingUp
                    className="h-3.5 w-3.5 shrink-0 text-status-success-text"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
