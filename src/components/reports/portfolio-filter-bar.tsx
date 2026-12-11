"use client";

import React, { useState } from "react";
import { Filter, RotateCcw, Search, SlidersHorizontal, ChevronDown, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MultiSelectPopover } from "@/components/ui/multi-select-popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import {
  countActivePortfolioFilters,
  DEFAULT_PORTFOLIO_FILTER,
  type PortfolioFilterOptions,
  type PortfolioReportFilter,
} from "@/lib/report-portfolio-utils";

interface PortfolioFilterBarProps {
  filters: PortfolioReportFilter;
  options: PortfolioFilterOptions;
  onChange: (next: PortfolioReportFilter) => void;
  filteredCount: number;
  totalCount: number;
}

export function PortfolioFilterBar({
  filters,
  options,
  onChange,
  filteredCount,
  totalCount,
}: PortfolioFilterBarProps) {
  const [showAdvanced, setShowAdvanced] = useState(false);
  const activeFilterCount = countActivePortfolioFilters(filters);

  const updateField = <K extends keyof PortfolioReportFilter>(
    key: K,
    value: PortfolioReportFilter[K]
  ) => {
    onChange({ ...filters, [key]: value });
  };

  const handleReset = () => {
    onChange(DEFAULT_PORTFOLIO_FILTER);
  };

  return (
    <section
      aria-label="Filter laporan portofolio"
      className="space-y-3 rounded-lg border border-line bg-surface p-3.5 print:hidden"
    >
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end">
        {/* Pencarian Cepat */}
        <div className="min-w-0 flex-1 space-y-1.5">
          <label
            htmlFor="report-search"
            className="block text-xs font-medium text-ink-primary"
          >
            Cari proyek atau nomor AFCE
          </label>
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <Input
              id="report-search"
              type="search"
              value={filters.search}
              onChange={(e) => updateField("search", e.target.value)}
              placeholder="Contoh: kode proyek, nama, AFCE, atau PIC"
              className="h-9 pl-8 text-xs sm:h-8"
            />
          </div>
        </div>

        {/* Filter Utama: Perusahaan (Multi-PT), Kebun, Status, EWS */}
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:flex lg:w-auto lg:items-end">
          <div className="space-y-1.5 lg:w-48">
            <label
              htmlFor="filter-companies"
              className="block text-xs font-medium text-ink-primary"
            >
              Perusahaan (PT)
            </label>
            <MultiSelectPopover
              id="filter-companies"
              aria-label="Filter beberapa perusahaan PT"
              values={filters.companyNames}
              onValuesChange={(next) => updateField("companyNames", next)}
              options={options.companies}
              allLabel="Semua PT"
              searchPlaceholder="Contoh: PT Sawit Nusantara"
              emptyText="PT tidak ditemukan."
              countUnitLabel="PT"
            />
          </div>

          <div className="space-y-1.5 lg:w-44">
            <label
              htmlFor="filter-location"
              className="block text-xs font-medium text-ink-primary"
            >
              Kebun atau lokasi
            </label>
            <Select
              value={filters.locationName}
              onValueChange={(val) => updateField("locationName", val)}
            >
              <SelectTrigger id="filter-location" className="h-9 text-xs sm:h-8">
                <SelectValue placeholder="Semua kebun" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Semua kebun</SelectItem>
                {options.locations.map((loc) => (
                  <SelectItem key={loc} value={loc}>
                    {loc}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5 lg:w-40">
            <label
              htmlFor="filter-status"
              className="block text-xs font-medium text-ink-primary"
            >
              Status proyek
            </label>
            <Select
              value={filters.status}
              onValueChange={(val) => updateField("status", val)}
            >
              <SelectTrigger id="filter-status" className="h-9 text-xs sm:h-8">
                <SelectValue placeholder="Semua status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Semua status</SelectItem>
                <SelectItem value="Planned">Direncanakan</SelectItem>
                <SelectItem value="In Progress">Berjalan</SelectItem>
                <SelectItem value="On Hold">Ditunda</SelectItem>
                <SelectItem value="Completed">Selesai</SelectItem>
                <SelectItem value="Cancelled">Dibatalkan</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5 lg:w-44">
            <label
              htmlFor="filter-ews"
              className="block text-xs font-medium text-ink-primary"
            >
              Status EWS atau jadwal
            </label>
            <Select
              value={filters.ewsStatus}
              onValueChange={(val) => updateField("ewsStatus", val)}
            >
              <SelectTrigger id="filter-ews" className="h-9 text-xs sm:h-8">
                <SelectValue placeholder="Semua kondisi" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Semua kondisi</SelectItem>
                <SelectItem value="delayed">Perlu perhatian (EWS atau terlambat)</SelectItem>
                <SelectItem value="Normal">Normal</SelectItem>
                <SelectItem value="Warning">Peringatan (waspada)</SelectItem>
                <SelectItem value="Critical">Kritis</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* Tombol Filter Lanjutan & Reset */}
        <div className="flex shrink-0 items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setShowAdvanced((prev) => !prev)}
            aria-expanded={showAdvanced}
            className="h-9 flex-1 gap-1.5 text-xs sm:h-8 sm:flex-none"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            <span>Filter lanjutan</span>
            <ChevronDown
              className={cn(
                "h-3.5 w-3.5 transition-transform duration-150",
                showAdvanced && "rotate-180"
              )}
              strokeWidth={1.75}
              aria-hidden="true"
            />
          </Button>

          {activeFilterCount > 0 && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleReset}
              className="h-9 gap-1.5 text-xs text-ink-secondary hover:text-ink-primary sm:h-8"
            >
              <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span className="tabular-nums">Reset ({activeFilterCount})</span>
            </Button>
          )}
        </div>
      </div>

      {/* Baris Filter Lanjutan */}
      {showAdvanced && (
        <div className="grid grid-cols-1 gap-2.5 border-t border-line-subtle pt-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="space-y-1.5">
            <label
              htmlFor="filter-region"
              className="block text-xs font-medium text-ink-primary"
            >
              Region
            </label>
            <Select
              value={filters.regionName}
              onValueChange={(val) => updateField("regionName", val)}
            >
              <SelectTrigger id="filter-region" className="h-9 text-xs sm:h-8">
                <SelectValue placeholder="Semua region" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Semua region</SelectItem>
                {options.regions.map((r) => (
                  <SelectItem key={r} value={r}>
                    {r}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="filter-category"
              className="block text-xs font-medium text-ink-primary"
            >
              Kategori proyek
            </label>
            <Select
              value={filters.categoryName}
              onValueChange={(val) => updateField("categoryName", val)}
            >
              <SelectTrigger id="filter-category" className="h-9 text-xs sm:h-8">
                <SelectValue placeholder="Semua kategori" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Semua kategori</SelectItem>
                {options.categories.map((cat) => (
                  <SelectItem key={cat} value={cat}>
                    {cat}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="filter-pic"
              className="block text-xs font-medium text-ink-primary"
            >
              PIC proyek
            </label>
            <Select
              value={filters.picName}
              onValueChange={(val) => updateField("picName", val)}
            >
              <SelectTrigger id="filter-pic" className="h-9 text-xs sm:h-8">
                <SelectValue placeholder="Semua PIC" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Semua PIC</SelectItem>
                {options.pics.map((pic) => (
                  <SelectItem key={pic} value={pic}>
                    {pic}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="filter-date-from"
              className="block text-xs font-medium text-ink-primary"
            >
              Target selesai (dari)
            </label>
            <Input
              id="filter-date-from"
              type="date"
              value={filters.dateFrom}
              onChange={(e) => updateField("dateFrom", e.target.value)}
              className="h-9 text-xs tabular-nums sm:h-8"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="filter-date-to"
              className="block text-xs font-medium text-ink-primary"
            >
              Target selesai (sampai)
            </label>
            <Input
              id="filter-date-to"
              type="date"
              value={filters.dateTo}
              onChange={(e) => updateField("dateTo", e.target.value)}
              className="h-9 text-xs tabular-nums sm:h-8"
            />
          </div>
        </div>
      )}

      {/* Status Cakupan Data & Chip Multi-PT */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line-subtle pt-2.5 text-xs text-ink-secondary">
        <div className="flex flex-wrap items-center gap-1.5">
          <Filter className="h-3.5 w-3.5 shrink-0 text-ink-muted" strokeWidth={1.75} aria-hidden="true" />
          <span className="tabular-nums">
            Menampilkan <strong className="font-semibold text-ink-primary">{filteredCount}</strong> dari{" "}
            <strong className="font-semibold text-ink-primary">{totalCount}</strong> proyek aktif
          </span>
          {filters.companyNames.map((company) => (
            <button
              key={company}
              type="button"
              onClick={() =>
                updateField(
                  "companyNames",
                  filters.companyNames.filter((c) => c !== company)
                )
              }
              aria-label={`Hapus filter PT ${company}`}
              className="inline-flex items-center gap-1 rounded-xs border border-brand-border bg-brand-subtle px-1.5 py-0.5 text-[11px] font-medium text-brand-subtle-text transition-colors hover:bg-surface-active focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
            >
              <span>{company}</span>
              <X className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
            </button>
          ))}
        </div>
        {activeFilterCount > 0 && (
          <span className="text-[11px] font-medium text-brand-subtle-text tabular-nums">
            {activeFilterCount} kriteria filter aktif (diterapkan ke grafik, tabel, dan ekspor)
          </span>
        )}
      </div>
    </section>
  );
}
