"use client";

import React from "react";
import { Filter, RotateCcw, MapPin, Activity } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { EstateLocation } from "@/types";

export interface DashboardFilterState {
  locationName: string;
  focusFilter: "all" | "critical" | "in_progress" | "pending_afce";
}

interface DashboardFilterBarProps {
  filters: DashboardFilterState;
  onFilterChange: (filters: DashboardFilterState) => void;
  locations: EstateLocation[];
  filteredCount: number;
  totalCount: number;
}

export function DashboardFilterBar({
  filters,
  onFilterChange,
  locations,
  filteredCount,
  totalCount,
}: DashboardFilterBarProps) {
  const isFiltered =
    filters.locationName !== "all" || filters.focusFilter !== "all";

  const handleReset = () => {
    onFilterChange({
      locationName: "all",
      focusFilter: "all",
    });
  };

  return (
    <div className="flex flex-col justify-between gap-2.5 rounded-lg border border-line bg-surface px-3 py-2.5 sm:flex-row sm:items-center">
      <div className="flex flex-wrap items-center gap-2">
        <div className="mr-1 flex items-center gap-1.5 text-xs font-semibold text-ink-secondary">
          <Filter className="h-3.5 w-3.5 text-brand" strokeWidth={1.75} aria-hidden="true" />
          <span>Filter tampilan:</span>
        </div>

        {/* Filter Lokasi Kebun */}
        <div className="w-full sm:w-[190px]">
          <Select
            value={filters.locationName}
            onValueChange={(val) =>
              onFilterChange({ ...filters, locationName: val })
            }
          >
            <SelectTrigger aria-label="Filter lokasi kebun" className="h-8 text-xs">
              <div className="flex items-center gap-1.5 truncate">
                <MapPin
                  className="h-3.5 w-3.5 shrink-0 text-ink-muted"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <SelectValue placeholder="Semua kebun" />
              </div>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all" className="text-xs">
                Semua kebun atau lokasi
              </SelectItem>
              {locations.map((loc) => (
                <SelectItem key={loc.id} value={loc.name} className="text-xs">
                  {loc.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Filter Fokus Status */}
        <div className="w-full sm:w-[205px]">
          <Select
            value={filters.focusFilter}
            onValueChange={(val) =>
              onFilterChange({
                ...filters,
                focusFilter: val as DashboardFilterState["focusFilter"],
              })
            }
          >
            <SelectTrigger aria-label="Filter fokus status proyek" className="h-8 text-xs">
              <div className="flex items-center gap-1.5 truncate">
                <Activity
                  className="h-3.5 w-3.5 shrink-0 text-ink-muted"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <SelectValue placeholder="Semua status" />
              </div>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all" className="text-xs">
                Semua status proyek
              </SelectItem>
              <SelectItem
                value="critical"
                className="text-xs font-medium text-status-danger-text"
              >
                Peringatan EWS atau kritis (&gt; 7 hari)
              </SelectItem>
              <SelectItem
                value="in_progress"
                className="text-xs font-medium text-status-info-text"
              >
                Sedang berjalan
              </SelectItem>
              <SelectItem
                value="pending_afce"
                className="text-xs font-medium text-status-warning-text"
              >
                Menunggu persetujuan AFCE
              </SelectItem>
            </SelectContent>
          </Select>
        </div>

        {isFiltered && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleReset}
            className="h-8 gap-1 px-2 text-xs text-ink-secondary hover:text-ink-primary"
          >
            <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            <span>Reset filter</span>
          </Button>
        )}
      </div>

      <div className="flex items-center gap-2 self-end text-xs text-ink-secondary sm:self-center">
        <span className="tabular-nums">
          Menampilkan <strong className="font-semibold text-ink-primary">{filteredCount}</strong>{" "}
          dari <span className="font-medium text-ink-primary">{totalCount}</span> proyek
        </span>
      </div>
    </div>
  );
}
