"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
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
import { useAppState } from "@/context/app-state-context";
import {
  calculateVolumeProgressPercent,
  computeUnifiedRealizedVolume,
  filterPhysicalWorkItems,
  resolveWorkItemVolumeTarget,
} from "@/lib/work-item-progress-utils";
import { DailyProgressRecord, Project } from "@/types";
import { toast } from "sonner";
import {
  HardHat,
  FileSignature,
  UserCheck,
  TrendingUp,
  AlertTriangle,
  CheckCircle2,
  Layers,
  ArrowDownRight,
  UploadCloud,
  Loader2,
  Sun,
  CloudSun,
  CloudRain,
  ChevronDown,
  ChevronUp,
  History,
  Copy,
} from "lucide-react";

interface DailyProgressDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  project: Project;
  preselectedWorkItemId?: string;
}

function sortByLatestDaily(a: DailyProgressRecord, b: DailyProgressRecord) {
  const dateDiff = (b.date || "").localeCompare(a.date || "");
  if (dateDiff !== 0) return dateDiff;
  return (b.recordedAt || "").localeCompare(a.recordedAt || "");
}

function formatShortDate(isoDate?: string) {
  if (!isoDate) return "-";
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return isoDate;
  return d.toLocaleDateString("id-ID", { day: "2-digit", month: "short" });
}

export function DailyProgressDialog({
  open,
  onOpenChange,
  project,
  preselectedWorkItemId,
}: DailyProgressDialogProps) {
  const { addDailyProgress, spkContracts, uspks, dailyProgress, weeklyProgress, userProfile } =
    useAppState();

  const physicalWorkItems = useMemo(
    () => filterPhysicalWorkItems(project.workItems),
    [project.workItems]
  );

  const projectSpks = useMemo(
    () => spkContracts.filter((s) => s.projectId === project.id && !s.deletedAt),
    [spkContracts, project.id]
  );

  const projectDailyLogs = useMemo(
    () =>
      dailyProgress
        .filter((dp) => dp.projectId === project.id && dp.periodType !== "WEEKLY")
        .sort(sortByLatestDaily),
    [dailyProgress, project.id]
  );

  const getLatestLogForWorkItem = useCallback(
    (wiId: string) => projectDailyLogs.find((dp) => dp.workItemId === wiId),
    [projectDailyLogs]
  );

  const initialDefaultWiId =
    preselectedWorkItemId && physicalWorkItems.some((w) => w.id === preselectedWorkItemId)
      ? preselectedWorkItemId
      : physicalWorkItems[0]?.id || "";

  const [workItemId, setWorkItemId] = useState(initialDefaultWiId);
  const matchingItemSpks = useMemo(
    () => projectSpks.filter((s) => !s.workItemId || s.workItemId === workItemId),
    [projectSpks, workItemId]
  );
  const [selectedSpkId, setSelectedSpkId] = useState<string>("none");
  const [customContractor, setCustomContractor] = useState("");
  const [date, setDate] = useState(new Date().toISOString().split("T")[0]);
  const [activity, setActivity] = useState("");
  const [actualVolume, setActualVolume] = useState<number | "">("");
  const [unit, setUnit] = useState("M3");
  const [manpower, setManpower] = useState<number | "">("");
  const [weather, setWeather] = useState<"Cerah" | "Hujan" | "Berawan">("Cerah");
  const [notes, setNotes] = useState("");
  const [photoName, setPhotoName] = useState("");
  const [photoUrl, setPhotoUrl] = useState("");
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [createdBy, setCreatedBy] = useState(userProfile?.fullName || "");
  const [showOptional, setShowOptional] = useState(false);

  const applyDefaultsFromWorkItem = useCallback(
    (wiId: string) => {
      const lastLog = getLatestLogForWorkItem(wiId);
      const matchingSpks = projectSpks.filter((s) => s.workItemId === wiId);
      const strictTarget = resolveWorkItemVolumeTarget({
        workItemId: wiId,
        projectId: project.id,
        spkContracts,
        uspks,
        strictSource: true,
      });

      if (matchingSpks.length > 0) {
        const chosenSpk =
          (lastLog?.spkId && matchingSpks.find((s) => s.id === lastLog.spkId)) || matchingSpks[0];
        setSelectedSpkId(chosenSpk.id);
        setCustomContractor(chosenSpk.vendorName);
        setUnit(chosenSpk.unit || strictTarget.unit || "M3");
      } else {
        setSelectedSpkId("none");
        setCustomContractor(strictTarget.uspk?.vendorName || "Tim Swakelola Kebun");
        setUnit(strictTarget.targetVolume > 0 ? strictTarget.unit : "Unit");
      }

      if (lastLog?.createdBy) {
        setCreatedBy(lastLog.createdBy);
      } else {
        setCreatedBy(userProfile?.fullName || "");
      }
    },
    [getLatestLogForWorkItem, project.id, projectSpks, spkContracts, uspks, userProfile?.fullName]
  );

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadingPhoto(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("projectId", project.id);

      const res = await fetch("/api/upload", {
        method: "POST",
        body: formData,
      });

      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Gagal mengunggah foto lapangan");
      }

      setPhotoName(json.data.fileName);
      setPhotoUrl(
        json.data.webViewLink ||
          (json.data.fileId ? `/api/files/${json.data.fileId}/download` : "")
      );
      toast.success(`Foto "${json.data.fileName}" berhasil diunggah ke Google Drive.`);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Gagal mengunggah foto");
    } finally {
      setUploadingPhoto(false);
    }
  };

  useEffect(() => {
    if (open) {
      const latestProjectLog = projectDailyLogs[0];
      const latestWiExists =
        latestProjectLog &&
        physicalWorkItems.some((wi) => wi.id === latestProjectLog.workItemId);
      const preselectedValid =
        preselectedWorkItemId &&
        physicalWorkItems.some((wi) => wi.id === preselectedWorkItemId);

      const initialWiId = preselectedValid
        ? preselectedWorkItemId!
        : latestWiExists
        ? latestProjectLog.workItemId
        : physicalWorkItems[0]?.id || "";

      setWorkItemId(initialWiId);
      setDate(new Date().toISOString().split("T")[0]);
      setActivity("");
      setActualVolume("");
      setManpower("");
      setNotes("");
      setPhotoName("");
      setPhotoUrl("");
      setShowOptional(false);
      applyDefaultsFromWorkItem(initialWiId);
    }
  }, [open, preselectedWorkItemId, physicalWorkItems, projectDailyLogs, applyDefaultsFromWorkItem]);

  const selectedWi = physicalWorkItems.find((w) => w.id === workItemId);
  const isWeeklyOnlyMode = selectedWi?.progressMode === "Weekly";
  const activeSpk = projectSpks.find((s) => s.id === selectedSpkId);
  const lastLogForItem = useMemo(
    () => getLatestLogForWorkItem(workItemId),
    [getLatestLogForWorkItem, workItemId]
  );

  const handleWorkItemChange = (newWiId: string) => {
    setWorkItemId(newWiId);
    applyDefaultsFromWorkItem(newWiId);
  };

  const handleSpkChange = (newSpkId: string) => {
    setSelectedSpkId(newSpkId);
    if (newSpkId !== "none") {
      const targetSpk = projectSpks.find((s) => s.id === newSpkId);
      if (targetSpk?.workItemId && physicalWorkItems.some((w) => w.id === targetSpk.workItemId)) {
        setWorkItemId(targetSpk.workItemId);
      }
      if (targetSpk?.unit) {
        setUnit(targetSpk.unit);
      }
      if (targetSpk?.vendorName) {
        setCustomContractor(targetSpk.vendorName);
      }
    } else {
      const uspkTarget = resolveWorkItemVolumeTarget({
        workItemId,
        projectId: project.id,
        spkContracts: [],
        uspks,
        strictSource: true,
      });
      if (uspkTarget.targetVolume > 0) {
        setUnit(uspkTarget.unit);
        setCustomContractor(uspkTarget.uspk?.vendorName || "Tim Swakelola Kebun");
      }
    }
  };

  const resolvedTarget = useMemo(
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

  const effectiveTarget = resolvedTarget.targetVolume;
  const effectiveUnit = effectiveTarget > 0 ? resolvedTarget.unit : unit;
  const hasValidTarget = Boolean(
    selectedWi && effectiveTarget > 0 && resolvedTarget.spk?.status === "ACTIVE"
  );

  const priorRealizedVolume = useMemo(
    () =>
      computeUnifiedRealizedVolume({
        workItemId,
        projectId: project.id,
        dailyProgress,
        weeklyProgress,
        spkId: resolvedTarget.spk?.id,
        progressMode: selectedWi?.progressMode,
      }),
    [
      workItemId,
      project.id,
      dailyProgress,
      weeklyProgress,
      resolvedTarget.spk?.id,
      selectedWi?.progressMode,
    ]
  );

  const priorRemainingVolume =
    effectiveTarget > 0 ? Math.max(0, effectiveTarget - priorRealizedVolume) : 0;

  const actVolNum = typeof actualVolume === "number" ? actualVolume : 0;
  const newCumulativeVolume = priorRealizedVolume + actVolNum;
  const newRemainingVolume = Math.max(0, priorRemainingVolume - actVolNum);

  const autoCalculatedPercent = calculateVolumeProgressPercent(
    newCumulativeVolume,
    effectiveTarget,
    0
  );

  const isOverTarget = hasValidTarget && actVolNum > priorRemainingVolume;

  const handleSubmit = async () => {
    if (!date) {
      toast.error("Tanggal kegiatan wajib diisi");
      return;
    }
    if (!selectedWi || !workItemId) {
      toast.error("Pilih item pekerjaan fisik (Physical Execution)");
      return;
    }
    if (isWeeklyOnlyMode) {
      toast.error("Item WBS ini menggunakan mode Pelaporan Mingguan. Catat melalui Log Mingguan.");
      return;
    }
    if (!hasValidTarget) {
      toast.error("Item pekerjaan fisik belum memiliki SPK berstatus Aktif (ACTIVE) dengan target volume.");
      return;
    }
    if (!activity.trim()) {
      toast.error("Deskripsi aktivitas fisik harian wajib diisi");
      return;
    }
    if (typeof actualVolume !== "number" || actualVolume <= 0) {
      toast.error("Volume aktual / hasil kerja hari ini harus lebih besar dari 0");
      return;
    }

    const contractorName =
      resolvedTarget.spk?.vendorName ||
      resolvedTarget.uspk?.vendorName ||
      customContractor.trim() ||
      "Tim Swakelola Kebun";

    setIsSubmitting(true);
    try {
      const ok = await addDailyProgress({
        projectId: project.id,
        workItemId,
        workItemName: selectedWi.name,
        periodType: "DAILY",
        spkId: resolvedTarget.spk?.id,
        spkNumber: resolvedTarget.spk?.spkNumber,
        contractorName,
        date,
        activity: activity.trim(),
        targetVolume: effectiveTarget,
        plannedVolume: effectiveTarget,
        actualVolume: actVolNum,
        cumulativeVolume: newCumulativeVolume,
        remainingVolume: newRemainingVolume,
        unit: effectiveUnit,
        progressPercent: autoCalculatedPercent,
        manpower: typeof manpower === "number" ? manpower : undefined,
        weather,
        notes: notes.trim(),
        photoName: photoName.trim() || undefined,
        photoUrl: photoUrl.trim() || undefined,
        createdBy: createdBy.trim() || userProfile?.fullName || "",
      });

      if (!ok) return;

      toast.success(
        `Log harian berhasil disimpan. Sisa target menjadi ${newRemainingVolume} ${effectiveUnit} (${autoCalculatedPercent}%).`
      );
      onOpenChange(false);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent scrollable className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base font-bold">
            <HardHat className="w-4 h-4 text-status-warning-text shrink-0" strokeWidth={1.75} aria-hidden="true" />
            Input Progress Harian (Daily Site Log)
          </DialogTitle>
          <DialogDescription className="text-xs">
            Catat hasil pengerjaan fisik harian. Volume aktual otomatis memotong target dan menghitung persentase capaian.
          </DialogDescription>
        </DialogHeader>

        <DialogBody className="space-y-3 text-xs">
          {/* Baris 1: Item Pekerjaan & Kontrak SPK (2 Kolom) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="font-semibold text-ink-primary flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-status-info-text shrink-0" strokeWidth={1.75} aria-hidden="true" />
                Pekerjaan Fisik (WBS) <span className="text-status-danger-text">*</span>
              </label>
              <SearchableSelect
                value={workItemId}
                onValueChange={handleWorkItemChange}
                placeholder="Pilih pekerjaan fisik..."
                searchPlaceholder="Cari pekerjaan fisik..."
                disabled={physicalWorkItems.length === 0}
                options={physicalWorkItems.map((wi) => ({
                  value: wi.id,
                  label: wi.name,
                  subLabel: `Progress: ${wi.progress}% | Bobot: ${wi.weight}%`,
                }))}
              />
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-ink-primary flex items-center gap-1.5">
                <FileSignature className="w-3.5 h-3.5 text-status-info-text shrink-0" strokeWidth={1.75} aria-hidden="true" />
                Kontrak SPK / Sumber Target
              </label>
              <Select value={selectedSpkId} onValueChange={handleSpkChange}>
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue placeholder="Pilih SPK Kontraktor..." />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">
                    {resolvedTarget.sourceType === "USPK"
                      ? `USPK ${resolvedTarget.uspk?.uspkNumber} (${resolvedTarget.uspk?.vendorName})`
                      : "Tanpa SPK (Ambil dari USPK)"}
                  </SelectItem>
                  {matchingItemSpks.map((spk) => {
                    const isMatch = spk.workItemId === workItemId;
                    return (
                      <SelectItem key={spk.id} value={spk.id}>
                        {spk.spkNumber} - {spk.vendorName}
                        {spk.targetVolume ? ` (Target: ${spk.targetVolume} ${spk.unit})` : ""}
                        {isMatch ? " [Terkait WBS]" : ""}
                      </SelectItem>
                    );
                  })}
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Referensi Input Terakhir (Smart Pre-Fill Helper) */}
          {lastLogForItem && (
            <div className="px-3 py-2 rounded-md border bg-status-info-bg border-status-info-border flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <div className="flex items-center gap-1.5 min-w-0 flex-1 text-status-info-text">
                <History className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                <span className="truncate">
                  Terakhir ({formatShortDate(lastLogForItem.date)}):{" "}
                  <strong className="font-mono tabular-nums">
                    +{lastLogForItem.actualVolume || 0} {lastLogForItem.unit || unit}
                  </strong>
                  {lastLogForItem.activity ? ` - "${lastLogForItem.activity}"` : ""}
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {lastLogForItem.actualVolume && lastLogForItem.actualVolume > 0 && (
                  <button
                    type="button"
                    onClick={() => setActualVolume(lastLogForItem.actualVolume ?? "")}
                    className="px-2 py-1 rounded border border-status-info-border bg-surface hover:bg-surface-hover text-[11px] font-medium text-status-info-text transition-colors duration-150 cursor-pointer"
                  >
                    Pakai Vol. ({lastLogForItem.actualVolume})
                  </button>
                )}
                {lastLogForItem.activity && (
                  <button
                    type="button"
                    onClick={() => setActivity(lastLogForItem.activity)}
                    className="px-2 py-1 rounded border border-status-info-border bg-surface hover:bg-surface-hover text-[11px] font-medium text-status-info-text inline-flex items-center gap-1 transition-colors duration-150 cursor-pointer"
                  >
                    <Copy className="w-3 h-3" strokeWidth={1.75} aria-hidden="true" />
                    Salin Aktivitas
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Baris 2: Target SPK/USPK Wajib & Kolam Sisa Terpadu */}
          {physicalWorkItems.length === 0 ? (
            <div className="px-3 py-2.5 rounded-md border bg-status-warning-bg border-status-warning-border text-status-warning-text text-xs">
              Proyek ini belum memiliki item pekerjaan fisik (Physical Execution). Item material dihitung otomatis dari PO/GR/BAST.
            </div>
          ) : isWeeklyOnlyMode ? (
            <div className="px-3 py-2.5 rounded-md border bg-status-info-bg border-status-info-border text-status-info-text text-xs">
              Item WBS <strong>{selectedWi?.name}</strong> menggunakan mode Pelaporan Mingguan. Gunakan dialog Laporan Mingguan agar progres tidak terhitung ganda.
            </div>
          ) : hasValidTarget ? (
            <div className="px-3 py-2 rounded-md border bg-brand-subtle border-brand-border space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <span className="font-semibold text-brand-subtle-text flex items-center gap-1 font-mono tabular-nums">
                  <TrendingUp className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                  {resolvedTarget.sourceLabel} ({activeSpk?.vendorName || resolvedTarget.uspk?.vendorName || customContractor})
                </span>
                <div className="flex flex-wrap items-center gap-3 font-mono tabular-nums">
                  <span className="text-ink-secondary">
                    Target: <strong className="text-ink-primary">{effectiveTarget} {effectiveUnit}</strong>
                  </span>
                  <span className="text-ink-secondary">
                    Terealisasi: <strong className="text-status-info-text">{priorRealizedVolume}</strong>
                  </span>
                  <span className="text-ink-secondary">
                    Sisa: <strong className="text-status-warning-text">{priorRemainingVolume} {effectiveUnit}</strong>
                  </span>
                  {actVolNum > 0 && (
                    <span className="text-brand-subtle-text inline-flex items-center gap-0.5 font-semibold">
                      <ArrowDownRight className="w-3 h-3" strokeWidth={1.75} aria-hidden="true" />
                      Sisa Baru: {newRemainingVolume} {effectiveUnit}
                    </span>
                  )}
                </div>
              </div>
              {isOverTarget && (
                <div className="px-2 py-1 rounded bg-status-warning-bg border border-status-warning-border text-[11px] text-status-warning-text flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                  <span>
                    Volume hari ini melebihi sisa target ({actVolNum - priorRemainingVolume} {effectiveUnit} di atas target).
                  </span>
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
                  Buka Pengadaan Jasa (USPK/SPK)
                </Link>
              </p>
            </div>
          )}

          {/* Baris 3: Vol. Aktual & Capaian Otomatis (2 Kolom) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
            <div className="space-y-1">
              <label className="font-semibold text-ink-primary flex items-center justify-between">
                <span>
                  Vol. Aktual (Hasil Hari Ini) <span className="text-status-danger-text">*</span>
                </span>
                <span className="text-[10px] text-ink-muted font-mono tabular-nums">
                  {lastLogForItem?.actualVolume
                    ? `Terakhir: ${lastLogForItem.actualVolume} ${effectiveUnit}`
                    : `Satuan: ${effectiveUnit}`}
                </span>
              </label>
              <div className="flex items-center gap-1.5">
                <Input
                  type="number"
                  min="0.1"
                  step="any"
                  value={actualVolume}
                  disabled={!hasValidTarget}
                  onChange={(e) =>
                    setActualVolume(e.target.value === "" ? "" : Number(e.target.value))
                  }
                  placeholder={`Hasil hari ini (${effectiveUnit})`}
                  className="h-9 font-mono tabular-nums font-bold text-sm"
                />
                <span className="h-9 text-xs font-mono font-bold px-2.5 rounded-md bg-sidebar text-ink-secondary border border-line-subtle flex items-center shrink-0">
                  {effectiveUnit}
                </span>
              </div>
            </div>

            <div className="space-y-1">
              <span className="font-semibold text-ink-primary text-[11px] block">
                Total Capaian Item (Otomatis)
              </span>
              <div className="h-9 px-3 rounded-md border bg-brand-subtle border-brand-border flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-brand-subtle-text font-medium text-xs tabular-nums">
                  <CheckCircle2 className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                  <span>Akumulasi: {newCumulativeVolume} {effectiveUnit}</span>
                </div>
                <span className="font-mono tabular-nums text-base font-extrabold text-brand-subtle-text">
                  {autoCalculatedPercent}%
                </span>
              </div>
            </div>
          </div>

          {/* Baris 4: Tanggal, Cuaca & Tenaga Kerja (3 Kolom) */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1">
              <label className="font-semibold text-ink-primary block">Tanggal Kegiatan</label>
              <Input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="h-9 text-xs font-mono"
              />
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-ink-primary block">Kondisi Cuaca</label>
              <Select
                value={weather}
                onValueChange={(val: "Cerah" | "Hujan" | "Berawan") => setWeather(val)}
              >
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Cerah">
                    <span className="flex items-center gap-1.5">
                      <Sun className="w-3.5 h-3.5 text-status-warning-text" strokeWidth={1.75} aria-hidden="true" />
                      <span>Cerah Terik</span>
                    </span>
                  </SelectItem>
                  <SelectItem value="Berawan">
                    <span className="flex items-center gap-1.5">
                      <CloudSun className="w-3.5 h-3.5 text-status-info-text" strokeWidth={1.75} aria-hidden="true" />
                      <span>Berawan / Redup</span>
                    </span>
                  </SelectItem>
                  <SelectItem value="Hujan">
                    <span className="flex items-center gap-1.5">
                      <CloudRain className="w-3.5 h-3.5 text-status-info-text" strokeWidth={1.75} aria-hidden="true" />
                      <span>Hujan Deras</span>
                    </span>
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <label htmlFor="daily-manpower" className="font-semibold text-ink-primary block">
                Tenaga Kerja (Orang)
              </label>
              <Input
                id="daily-manpower"
                type="number"
                min="0"
                step="1"
                value={manpower}
                onChange={(e) =>
                  setManpower(e.target.value === "" ? "" : Math.max(0, Math.round(Number(e.target.value))))
                }
                placeholder="Contoh: 12"
                className="h-9 text-xs font-mono tabular-nums"
              />
            </div>
          </div>

          {/* Baris 5: Aktivitas Lapangan */}
          <div className="space-y-1">
            <label className="font-semibold text-ink-primary block">
              Uraian Aktivitas Lapangan <span className="text-status-danger-text">*</span>
            </label>
            <Textarea
              value={activity}
              onChange={(e) => setActivity(e.target.value)}
              placeholder="Contoh: Pengecoran pilar kiri, pemasangan besi tulangan D16, pembersihan parit..."
              rows={2}
              className="text-xs resize-none"
            />
          </div>

          {/* Baris 6: Collapsible Detail Tambahan (Catatan, Pengawas, Foto) */}
          <div className="rounded-md border border-line bg-sidebar">
            <button
              type="button"
              onClick={() => setShowOptional((prev) => !prev)}
              aria-expanded={showOptional}
              className="w-full px-3 py-2 flex items-center justify-between text-left hover:bg-surface-hover transition-colors rounded-md cursor-pointer"
            >
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 min-w-0">
                <span className="font-semibold text-ink-primary">
                  Detail Tambahan & Foto Lapangan (Opsional)
                </span>
                <span className="text-[11px] text-ink-muted truncate">
                  Pencatat: {createdBy || userProfile?.fullName || "-"}
                  {photoName ? ` | Foto: ${photoName}` : ""}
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
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="font-semibold text-ink-primary block">
                      Catatan / Kendala Teknis
                    </label>
                    <Input
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Material pasir mencukupi, cuaca mendukung..."
                      className="h-8 text-xs bg-surface"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="font-semibold text-ink-primary flex items-center gap-1">
                      <UserCheck className="w-3.5 h-3.5 text-ink-muted" strokeWidth={1.75} aria-hidden="true" />
                      Pengawas / Pencatat Lapangan
                    </label>
                    <Input
                      value={createdBy}
                      onChange={(e) => setCreatedBy(e.target.value)}
                      placeholder="Nama pengawas lapangan..."
                      className="h-8 text-xs bg-surface"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="font-semibold text-ink-primary flex items-center justify-between">
                    <span>Foto Lapangan / Dokumentasi Fisik</span>
                    {uploadingPhoto && (
                      <span className="text-[10px] text-brand-subtle-text flex items-center gap-1 font-normal">
                        <Loader2 className="w-3 h-3 animate-spin" strokeWidth={1.75} aria-hidden="true" /> Mengunggah ke Drive...
                      </span>
                    )}
                  </label>
                  <div className="flex items-center gap-2">
                    <Input
                      value={photoName}
                      onChange={(e) => setPhotoName(e.target.value)}
                      placeholder="Nama berkas atau unggah foto ke Google Drive"
                      className="h-8 text-xs bg-surface"
                    />
                    <label className="h-8 px-3 rounded-md border border-line bg-surface hover:bg-surface-hover focus-within:ring-2 focus-within:ring-[var(--focus-ring)] focus-within:ring-offset-1 text-xs font-medium flex items-center justify-center cursor-pointer shrink-0 text-ink-primary transition-colors duration-150 gap-1.5">
                      <UploadCloud className="w-3.5 h-3.5 text-brand-subtle-text" strokeWidth={1.75} aria-hidden="true" />
                      <span>Unggah Foto</span>
                      <input
                        type="file"
                        className="sr-only"
                        accept="image/*"
                        onChange={handlePhotoUpload}
                        disabled={uploadingPhoto}
                      />
                    </label>
                  </div>
                </div>
              </div>
            )}
          </div>
        </DialogBody>

        <DialogFooter>
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)} disabled={isSubmitting}>
            Batal
          </Button>
          <Button
            size="sm"
            onClick={handleSubmit}
            disabled={isSubmitting || uploadingPhoto || !hasValidTarget || isWeeklyOnlyMode}
            className="font-semibold gap-1.5"
          >
            <HardHat className="w-3.5 h-3.5" />
            {isSubmitting ? "Menyimpan..." : "Simpan Progress Harian"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
