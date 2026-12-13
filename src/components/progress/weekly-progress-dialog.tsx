"use client";

import React, { useState, useEffect, useMemo, useCallback, useRef, useId } from "react";
import Link from "next/link";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogBody,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { useProjectsWorkflowState } from "@/context/domains/projects-workflow-context";
import { useUserUiState } from "@/context/domains/user-ui-context";
import {
  calculateLinearPlannedProgress,
  calculateVolumeProgressPercent,
  computeDailyVolumeInRange,
  computeUnifiedRealizedVolume,
  filterPhysicalWorkItems,
  resolveWorkItemVolumeTarget,
} from "@/lib/work-item-progress-utils";
import { Project, WeeklyProgressRecord } from "@/types";
import { addCalendarDaysUtc, toWibCalendarUtcMidnight } from "@/lib/wib-date";
import { uploadFileToApi } from "@/lib/upload-client";
import { toast } from "sonner";
import {
  TrendingUp,
  UploadCloud,
  FileSignature,
  UserCheck,
  Layers,
  Loader2,
  ChevronDown,
  ChevronUp,
  History,
  Copy,
  ArrowDownRight,
  AlertTriangle,
} from "lucide-react";

interface WeeklyProgressDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  project: Project;
  preselectedWorkItemId?: string;
}

function getCurrentWeekWindow() {
  const todayUtcMidnight = toWibCalendarUtcMidnight() || new Date();
  const day = todayUtcMidnight.getUTCDay();
  const diffToMonday = day === 0 ? -6 : 1 - day;
  const monday = addCalendarDaysUtc(todayUtcMidnight, diffToMonday);
  const sunday = addCalendarDaysUtc(monday, 6);

  const fmtIso = (d: Date) => d.toISOString().slice(0, 10);
  const fmtShort = (d: Date) =>
    d.toLocaleDateString("id-ID", { day: "2-digit", month: "short", timeZone: "UTC" });
  const jan1 = new Date(Date.UTC(monday.getUTCFullYear(), 0, 1));
  const weekNum = Math.max(
    1,
    Math.ceil(((monday.getTime() - jan1.getTime()) / 86400000 + 1) / 7)
  );

  return {
    startDate: fmtIso(monday),
    endDate: fmtIso(sunday),
    period: `Minggu ${weekNum} (${fmtShort(monday)} - ${fmtShort(sunday)} ${sunday.getUTCFullYear()})`,
  };
}

function sortByLatestWeekly(a: WeeklyProgressRecord, b: WeeklyProgressRecord) {
  const endDiff = (b.endDate || "").localeCompare(a.endDate || "");
  if (endDiff !== 0) return endDiff;
  return (b.recordedAt || "").localeCompare(a.recordedAt || "");
}

export function WeeklyProgressDialog({
  open,
  onOpenChange,
  project,
  preselectedWorkItemId,
}: WeeklyProgressDialogProps) {
  const { addWeeklyProgress, spkContracts, uspks, dailyProgress, weeklyProgress } =
    useProjectsWorkflowState();
  const { userProfile } = useUserUiState();

  const physicalWorkItems = useMemo(
    () => filterPhysicalWorkItems(project.workItems),
    [project.workItems]
  );

  const projectSpks = useMemo(
    () => spkContracts.filter((s) => s.projectId === project.id && !s.deletedAt),
    [spkContracts, project.id]
  );

  const projectWeeklyLogs = useMemo(
    () =>
      weeklyProgress
        .filter((wp) => wp.projectId === project.id)
        .sort(sortByLatestWeekly),
    [weeklyProgress, project.id]
  );

  const getLatestWeeklyForItem = useCallback(
    (wiId: string) => projectWeeklyLogs.find((wp) => wp.workItemId === wiId),
    [projectWeeklyLogs]
  );

  const initialDefaultWiId =
    preselectedWorkItemId && physicalWorkItems.some((w) => w.id === preselectedWorkItemId)
      ? preselectedWorkItemId
      : physicalWorkItems[0]?.id || "";

  const formId = useId();
  const prevOpenRef = useRef(false);
  const prevTargetKeyRef = useRef("");

  const [workItemId, setWorkItemId] = useState(initialDefaultWiId);
  const matchingItemSpks = useMemo(
    () => projectSpks.filter((s) => !s.workItemId || s.workItemId === workItemId),
    [projectSpks, workItemId]
  );
  const [selectedSpkId, setSelectedSpkId] = useState<string>("none");
  const [customContractor, setCustomContractor] = useState("");
  const [period, setPeriod] = useState(() => getCurrentWeekWindow().period);
  const [startDate, setStartDate] = useState(() => getCurrentWeekWindow().startDate);
  const [endDate, setEndDate] = useState(() => getCurrentWeekWindow().endDate);
  const [plannedProgress, setPlannedProgress] = useState<number>(0);
  const [weeklyActualVolume, setWeeklyActualVolume] = useState<number | "">("");
  const [notes, setNotes] = useState("");
  const [reportName, setReportName] = useState("");
  const [reportUrl, setReportUrl] = useState("");
  const [uploadingReport, setUploadingReport] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [createdBy, setCreatedBy] = useState(userProfile?.fullName || "");
  const [showOptional, setShowOptional] = useState(false);

  const applyDefaultsFromWorkItem = useCallback(
    (wiId: string, asOfEndDate?: string) => {
      const targetWi = physicalWorkItems.find((w) => w.id === wiId);
      const lastWeekly = getLatestWeeklyForItem(wiId);
      const matchingSpks = projectSpks.filter((s) => s.workItemId === wiId);

      const linearPlan = calculateLinearPlannedProgress(
        targetWi?.startDate || project.baselineStartDate,
        targetWi?.endDate || project.targetEndDate || project.baselineEndDate,
        asOfEndDate || endDate
      );
      setPlannedProgress(linearPlan);

      if (matchingSpks.length > 0) {
        const chosenSpk =
          (lastWeekly?.spkId && matchingSpks.find((s) => s.id === lastWeekly.spkId)) ||
          matchingSpks[0];
        setSelectedSpkId(chosenSpk.id);
        setCustomContractor(chosenSpk.vendorName);
      } else {
        setSelectedSpkId("none");
        const uspkMeta = resolveWorkItemVolumeTarget({
          workItemId: wiId,
          projectId: project.id,
          spkContracts: [],
          uspks,
          strictSource: true,
        });
        setCustomContractor(uspkMeta.uspk?.vendorName || "Tim Swakelola Kebun");
      }

      setCreatedBy(lastWeekly?.createdBy || userProfile?.fullName || "");
    },
    [
      endDate,
      getLatestWeeklyForItem,
      physicalWorkItems,
      project.baselineEndDate,
      project.baselineStartDate,
      project.id,
      project.targetEndDate,
      projectSpks,
      uspks,
      userProfile?.fullName,
    ]
  );

  const handleReportUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadingReport(true);
    try {
      const result = await uploadFileToApi({ file, projectId: project.id });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }

      setReportName(result.data.fileName);
      setReportUrl(
        result.data.webViewLink ||
          (result.data.fileId ? `/api/files/${result.data.fileId}/download` : "")
      );
      toast.success(`Laporan "${result.data.fileName}" sudah diunggah ke penyimpanan proyek.`);
    } finally {
      setUploadingReport(false);
      e.target.value = "";
    }
  };

  useEffect(() => {
    if (!open) {
      prevOpenRef.current = false;
      prevTargetKeyRef.current = "";
      return;
    }

    const targetKey = `${project.id}:${preselectedWorkItemId || ""}`;
    if (prevOpenRef.current && prevTargetKeyRef.current === targetKey) {
      return;
    }

    prevOpenRef.current = true;
    prevTargetKeyRef.current = targetKey;

    const win = getCurrentWeekWindow();
    const latestProjectWeekly = projectWeeklyLogs[0];
    const latestWiExists =
      latestProjectWeekly &&
      physicalWorkItems.some((wi) => wi.id === latestProjectWeekly.workItemId);
    const preselectedValid =
      preselectedWorkItemId &&
      physicalWorkItems.some((wi) => wi.id === preselectedWorkItemId);

    const initialWiId = preselectedValid
      ? preselectedWorkItemId!
      : latestWiExists
      ? latestProjectWeekly.workItemId
      : physicalWorkItems[0]?.id || "";

    setWorkItemId(initialWiId);
    setPeriod(win.period);
    setStartDate(win.startDate);
    setEndDate(win.endDate);
    setWeeklyActualVolume("");
    setNotes("");
    setReportName("");
    setReportUrl("");
    setShowOptional(false);
    applyDefaultsFromWorkItem(initialWiId, win.endDate);
  }, [open, project.id, preselectedWorkItemId, physicalWorkItems, projectWeeklyLogs, applyDefaultsFromWorkItem]);

  const handleDialogOpenChange = (nextOpen: boolean) => {
    if (!nextOpen && (isSubmitting || uploadingReport)) return;
    onOpenChange(nextOpen);
  };

  const selectedWi = physicalWorkItems.find((w) => w.id === workItemId);
  const lastWeeklyForItem = useMemo(
    () => getLatestWeeklyForItem(workItemId),
    [getLatestWeeklyForItem, workItemId]
  );

  const weeklyVolumeMeta = useMemo(
    () =>
      resolveWorkItemVolumeTarget({
        workItemId,
        projectId: project.id,
        spkContracts,
        uspks,
        selectedSpkId: selectedSpkId !== "none" ? selectedSpkId : undefined,
        strictSource: true,
      }),
    [workItemId, project.id, spkContracts, uspks, selectedSpkId]
  );

  const effectiveTarget = weeklyVolumeMeta.targetVolume;
  const effectiveUnit = effectiveTarget > 0 ? weeklyVolumeMeta.unit : "Unit";
  const hasValidTarget = Boolean(
    selectedWi && effectiveTarget > 0 && weeklyVolumeMeta.spk?.status === "ACTIVE"
  );
  const isDailyMode = (selectedWi?.progressMode || "Daily") === "Daily";

  const priorRealizedVolume = useMemo(
    () =>
      computeUnifiedRealizedVolume({
        workItemId,
        projectId: project.id,
        dailyProgress,
        weeklyProgress,
        spkId: weeklyVolumeMeta.spk?.id,
        progressMode: selectedWi?.progressMode,
      }),
    [
      workItemId,
      project.id,
      dailyProgress,
      weeklyProgress,
      weeklyVolumeMeta.spk?.id,
      selectedWi?.progressMode,
    ]
  );

  const dailyRangeVolume = useMemo(
    () =>
      isDailyMode && workItemId && startDate && endDate
        ? computeDailyVolumeInRange({
            workItemId,
            projectId: project.id,
            startDate,
            endDate,
            dailyProgress,
            spkId: weeklyVolumeMeta.spk?.id,
          })
        : 0,
    [isDailyMode, workItemId, project.id, startDate, endDate, dailyProgress, weeklyVolumeMeta.spk?.id]
  );

  const priorRemainingVolume =
    effectiveTarget > 0 ? Math.max(0, effectiveTarget - priorRealizedVolume) : 0;
  const manualActVolNum = typeof weeklyActualVolume === "number" ? weeklyActualVolume : 0;
  const actVolNum = isDailyMode ? dailyRangeVolume : manualActVolNum;
  const newCumulativeVolume = isDailyMode ? priorRealizedVolume : priorRealizedVolume + actVolNum;
  const newRemainingVolume = isDailyMode
    ? priorRemainingVolume
    : Math.max(0, priorRemainingVolume - actVolNum);
  const isOverTarget = !isDailyMode && hasValidTarget && actVolNum > priorRemainingVolume;

  const currentActualProgress = calculateVolumeProgressPercent(
    newCumulativeVolume,
    effectiveTarget,
    0
  );

  const handleWorkItemChange = (newWiId: string) => {
    setWorkItemId(newWiId);
    setWeeklyActualVolume("");
    applyDefaultsFromWorkItem(newWiId, endDate);
  };

  const handleSpkChange = (newSpkId: string) => {
    setSelectedSpkId(newSpkId);
    if (newSpkId !== "none") {
      const targetSpk = projectSpks.find((s) => s.id === newSpkId);
      if (targetSpk?.workItemId && physicalWorkItems.some((w) => w.id === targetSpk.workItemId)) {
        setWorkItemId(targetSpk.workItemId);
        const wi = physicalWorkItems.find((w) => w.id === targetSpk.workItemId);
        setPlannedProgress(
          calculateLinearPlannedProgress(
            wi?.startDate || project.baselineStartDate,
            wi?.endDate || project.targetEndDate || project.baselineEndDate,
            endDate
          )
        );
      }
      if (targetSpk?.vendorName) {
        setCustomContractor(targetSpk.vendorName);
      }
    } else {
      const uspkMeta = resolveWorkItemVolumeTarget({
        workItemId,
        projectId: project.id,
        spkContracts: [],
        uspks,
        strictSource: true,
      });
      setCustomContractor(uspkMeta.uspk?.vendorName || "Tim Swakelola Kebun");
    }
  };

  const variance = currentActualProgress - plannedProgress;
  const achievement =
    plannedProgress > 0
      ? Math.round((currentActualProgress / plannedProgress) * 100)
      : 100;

  const handleSubmit = async () => {
    if (isSubmitting || uploadingReport) return;
    if (!selectedWi || !workItemId) {
      toast.error("Pilih item pekerjaan fisik terlebih dahulu.");
      return;
    }
    if (!hasValidTarget) {
      toast.error("Item pekerjaan fisik ini belum memiliki SPK aktif dengan target volume.");
      return;
    }
    if (!period.trim()) {
      toast.error("Isi nama periode laporan terlebih dahulu.");
      return;
    }
    if (!startDate || !endDate) {
      toast.error("Isi tanggal mulai dan tanggal selesai periode.");
      return;
    }
    if (new Date(endDate) < new Date(startDate)) {
      toast.error("Tanggal selesai periode tidak boleh lebih awal dari tanggal mulai.");
      return;
    }
    if (!isDailyMode && (typeof weeklyActualVolume !== "number" || weeklyActualVolume <= 0)) {
      toast.error("Volume realisasi mingguan harus lebih dari 0.");
      return;
    }
    if (Number.isNaN(Number(plannedProgress)) || plannedProgress < 0 || plannedProgress > 100) {
      toast.error("Rencana baseline harus antara 0 sampai 100%.");
      return;
    }

    const contractorName =
      weeklyVolumeMeta.spk?.vendorName ||
      weeklyVolumeMeta.uspk?.vendorName ||
      customContractor.trim() ||
      "Tim Swakelola Kebun";

    setIsSubmitting(true);
    try {
      const ok = await addWeeklyProgress({
        projectId: project.id,
        workItemId,
        workItemName: selectedWi.name,
        periodType: "WEEKLY",
        spkId: weeklyVolumeMeta.spk?.id,
        spkNumber: weeklyVolumeMeta.spk?.spkNumber,
        contractorName,
        period: period.trim(),
        startDate,
        endDate,
        targetVolume: effectiveTarget,
        plannedVolume: effectiveTarget,
        actualVolume: actVolNum,
        cumulativeVolume: newCumulativeVolume,
        remainingVolume: newRemainingVolume,
        unit: effectiveUnit,
        plannedProgress,
        actualProgress: currentActualProgress,
        variance,
        achievement,
        notes: notes.trim() || `Laporan kemajuan mingguan ${period.trim()}`,
        reportName: reportName.trim() || undefined,
        photoUrl: reportUrl.trim() || undefined,
        createdBy: createdBy.trim() || userProfile?.fullName || "",
      });

      if (!ok) return;

      toast.success(
        `Laporan mingguan berhasil disimpan. Sisa target menjadi ${newRemainingVolume} ${effectiveUnit} (${currentActualProgress}%).`
      );
      onOpenChange(false);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleDialogOpenChange}>
      <DialogContent scrollable className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base font-bold">
            <TrendingUp className="w-4 h-4 text-brand-subtle-text shrink-0" strokeWidth={1.75} aria-hidden="true" />
            Catat progres mingguan
          </DialogTitle>
          <DialogDescription className="text-xs">
            Catat capaian fisik mingguan proyek{" "}
            <span className="font-mono tabular-nums">{project.code}</span>. Realisasi aktual (%) dihitung dari total capaian lapangan.
          </DialogDescription>
        </DialogHeader>

        <DialogBody className="space-y-3 text-xs">
          {/* Baris 1: Item Pekerjaan & Kontrak SPK */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor={`${formId}-work-item`} className="font-semibold text-ink-primary flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-status-info-text shrink-0" strokeWidth={1.75} aria-hidden="true" />
                Pekerjaan fisik (WBS) <span className="text-status-danger-text">*</span>
              </label>
              <SearchableSelect
                id={`${formId}-work-item`}
                value={workItemId}
                onValueChange={handleWorkItemChange}
                placeholder="Pilih pekerjaan fisik"
                searchPlaceholder="Cari nama pekerjaan fisik"
                disabled={physicalWorkItems.length === 0}
                options={physicalWorkItems.map((wi) => ({
                  value: wi.id,
                  label: wi.name,
                  subLabel: `Bobot: ${wi.weight}% | Realisasi: ${wi.progress}%`,
                }))}
              />
            </div>

            <div className="space-y-1">
              <label htmlFor={`${formId}-spk`} className="font-semibold text-ink-primary flex items-center gap-1.5">
                <FileSignature className="w-3.5 h-3.5 text-status-info-text shrink-0" strokeWidth={1.75} aria-hidden="true" />
                Kontrak SPK atau sumber target
              </label>
              <Select value={selectedSpkId} onValueChange={handleSpkChange}>
                <SelectTrigger id={`${formId}-spk`} className="h-9 text-xs">
                  <SelectValue placeholder="Pilih SPK kontraktor" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">
                    {weeklyVolumeMeta.sourceType === "USPK"
                      ? `USPK ${weeklyVolumeMeta.uspk?.uspkNumber} (${weeklyVolumeMeta.uspk?.vendorName})`
                      : "Tanpa SPK (ambil dari USPK)"}
                  </SelectItem>
                  {matchingItemSpks.map((spk) => {
                    const isMatch = spk.workItemId === workItemId;
                    return (
                      <SelectItem key={spk.id} value={spk.id}>
                        {spk.spkNumber} - {spk.vendorName}
                        {spk.targetVolume ? ` (Target: ${spk.targetVolume} ${spk.unit})` : ""}
                        {isMatch ? " [Sesuai WBS]" : ""}
                      </SelectItem>
                    );
                  })}
                </SelectContent>
              </Select>
            </div>
          </div>

          {selectedSpkId === "none" && (
            <div className="space-y-1">
              <label htmlFor={`${formId}-custom-contractor`} className="text-[11px] font-medium text-ink-muted block">
                Nama pelaksana atau tim Swakelola
              </label>
              <Input
                id={`${formId}-custom-contractor`}
                value={customContractor}
                onChange={(e) => setCustomContractor(e.target.value)}
                placeholder="Tim Swakelola Kebun"
                className="h-8 text-xs"
              />
            </div>
          )}

          {/* Referensi Laporan Mingguan Terakhir */}
          {lastWeeklyForItem && (
            <div className="px-3 py-2 rounded-md border bg-status-info-bg border-status-info-border flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <div className="flex items-center gap-1.5 min-w-0 flex-1 text-status-info-text">
                <History className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                <span className="truncate">
                  Terakhir ({lastWeeklyForItem.period}): Rencana{" "}
                  <strong className="font-mono tabular-nums">{lastWeeklyForItem.plannedProgress}%</strong> | Realisasi{" "}
                  <strong className="font-mono tabular-nums">{lastWeeklyForItem.actualProgress}%</strong>
                </span>
              </div>
              {lastWeeklyForItem.notes && (
                <button
                  type="button"
                  onClick={() => {
                    setNotes(lastWeeklyForItem.notes);
                    setShowOptional(true);
                  }}
                  className="px-2 py-1 rounded border border-status-info-border bg-surface hover:bg-surface-hover text-[11px] font-medium text-status-info-text inline-flex items-center gap-1 shrink-0 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] cursor-pointer"
                >
                  <Copy className="w-3 h-3" strokeWidth={1.75} aria-hidden="true" />
                  Salin catatan
                </button>
              )}
            </div>
          )}

          {/* Baris 2: Periode & Rentang Tanggal (3 Kolom) */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-6 space-y-1">
              <label htmlFor={`${formId}-period`} className="font-semibold text-ink-primary block">
                Nama periode laporan <span className="text-status-danger-text">*</span>
              </label>
              <Input
                id={`${formId}-period`}
                value={period}
                onChange={(e) => setPeriod(e.target.value)}
                placeholder="Contoh: Minggu 14 (26 Okt sampai 1 Nov 2026)"
                className="h-9 text-xs"
              />
            </div>
            <div className="sm:col-span-3 space-y-1">
              <label htmlFor={`${formId}-start-date`} className="font-semibold text-ink-primary block">Tanggal mulai</label>
              <Input
                id={`${formId}-start-date`}
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="h-9 text-xs font-mono tabular-nums"
              />
            </div>
            <div className="sm:col-span-3 space-y-1">
              <label htmlFor={`${formId}-end-date`} className="font-semibold text-ink-primary block">Tanggal selesai</label>
              <Input
                id={`${formId}-end-date`}
                type="date"
                value={endDate}
                onChange={(e) => {
                  const nextEnd = e.target.value;
                  setEndDate(nextEnd);
                  if (selectedWi) {
                    setPlannedProgress(
                      calculateLinearPlannedProgress(
                        selectedWi.startDate || project.baselineStartDate,
                        selectedWi.endDate || project.targetEndDate || project.baselineEndDate,
                        nextEnd
                      )
                    );
                  }
                }}
                className="h-9 text-xs font-mono tabular-nums"
              />
            </div>
          </div>

          {/* Strip Target Volume & Sisa Kolam Terpadu */}
          {physicalWorkItems.length === 0 ? (
            <div className="px-3 py-2.5 rounded-md border bg-status-warning-bg border-status-warning-border text-status-warning-text text-xs">
              Proyek ini belum memiliki item pekerjaan fisik. Progres material dihitung otomatis dari PO, GR, dan BAST.
            </div>
          ) : hasValidTarget ? (
            <div className="p-2.5 rounded-md border bg-brand-subtle border-brand-border space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <span className="font-semibold text-brand-subtle-text font-mono tabular-nums">
                  {weeklyVolumeMeta.sourceLabel} ({weeklyVolumeMeta.spk?.vendorName || weeklyVolumeMeta.uspk?.vendorName || customContractor})
                </span>
                <div className="flex flex-wrap items-center gap-3 font-mono tabular-nums text-ink-secondary">
                  <span>
                    Target: <strong className="text-ink-primary">{effectiveTarget} {effectiveUnit}</strong>
                  </span>
                  <span>
                    Terealisasi: <strong className="text-status-info-text">{priorRealizedVolume}</strong>
                  </span>
                  <span>
                    Sisa: <strong className="text-status-warning-text">{priorRemainingVolume} {effectiveUnit}</strong>
                  </span>
                  {!isDailyMode && actVolNum > 0 && (
                    <span className="text-brand-subtle-text inline-flex items-center gap-0.5 font-semibold">
                      <ArrowDownRight className="w-3 h-3" strokeWidth={1.75} aria-hidden="true" />
                      Sisa baru: {newRemainingVolume} {effectiveUnit}
                    </span>
                  )}
                </div>
              </div>
              {isOverTarget && (
                <div className="px-2 py-1 rounded bg-status-warning-bg border border-status-warning-border text-[11px] text-status-warning-text flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                  <span>
                    Volume minggu ini melebihi sisa target ({actVolNum - priorRemainingVolume} {effectiveUnit} di atas target).
                  </span>
                </div>
              )}
              {isDailyMode ? (
                <div className="px-2.5 py-2 rounded border border-status-info-border bg-status-info-bg text-[11px] text-status-info-text space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold">
                      Akumulasi otomatis dari log harian (periode ini)
                    </span>
                    <span className="font-mono font-bold tabular-nums">
                      {dailyRangeVolume} {effectiveUnit}
                    </span>
                  </div>
                  <p className="text-[11px] opacity-90">
                    Item WBS ini memakai mode harian. Laporan mingguan hanya merekap log harian dan deviasi Kurva-S tanpa menggandakan volume.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 items-center pt-0.5">
                  <label
                    htmlFor={`${formId}-actual-volume`}
                    className="text-[11px] font-semibold text-ink-primary"
                  >
                    Volume realisasi minggu ini <span className="text-status-danger-text">*</span>
                  </label>
                  <div className="flex items-center gap-1.5">
                    <Input
                      id={`${formId}-actual-volume`}
                      type="number"
                      min="0.1"
                      step="any"
                      value={weeklyActualVolume}
                      onChange={(e) =>
                        setWeeklyActualVolume(e.target.value === "" ? "" : Number(e.target.value))
                      }
                      placeholder={`Contoh: 45 (${effectiveUnit})`}
                      className="h-8 font-mono tabular-nums font-bold text-xs bg-surface"
                    />
                    <span className="h-8 px-2.5 rounded-md border border-line bg-surface text-[11px] font-mono font-semibold text-ink-secondary flex items-center shrink-0">
                      {effectiveUnit}
                    </span>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="px-3 py-2.5 rounded-md border bg-status-warning-bg border-status-warning-border text-status-warning-text text-xs space-y-1">
              <p className="font-semibold">
                Item pekerjaan fisik ini belum memiliki target volume pada USPK atau SPK.
              </p>
              <p className="text-[11px]">
                Sumber volume rencana dan satuan wajib berasal dari USPK/SPK (termasuk Swakelola) agar sisa target dan persentase terhitung otomatis.{" "}
                <Link
                  href={`/workspace/${project.id}/procurement?track=jasa`}
                  onClick={() => onOpenChange(false)}
                  className="font-semibold underline hover:opacity-80"
                >
                  Buka pengadaan jasa (USPK dan SPK)
                </Link>
              </p>
            </div>
          )}

          {/* Baris 3: Rencana, Realisasi & Ringkasan Deviasi (3 Kolom) */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
            <div className="space-y-1">
              <label htmlFor={`${formId}-planned-progress`} className="font-semibold text-ink-primary flex items-center justify-between">
                <span>
                  Rencana baseline (%) <span className="text-status-danger-text">*</span>
                </span>
                <span className="text-[10px] font-mono text-ink-muted">Jadwal WBS</span>
              </label>
              <Input
                id={`${formId}-planned-progress`}
                type="number"
                min="0"
                max="100"
                value={plannedProgress}
                onChange={(e) => setPlannedProgress(Number(e.target.value))}
                className="h-9 font-mono tabular-nums font-bold text-xs"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor={`${formId}-actual-progress`} className="font-semibold text-ink-primary flex items-center justify-between">
                <span>Realisasi aktual (%)</span>
                <span className="text-[10px] font-mono font-semibold text-brand-subtle-text">Otomatis</span>
              </label>
              <Input
                id={`${formId}-actual-progress`}
                type="number"
                min="0"
                max="100"
                value={currentActualProgress}
                readOnly
                disabled={!hasValidTarget}
                className="h-9 font-mono tabular-nums font-bold text-xs border-brand-border bg-surface-hover text-brand-subtle-text"
              />
            </div>

            <div className="h-9 px-3 rounded-md bg-sidebar border border-line-subtle flex items-center justify-between gap-2 text-xs">
              <div>
                <span className="text-[10px] text-ink-muted block leading-none">Deviasi</span>
                <span
                  className={`font-mono tabular-nums font-bold ${
                    variance >= 0 ? "text-status-success-text" : "text-status-danger-text"
                  }`}
                >
                  {variance >= 0 ? `+${variance}%` : `${variance}%`}
                </span>
              </div>
              <div className="text-right">
                <span className="text-[10px] text-ink-muted block leading-none">Capaian</span>
                <span className="font-mono tabular-nums font-bold text-ink-primary">{achievement}%</span>
              </div>
            </div>
          </div>

          <p className="text-[11px] text-ink-muted tabular-nums">
            {hasValidTarget
              ? `Total akumulasi volume menjadi ${newCumulativeVolume} / ${effectiveTarget} ${effectiveUnit} (${currentActualProgress}%).`
              : "Lengkapi USPK atau SPK dengan target volume di tab pengadaan jasa untuk mengaktifkan input mingguan."}
          </p>

          {/* Baris 4: Collapsible Detail Tambahan */}
          <div className="rounded-md border border-line bg-sidebar">
            <button
              type="button"
              onClick={() => setShowOptional((prev) => !prev)}
              aria-expanded={showOptional}
              className="w-full px-3 py-2 flex items-center justify-between text-left hover:bg-surface-hover transition-colors rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] cursor-pointer"
            >
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 min-w-0">
                <span className="font-semibold text-ink-primary">
                  Catatan evaluasi, pelapor, dan lampiran PDF (opsional)
                </span>
                <span className="text-[11px] text-ink-muted truncate">
                  Pelapor: {createdBy || userProfile?.fullName || "-"}
                  {reportName ? ` | PDF: ${reportName}` : ""}
                </span>
              </div>
              {showOptional ? (
                <ChevronUp className="w-4 h-4 text-ink-muted shrink-0" strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <ChevronDown className="w-4 h-4 text-ink-muted shrink-0" strokeWidth={1.75} aria-hidden="true" />
              )}
            </button>

            {showOptional && (
              <div className="px-3 pb-3 pt-2 border-t border-line-subtle space-y-2.5">
                <div className="space-y-1">
                  <label htmlFor={`${formId}-notes`} className="font-semibold text-ink-primary block">Catatan evaluasi kendala</label>
                  <Textarea
                    id={`${formId}-notes`}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Contoh: Hujan 2 hari menghambat pemadatan tanah"
                    rows={2}
                    className="text-xs resize-none bg-surface"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label htmlFor={`${formId}-created-by`} className="font-semibold text-ink-primary flex items-center gap-1">
                      <UserCheck className="w-3.5 h-3.5 text-ink-muted" strokeWidth={1.75} aria-hidden="true" />
                      Penyusun atau pelapor
                    </label>
                    <Input
                      id={`${formId}-created-by`}
                      value={createdBy}
                      onChange={(e) => setCreatedBy(e.target.value)}
                      placeholder="Contoh: Rahmat Hidayat"
                      className="h-8 text-xs bg-surface"
                    />
                  </div>

                  <div className="space-y-1">
                    <label htmlFor={`${formId}-report-name`} className="font-semibold text-ink-primary flex items-center justify-between">
                      <span>Lampiran laporan resmi (PDF)</span>
                      {uploadingReport && (
                        <span className="text-[10px] text-brand-subtle-text flex items-center gap-1 font-normal">
                          <Loader2 className="w-3 h-3 animate-spin" strokeWidth={1.75} aria-hidden="true" /> Mengunggah ke penyimpanan proyek...
                        </span>
                      )}
                    </label>
                    <div className="flex items-center gap-1.5">
                      <Input
                        id={`${formId}-report-name`}
                        value={reportName}
                        onChange={(e) => setReportName(e.target.value)}
                        placeholder="Contoh: laporan-minggu-14.pdf"
                        className="h-8 text-xs bg-surface"
                      />
                      <label htmlFor={`${formId}-report-file`} className="h-8 px-2.5 rounded-md border border-line bg-surface hover:bg-surface-hover focus-within:ring-2 focus-within:ring-[var(--focus-ring)] focus-within:ring-offset-1 text-xs font-medium flex items-center justify-center cursor-pointer shrink-0 text-ink-primary transition-colors duration-150 gap-1">
                        <UploadCloud className="w-3.5 h-3.5 text-brand-subtle-text" strokeWidth={1.75} aria-hidden="true" />
                        <span>PDF</span>
                        <input
                          id={`${formId}-report-file`}
                          type="file"
                          className="sr-only"
                          accept="application/pdf"
                          onChange={handleReportUpload}
                          disabled={uploadingReport || isSubmitting}
                        />
                      </label>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </DialogBody>

        <DialogFooter>
          <Button variant="outline" size="sm" onClick={() => handleDialogOpenChange(false)} disabled={isSubmitting || uploadingReport}>
            Batal
          </Button>
          <Button
            size="sm"
            onClick={handleSubmit}
            isLoading={isSubmitting}
            disabled={isSubmitting || uploadingReport || !hasValidTarget}
            className="font-semibold"
          >
            {isSubmitting ? "Menyimpan laporan..." : "Simpan laporan mingguan"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
