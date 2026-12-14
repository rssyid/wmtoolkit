"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Plus,
  RotateCcw,
  Search,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { StatusPill } from "@/components/shared/status-pill";
import { DailyProgressDialog } from "@/components/progress/daily-progress-dialog";
import { WeeklyProgressDialog } from "@/components/progress/weekly-progress-dialog";
import {
  ProgressLogTables,
  ProgressPeriodTab,
} from "@/components/progress/progress-log-tables";
import { useProjectsWorkflowState } from "@/context/domains/projects-workflow-context";
import { useUserUiState } from "@/context/domains/user-ui-context";
import type { Project } from "@/types";
import { toast } from "sonner";

export function WorkspaceProgressTab() {
  const {
    projects,
    dailyProgress,
    weeklyProgress,
    refreshProjectsSlice,
  } = useProjectsWorkflowState();
  const {
    isLoading,
    loadError,
    tableDensity,
    canEditProjects,
  } = useUserUiState();

  const [periodTab, setPeriodTab] = useState<ProgressPeriodTab>("DAILY");
  const [search, setSearch] = useState("");
  const [projectFilter, setProjectFilter] = useState("ALL");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [weatherFilter, setWeatherFilter] = useState("ALL");
  const [varianceFilter, setVarianceFilter] = useState("ALL");

  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerMode, setPickerMode] = useState<ProgressPeriodTab>("DAILY");
  const [selectedInputProjectId, setSelectedInputProjectId] = useState("");
  const [activeDialogProject, setActiveDialogProject] = useState<Project | null>(null);
  const [dailyDialogOpen, setDailyDialogOpen] = useState(false);
  const [weeklyDialogOpen, setWeeklyDialogOpen] = useState(false);

  const activeProjects = useMemo(
    () => projects.filter((p) => !p.deletedAt),
    [projects]
  );

  const projectById = useMemo(() => {
    const map = new Map<string, Project>();
    for (const p of activeProjects) {
      map.set(p.id, p);
    }
    return map;
  }, [activeProjects]);

  const projectOptions = useMemo(
    () => [
      { value: "ALL", label: "Semua proyek aktif" },
      ...activeProjects.map((p) => ({
        value: p.id,
        label: `${p.code} - ${p.name}`,
        subLabel: p.locationName || undefined,
      })),
    ],
    [activeProjects]
  );

  const eligibleInputProjects = useMemo(
    () =>
      activeProjects.filter(
        (p) => p.afceStatus === "Approved" && (p.workItems?.length || 0) > 0
      ),
    [activeProjects]
  );

  const filteredDailyLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return dailyProgress.filter((log) => {
      const proj = projectById.get(log.projectId);
      if (!proj) return false;
      if (projectFilter !== "ALL" && log.projectId !== projectFilter) return false;
      if (dateFrom && log.date < dateFrom) return false;
      if (dateTo && log.date > dateTo) return false;
      if (weatherFilter !== "ALL" && log.weather !== weatherFilter) return false;
      if (q) {
        const haystack = [
          proj.code,
          proj.name,
          log.workItemName,
          log.activity,
          log.notes,
          log.createdBy,
          log.spkNumber,
          log.contractorName,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [dailyProgress, projectById, projectFilter, dateFrom, dateTo, weatherFilter, search]);

  const filteredWeeklyLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return weeklyProgress.filter((wp) => {
      const proj = projectById.get(wp.projectId);
      if (!proj) return false;
      if (projectFilter !== "ALL" && wp.projectId !== projectFilter) return false;
      if (dateFrom && wp.endDate < dateFrom) return false;
      if (dateTo && wp.startDate > dateTo) return false;
      if (varianceFilter === "ON_TRACK" && wp.variance < 0) return false;
      if (varianceFilter === "BEHIND" && wp.variance >= 0) return false;
      if (q) {
        const haystack = [
          proj.code,
          proj.name,
          wp.workItemName,
          wp.period,
          wp.notes,
          wp.createdBy,
          wp.spkNumber,
          wp.contractorName,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [weeklyProgress, projectById, projectFilter, dateFrom, dateTo, varianceFilter, search]);

  const hasActiveFilters =
    Boolean(search.trim()) ||
    projectFilter !== "ALL" ||
    Boolean(dateFrom) ||
    Boolean(dateTo) ||
    (periodTab === "DAILY" ? weatherFilter !== "ALL" : varianceFilter !== "ALL");

  const resetFilters = () => {
    setSearch("");
    setProjectFilter("ALL");
    setDateFrom("");
    setDateTo("");
    setWeatherFilter("ALL");
    setVarianceFilter("ALL");
  };

  const activeMetrics = useMemo(() => {
    if (periodTab === "DAILY") {
      const projectIds = new Set(filteredDailyLogs.map((l) => l.projectId));
      const avgProgress =
        filteredDailyLogs.length > 0
          ? Math.round(
              filteredDailyLogs.reduce((sum, l) => sum + (l.progressPercent || 0), 0) /
                filteredDailyLogs.length
            )
          : 0;
      return {
        totalCount: filteredDailyLogs.length,
        reportedProjectCount: projectIds.size,
        thirdLabel: "Rata-rata progres item",
        thirdValue: `${avgProgress}%`,
      };
    }
    const projectIds = new Set(filteredWeeklyLogs.map((l) => l.projectId));
    const avgVariance =
      filteredWeeklyLogs.length > 0
        ? Math.round(
            filteredWeeklyLogs.reduce((sum, l) => sum + (l.variance || 0), 0) /
              filteredWeeklyLogs.length
          )
        : 0;
    return {
      totalCount: filteredWeeklyLogs.length,
      reportedProjectCount: projectIds.size,
      thirdLabel: "Rata-rata deviasi Kurva-S",
      thirdValue: avgVariance > 0 ? `+${avgVariance}%` : `${avgVariance}%`,
    };
  }, [periodTab, filteredDailyLogs, filteredWeeklyLogs]);

  const handleTriggerRecord = (mode: ProgressPeriodTab) => {
    if (projectFilter !== "ALL") {
      const selectedProj = projectById.get(projectFilter);
      if (selectedProj) {
        if (selectedProj.afceStatus !== "Approved") {
          toast.error("Progres belum bisa dicatat karena AFCE proyek ini belum disetujui.");
          return;
        }
        if ((selectedProj.workItems?.length || 0) === 0) {
          toast.error("Tambahkan minimal 1 item pekerjaan WBS pada proyek ini sebelum mencatat progres.");
          return;
        }
        setActiveDialogProject(selectedProj);
        if (mode === "DAILY") {
          setDailyDialogOpen(true);
        } else {
          setWeeklyDialogOpen(true);
        }
        return;
      }
    }

    setPickerMode(mode);
    setSelectedInputProjectId(eligibleInputProjects[0]?.id || "");
    setPickerOpen(true);
  };

  const handleConfirmProjectPicker = () => {
    const target = eligibleInputProjects.find((p) => p.id === selectedInputProjectId);
    if (!target) {
      toast.error("Pilih proyek aktif terlebih dahulu.");
      return;
    }
    setPickerOpen(false);
    setActiveDialogProject(target);
    if (pickerMode === "DAILY") {
      setDailyDialogOpen(true);
    } else {
      setWeeklyDialogOpen(true);
    }
  };

  return (
    <div className="space-y-4">
      {/* Ringkasan & Tombol Input Progres Langsung */}
      <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
        <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-3">
          <Card className="border-line bg-surface p-3.5">
            <span className="block text-xs font-medium text-ink-secondary">
              {periodTab === "DAILY" ? "Total laporan harian" : "Total laporan mingguan"}
            </span>
            <span className="mt-0.5 block text-xl font-bold text-ink-primary tabular-nums">
              {activeMetrics.totalCount}
            </span>
          </Card>

          <Card className="border-line bg-surface p-3.5">
            <span className="block text-xs font-medium text-ink-secondary">
              Proyek aktif terlapor
            </span>
            <span className="mt-0.5 block text-xl font-bold text-brand-subtle-text tabular-nums">
              {activeMetrics.reportedProjectCount}
            </span>
          </Card>

          <Card className="border-line bg-surface p-3.5">
            <span className="block text-xs font-medium text-ink-secondary">
              {activeMetrics.thirdLabel}
            </span>
            <span className="mt-0.5 block text-xl font-bold text-ink-primary tabular-nums">
              {activeMetrics.thirdValue}
            </span>
          </Card>
        </div>

        {canEditProjects && (
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => handleTriggerRecord("DAILY")}
              className="h-9 gap-1.5 text-xs sm:h-8"
            >
              <Plus className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>Catat progres harian</span>
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => handleTriggerRecord("WEEKLY")}
              className="h-9 gap-1.5 text-xs sm:h-8"
            >
              <Plus className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>Catat progres mingguan</span>
            </Button>
          </div>
        )}
      </div>

      {/* Toolbar Pencarian & Filter */}
      <div className="space-y-3 rounded-lg border border-line bg-surface p-3">
        <div className="flex flex-col items-stretch gap-2.5 lg:flex-row lg:items-end">
          <div className="relative min-w-[200px] flex-1">
            <label
              htmlFor="ws-progress-search"
              className="mb-1 block text-xs font-medium text-ink-secondary"
            >
              Pencarian
            </label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <Input
                id="ws-progress-search"
                type="text"
                placeholder="Cari proyek, item WBS, aktivitas, periode, atau pencatat..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="h-9 pl-8 pr-8 text-xs sm:h-8"
              />
              {search && (
                <button
                  type="button"
                  aria-label="Hapus pencarian"
                  onClick={() => setSearch("")}
                  className="absolute right-1 top-1/2 -translate-y-1/2 inline-flex h-7 w-7 items-center justify-center rounded text-ink-muted hover:text-ink-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                >
                  <X className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                </button>
              )}
            </div>
          </div>

          <div className="w-full lg:w-[250px]">
            <label htmlFor="ws-progress-project-filter" className="mb-1 block text-xs font-medium text-ink-secondary">
              Proyek
            </label>
            <SearchableSelect
              id="ws-progress-project-filter"
              aria-label="Filter proyek"
              value={projectFilter}
              onValueChange={setProjectFilter}
              placeholder="Semua proyek aktif"
              searchPlaceholder="Cari proyek..."
              triggerClassName="h-9 sm:h-8 text-xs"
              options={projectOptions}
            />
          </div>

          <div className="grid w-full grid-cols-2 gap-2 lg:w-auto">
            <div>
              <label
                htmlFor="ws-progress-from"
                className="mb-1 block text-xs font-medium text-ink-secondary"
              >
                Dari tanggal
              </label>
              <Input
                id="ws-progress-from"
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="h-9 font-mono text-xs tabular-nums sm:h-8"
              />
            </div>

            <div>
              <label
                htmlFor="ws-progress-to"
                className="mb-1 block text-xs font-medium text-ink-secondary"
              >
                Sampai tanggal
              </label>
              <Input
                id="ws-progress-to"
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className="h-9 font-mono text-xs tabular-nums sm:h-8"
              />
            </div>
          </div>

          {periodTab === "DAILY" ? (
            <div className="w-full sm:w-[160px]">
              <label
                htmlFor="ws-progress-weather"
                className="mb-1 block text-xs font-medium text-ink-secondary"
              >
                Cuaca
              </label>
              <Select value={weatherFilter} onValueChange={setWeatherFilter}>
                <SelectTrigger id="ws-progress-weather" className="h-9 text-xs sm:h-8">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">Semua cuaca</SelectItem>
                  <SelectItem value="Cerah">Cerah</SelectItem>
                  <SelectItem value="Berawan">Berawan</SelectItem>
                  <SelectItem value="Hujan">Hujan</SelectItem>
                </SelectContent>
              </Select>
            </div>
          ) : (
            <div className="w-full sm:w-[190px]">
              <label
                htmlFor="ws-progress-variance"
                className="mb-1 block text-xs font-medium text-ink-secondary"
              >
                Status deviasi
              </label>
              <Select value={varianceFilter} onValueChange={setVarianceFilter}>
                <SelectTrigger id="ws-progress-variance" className="h-9 text-xs sm:h-8">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">Semua deviasi</SelectItem>
                  <SelectItem value="ON_TRACK">Sesuai atau surplus (&gt;= 0%)</SelectItem>
                  <SelectItem value="BEHIND">Terlambat (&lt; 0%)</SelectItem>
                </SelectContent>
              </Select>
            </div>
          )}

          {hasActiveFilters && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={resetFilters}
              className="h-9 shrink-0 gap-1.5 text-xs text-ink-secondary hover:text-ink-primary sm:h-8"
            >
              <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>Reset</span>
            </Button>
          )}
        </div>
      </div>

      {/* Tabel Hasil Input Progres Harian & Mingguan */}
      <ProgressLogTables
        dailyLogs={filteredDailyLogs}
        weeklyLogs={filteredWeeklyLogs}
        projectById={projectById}
        activePeriodTab={periodTab}
        onPeriodTabChange={setPeriodTab}
        showProjectColumn
        tableDensity={tableDensity}
        isLoading={isLoading}
        loadError={loadError}
        onRetryLoad={() => void refreshProjectsSlice({ broadcast: false })}
        hasActiveFilters={hasActiveFilters}
        onResetFilters={resetFilters}
      />

      {/* Dialog Pilih Proyek untuk Input Progres Langsung dari Workspace */}
      <Dialog open={pickerOpen} onOpenChange={setPickerOpen}>
        <DialogContent className="border-line bg-surface-elevated text-ink-primary sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-sm font-semibold text-ink-primary">
              {pickerMode === "DAILY"
                ? "Pilih proyek untuk progres harian"
                : "Pilih proyek untuk progres mingguan"}
            </DialogTitle>
            <DialogDescription className="text-xs text-ink-secondary">
              Progres hanya bisa dicatat pada proyek aktif yang AFCE-nya sudah disetujui dan memiliki minimal 1 item pekerjaan WBS.
            </DialogDescription>
          </DialogHeader>

          {eligibleInputProjects.length === 0 ? (
            <div className="space-y-2 rounded-lg border border-status-warning-border bg-status-warning-bg p-3.5 text-xs text-status-warning-text">
              <div className="flex items-center gap-2 font-semibold">
                <AlertCircle className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                <span>Belum ada proyek yang siap dicatat progresnya</span>
              </div>
              <p className="leading-relaxed">
                Pastikan dokumen AFCE proyek sudah disetujui dan memiliki item pekerjaan WBS.
              </p>
              {activeProjects.length > 0 && (
                <div className="pt-1">
                  <Button asChild size="sm" variant="outline" className="h-8 text-xs">
                    <Link href={`/workspace/${activeProjects[0].id}/afce`}>
                      Buka Proyek {activeProjects[0].code}
                    </Link>
                  </Button>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-3 py-1">
              <div>
                <label
                  htmlFor="ws-progress-input-project"
                  className="mb-1.5 block text-xs font-semibold text-ink-primary"
                >
                  Proyek aktif <span className="text-status-danger-text">*</span>
                </label>
                <SearchableSelect
                  id="ws-progress-input-project"
                  value={selectedInputProjectId}
                  onValueChange={setSelectedInputProjectId}
                  placeholder="Pilih proyek..."
                  searchPlaceholder="Cari kode atau nama proyek..."
                  options={eligibleInputProjects.map((p) => ({
                    value: p.id,
                    label: `${p.code} - ${p.name}`,
                    subLabel: `${p.workItems.length} item WBS | Progres ${p.progress}%`,
                  }))}
                />
              </div>

              {activeProjects.length > eligibleInputProjects.length && (
                <div className="flex items-center gap-2 text-[11px] text-ink-secondary">
                  <StatusPill tone="info" label="Info" size="sm" showDot={false} />
                  <span className="tabular-nums">
                    {activeProjects.length - eligibleInputProjects.length} proyek lain belum disetujui AFCE atau belum memiliki item WBS.
                  </span>
                </div>
              )}
            </div>
          )}

          <DialogFooter className="gap-2 sm:gap-0">
            <Button type="button" variant="outline" size="sm" onClick={() => setPickerOpen(false)}>
              Batal
            </Button>
            {eligibleInputProjects.length > 0 && (
              <Button type="button" size="sm" onClick={handleConfirmProjectPicker}>
                Lanjutkan catat progres
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog Input Progres Harian & Mingguan */}
      {activeDialogProject && (
        <>
          <DailyProgressDialog
            open={dailyDialogOpen}
            onOpenChange={setDailyDialogOpen}
            project={activeDialogProject}
          />
          <WeeklyProgressDialog
            open={weeklyDialogOpen}
            onOpenChange={setWeeklyDialogOpen}
            project={activeDialogProject}
          />
        </>
      )}
    </div>
  );
}
