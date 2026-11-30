"use client";

import React, { useState, useMemo, useRef } from "react";
import {
  Check,
  MapPin,
  Info,
  CalendarCheck,
  Edit2,
  RotateCcw,
  Layers,
} from "lucide-react";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { SearchableSelect } from "@/components/ui/searchable-select";
import {
  DailyProgressRecord,
  GoodsHandover,
  GoodsReceipt,
  Project,
  PurchaseOrder,
  SPKContract,
  ScheduleGanttCell,
  ScheduleGanttGroup,
  ScheduleGanttTask,
  WeeklyProgressRecord,
} from "@/types";
import {
  buildMergedScheduleMatrix,
  calculateDynamicWeekColumns,
  groupWeeksByMonth,
  parseLocalDate,
} from "@/lib/gantt-matrix-utils";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

interface ScheduleGanttMatrixProps {
  project: Project;
  dailyProgress?: DailyProgressRecord[];
  weeklyProgress?: WeeklyProgressRecord[];
  pos?: PurchaseOrder[];
  grs?: GoodsReceipt[];
  goodsHandovers?: GoodsHandover[];
  spkContracts?: SPKContract[];
  canEdit?: boolean;
  onGoToWorkItems?: () => void;
  onUpdateSchedule?: (updatedGroups: ScheduleGanttGroup[]) => Promise<boolean> | void;
}

export function ScheduleGanttMatrix({
  project,
  dailyProgress = [],
  weeklyProgress = [],
  pos = [],
  grs = [],
  goodsHandovers = [],
  spkContracts = [],
  canEdit = false,
  onGoToWorkItems,
  onUpdateSchedule,
}: ScheduleGanttMatrixProps) {
  const tableContainerRef = useRef<HTMLDivElement>(null);
  const [selectedGroupFilter, setSelectedGroupFilter] = useState<string>("all");
  const [isSavingCell, setIsSavingCell] = useState(false);
  const [editingTask, setEditingTask] = useState<{
    groupId: string;
    task: ScheduleGanttTask;
    weekKey: string;
    isManual: boolean;
  } | null>(null);

  const [cellType, setCellType] = useState<
    "plan" | "revised" | "extended-revised" | "this-week-revised" | "empty"
  >("revised");
  const [cellSymbol, setCellSymbol] = useState<"none" | "#" | "DONE">("none");
  const [cellNote, setCellNote] = useState<string>("");

  const today = useMemo(() => parseLocalDate(new Date()), []);

  const extraRealizationDates = useMemo(() => {
    const dates: (string | undefined)[] = [];
    for (const dp of dailyProgress) {
      if (dp.projectId === project.id) dates.push(dp.date);
    }
    for (const wp of weeklyProgress) {
      if (wp.projectId === project.id) {
        dates.push(wp.startDate, wp.endDate);
      }
    }
    const activeProjectPos = pos.filter(
      (p) => p.projectId === project.id && !p.deletedAt && p.status !== "Cancelled"
    );
    const activePoIds = new Set(activeProjectPos.map((p) => p.id));
    for (const po of activeProjectPos) {
      if (po.status === "Released" || po.status === "Closed" || po.receiptProgressPercent > 0) {
        dates.push(po.releaseDate || po.poDate);
      }
    }
    for (const gr of grs) {
      if (activePoIds.has(gr.poId)) dates.push(gr.receiptDate);
    }
    for (const gh of goodsHandovers) {
      if (gh.status === "COMPLETED" && (activePoIds.has(gh.poId) || gh.projectId === project.id)) {
        dates.push(gh.handoverDate);
      }
    }
    return dates;
  }, [project.id, dailyProgress, weeklyProgress, pos, grs, goodsHandovers]);

  const weeks = useMemo(
    () => calculateDynamicWeekColumns(project, today, extraRealizationDates),
    [project, today, extraRealizationDates]
  );

  const monthSpans = useMemo(() => groupWeeksByMonth(weeks), [weeks]);

  const currentWeek = useMemo(() => {
    return weeks.find((w) => w.isCurrentWeek) || weeks[0];
  }, [weeks]);

  const groups = useMemo<ScheduleGanttGroup[]>(
    () =>
      buildMergedScheduleMatrix({
        project,
        weeks,
        today,
        dailyProgress,
        weeklyProgress,
        pos,
        grs,
        goodsHandovers,
        spkContracts,
      }),
    [project, weeks, today, dailyProgress, weeklyProgress, pos, grs, goodsHandovers, spkContracts]
  );

  const filteredGroups = useMemo(() => {
    if (selectedGroupFilter === "all") return groups;
    return groups.filter((g) => g.id === selectedGroupFilter);
  }, [groups, selectedGroupFilter]);

  const handleScrollToCurrentWeek = () => {
    if (!tableContainerRef.current) return;
    const currentWeekEl = tableContainerRef.current.querySelector(
      `[data-week-key="${currentWeek?.key}"]`
    );
    if (currentWeekEl) {
      currentWeekEl.scrollIntoView({
        behavior: "smooth",
        inline: "center",
        block: "nearest",
      });
    }
  };

  const handleCellClick = (
    groupId: string,
    task: ScheduleGanttTask,
    weekKey: string
  ) => {
    if (!canEdit) return;
    const existing = task.cells[weekKey];
    setEditingTask({
      groupId,
      task,
      weekKey,
      isManual: Boolean(existing?.manual),
    });

    const targetWeek = weeks.find((w) => w.key === weekKey);
    const isCurrent = targetWeek?.isCurrentWeek;

    if (!existing || existing.type === "empty") {
      setCellType(isCurrent ? "revised" : "plan");
      setCellSymbol("#");
      setCellNote("");
    } else {
      setCellType(existing.type);
      setCellSymbol(
        existing.symbol === "#" ? "#" : existing.symbol === "DONE" ? "DONE" : "none"
      );
      setCellNote(existing.note || "");
    }
  };

  const persistGroups = async (updatedGroups: ScheduleGanttGroup[], successMsg: string) => {
    if (!onUpdateSchedule) {
      setEditingTask(null);
      return;
    }
    // Hanya simpan sel yang diubah manual agar sel otomatis selalu tersinkronisasi dinamis
    const manualOnlyGroups: ScheduleGanttGroup[] = updatedGroups.map((grp) => ({
      ...grp,
      tasks: grp.tasks.map((t) => {
        const manualCells: Record<string, ScheduleGanttCell> = {};
        for (const [wk, c] of Object.entries(t.cells)) {
          if (c?.manual) {
            manualCells[wk] = c;
          }
        }
        return { ...t, cells: manualCells };
      }),
    }));

    setIsSavingCell(true);
    try {
      const result = await onUpdateSchedule(manualOnlyGroups);
      if (result !== false) {
        setEditingTask(null);
        toast.success(successMsg);
      }
    } finally {
      setIsSavingCell(false);
    }
  };

  const handleSaveCell = async () => {
    if (!editingTask) return;
    const { groupId, task, weekKey } = editingTask;

    const newCells = { ...task.cells };
    if (cellType === "empty" && cellSymbol === "none" && !cellNote.trim()) {
      newCells[weekKey] = {
        type: "empty",
        symbol: null,
        manual: true,
      };
    } else {
      newCells[weekKey] = {
        type: cellType,
        symbol: cellSymbol === "none" ? null : cellSymbol,
        note: cellNote.trim() || undefined,
        manual: true,
      };
    }

    const updatedGroups = groups.map((grp) => {
      if (grp.id !== groupId) return grp;
      return {
        ...grp,
        tasks: grp.tasks.map((t) =>
          t.id === task.id ? { ...t, cells: newCells } : t
        ),
      };
    });

    await persistGroups(
      updatedGroups,
      `Status ${task.code}. ${task.name} pada ${weekKey} berhasil diperbarui.`
    );
  };

  const handleResetCellToAuto = async () => {
    if (!editingTask) return;
    const { groupId, task, weekKey } = editingTask;

    const newCells = { ...task.cells };
    delete newCells[weekKey];

    const updatedGroups = groups.map((grp) => {
      if (grp.id !== groupId) return grp;
      return {
        ...grp,
        tasks: grp.tasks.map((t) =>
          t.id === task.id ? { ...t, cells: newCells } : t
        ),
      };
    });

    await persistGroups(
      updatedGroups,
      `Sel ${task.code}. ${task.name} pada ${weekKey} dikembalikan ke sinkronisasi otomatis.`
    );
  };

  const totalTasks = groups.reduce((acc, g) => acc + g.tasks.length, 0);

  return (
    <TooltipProvider delayDuration={150}>
      <Card className="border-line bg-surface overflow-hidden">
        {/* Toolbar Header */}
        <CardHeader className="p-3.5 border-b border-line-subtle bg-surface flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start sm:items-center gap-2.5">
            <div className="p-1.5 rounded-md bg-brand-subtle border border-brand-border text-brand-subtle-text shrink-0">
              <CalendarCheck className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <CardTitle className="text-sm font-bold text-ink-primary">
                  Jadwal Pekerjaan &amp; Matriks Gantt Mingguan
                </CardTitle>
                <Badge
                  variant="success"
                  className="text-[10px] font-mono tabular-nums py-0"
                >
                  {weeks.length} Minggu ({weeks[0]?.dateLabel || "-"})
                </Badge>
              </div>
              <p className="text-[11px] text-ink-secondary mt-0.5">
                Simbol # muncul saat progres mingguan/harian dicatat (atau GR material parsial); tanda centang muncul saat tuntas 100%.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <SearchableSelect
              value={selectedGroupFilter}
              onValueChange={setSelectedGroupFilter}
              placeholder="Semua Kategori"
              searchPlaceholder="Cari kategori..."
              triggerClassName="h-9 text-xs w-[170px] bg-surface"
              options={[
                { value: "all", label: `Semua Kategori (${groups.length})` },
                ...groups.map((g) => ({
                  value: g.id,
                  label: `${g.number}. ${g.title}`,
                })),
              ]}
            />

            <Button
              size="sm"
              variant="outline"
              onClick={handleScrollToCurrentWeek}
              className="h-9 text-xs gap-1.5 border-status-danger-border bg-status-danger-bg text-status-danger-text hover:opacity-90"
            >
              <MapPin className="w-3.5 h-3.5 text-status-danger-dot" strokeWidth={1.75} aria-hidden="true" />
              <span>Fokus Minggu Ini ({currentWeek?.label || "-"})</span>
            </Button>
          </div>
        </CardHeader>

        {/* Matrix Table */}
        <div
          ref={tableContainerRef}
          className="relative overflow-x-auto max-h-[640px] border-b border-line-subtle select-none"
        >
          <table className="w-full border-collapse text-xs text-left">
            <thead className="sticky top-0 z-30 bg-sidebar text-ink-primary border-b-2 border-line-strong">
              {/* Row 1: Kolom Utama & Grouping Bulan */}
              <tr className="border-b border-line">
                <th
                  rowSpan={3}
                  className="sm:sticky sm:left-0 sm:z-40 bg-sidebar px-2 py-2 text-center font-bold border-r border-line w-10 min-w-10"
                >
                  No.
                </th>
                <th
                  rowSpan={3}
                  className="sm:sticky sm:left-10 sm:z-40 bg-sidebar px-3 py-2 text-left font-bold border-r border-line min-w-[200px] sm:min-w-[250px] max-w-[300px]"
                >
                  Job Item (WBS)
                </th>
                <th
                  rowSpan={3}
                  className="px-2 py-2 text-center font-bold border-r border-line bg-sidebar w-16 min-w-16"
                >
                  Progres
                </th>
                <th
                  colSpan={2}
                  className="px-2 py-1 text-center font-bold border-r border-line bg-sidebar"
                >
                  Plan
                </th>
                {monthSpans.map((ms, idx) => (
                  <th
                    key={`${ms.label}-${idx}`}
                    colSpan={ms.colSpan}
                    className="px-2 py-1 text-center font-bold border-r border-line bg-sidebar text-[11px] whitespace-nowrap"
                  >
                    {ms.label}
                  </th>
                ))}
              </tr>

              {/* Row 2: Jadwal Kontrak & Label Minggu (W1..WN) */}
              <tr className="border-b border-line-subtle text-[11px]">
                <th
                  colSpan={2}
                  className="px-1 py-0.5 text-center text-[10px] text-ink-muted border-r border-line bg-sidebar"
                >
                  Jadwal Kontrak
                </th>
                {weeks.map((w) => {
                  const isCurrent = w.isCurrentWeek;
                  return (
                    <th
                      key={w.key}
                      data-week-key={w.key}
                      className={cn(
                        "w-11 min-w-11 max-w-11 px-0.5 py-1 text-center font-bold border-r border-line-subtle transition-colors duration-150",
                        isCurrent
                          ? "bg-status-danger-bg text-status-danger-text border-r-2 border-r-status-danger-dot"
                          : "bg-sidebar"
                      )}
                    >
                      <span className="block text-xs font-mono tabular-nums">{w.label}</span>
                    </th>
                  );
                })}
              </tr>

              {/* Row 3: Start / End & Tanggal Minggu */}
              <tr className="text-[10px] font-mono tabular-nums border-b-2 border-line-strong">
                <th className="px-2 py-1 text-center font-semibold text-ink-secondary border-r border-line-subtle w-16 min-w-16">
                  Start
                </th>
                <th className="px-2 py-1 text-center font-semibold text-ink-secondary border-r border-line w-16 min-w-16">
                  End
                </th>
                {weeks.map((w) => {
                  const isCurrent = w.isCurrentWeek;
                  return (
                    <th
                      key={`date-${w.key}`}
                      className={cn(
                        "w-11 min-w-11 max-w-11 px-0.5 py-1 text-center font-medium border-r border-line-subtle text-[10px]",
                        isCurrent
                          ? "bg-status-danger-bg text-status-danger-text font-bold border-r-2 border-r-status-danger-dot"
                          : "bg-surface-active text-ink-secondary"
                      )}
                    >
                      {w.dateLabel}
                    </th>
                  );
                })}
              </tr>
            </thead>

            <tbody>
              {filteredGroups.length === 0 || totalTasks === 0 ? (
                <tr>
                  <td
                    colSpan={5 + weeks.length}
                    className="py-12 px-4 text-center text-xs text-ink-secondary space-y-2"
                  >
                    <div className="flex flex-col items-center gap-2">
                      <Layers className="w-7 h-7 text-ink-muted" strokeWidth={1.75} aria-hidden="true" />
                      <p className="font-semibold text-ink-primary">
                        Belum ada item pekerjaan WBS untuk ditampilkan pada Gantt Chart
                      </p>
                      <p className="max-w-md text-[11px] text-ink-secondary">
                        Tambahkan komponen pekerjaan beserta tanggal mulai dan selesai pada tab Item Pekerjaan WBS agar jadwal mingguan terbentuk otomatis.
                      </p>
                      {canEdit && onGoToWorkItems && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={onGoToWorkItems}
                          className="h-8 text-xs mt-1"
                        >
                          Buka Tab Item Pekerjaan WBS
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              ) : (
                filteredGroups.map((group) => (
                  <React.Fragment key={group.id}>
                    {/* Header Kategori */}
                    <tr className="border-y border-brand-border bg-brand-subtle text-brand-subtle-text">
                      <td
                        colSpan={2}
                        className="sm:sticky sm:left-0 sm:z-20 bg-brand-subtle px-3 py-1.5 font-bold text-xs tracking-wide border-r border-brand-border"
                      >
                        {group.number}. {group.title}
                      </td>
                      <td
                        colSpan={3 + weeks.length}
                        className="bg-brand-subtle px-2 py-1.5"
                      />
                    </tr>

                    {/* Baris Item Pekerjaan */}
                    {group.tasks.map((task) => {
                      const progressVal = task.progress ?? 0;
                      const isDone = task.status === "Completed" || progressVal >= 100;
                      const isRunning = !isDone && task.status === "In Progress";

                      return (
                        <tr
                          key={task.id}
                          className="border-b border-line-subtle hover:bg-surface-hover transition-colors duration-150"
                        >
                          <td className="sm:sticky sm:left-0 sm:z-20 bg-surface px-2 py-2 text-center font-mono tabular-nums font-medium text-ink-muted border-r border-line-subtle">
                            {task.code}
                          </td>

                          <td className="sm:sticky sm:left-10 sm:z-20 bg-surface px-3 py-2 text-left font-medium text-ink-primary border-r border-line-subtle min-w-[200px] sm:min-w-[250px] max-w-[300px]">
                            <div className="truncate font-semibold" title={task.name}>
                              {task.name}
                            </div>
                            {task.sourceHint && (
                              <div
                                className="text-[10px] text-ink-muted truncate"
                                title={task.sourceHint}
                              >
                                {task.sourceHint}
                              </div>
                            )}
                          </td>

                          {/* Kolom Ringkasan Progres */}
                          <td className="px-2 py-2 text-center border-r border-line-subtle whitespace-nowrap">
                            {isDone ? (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-status-success-bg text-status-success-text border border-status-success-border font-mono tabular-nums font-bold text-[10px]">
                                <Check className="w-3 h-3 stroke-[2.75]" aria-hidden="true" />
                                <span>{progressVal}%</span>
                              </span>
                            ) : isRunning ? (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-status-warning-bg text-status-warning-text border border-status-warning-border font-mono tabular-nums font-bold text-[10px]">
                                <span>#</span>
                                <span>{progressVal}%</span>
                              </span>
                            ) : (
                              <span className="font-mono tabular-nums text-[11px] text-ink-muted">
                                {progressVal}%
                              </span>
                            )}
                          </td>

                          {/* Start */}
                          <td className="px-2 py-2 text-center font-mono tabular-nums text-[11px] text-ink-secondary border-r border-line-subtle whitespace-nowrap">
                            {task.planStartDate}
                          </td>

                          {/* End */}
                          <td className="px-2 py-2 text-center font-mono tabular-nums text-[11px] text-ink-secondary border-r border-line whitespace-nowrap">
                            {task.planEndDate}
                          </td>

                          {/* Timeline Cells */}
                          {weeks.map((w) => {
                            const cell = task.cells[w.key];
                            const isCurrentWeek = w.isCurrentWeek;
                            const isDoneCell = cell?.symbol === "DONE";
                            const isProgressCell = cell?.symbol === "#";

                            let cellBg = "bg-surface";
                            let textColor = "text-ink-primary";

                            if (cell?.type === "plan") {
                              cellBg = isDoneCell
                                ? "bg-status-success-bg"
                                : "bg-surface-active";
                              textColor = isDoneCell
                                ? "text-status-success-text font-bold"
                                : "text-ink-primary font-bold";
                            } else if (cell?.type === "revised") {
                              cellBg = "bg-status-info-bg";
                              textColor = "text-status-info-text font-bold";
                            } else if (
                              cell?.type === "extended-revised" ||
                              cell?.type === "this-week-revised"
                            ) {
                              cellBg = "bg-status-warning-bg";
                              textColor = "text-status-warning-text font-bold";
                            } else if (isDoneCell) {
                              cellBg = "bg-status-success-bg";
                              textColor = "text-status-success-text font-bold";
                            } else if (isProgressCell) {
                              cellBg = "bg-status-warning-bg";
                              textColor = "text-status-warning-text font-bold";
                            }

                            const borderExtra = isCurrentWeek
                              ? "border-r-2 border-r-status-danger-dot"
                              : "";

                            const cellContent = (
                              <>
                                {isProgressCell && (
                                  <span className="font-mono font-bold text-xs select-none">
                                    #
                                  </span>
                                )}
                                {isDoneCell && (
                                  <Check
                                    className="w-4 h-4 stroke-[3]"
                                    aria-hidden="true"
                                  />
                                )}
                              </>
                            );

                            return (
                              <td
                                key={w.key}
                                className={cn(
                                  "w-11 min-w-11 max-w-11 h-9 p-0 text-center border-r border-b border-line relative select-none transition-colors duration-150",
                                  cellBg,
                                  borderExtra
                                )}
                              >
                                <Tooltip>
                                  <TooltipTrigger asChild>
                                    {canEdit ? (
                                      <button
                                        type="button"
                                        onClick={() => handleCellClick(group.id, task, w.key)}
                                        aria-label={`Ubah jadwal ${task.code}. ${task.name} minggu ${w.label}`}
                                        className={cn(
                                          "w-full h-full min-h-9 flex items-center justify-center cursor-pointer transition-colors duration-150 hover:bg-surface-hover/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--focus-ring)]",
                                          textColor
                                        )}
                                      >
                                        {cellContent}
                                      </button>
                                    ) : (
                                      <div
                                        tabIndex={0}
                                        aria-label={`Detail jadwal ${task.code}. ${task.name} minggu ${w.label}`}
                                        className={cn(
                                          "w-full h-full min-h-9 flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--focus-ring)]",
                                          textColor
                                        )}
                                      >
                                        {cellContent}
                                      </div>
                                    )}
                                  </TooltipTrigger>
                                  <TooltipContent side="top" className="max-w-xs text-xs space-y-1">
                                    <div className="font-bold text-ink-primary">
                                      {task.code}. {task.name}
                                    </div>
                                    <div className="flex items-center gap-1.5 text-ink-secondary text-[11px] font-mono tabular-nums">
                                      <span>{w.label}</span>
                                      <span>|</span>
                                      <span>
                                        {w.startDate.toLocaleDateString("id-ID", {
                                          day: "numeric",
                                          month: "short",
                                        })}{" "}
                                        -{" "}
                                        {w.endDate.toLocaleDateString("id-ID", {
                                          day: "numeric",
                                          month: "short",
                                        })}
                                      </span>
                                    </div>
                                    <div className="text-[11px] pt-0.5">
                                      <span className="font-semibold">Jadwal: </span>
                                      {cell?.type === "plan" && "Rencana Awal (Plan Baseline)"}
                                      {cell?.type === "revised" && "Target Revisi (Addendum)"}
                                      {(cell?.type === "extended-revised" ||
                                        cell?.type === "this-week-revised") &&
                                        "Revisi Lanjutan (Perpanjangan Tambahan)"}
                                      {(!cell?.type || cell.type === "empty") &&
                                        "Di luar rentang rencana"}
                                    </div>
                                    {cell?.symbol && (
                                      <div className="text-[11px]">
                                        <span className="font-semibold">Status Sel: </span>
                                        {cell.symbol === "#" && "Sedang Berjalan (In Progress)"}
                                        {cell.symbol === "DONE" && "Selesai (Completed)"}
                                        {cell.manual ? " (Edit Manual)" : " (Otomatis)"}
                                      </div>
                                    )}
                                    {task.sourceHint && (
                                      <div className="text-[11px] text-brand-subtle-text">
                                        Sumber: {task.sourceHint}
                                      </div>
                                    )}
                                    {cell?.note && (
                                      <div className="text-[10px] text-status-warning-text italic pt-0.5 border-t border-line-subtle mt-1">
                                        Catatan: {cell.note}
                                      </div>
                                    )}
                                    {canEdit && (
                                      <div className="text-[10px] text-ink-muted pt-1 border-t border-line-subtle mt-1">
                                        Klik sel untuk menyesuaikan status atau catatan mingguan
                                      </div>
                                    )}
                                  </TooltipContent>
                                </Tooltip>
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })}
                  </React.Fragment>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Bottom Legend Bar */}
        <div className="p-3 bg-sidebar border-t border-line-subtle flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-4 sm:gap-5 font-medium">
            <div className="flex items-center gap-1.5">
              <span className="w-6 h-5 rounded-none bg-surface-active border border-line inline-block" />
              <span className="text-ink-primary">Plan</span>
            </div>

            <div className="flex items-center gap-1.5">
              <span className="w-6 h-5 rounded-none bg-status-info-bg border border-status-info-border inline-block" />
              <span className="text-ink-primary">Revised Target</span>
            </div>

            <div className="flex items-center gap-1.5">
              <span className="w-6 h-5 rounded-none bg-status-warning-bg border border-status-warning-border inline-block" />
              <span className="text-ink-primary">Revisi Lanjutan</span>
            </div>

            <div className="flex items-center gap-1.5">
              <span className="w-6 h-5 rounded-none border border-line bg-surface-active text-ink-primary flex items-center justify-center font-mono font-bold text-xs">
                #
              </span>
              <span className="text-ink-primary">Sedang Progress</span>
            </div>

            <div className="flex items-center gap-1.5">
              <span className="w-6 h-5 rounded-none border border-status-success-border bg-status-success-bg flex items-center justify-center text-status-success-text">
                <Check className="w-3.5 h-3.5 stroke-[3]" aria-hidden="true" />
              </span>
              <span className="text-ink-primary">Selesai</span>
            </div>

            <div className="flex items-center gap-1.5">
              <span className="w-1.5 h-5 bg-status-danger-dot rounded-none inline-block" />
              <span className="text-status-danger-text font-semibold font-mono tabular-nums">
                Minggu Ini ({currentWeek?.label || "-"} : {currentWeek?.dateLabel || "-"})
              </span>
            </div>
          </div>

          <div className="text-[11px] text-ink-secondary flex items-center gap-1">
            <Info className="w-3.5 h-3.5 text-ink-muted shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span>
              {canEdit
                ? "Klik sel pada tabel untuk menyesuaikan status secara manual"
                : "Mode pantau: hanya PIC atau Admin yang dapat mengubah sel jadwal"}
            </span>
          </div>
        </div>

        {/* Dialog Edit Sel Manual */}
        {editingTask && canEdit && (
          <Dialog
            open={!!editingTask}
            onOpenChange={(open) => !open && !isSavingCell && setEditingTask(null)}
          >
            <DialogContent className="sm:max-w-md">
              <DialogHeader>
                <DialogTitle className="text-sm font-bold flex items-center gap-2">
                  <Edit2 className="w-4 h-4 text-brand-subtle-text" strokeWidth={1.75} aria-hidden="true" />
                  Sesuaikan Sel Timeline: {editingTask.weekKey}
                </DialogTitle>
                <DialogDescription className="text-xs">
                  {editingTask.task.code}. {editingTask.task.name}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-4 py-2 text-xs">
                <div className="space-y-1.5">
                  <label className="font-semibold text-ink-primary block">
                    Tipe Target / Warna Sel:
                  </label>
                  <SearchableSelect
                    value={cellType}
                    onValueChange={(val) =>
                      setCellType(
                        val as "plan" | "revised" | "extended-revised" | "this-week-revised" | "empty"
                      )
                    }
                    placeholder="Pilih Tipe Warna..."
                    searchPlaceholder="Cari tipe sel..."
                    triggerClassName="h-9 text-xs"
                    options={[
                      { value: "plan", label: "Plan (Netral - Jadwal Baseline Awal)" },
                      { value: "revised", label: "Revised Target (Info - Target Addendum 1)" },
                      {
                        value: "extended-revised",
                        label: "Revisi Lanjutan (Peringatan - Addendum Lanjutan)",
                      },
                      { value: "empty", label: "Kosong (Tidak Ada Jadwal)" },
                    ]}
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="font-semibold text-ink-primary block">
                    Simbol Kemajuan (Progress):
                  </label>
                  <SearchableSelect
                    value={cellSymbol}
                    onValueChange={(val) => setCellSymbol(val as "none" | "#" | "DONE")}
                    placeholder="Pilih Simbol..."
                    searchPlaceholder="Cari simbol..."
                    triggerClassName="h-9 text-xs"
                    options={[
                      { value: "none", label: "Tanpa Simbol (Hanya Blok Warna)" },
                      { value: "#", label: "# (Sedang Berjalan / In Progress)" },
                      { value: "DONE", label: "Check Mark (Selesai / Completed)" },
                    ]}
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="font-semibold text-ink-primary block">
                    Catatan / Keterangan Lapangan:
                  </label>
                  <Textarea
                    rows={2}
                    placeholder="Contoh: Pengecoran tertunda curah hujan, dialihkan ke perakitan tulangan..."
                    value={cellNote}
                    onChange={(e) => setCellNote(e.target.value)}
                    className="text-xs resize-none"
                  />
                </div>
              </div>

              <DialogFooter className="flex-col-reverse sm:flex-row sm:justify-between gap-2">
                {editingTask.isManual ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={isSavingCell}
                    onClick={() => void handleResetCellToAuto()}
                    className="text-xs h-9 gap-1.5 text-ink-secondary hover:text-ink-primary"
                  >
                    <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                    Reset ke Otomatis
                  </Button>
                ) : (
                  <span />
                )}

                <div className="flex items-center justify-end gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={isSavingCell}
                    onClick={() => setEditingTask(null)}
                    className="text-xs h-9"
                  >
                    Batal
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    disabled={isSavingCell}
                    onClick={() => void handleSaveCell()}
                    className="text-xs h-9"
                  >
                    {isSavingCell ? "Menyimpan..." : "Simpan Perubahan"}
                  </Button>
                </div>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        )}
      </Card>
    </TooltipProvider>
  );
}
