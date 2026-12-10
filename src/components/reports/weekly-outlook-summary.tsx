"use client";

import React from "react";
import { AlertTriangle, Calendar, CheckCircle2, Target } from "lucide-react";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import type { WeeklyOutlookReport } from "@/lib/report-weekly-outlook-utils";
import type { WeeklyOutlookStatus } from "@/types";

interface WeeklyOutlookSummaryProps {
  report: WeeklyOutlookReport;
  targetYear: string;
  availableYears: string[];
  cutOffDate: string;
  outlookFilter: WeeklyOutlookStatus | "all";
  onTargetYearChange: (year: string) => void;
  onCutOffDateChange: (dateStr: string) => void;
  onToggleOutlookFilter: (status: WeeklyOutlookStatus) => void;
  chartsSlot: React.ReactNode;
}

export function WeeklyOutlookSummary({
  report,
  targetYear,
  availableYears,
  cutOffDate,
  outlookFilter,
  onTargetYearChange,
  onCutOffDateChange,
  onToggleOutlookFilter,
  chartsSlot,
}: WeeklyOutlookSummaryProps) {
  const { summary } = report;

  const kpiItems: Array<{
    status: WeeklyOutlookStatus;
    label: string;
    count: number;
    percent: number;
    icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
    cardClass: string;
    activeClass: string;
    headerClass: string;
    valueClass: string;
  }> = [
    {
      status: "Selesai",
      label: "Selesai",
      count: summary.selesaiCount,
      percent: summary.selesaiPercent,
      icon: CheckCircle2,
      cardClass:
        "border-status-success-border bg-status-success-bg/50 hover:bg-status-success-bg",
      activeClass: "ring-2 ring-[var(--focus-ring)]",
      headerClass: "bg-status-success-bg text-status-success-text border-b border-status-success-border",
      valueClass: "text-status-success-text",
    },
    {
      status: "On Target",
      label: "On Target",
      count: summary.onTargetCount,
      percent: summary.onTargetPercent,
      icon: Target,
      cardClass:
        "border-status-warning-border bg-status-warning-bg/50 hover:bg-status-warning-bg",
      activeClass: "ring-2 ring-[var(--focus-ring)]",
      headerClass: "bg-status-warning-bg text-status-warning-text border-b border-status-warning-border",
      valueClass: "text-status-warning-text",
    },
    {
      status: "Potensi Carry Forward",
      label: "Potensi Carry Forward",
      count: summary.carryForwardCount,
      percent: summary.carryForwardPercent,
      icon: AlertTriangle,
      cardClass:
        "border-status-danger-border bg-status-danger-bg/50 hover:bg-status-danger-bg",
      activeClass: "ring-2 ring-[var(--focus-ring)]",
      headerClass: "bg-status-danger-bg text-status-danger-text border-b border-status-danger-border",
      valueClass: "text-status-danger-text",
    },
  ];

  return (
    <section
      aria-label="Ringkasan Weekly Outlook Proyek"
      className="space-y-4 print:hidden"
    >
      {/* Header Judul Laporan + Kontrol Tahun & Tanggal Cut-Off */}
      <div className="flex flex-col justify-between gap-3 rounded-lg border border-line bg-surface p-3.5 lg:flex-row lg:items-center">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-bold tracking-tight text-ink-primary">
              {report.reportTitle}
            </h2>
            <span className="inline-flex items-center gap-1 rounded-xs border border-line bg-sidebar px-2 py-0.5 font-mono text-[11px] font-medium text-ink-secondary tabular-nums">
              <Calendar className="h-3 w-3 text-ink-muted" strokeWidth={1.75} aria-hidden="true" />
              <span>Pembaruan terakhir: {report.lastUpdateLabel}</span>
            </span>
          </div>
          <p className="text-xs text-ink-secondary tabular-nums">
            Perbandingan progres mingguan ({report.lastWeekDate} ke {report.cutOffDate}) untuk{" "}
            <strong className="font-semibold text-ink-primary">
              {summary.totalProjects} proyek
            </strong>{" "}
            dengan rata-rata capaian{" "}
            <strong className="font-semibold text-ink-primary">
              {summary.avgThisWeekProgress}%
            </strong>
            . Klik kartu status untuk menyaring tabel detail.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:flex lg:shrink-0 lg:items-end">
          <div className="space-y-1 lg:w-36">
            <label
              htmlFor="weekly-target-year"
              className="block text-[11px] font-medium text-ink-secondary"
            >
              Tahun target
            </label>
            <Select value={targetYear} onValueChange={onTargetYearChange}>
              <SelectTrigger id="weekly-target-year" className="h-9 text-xs tabular-nums sm:h-8">
                <SelectValue placeholder="Semua tahun" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Semua tahun</SelectItem>
                {availableYears.map((yr) => (
                  <SelectItem key={yr} value={yr}>
                    {yr}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1 lg:w-44">
            <label
              htmlFor="weekly-cutoff-date"
              className="block text-[11px] font-medium text-ink-secondary"
            >
              Tanggal cut-off laporan
            </label>
            <Input
              id="weekly-cutoff-date"
              type="date"
              value={cutOffDate}
              onChange={(e) => {
                if (e.target.value) {
                  onCutOffDateChange(e.target.value);
                }
              }}
              className="h-9 font-mono text-xs tabular-nums sm:h-8"
            />
          </div>
        </div>
      </div>

      {/* Ringkasan Outlook (3 KPI Cards + Donut & Bar Charts) */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 xl:col-span-5">
          {kpiItems.map((item) => {
            const Icon = item.icon;
            const isActive = outlookFilter === item.status;
            return (
              <button
                key={item.status}
                type="button"
                aria-pressed={isActive}
                onClick={() => onToggleOutlookFilter(item.status)}
                className={cn(
                  "flex min-h-[112px] flex-col overflow-hidden rounded-lg border text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
                  item.cardClass,
                  isActive && item.activeClass
                )}
              >
                <div
                  className={cn(
                    "flex items-center justify-between gap-1.5 px-3 py-2 text-xs font-semibold",
                    item.headerClass
                  )}
                >
                  <span className="truncate">{item.label}</span>
                  <Icon className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                </div>

                <div className="flex flex-1 flex-col items-center justify-center px-3 py-3 text-center">
                  <span
                    className={cn(
                      "text-2xl font-bold leading-none tabular-nums",
                      item.valueClass
                    )}
                  >
                    {item.count}
                  </span>
                  <span className="mt-1.5 text-[11px] font-medium text-ink-secondary tabular-nums">
                    proyek ({item.percent}%)
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        <div className="xl:col-span-7">{chartsSlot}</div>
      </div>
    </section>
  );
}
