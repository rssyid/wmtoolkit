"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Activity,
  CalendarRange,
  ChevronLeft,
  ChevronRight,
  CloudRain,
  CloudSun,
  ExternalLink,
  Pencil,
  Sun,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { StatusPill } from "@/components/shared/status-pill";
import { CompactTable, type CompactColumn } from "@/components/shared/compact-table";
import { AttachmentPreview } from "@/components/shared/attachment-preview";
import { formatIDDate } from "@/lib/utils";
import type { DailyProgressRecord, Project, WeeklyProgressRecord } from "@/types";

export type ProgressPeriodTab = "DAILY" | "WEEKLY";

interface ProgressLogTablesProps {
  dailyLogs: DailyProgressRecord[];
  weeklyLogs: WeeklyProgressRecord[];
  projectById: Map<string, Project>;
  activePeriodTab: ProgressPeriodTab;
  onPeriodTabChange: (tab: ProgressPeriodTab) => void;
  showProjectColumn?: boolean;
  tableDensity?: "comfortable" | "compact";
  isLoading?: boolean;
  loadError?: string | null;
  onRetryLoad?: () => void;
  hasActiveFilters?: boolean;
  onResetFilters?: () => void;
  pageSize?: number;
  canEdit?: boolean;
  onEditDaily?: (log: DailyProgressRecord) => void;
  onDeleteDaily?: (log: DailyProgressRecord) => void;
  onEditWeekly?: (log: WeeklyProgressRecord) => void;
  onDeleteWeekly?: (log: WeeklyProgressRecord) => void;
}

type DailySortField = "date" | "project" | "workItem" | "progressPercent";
type WeeklySortField = "endDate" | "project" | "workItem" | "actualProgress" | "variance";

function WeatherBadge({ weather }: { weather: DailyProgressRecord["weather"] }) {
  if (weather === "Hujan") {
    return (
      <span className="inline-flex h-5 items-center gap-1 rounded-xs border border-status-info-border bg-status-info-bg px-1.5 text-[11px] font-medium text-status-info-text whitespace-nowrap">
        <CloudRain className="h-3 w-3 shrink-0" strokeWidth={1.75} aria-hidden="true" />
        <span>Hujan</span>
      </span>
    );
  }
  if (weather === "Berawan") {
    return (
      <span className="inline-flex h-5 items-center gap-1 rounded-xs border border-status-neutral-border bg-status-neutral-bg px-1.5 text-[11px] font-medium text-status-neutral-text whitespace-nowrap">
        <CloudSun className="h-3 w-3 shrink-0" strokeWidth={1.75} aria-hidden="true" />
        <span>Berawan</span>
      </span>
    );
  }
  return (
    <span className="inline-flex h-5 items-center gap-1 rounded-xs border border-status-warning-border bg-status-warning-bg px-1.5 text-[11px] font-medium text-status-warning-text whitespace-nowrap">
      <Sun className="h-3 w-3 shrink-0" strokeWidth={1.75} aria-hidden="true" />
      <span>Cerah</span>
    </span>
  );
}

export function ProgressLogTables({
  dailyLogs,
  weeklyLogs,
  projectById,
  activePeriodTab,
  onPeriodTabChange,
  showProjectColumn = true,
  tableDensity = "comfortable",
  isLoading = false,
  loadError = null,
  onRetryLoad,
  hasActiveFilters = false,
  onResetFilters,
  pageSize = 10,
  canEdit = false,
  onEditDaily,
  onDeleteDaily,
  onEditWeekly,
  onDeleteWeekly,
}: ProgressLogTablesProps) {
  const [dailySortField, setDailySortField] = useState<DailySortField>("date");
  const [dailySortDir, setDailySortDir] = useState<"asc" | "desc">("desc");
  const [weeklySortField, setWeeklySortField] = useState<WeeklySortField>("endDate");
  const [weeklySortDir, setWeeklySortDir] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState(1);

  useEffect(() => {
    setPage(1);
  }, [activePeriodTab, dailyLogs.length, weeklyLogs.length]);

  const sortedDailyLogs = useMemo(() => {
    const copy = [...dailyLogs];
    const factor = dailySortDir === "asc" ? 1 : -1;
    copy.sort((a, b) => {
      switch (dailySortField) {
        case "date":
          return (a.date || "").localeCompare(b.date || "") * factor;
        case "project": {
          const pa = projectById.get(a.projectId)?.code || "";
          const pb = projectById.get(b.projectId)?.code || "";
          return pa.localeCompare(pb) * factor;
        }
        case "workItem":
          return (a.workItemName || "").localeCompare(b.workItemName || "") * factor;
        case "progressPercent":
          return ((a.progressPercent || 0) - (b.progressPercent || 0)) * factor;
        default:
          return 0;
      }
    });
    return copy;
  }, [dailyLogs, dailySortField, dailySortDir, projectById]);

  const sortedWeeklyLogs = useMemo(() => {
    const copy = [...weeklyLogs];
    const factor = weeklySortDir === "asc" ? 1 : -1;
    copy.sort((a, b) => {
      switch (weeklySortField) {
        case "endDate":
          return (a.endDate || "").localeCompare(b.endDate || "") * factor;
        case "project": {
          const pa = projectById.get(a.projectId)?.code || "";
          const pb = projectById.get(b.projectId)?.code || "";
          return pa.localeCompare(pb) * factor;
        }
        case "workItem":
          return (a.workItemName || "").localeCompare(b.workItemName || "") * factor;
        case "actualProgress":
          return ((a.actualProgress || 0) - (b.actualProgress || 0)) * factor;
        case "variance":
          return ((a.variance || 0) - (b.variance || 0)) * factor;
        default:
          return 0;
      }
    });
    return copy;
  }, [weeklyLogs, weeklySortField, weeklySortDir, projectById]);

  const activeTotal = activePeriodTab === "DAILY" ? sortedDailyLogs.length : sortedWeeklyLogs.length;
  const totalPages = Math.max(1, Math.ceil(activeTotal / pageSize));
  const safePage = Math.min(page, totalPages);

  const pagedDaily = sortedDailyLogs.slice((safePage - 1) * pageSize, safePage * pageSize);
  const pagedWeekly = sortedWeeklyLogs.slice((safePage - 1) * pageSize, safePage * pageSize);

  const toggleDailySort = (field: DailySortField) => {
    if (dailySortField === field) {
      setDailySortDir((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setDailySortField(field);
      setDailySortDir(field === "date" ? "desc" : "asc");
    }
    setPage(1);
  };

  const toggleWeeklySort = (field: WeeklySortField) => {
    if (weeklySortField === field) {
      setWeeklySortDir((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setWeeklySortField(field);
      setWeeklySortDir(field === "endDate" ? "desc" : "asc");
    }
    setPage(1);
  };

  const dailyColumns: CompactColumn<DailyProgressRecord>[] = [
    {
      key: "date",
      header: "Tanggal",
      sortable: true,
      numeric: true,
      onSort: () => toggleDailySort("date"),
      sortActive: dailySortField === "date",
      sortDirection: dailySortDir,
      accessor: (log) => (
        <span className="font-mono text-xs font-medium text-ink-primary whitespace-nowrap tabular-nums">
          {formatIDDate(log.date)}
        </span>
      ),
    },
    ...(showProjectColumn
      ? [
          {
            key: "project",
            header: "Proyek",
            sortable: true,
            onSort: () => toggleDailySort("project"),
            sortActive: dailySortField === "project",
            sortDirection: dailySortDir,
            accessor: (log: DailyProgressRecord) => {
              const proj = projectById.get(log.projectId);
              return (
                <div className="flex min-w-[170px] flex-col">
                  <Link
                    href={`/workspace/${log.projectId}/execution?tab=progress`}
                    className="font-mono text-xs font-semibold text-brand hover:underline tabular-nums"
                  >
                    {proj?.code || "-"}
                  </Link>
                  <span className="line-clamp-1 text-[11px] text-ink-secondary">
                    {proj?.name || "Proyek"}
                  </span>
                </div>
              );
            },
          } satisfies CompactColumn<DailyProgressRecord>,
        ]
      : []),
    {
      key: "workItem",
      header: "Item pekerjaan WBS",
      sortable: true,
      onSort: () => toggleDailySort("workItem"),
      sortActive: dailySortField === "workItem",
      sortDirection: dailySortDir,
      accessor: (log) => (
        <div className="min-w-[160px]">
          <div className="text-xs font-medium text-ink-primary">
            {log.workItemName || "-"}
          </div>
          {(log.spkNumber || log.contractorName) && (
            <div className="max-w-[200px] truncate text-[11px] text-ink-muted">
              {log.spkNumber ? (
                <>
                  <span className="font-mono tabular-nums">{log.spkNumber}</span>
                  {" / "}
                </>
              ) : null}
              {log.contractorName || ""}
            </div>
          )}
        </div>
      ),
    },
    {
      key: "activity",
      header: "Aktivitas dan catatan",
      accessor: (log) => (
        <div className="min-w-[180px] max-w-[260px]">
          <div className="line-clamp-2 text-xs text-ink-primary">{log.activity || "-"}</div>
          {log.notes && (
            <div className="mt-0.5 truncate text-[11px] text-ink-muted">
              Catatan: {log.notes}
            </div>
          )}
        </div>
      ),
    },
    {
      key: "volume",
      header: "Volume",
      numeric: true,
      accessor: (log) => (
        <div className="whitespace-nowrap font-mono text-xs tabular-nums">
          <div className="font-semibold text-ink-primary">
            {log.actualVolume !== undefined ? `${log.actualVolume} ${log.unit || ""}` : "-"}
          </div>
          {log.cumulativeVolume !== undefined && (
            <div className="text-[10px] text-ink-muted">
              Kum: {log.cumulativeVolume}
              {log.targetVolume ? ` / ${log.targetVolume}` : ""} {log.unit || ""}
            </div>
          )}
        </div>
      ),
    },
    {
      key: "progressPercent",
      header: "Progres item",
      sortable: true,
      numeric: true,
      onSort: () => toggleDailySort("progressPercent"),
      sortActive: dailySortField === "progressPercent",
      sortDirection: dailySortDir,
      accessor: (log) => (
        <div className="flex min-w-[96px] items-center gap-2 tabular-nums">
          <Progress
            value={log.progressPercent}
            className="h-1.5 flex-1 bg-surface-active"
            indicatorClassName="bg-brand"
          />
          <span className="font-mono text-xs font-semibold text-brand-subtle-text">
            {log.progressPercent}%
          </span>
        </div>
      ),
    },
    {
      key: "weather",
      header: "Cuaca",
      accessor: (log) => (
        <div className="flex flex-col gap-1">
          <WeatherBadge weather={log.weather} />
          {log.manpower ? (
            <span className="font-mono text-[10px] text-ink-muted tabular-nums">
              {log.manpower} TK
            </span>
          ) : null}
        </div>
      ),
    },
    {
      key: "createdBy",
      header: "Pencatat",
      accessor: (log) => (
        <span className="text-xs text-ink-secondary">{log.createdBy || "-"}</span>
      ),
    },
    {
      key: "docs",
      header: "Dokumentasi",
      accessor: (log) =>
        log.photoUrl || log.photoName ? (
          <AttachmentPreview
            filename={log.photoName || log.photoUrl}
            fileUrl={
              log.photoUrl &&
              (log.photoUrl.startsWith("/") || log.photoUrl.startsWith("http"))
                ? log.photoUrl
                : undefined
            }
            title="Dokumentasi progres harian"
          />
        ) : (
          <span className="text-[11px] text-ink-muted">-</span>
        ),
    },
    ...(showProjectColumn || (canEdit && (onEditDaily || onDeleteDaily))
      ? [
          {
            key: "actions",
            header: "Aksi",
            align: "right" as const,
            accessor: (log: DailyProgressRecord) => (
              <div className="flex items-center justify-end gap-1">
                {showProjectColumn && (
                  <Button asChild size="xs" variant="outline" className="gap-1">
                    <Link href={`/workspace/${log.projectId}/execution?tab=progress`}>
                      <span>Buka</span>
                      <ExternalLink
                        className="h-3 w-3 text-ink-muted"
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
                    </Link>
                  </Button>
                )}
                {canEdit && onEditDaily && (
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    aria-label={`Ubah log harian ${log.workItemName}`}
                    onClick={() => onEditDaily(log)}
                    className="h-7 w-7 text-ink-muted hover:text-ink-primary"
                  >
                    <Pencil className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                  </Button>
                )}
                {canEdit && onDeleteDaily && (
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    aria-label={`Hapus log harian ${log.workItemName}`}
                    onClick={() => onDeleteDaily(log)}
                    className="h-7 w-7 text-ink-muted hover:text-status-danger-text hover:bg-status-danger-bg"
                  >
                    <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                  </Button>
                )}
              </div>
            ),
          } satisfies CompactColumn<DailyProgressRecord>,
        ]
      : []),
  ];

  const weeklyColumns: CompactColumn<WeeklyProgressRecord>[] = [
    {
      key: "endDate",
      header: "Periode dan rentang",
      sortable: true,
      numeric: true,
      onSort: () => toggleWeeklySort("endDate"),
      sortActive: weeklySortField === "endDate",
      sortDirection: weeklySortDir,
      accessor: (wp) => (
        <div className="min-w-[170px] whitespace-nowrap">
          <div className="text-xs font-semibold text-ink-primary">{wp.period}</div>
          <div className="font-mono text-[11px] text-ink-muted tabular-nums">
            {formatIDDate(wp.startDate)} sampai {formatIDDate(wp.endDate)}
          </div>
        </div>
      ),
    },
    ...(showProjectColumn
      ? [
          {
            key: "project",
            header: "Proyek",
            sortable: true,
            onSort: () => toggleWeeklySort("project"),
            sortActive: weeklySortField === "project",
            sortDirection: weeklySortDir,
            accessor: (wp: WeeklyProgressRecord) => {
              const proj = projectById.get(wp.projectId);
              return (
                <div className="flex min-w-[170px] flex-col">
                  <Link
                    href={`/workspace/${wp.projectId}/execution?tab=progress`}
                    className="font-mono text-xs font-semibold text-brand hover:underline tabular-nums"
                  >
                    {proj?.code || "-"}
                  </Link>
                  <span className="line-clamp-1 text-[11px] text-ink-secondary">
                    {proj?.name || "Proyek"}
                  </span>
                </div>
              );
            },
          } satisfies CompactColumn<WeeklyProgressRecord>,
        ]
      : []),
    {
      key: "workItem",
      header: "Item pekerjaan WBS",
      sortable: true,
      onSort: () => toggleWeeklySort("workItem"),
      sortActive: weeklySortField === "workItem",
      sortDirection: weeklySortDir,
      accessor: (wp) => (
        <div className="min-w-[160px]">
          <div className="text-xs font-medium text-ink-primary">
            {wp.workItemName || "-"}
          </div>
          {(wp.spkNumber || wp.contractorName) && (
            <div className="max-w-[200px] truncate text-[11px] text-ink-muted">
              {wp.spkNumber ? (
                <>
                  <span className="font-mono tabular-nums">{wp.spkNumber}</span>
                  {" / "}
                </>
              ) : null}
              {wp.contractorName || ""}
            </div>
          )}
        </div>
      ),
    },
    {
      key: "volume",
      header: "Volume",
      numeric: true,
      accessor: (wp) =>
        wp.actualVolume !== undefined ? (
          <div className="whitespace-nowrap font-mono text-xs tabular-nums">
            <div className="font-semibold text-ink-primary">
              +{wp.actualVolume} {wp.unit || ""}
            </div>
            {(wp.remainingVolume !== undefined || wp.targetVolume !== undefined) && (
              <div className="text-[10px] text-ink-muted">
                Sisa: {wp.remainingVolume ?? "-"}
                {wp.targetVolume ? ` / ${wp.targetVolume}` : ""} {wp.unit || ""}
              </div>
            )}
          </div>
        ) : (
          <span className="text-[11px] text-ink-muted">-</span>
        ),
    },
    {
      key: "plannedProgress",
      header: "Rencana (%)",
      align: "right",
      numeric: true,
      accessor: (wp) => (
        <span className="font-mono text-xs text-ink-secondary tabular-nums">
          {wp.plannedProgress}%
        </span>
      ),
    },
    {
      key: "actualProgress",
      header: "Realisasi (%)",
      align: "right",
      numeric: true,
      sortable: true,
      onSort: () => toggleWeeklySort("actualProgress"),
      sortActive: weeklySortField === "actualProgress",
      sortDirection: weeklySortDir,
      accessor: (wp) => (
        <span className="font-mono text-xs font-semibold text-brand-subtle-text tabular-nums">
          {wp.actualProgress}%
        </span>
      ),
    },
    {
      key: "variance",
      header: "Deviasi",
      align: "right",
      numeric: true,
      sortable: true,
      onSort: () => toggleWeeklySort("variance"),
      sortActive: weeklySortField === "variance",
      sortDirection: weeklySortDir,
      accessor: (wp) => {
        const isBehind = wp.variance < 0;
        return (
          <StatusPill
            tone={isBehind ? "danger" : "success"}
            label={wp.variance > 0 ? `+${wp.variance}%` : `${wp.variance}%`}
            size="sm"
            showDot={false}
            className="font-mono tabular-nums"
          />
        );
      },
    },
    {
      key: "achievement",
      header: "Capaian",
      align: "right",
      numeric: true,
      accessor: (wp) => (
        <span className="font-mono text-xs text-ink-muted tabular-nums">
          {wp.achievement}%
        </span>
      ),
    },
    {
      key: "notes",
      header: "Pencatat dan catatan",
      accessor: (wp) => (
        <div className="min-w-[160px] max-w-[220px]">
          <div className="text-xs font-medium text-ink-primary">{wp.createdBy || "-"}</div>
          <div className="truncate text-[11px] text-ink-muted">{wp.notes || "-"}</div>
        </div>
      ),
    },
    {
      key: "report",
      header: "Laporan",
      accessor: (wp) =>
        wp.reportName || wp.photoUrl ? (
          <AttachmentPreview
            filename={wp.reportName || wp.photoUrl}
            fileUrl={
              wp.photoUrl &&
              (wp.photoUrl.startsWith("/") || wp.photoUrl.startsWith("http"))
                ? wp.photoUrl
                : undefined
            }
            title="Laporan evaluasi mingguan"
          />
        ) : (
          <span className="text-[11px] text-ink-muted">-</span>
        ),
    },
    ...(showProjectColumn || (canEdit && (onEditWeekly || onDeleteWeekly))
      ? [
          {
            key: "actions",
            header: "Aksi",
            align: "right" as const,
            accessor: (wp: WeeklyProgressRecord) => (
              <div className="flex items-center justify-end gap-1">
                {showProjectColumn && (
                  <Button asChild size="xs" variant="outline" className="gap-1">
                    <Link href={`/workspace/${wp.projectId}/execution?tab=progress`}>
                      <span>Buka</span>
                      <ExternalLink
                        className="h-3 w-3 text-ink-muted"
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
                    </Link>
                  </Button>
                )}
                {canEdit && onEditWeekly && (
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    aria-label={`Ubah laporan mingguan ${wp.period}`}
                    onClick={() => onEditWeekly(wp)}
                    className="h-7 w-7 text-ink-muted hover:text-ink-primary"
                  >
                    <Pencil className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                  </Button>
                )}
                {canEdit && onDeleteWeekly && (
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    aria-label={`Hapus laporan mingguan ${wp.period}`}
                    onClick={() => onDeleteWeekly(wp)}
                    className="h-7 w-7 text-ink-muted hover:text-status-danger-text hover:bg-status-danger-bg"
                  >
                    <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                  </Button>
                )}
              </div>
            ),
          } satisfies CompactColumn<WeeklyProgressRecord>,
        ]
      : []),
  ];

  return (
    <div className="overflow-hidden rounded-lg border border-line bg-surface">
      {/* Sub-tab 44px view-switcher Harian vs Mingguan */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface pr-3">
        <Tabs
          value={activePeriodTab}
          onValueChange={(val) => onPeriodTabChange(val as ProgressPeriodTab)}
          className="min-w-0 flex-1"
        >
          <TabsList variant="view-switcher" className="border-b-0">
            <TabsTrigger value="DAILY" className="gap-1.5">
              <Activity className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>Progres harian</span>
              <span className="rounded-xs border border-line-subtle bg-sidebar px-1.5 py-0 font-mono text-[11px] font-semibold text-ink-secondary tabular-nums">
                {dailyLogs.length}
              </span>
            </TabsTrigger>

            <TabsTrigger value="WEEKLY" className="gap-1.5">
              <CalendarRange className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>Progres mingguan</span>
              <span className="rounded-xs border border-line-subtle bg-sidebar px-1.5 py-0 font-mono text-[11px] font-semibold text-ink-secondary tabular-nums">
                {weeklyLogs.length}
              </span>
            </TabsTrigger>
          </TabsList>
        </Tabs>

        <span className="hidden font-mono text-[11px] text-ink-muted tabular-nums sm:inline">
          {activePeriodTab === "DAILY"
            ? `${dailyLogs.length} catatan harian`
            : `${weeklyLogs.length} evaluasi mingguan`}
        </span>
      </div>

      {activePeriodTab === "DAILY" ? (
        <CompactTable
          columns={dailyColumns}
          data={pagedDaily}
          keyExtractor={(log) => log.id}
          density={tableDensity}
          isLoading={isLoading}
          loadingMessage="Memuat catatan progres harian..."
          error={loadError}
          onRetry={onRetryLoad}
          className="rounded-none border-0"
          caption="Tabel catatan progres harian proyek"
          emptyState={{
            title: hasActiveFilters
              ? "Tidak ada catatan progres yang cocok dengan filter"
              : "Belum ada catatan progres harian",
            description: hasActiveFilters
              ? "Ubah kata kunci pencarian atau atur ulang filter untuk melihat catatan lainnya."
              : "Catatan progres harian yang dicatat PIC atau Admin akan tampil di sini.",
            actionLabel: hasActiveFilters && onResetFilters ? "Atur ulang filter" : undefined,
            onAction: hasActiveFilters ? onResetFilters : undefined,
          }}
        />
      ) : (
        <CompactTable
          columns={weeklyColumns}
          data={pagedWeekly}
          keyExtractor={(wp) => wp.id}
          density={tableDensity}
          isLoading={isLoading}
          loadingMessage="Memuat evaluasi progres mingguan..."
          error={loadError}
          onRetry={onRetryLoad}
          className="rounded-none border-0"
          caption="Tabel evaluasi progres mingguan proyek"
          emptyState={{
            title: hasActiveFilters
              ? "Tidak ada evaluasi mingguan yang cocok dengan filter"
              : "Belum ada evaluasi progres mingguan",
            description: hasActiveFilters
              ? "Ubah kata kunci pencarian atau atur ulang filter untuk melihat evaluasi lainnya."
              : "Evaluasi progres mingguan yang dicatat PIC atau Admin akan tampil di sini.",
            actionLabel: hasActiveFilters && onResetFilters ? "Atur ulang filter" : undefined,
            onAction: hasActiveFilters ? onResetFilters : undefined,
          }}
        />
      )}

      {/* Pagination Bar */}
      {!isLoading && !loadError && activeTotal > 0 && (
        <div className="flex flex-col items-center justify-between gap-2.5 border-t border-line bg-sidebar px-3.5 py-2.5 text-xs text-ink-secondary sm:flex-row">
          <div className="tabular-nums">
            Menampilkan{" "}
            <strong className="font-semibold text-ink-primary">
              {(safePage - 1) * pageSize + 1}
            </strong>{" "}
            hingga{" "}
            <strong className="font-semibold text-ink-primary">
              {Math.min(safePage * pageSize, activeTotal)}
            </strong>{" "}
            dari <strong className="font-semibold text-ink-primary">{activeTotal}</strong>{" "}
            {activePeriodTab === "DAILY" ? "laporan harian" : "laporan mingguan"}
          </div>

          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label="Halaman sebelumnya"
              className="h-8 w-8"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            </Button>
            <span className="px-2 font-mono text-xs font-medium text-ink-primary tabular-nums">
              Hal {safePage} / {totalPages}
            </span>
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label="Halaman berikutnya"
              className="h-8 w-8"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              <ChevronRight className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
