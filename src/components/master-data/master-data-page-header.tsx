"use client";

import React from "react";
import Link from "next/link";
import { ChevronLeft, Lock } from "lucide-react";
import { cn } from "@/lib/utils";

export interface MasterDataSummaryItem {
  label: string;
  value: string | number;
  hint?: string;
  tone?: "default" | "success" | "warning" | "danger";
}

export interface MasterDataPageHeaderProps {
  title: string;
  description: string;
  icon: React.ComponentType<{
    className?: string;
    strokeWidth?: number;
    "aria-hidden"?: boolean;
  }>;
  backHref?: string;
  backLabel?: string;
  actions?: React.ReactNode;
  canManageSystem?: boolean;
  readOnlyMessage?: string;
  summaryItems?: MasterDataSummaryItem[];
}

const VALUE_TONE_CLASSES: Record<
  NonNullable<MasterDataSummaryItem["tone"]>,
  string
> = {
  default: "text-ink-primary",
  success: "text-status-success-text",
  warning: "text-status-warning-text",
  danger: "text-status-danger-text",
};

/** Header operasional seragam untuk seluruh sub-modul Master Data. */
export function MasterDataPageHeader({
  title,
  description,
  icon: Icon,
  backHref = "/master-data",
  backLabel = "Kembali ke Master Data",
  actions,
  canManageSystem = true,
  readOnlyMessage = "Mode baca aktif: hanya peran Admin yang dapat menambah, mengubah, atau menghapus Master Data.",
  summaryItems,
}: MasterDataPageHeaderProps) {
  return (
    <div className="space-y-4">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-line pb-4">
        <div className="space-y-1 min-w-0">
          <Link
            href={backHref}
            className="inline-flex min-h-[44px] sm:min-h-0 items-center gap-1 text-xs font-medium text-ink-secondary hover:text-ink-primary transition-colors duration-150 rounded-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
          >
            <ChevronLeft className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span>{backLabel}</span>
          </Link>

          <div className="flex items-start gap-3 pt-0.5">
            <div className="size-9 rounded-md border border-line bg-sidebar text-brand flex items-center justify-center shrink-0 mt-0.5">
              <Icon className="w-4 h-4" strokeWidth={1.75} aria-hidden={true} />
            </div>
            <div className="min-w-0">
              <h1 className="text-[18px] font-semibold leading-6 tracking-tight text-ink-primary">
                {title}
              </h1>
              <p className="text-xs text-ink-secondary leading-relaxed mt-0.5">
                {description}
              </p>
            </div>
          </div>
        </div>

        {actions && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {actions}
          </div>
        )}
      </header>

      {!canManageSystem && (
        <div
          role="note"
          className="flex items-start gap-2.5 rounded-lg border border-line bg-sidebar px-3.5 py-2.5 text-xs text-ink-primary"
        >
          <Lock className="w-4 h-4 text-ink-muted shrink-0 mt-0.5" strokeWidth={1.75} aria-hidden="true" />
          <p className="leading-relaxed">{readOnlyMessage}</p>
        </div>
      )}

      {summaryItems && summaryItems.length > 0 && (
        <section aria-label={`Ringkasan ${title}`}>
          <div
            className={cn(
              "grid gap-2.5 grid-cols-2",
              summaryItems.length === 3
                ? "lg:grid-cols-3"
                : summaryItems.length >= 4
                ? "lg:grid-cols-4"
                : "lg:grid-cols-2"
            )}
          >
            {summaryItems.map((item) => {
              const tone = item.tone ?? "default";
              return (
                <div
                  key={item.label}
                  className="rounded-lg border border-line bg-surface px-3.5 py-2.5 space-y-0.5"
                >
                  <p className="text-[11px] font-medium text-ink-muted truncate">
                    {item.label}
                  </p>
                  <p
                    className={cn(
                      "text-base font-semibold leading-6 font-mono tabular-nums truncate",
                      VALUE_TONE_CLASSES[tone]
                    )}
                  >
                    {item.value}
                  </p>
                  {item.hint && (
                    <p className="text-[11px] text-ink-secondary truncate tabular-nums">
                      {item.hint}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
