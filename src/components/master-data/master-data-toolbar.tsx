"use client";

import React, { useId } from "react";
import { RotateCcw, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { StatusFilterValue } from "@/lib/master-data-utils";

export interface MasterDataToolbarProps {
  search: string;
  onSearchChange: (value: string) => void;
  searchPlaceholder: string;
  searchAriaLabel: string;
  statusFilter?: StatusFilterValue;
  onStatusFilterChange?: (value: StatusFilterValue) => void;
  statusCounts?: {
    all: number;
    active: number;
    inactive: number;
  };
  filters?: React.ReactNode;
  resultLabel: string;
  hasActiveFilters?: boolean;
  onResetFilters?: () => void;
  className?: string;
}

const STATUS_OPTIONS: Array<{ value: StatusFilterValue; label: string }> = [
  { value: "ALL", label: "Semua" },
  { value: "Active", label: "Aktif" },
  { value: "Inactive", label: "Nonaktif" },
];

/** Toolbar pencarian, filter status, filter modul, dan penghitung hasil Master Data. */
export function MasterDataToolbar({
  search,
  onSearchChange,
  searchPlaceholder,
  searchAriaLabel,
  statusFilter,
  onStatusFilterChange,
  statusCounts,
  filters,
  resultLabel,
  hasActiveFilters = false,
  onResetFilters,
  className,
}: MasterDataToolbarProps) {
  const searchInputId = useId();

  return (
    <div
      className={cn(
        "rounded-lg border border-line bg-surface p-3 flex flex-col gap-3",
        className
      )}
    >
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
          <div className="relative w-full sm:w-72">
            <label htmlFor={searchInputId} className="sr-only">
              {searchAriaLabel}
            </label>
            <Search
              className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-ink-muted pointer-events-none"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <Input
              id={searchInputId}
              type="text"
              placeholder={searchPlaceholder}
              value={search}
              onChange={(e) => onSearchChange(e.target.value)}
              className="pl-9 pr-10 h-11 sm:h-8 text-xs"
            />
            {search && (
              <button
                type="button"
                onClick={() => onSearchChange("")}
                aria-label="Hapus pencarian"
                className="absolute right-0.5 top-1/2 -translate-y-1/2 h-10 w-10 sm:h-7 sm:w-7 inline-flex items-center justify-center rounded-md text-ink-muted hover:text-ink-primary hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
              </button>
            )}
          </div>

          {statusFilter && onStatusFilterChange && (
            <div
              role="group"
              aria-label="Filter status data"
              className="inline-flex items-center rounded-md border border-line bg-sidebar p-0.5 gap-0.5"
            >
              {STATUS_OPTIONS.map((opt) => {
                const selected = statusFilter === opt.value;
                const count =
                  statusCounts &&
                  (opt.value === "ALL"
                    ? statusCounts.all
                    : opt.value === "Active"
                    ? statusCounts.active
                    : statusCounts.inactive);
                return (
                  <button
                    key={opt.value}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => onStatusFilterChange(opt.value)}
                    className={cn(
                      "min-h-[40px] sm:min-h-[28px] px-2.5 rounded-sm text-xs inline-flex items-center gap-1.5 transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
                      selected
                        ? "bg-surface text-ink-primary font-semibold border border-line"
                        : "text-ink-secondary hover:text-ink-primary border border-transparent font-medium"
                    )}
                  >
                    <span>{opt.label}</span>
                    {typeof count === "number" && (
                      <span
                        className={cn(
                          "font-mono tabular-nums text-[10px]",
                          selected ? "text-brand-subtle-text" : "text-ink-muted"
                        )}
                      >
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {filters}
        </div>

        <div className="flex items-center justify-between lg:justify-end gap-2 shrink-0">
          <span className="text-xs text-ink-muted font-mono tabular-nums whitespace-nowrap">
            {resultLabel}
          </span>
          {hasActiveFilters && onResetFilters && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onResetFilters}
              className="min-h-[36px] sm:min-h-0 sm:h-7 px-2 text-xs text-ink-secondary hover:text-ink-primary gap-1"
            >
              <RotateCcw className="w-3 h-3" strokeWidth={1.75} aria-hidden="true" />
              <span>Reset Filter</span>
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
