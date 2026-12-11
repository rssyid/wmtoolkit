"use client";

import React, { useState, useMemo, useRef, useEffect } from "react";
import Link from "next/link";
import {
  ChevronDown,
  ChevronRight,
  CheckCircle2,
  Check,
  Calendar,
} from "lucide-react";
import { Project } from "@/types";
import { formatIDDate, isProjectDelayed, cn } from "@/lib/utils";
import { EmptyState } from "@/components/shared/empty-state";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

interface UnifiedGanttProps {
  projects: Project[];
}

type GanttFilter = "All" | "Running" | "Delayed" | "Pending Approval";
type GanttZoom = "Weekly" | "Monthly" | "Quarterly";

interface WeekColumn {
  index: number;
  key: string;
  dateLabel: string;
  monthKey: string;
  monthLabel: string;
  startDate: Date;
}

interface MonthGroup {
  label: string;
  colSpan: number;
}

interface QuarterGroup {
  label: string;
  colSpan: number;
}

const BULAN_INDO = [
  "Jan", "Feb", "Mar", "Apr", "Mei", "Jun",
  "Jul", "Agu", "Sep", "Okt", "Nov", "Des",
];

function formatMonthLabel(date: Date): string {
  return `${BULAN_INDO[date.getMonth()]} ${date.getFullYear()}`;
}

function formatMonthKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function formatDateLabel(date: Date): string {
  return `${String(date.getDate()).padStart(2, "0")}/${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function getQuarterLabel(date: Date): string {
  const year = date.getFullYear();
  const month = date.getMonth();
  if (month < 3) return `Q1 ${year}`;
  if (month < 6) return `Q2 ${year}`;
  if (month < 9) return `Q3 ${year}`;
  return `Q4 ${year}`;
}

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_TIMELINE_WEEKS = 260;
const LABEL_COL_WIDTH = 260;
const COL_MIN_WIDTH_WEEKLY = 48;
const COL_MIN_WIDTH_MONTHLY = 20;
const COL_MIN_WIDTH_QUARTERLY = 11;

export const UnifiedGantt = React.memo(function UnifiedGantt({ projects }: UnifiedGanttProps) {
  const [isMounted, setIsMounted] = useState(false);
  const [filter, setFilter] = useState<GanttFilter>("All");
  const [zoom, setZoom] = useState<GanttZoom>("Weekly");
  const [expandedProjects, setExpandedProjects] = useState<Record<string, boolean>>({});
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  const toggleExpand = (id: string) => {
    setExpandedProjects((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const filteredProjects = useMemo(() => {
    return projects.filter((p) => {
      if (filter === "Running") return p.status === "In Progress";
      if (filter === "Delayed") return isProjectDelayed(p);
      if (filter === "Pending Approval") return p.afceStatus === "Pending Approval";
      return true;
    });
  }, [projects, filter]);

  const { weekColumns, monthGroups, quarterGroups, timelineStartMs, timelineEndMs } = useMemo(() => {
    let earliest = Infinity;
    let latest = -Infinity;

    projects.forEach((p) => {
      const start = new Date(p.baselineStartDate).getTime();
      const baseEnd = new Date(p.baselineEndDate).getTime();
      const targetEnd = new Date(p.targetEndDate).getTime();
      const end = Math.max(baseEnd, targetEnd);

      p.workItems.forEach((wi) => {
        const wiStart = new Date(wi.startDate).getTime();
        const wiEnd = new Date(wi.endDate).getTime();
        if (wiStart < earliest) earliest = wiStart;
        if (wiEnd > latest) latest = wiEnd;
      });

      if (start < earliest) earliest = start;
      if (end > latest) latest = end;
    });

    if (!isFinite(earliest) || !isFinite(latest)) {
      earliest = new Date().getTime();
      latest = earliest + 24 * WEEK_MS;
    }

    const paddedStart = new Date(earliest - 2 * WEEK_MS);
    paddedStart.setDate(paddedStart.getDate() - paddedStart.getDay() + 1);
    const paddedEnd = new Date(latest + 2 * WEEK_MS);

    const cols: WeekColumn[] = [];
    let current = new Date(paddedStart);
    let weekIndex = 0;
    while (current <= paddedEnd && weekIndex < MAX_TIMELINE_WEEKS) {
      cols.push({
        index: weekIndex,
        key: `W${weekIndex + 1}`,
        dateLabel: formatDateLabel(current),
        monthKey: formatMonthKey(current),
        monthLabel: formatMonthLabel(current),
        startDate: new Date(current),
      });
      current = new Date(current.getTime() + WEEK_MS);
      weekIndex++;
    }

    const monthMap = new Map<string, { label: string; count: number }>();
    cols.forEach((col) => {
      const existing = monthMap.get(col.monthKey);
      if (existing) {
        existing.count++;
      } else {
        monthMap.set(col.monthKey, { label: col.monthLabel, count: 1 });
      }
    });
    const mGroups: MonthGroup[] = Array.from(monthMap.values()).map((m) => ({
      label: m.label,
      colSpan: m.count,
    }));

    const quarterMap = new Map<string, { label: string; count: number }>();
    cols.forEach((col) => {
      const qLabel = getQuarterLabel(col.startDate);
      const existing = quarterMap.get(qLabel);
      if (existing) {
        existing.count++;
      } else {
        quarterMap.set(qLabel, { label: qLabel, count: 1 });
      }
    });
    const qGroups: QuarterGroup[] = Array.from(quarterMap.values()).map((q) => ({
      label: q.label,
      colSpan: q.count,
    }));

    const effectiveEndMs =
      cols.length > 0
        ? Math.min(
            paddedEnd.getTime(),
            cols[cols.length - 1].startDate.getTime() + WEEK_MS
          )
        : paddedEnd.getTime();

    return {
      weekColumns: cols,
      monthGroups: mGroups,
      quarterGroups: qGroups,
      timelineStartMs: paddedStart.getTime(),
      timelineEndMs: effectiveEndMs,
    };
  }, [projects]);

  const colMinWidth =
    zoom === "Quarterly"
      ? COL_MIN_WIDTH_QUARTERLY
      : zoom === "Monthly"
      ? COL_MIN_WIDTH_MONTHLY
      : COL_MIN_WIDTH_WEEKLY;

  const todayPosition = useMemo(() => {
    if (!isMounted) return null;
    const now = new Date().getTime();
    const totalRange = timelineEndMs - timelineStartMs;
    if (totalRange <= 0) return null;
    const pos = ((now - timelineStartMs) / totalRange) * 100;
    if (pos < 0 || pos > 100) return null;
    return Number(pos.toFixed(4));
  }, [isMounted, timelineStartMs, timelineEndMs]);

  useEffect(() => {
    if (scrollContainerRef.current && todayPosition !== null) {
      const container = scrollContainerRef.current;
      const prefersReducedMotion =
        typeof window !== "undefined" &&
        typeof window.matchMedia === "function" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      requestAnimationFrame(() => {
        const targetScroll =
          (todayPosition / 100) * container.scrollWidth - container.clientWidth / 2;
        container.scrollTo({
          left: Math.max(0, targetScroll),
          behavior: prefersReducedMotion ? "auto" : "smooth",
        });
      });
    }
  }, [todayPosition]);

  const getBarPosition = (startDateStr: string, endDateStr: string) => {
    try {
      const start = new Date(startDateStr).getTime();
      const end = new Date(endDateStr).getTime();
      const totalRange = timelineEndMs - timelineStartMs;
      if (totalRange <= 0) return { left: 0, width: 5 };
      return {
        left: Math.max(0, ((start - timelineStartMs) / totalRange) * 100),
        width: Math.max(1.5, Math.min(100, ((end - start) / totalRange) * 100)),
      };
    } catch {
      return { left: 0, width: 5 };
    }
  };

  const gridTemplate = `${LABEL_COL_WIDTH}px repeat(${weekColumns.length}, minmax(${colMinWidth}px, 1fr))`;
  const containerMinWidth = LABEL_COL_WIDTH + weekColumns.length * colMinWidth;
  const nowMs = isMounted ? Date.now() : 0;

  return (
    <div className="overflow-hidden rounded-lg border border-line bg-surface">
      {/* Header Controls */}
      <div className="flex flex-col items-start justify-between gap-3 border-b border-line bg-sidebar p-3.5 md:flex-row md:items-center">
        <div className="flex items-center gap-2">
          <Calendar className="h-4 w-4 text-brand" strokeWidth={1.75} aria-hidden="true" />
          <h2 className="text-sm font-semibold text-ink-primary">
            Linimasa Gantt seluruh proyek
          </h2>
          <span className="hidden text-xs text-ink-muted tabular-nums sm:inline">
            ({filteredProjects.length} proyek ditampilkan)
          </span>
        </div>

        <div className="flex w-full flex-wrap items-center gap-2 md:w-auto">
          {/* Status Filter */}
          <div
            role="group"
            aria-label="Filter status Gantt"
            className="flex items-center gap-0.5 rounded-md border border-line-subtle bg-surface p-0.5 text-xs"
          >
            {(
              [
                { value: "All", label: "Semua" },
                { value: "Running", label: "Berjalan" },
                { value: "Delayed", label: "Terlambat" },
                { value: "Pending Approval", label: "Menunggu AFCE" },
              ] as Array<{ value: GanttFilter; label: string }>
            ).map((f) => (
              <button
                key={f.value}
                type="button"
                aria-pressed={filter === f.value}
                onClick={() => setFilter(f.value)}
                className={cn(
                  "rounded-sm px-2.5 py-1 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
                  filter === f.value
                    ? "bg-brand-subtle font-semibold text-brand-subtle-text"
                    : "text-ink-secondary hover:bg-surface-hover hover:text-ink-primary"
                )}
              >
                {f.label}
              </button>
            ))}
          </div>

          {/* Zoom Level */}
          <div
            role="group"
            aria-label="Skala waktu Gantt"
            className="flex items-center gap-0.5 rounded-md border border-line-subtle bg-surface p-0.5 text-xs"
          >
            {(
              [
                { value: "Weekly", label: "Mingguan" },
                { value: "Monthly", label: "Bulanan" },
                { value: "Quarterly", label: "Kuartalan" },
              ] as Array<{ value: GanttZoom; label: string }>
            ).map((z) => (
              <button
                key={z.value}
                type="button"
                aria-pressed={zoom === z.value}
                onClick={() => setZoom(z.value)}
                className={cn(
                  "rounded-sm px-2.5 py-1 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
                  zoom === z.value
                    ? "bg-brand-subtle font-semibold text-brand-subtle-text"
                    : "text-ink-secondary hover:bg-surface-hover hover:text-ink-primary"
                )}
              >
                {z.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-4 border-b border-line-subtle bg-surface px-4 py-2 text-[11px] text-ink-secondary">
        <div className="flex items-center gap-1.5">
          <span className="inline-block h-3 w-3.5 rounded-xs border border-line bg-surface-active" />
          <span>Jadwal dasar (baseline)</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="inline-block h-3 w-3.5 rounded-xs bg-status-warning-dot" />
          <span>Minggu tambahan revisi</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="inline-flex h-3 w-3.5 items-center justify-center rounded-xs bg-brand font-mono text-[9px] font-bold text-ink-on-accent">
            #
          </span>
          <span>Progres fisik</span>
        </div>
        <div className="flex items-center gap-1.5">
          <CheckCircle2
            className="h-3.5 w-3.5 text-status-success-text"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <span>Item pekerjaan selesai 100%</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="inline-block h-0.5 w-3.5 bg-status-danger-dot" />
          <span>Hari ini</span>
        </div>
      </div>

      {/* Gantt Matrix Grid */}
      {filteredProjects.length === 0 ? (
        <div className="p-4">
          <EmptyState
            title="Tidak ada proyek pada filter linimasa ini"
            description="Ubah filter status Gantt atau tambahkan proyek baru untuk melihat jadwal."
            icon={<Calendar className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />}
            actionLabel="Tampilkan semua"
            onAction={() => setFilter("All")}
          />
        </div>
      ) : (
        <TooltipProvider delayDuration={150}>
          <div ref={scrollContainerRef} className="overflow-x-auto">
            <div style={{ minWidth: `${containerMinWidth}px` }}>
              {/* Header Tier 1: Bulan / Kuartal */}
              <div
                className="grid border-b border-line bg-sidebar text-[11px] font-semibold text-ink-secondary"
                style={{ gridTemplateColumns: gridTemplate }}
              >
                <div className="sm:sticky sm:left-0 z-20 flex items-center border-r border-line bg-sidebar p-2 pl-4 text-[11px] uppercase tracking-[0.04em] text-ink-secondary">
                  Proyek / Item pekerjaan
                </div>
                {zoom === "Quarterly"
                  ? quarterGroups.map((qg, idx) => (
                      <div
                        key={idx}
                        className="flex items-center justify-center border-r border-line-subtle bg-sidebar p-1.5 text-center tabular-nums"
                        style={{ gridColumn: `span ${qg.colSpan}` }}
                      >
                        {qg.label}
                      </div>
                    ))
                  : monthGroups.map((mg, idx) => (
                      <div
                        key={idx}
                        className="flex items-center justify-center border-r border-line-subtle bg-sidebar p-1.5 text-center tabular-nums"
                        style={{ gridColumn: `span ${mg.colSpan}` }}
                      >
                        {mg.label}
                      </div>
                    ))}
              </div>

              {/* Header Tier 2: Minggu + Tanggal */}
              {zoom === "Weekly" && (
                <div
                  className="grid border-b border-line bg-surface text-[10px] text-ink-muted"
                  style={{ gridTemplateColumns: gridTemplate }}
                >
                  <div className="sm:sticky sm:left-0 z-20 border-r border-line bg-surface" />
                  {weekColumns.map((col) => {
                    const isCurrentWeek =
                      isMounted &&
                      nowMs >= col.startDate.getTime() &&
                      nowMs < col.startDate.getTime() + WEEK_MS;

                    return (
                      <div
                        key={col.key}
                        className={cn(
                          "border-r border-line-subtle px-0.5 py-1.5 text-center tabular-nums",
                          isCurrentWeek &&
                            "bg-status-danger-bg font-semibold text-status-danger-text"
                        )}
                      >
                        <div className="font-semibold leading-tight">{col.key}</div>
                        <div className="leading-tight text-ink-muted">{col.dateLabel}</div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Timeline Rows + Single Shared Grid Overlay */}
              <div className="relative divide-y divide-line-subtle bg-surface">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 grid"
                  style={{ gridTemplateColumns: gridTemplate }}
                >
                  <div className="sm:sticky sm:left-0 border-r border-line" />
                  <div
                    className="relative flex h-full"
                    style={{ gridColumn: "2 / -1" }}
                  >
                    <div className="absolute inset-0 z-[5] flex">
                      {weekColumns.map((col) => {
                        const isCurrentWeek =
                          isMounted &&
                          nowMs >= col.startDate.getTime() &&
                          nowMs < col.startDate.getTime() + WEEK_MS;
                        return (
                          <div
                            key={col.key}
                            className={cn(
                              "flex-1 border-r border-line-subtle/50",
                              isCurrentWeek && "bg-status-danger-bg/35"
                            )}
                          />
                        );
                      })}
                    </div>
                    {todayPosition !== null && (
                      <div
                        className="absolute bottom-0 top-0 z-[12] w-0.5 bg-status-danger-dot"
                        style={{ left: `${todayPosition}%` }}
                      />
                    )}
                  </div>
                </div>

                {filteredProjects.map((project) => {
                  const isExpanded = !!expandedProjects[project.id];
                  const hasRevision = project.revisions.length > 0;
                  const lastRevision = hasRevision
                    ? project.revisions[project.revisions.length - 1]
                    : null;
                  const revisionExtensionWeeks = hasRevision
                    ? project.revisions.reduce((acc, r) => acc + r.extendedWeeks, 0)
                    : 0;

                  const baseBar = getBarPosition(project.baselineStartDate, project.baselineEndDate);
                  const revisionEndDate = hasRevision
                    ? new Date(
                        new Date(project.baselineEndDate).getTime() +
                          revisionExtensionWeeks * WEEK_MS
                      ).toISOString()
                    : project.baselineEndDate;
                  const fullBar = getBarPosition(project.baselineStartDate, revisionEndDate);
                  const baselineRatio = baseBar.width / (fullBar.width || 1);

                  return (
                    <React.Fragment key={project.id}>
                      {/* Project Row */}
                      <div
                        className="group grid items-center font-medium transition-colors hover:bg-surface-hover/70"
                        style={{ gridTemplateColumns: gridTemplate }}
                      >
                        <div className="sm:sticky sm:left-0 z-20 flex items-center gap-1.5 truncate border-r border-line bg-surface py-2.5 pl-3 pr-2 transition-colors group-hover:bg-surface-hover">
                          <button
                            type="button"
                            onClick={() => toggleExpand(project.id)}
                            aria-expanded={isExpanded}
                            aria-label={
                              isExpanded
                                ? `Tutup detail ${project.name}`
                                : `Buka detail ${project.name}`
                            }
                            className="inline-flex h-10 w-10 sm:h-6 sm:w-6 shrink-0 items-center justify-center rounded-xs text-ink-muted transition-colors hover:bg-surface-hover hover:text-ink-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                          >
                            {isExpanded ? (
                              <ChevronDown className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                            ) : (
                              <ChevronRight className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                            )}
                          </button>
                          <Link
                            href={`/workspace/${project.id}`}
                            className="truncate text-xs font-semibold text-ink-primary transition-colors hover:text-brand"
                            title={project.name}
                          >
                            <span className="font-mono tabular-nums">{project.code}</span>:{" "}
                            {project.name}
                          </Link>
                        </div>

                        <div
                          className="relative flex h-8 items-center"
                          style={{ gridColumn: `2 / -1` }}
                        >
                          <Tooltip delayDuration={150}>
                            <TooltipTrigger asChild>
                              <button
                                type="button"
                                aria-label={`Proyek ${project.name}: progres ${project.progress}%, baseline ${formatIDDate(project.baselineStartDate)} sampai ${formatIDDate(project.baselineEndDate)}`}
                                className="absolute z-10 flex h-5 cursor-pointer items-center overflow-hidden rounded-sm border border-line bg-surface-active text-left transition-colors hover:border-line-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                                style={{
                                  left: `${fullBar.left}%`,
                                  width: `${fullBar.width}%`,
                                }}
                              >
                                <div
                                  className="flex h-full items-center justify-start truncate bg-brand pl-1.5 font-mono text-[10px] font-bold text-ink-on-accent tabular-nums transition-[width] duration-150"
                                  style={{
                                    width: `${Math.min(project.progress, 100) * baselineRatio}%`,
                                  }}
                                >
                                  {project.progress > 12
                                    ? `${project.progress}%`
                                    : project.progress > 0
                                    ? "#"
                                    : ""}
                                </div>

                                {hasRevision && (
                                  <div
                                    className="ml-auto flex h-full shrink-0 items-center justify-center border-l border-line bg-status-warning-dot text-[9px] font-bold text-ink-on-accent tabular-nums"
                                    style={{
                                      width: `${Math.min(
                                        100,
                                        (1 - baselineRatio) * 100
                                      )}%`,
                                    }}
                                    title={`Revisi +${revisionExtensionWeeks} minggu`}
                                  >
                                    {(1 - baselineRatio) * fullBar.width > 3
                                      ? `+${revisionExtensionWeeks}W`
                                      : ""}
                                  </div>
                                )}
                              </button>
                            </TooltipTrigger>
                            <TooltipContent className="max-w-xs space-y-1 p-2.5 text-xs">
                              <p className="font-semibold text-ink-primary">{project.name}</p>
                              <p className="text-[11px] text-ink-secondary">
                                Lokasi: {project.locationName} / Tipe: {project.projectType}
                              </p>
                              <div className="flex justify-between border-t border-line-subtle pt-1 text-[11px] tabular-nums">
                                <span className="text-ink-secondary">Baseline:</span>
                                <span className="font-mono text-ink-primary">
                                  {formatIDDate(project.baselineStartDate)} -{" "}
                                  {formatIDDate(project.baselineEndDate)}
                                </span>
                              </div>
                              <div className="flex justify-between text-[11px] tabular-nums">
                                <span className="text-ink-secondary">Target akhir:</span>
                                <span className="font-mono font-semibold text-brand-subtle-text">
                                  {formatIDDate(project.targetEndDate)}
                                </span>
                              </div>
                              <div className="flex justify-between text-[11px] tabular-nums">
                                <span className="text-ink-secondary">Progres:</span>
                                <span className="font-mono font-bold text-ink-primary">
                                  {project.progress}%
                                </span>
                              </div>
                              {lastRevision && (
                                <div className="mt-1 rounded-xs bg-status-warning-bg p-1 text-[11px] text-status-warning-text">
                                  Revisi terakhir: {lastRevision.reason}
                                </div>
                              )}
                            </TooltipContent>
                          </Tooltip>

                          {project.progress > 0 && fullBar.width < 6 && (
                            <span
                              className="absolute z-10 whitespace-nowrap font-mono text-[10px] font-bold text-ink-secondary tabular-nums"
                              style={{ left: `${fullBar.left + fullBar.width + 0.5}%` }}
                            >
                              {project.progress}%
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Work Items Sub-rows */}
                      {isExpanded &&
                        project.workItems.map((wi) => {
                          const wiBar = getBarPosition(wi.startDate, wi.endDate);
                          const isComplete = wi.progress >= 100;

                          return (
                            <div
                              key={wi.id}
                              className="grid items-center bg-sidebar/40 text-xs text-ink-secondary transition-colors hover:bg-surface-hover"
                              style={{ gridTemplateColumns: gridTemplate }}
                            >
                              <div className="sm:sticky sm:left-0 z-20 flex items-center justify-between truncate border-r border-line bg-sidebar py-1.5 pl-8 pr-2">
                                <div className="flex items-center gap-1.5 truncate">
                                  <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-brand" />
                                  <span className="truncate" title={wi.name}>
                                    {wi.name}
                                  </span>
                                </div>
                                <div className="ml-1 flex shrink-0 items-center gap-1">
                                  <span className="rounded-xs border border-line-subtle bg-surface px-1 py-0.5 font-mono text-[10px] text-ink-secondary tabular-nums">
                                    {wi.weight}%
                                  </span>
                                  {isComplete && (
                                    <CheckCircle2
                                      className="h-3.5 w-3.5 shrink-0 text-status-success-text"
                                      strokeWidth={1.75}
                                      aria-hidden="true"
                                    />
                                  )}
                                </div>
                              </div>

                              <div
                                className="relative flex h-6 items-center"
                                style={{ gridColumn: `2 / -1` }}
                              >
                                <Tooltip delayDuration={150}>
                                  <TooltipTrigger asChild>
                                    <button
                                      type="button"
                                      aria-label={`Item pekerjaan ${wi.name}: bobot ${wi.weight}%, progres ${wi.progress}%`}
                                      className="absolute z-10 flex h-4 cursor-pointer items-center overflow-hidden rounded-xs bg-surface-active text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                                      style={{
                                        left: `${wiBar.left}%`,
                                        width: `${wiBar.width}%`,
                                      }}
                                    >
                                      <div
                                        className="flex h-full items-center bg-brand pl-1 font-mono text-[8px] font-bold text-ink-on-accent tabular-nums transition-[width] duration-150"
                                        style={{ width: `${wi.progress}%` }}
                                      >
                                        {wi.progress > 20 ? (
                                          isComplete ? (
                                            <Check className="h-2.5 w-2.5" strokeWidth={2.5} aria-hidden="true" />
                                          ) : (
                                            `${wi.progress}%`
                                          )
                                        ) : (
                                          ""
                                        )}
                                      </div>
                                    </button>
                                  </TooltipTrigger>
                                  <TooltipContent className="p-2 text-xs">
                                    <p className="font-semibold text-ink-primary">{wi.name}</p>
                                    <p className="text-[11px] text-ink-secondary tabular-nums">
                                      Fase: {wi.phase} / Bobot: {wi.weight}% / Progres: {wi.progress}%
                                    </p>
                                    <p className="mt-1 font-mono text-[11px] text-ink-primary tabular-nums">
                                      {formatIDDate(wi.startDate)} sampai {formatIDDate(wi.endDate)}
                                    </p>
                                  </TooltipContent>
                                </Tooltip>
                              </div>
                            </div>
                          );
                        })}
                    </React.Fragment>
                  );
                })}
              </div>
            </div>
          </div>
        </TooltipProvider>
      )}
    </div>
  );
});
