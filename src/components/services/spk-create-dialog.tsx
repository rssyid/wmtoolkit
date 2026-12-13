"use client";

import React, { useState, useEffect, useMemo, useRef, useId } from "react";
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
import { useProjectsWorkflowState } from "@/context/domains/projects-workflow-context";
import { useUserUiState } from "@/context/domains/user-ui-context";
import { Project, USPKItem, SPKStatus } from "@/types";
import { toast } from "sonner";
import { FileCheck2, Calendar, UploadCloud, AlertCircle, AlertTriangle, Loader2 } from "lucide-react";
import { formatIDR } from "@/lib/utils";
import { generateNextDocNumber } from "@/lib/doc-number-utils";
import { getTodayWibDateKey } from "@/lib/wib-date";
import { computeProjectBudgetSummary } from "@/components/shared/afce-budget-bar";
import { uploadFileToApi } from "@/lib/upload-client";

interface SPKCreateDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  project: Project;
  preselectedUspk?: USPKItem | null;
}

export function SPKCreateDialog({
  open,
  onOpenChange,
  project,
  preselectedUspk,
}: SPKCreateDialogProps) {
  const { createSpkContract, spkContracts, uspks, afces, pos, technicalEvaluations } =
    useProjectsWorkflowState();
  const { userProfile } = useUserUiState();

  const activeSpkUspkIds = useMemo(
    () =>
      new Set(
        spkContracts
          .filter((s) => s.projectId === project.id && !s.deletedAt)
          .map((s) => s.uspkId)
      ),
    [spkContracts, project.id]
  );

  const recommendedUspkIds = useMemo(
    () =>
      new Set(
        technicalEvaluations
          .filter((e) => e.projectId === project.id && e.result === "RECOMMENDED")
          .map((e) => e.uspkId)
      ),
    [technicalEvaluations, project.id]
  );

  const projectUspks = useMemo(
    () => uspks.filter((u) => u.projectId === project.id && !u.deletedAt),
    [uspks, project.id]
  );

  const eligibleUspks = useMemo(
    () =>
      projectUspks.filter(
        (u) =>
          !activeSpkUspkIds.has(u.id) &&
          (recommendedUspkIds.has(u.id) || u.status === "APPROVED")
      ),
    [projectUspks, activeSpkUspkIds, recommendedUspkIds]
  );

  const formId = useId();
  const prevOpenRef = useRef(false);
  const prevTargetKeyRef = useRef("");

  const [selectedUspkId, setSelectedUspkId] = useState<string>(
    preselectedUspk?.id || eligibleUspks[0]?.id || ""
  );
  const [spkNumber, setSpkNumber] = useState("");
  const [value, setValue] = useState<number>(0);
  const [targetVolume, setTargetVolume] = useState<number | "">(0);
  const [unit, setUnit] = useState<string>("M3");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [releaseDate, setReleaseDate] = useState("");
  const [status, setStatus] = useState<SPKStatus>("ACTIVE");
  const [notes, setNotes] = useState("");
  const [attachmentName, setAttachmentName] = useState("");
  const [uploadingAttachment, setUploadingAttachment] = useState(false);
  const [overBudgetConfirmed, setOverBudgetConfirmed] = useState(false);
  const [overBudgetReason, setOverBudgetReason] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const activeUspk =
    eligibleUspks.find((u) => u.id === selectedUspkId) ||
    (preselectedUspk &&
    !activeSpkUspkIds.has(preselectedUspk.id) &&
    (recommendedUspkIds.has(preselectedUspk.id) || preselectedUspk.status === "APPROVED")
      ? preselectedUspk
      : undefined);

  useEffect(() => {
    if (!open) {
      prevOpenRef.current = false;
      prevTargetKeyRef.current = "";
      return;
    }

    const targetKey = `${project.id}:${preselectedUspk?.id || ""}`;
    if (prevOpenRef.current && prevTargetKeyRef.current === targetKey) {
      return;
    }

    prevOpenRef.current = true;
    prevTargetKeyRef.current = targetKey;

    const todayWib = getTodayWibDateKey();
    const plus30Wib = getTodayWibDateKey(new Date(Date.now() + 30 * 24 * 60 * 60 * 1000));

    setSpkNumber(generateNextDocNumber("SPK", spkContracts.map((s) => s.spkNumber)));
    setOverBudgetConfirmed(false);
    setOverBudgetReason("");

    const preselectedEligible =
      preselectedUspk &&
      !activeSpkUspkIds.has(preselectedUspk.id) &&
      (recommendedUspkIds.has(preselectedUspk.id) || preselectedUspk.status === "APPROVED")
        ? preselectedUspk
        : undefined;
    const initialUspk = preselectedEligible || eligibleUspks[0];

    if (initialUspk) {
      setSelectedUspkId(initialUspk.id);
      setValue(initialUspk.value);
      setTargetVolume(initialUspk.targetVolume || 0);
      setUnit(initialUspk.unit || "M3");
      setStartDate(initialUspk.startDate);
      setEndDate(initialUspk.endDate);
    } else {
      setSelectedUspkId("");
      setValue(0);
      setTargetVolume(0);
      setStartDate(todayWib);
      setEndDate(plus30Wib);
    }

    setReleaseDate(todayWib);
    setStatus("ACTIVE");
    setNotes("");
    setAttachmentName("");
  }, [open, project.id, preselectedUspk, spkContracts, eligibleUspks, activeSpkUspkIds, recommendedUspkIds]);

  const handleDialogOpenChange = (nextOpen: boolean) => {
    if (!nextOpen && (isSubmitting || uploadingAttachment)) return;
    onOpenChange(nextOpen);
  };

  const handleUspkChange = (uspkId: string) => {
    setSelectedUspkId(uspkId);
    const targetUspk = eligibleUspks.find((u) => u.id === uspkId);
    if (targetUspk) {
      setValue(targetUspk.value);
      setTargetVolume(targetUspk.targetVolume || 0);
      setUnit(targetUspk.unit || "M3");
      setStartDate(targetUspk.startDate);
      setEndDate(targetUspk.endDate);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadingAttachment(true);
    try {
      const result = await uploadFileToApi({ file, projectId: project.id });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }

      setAttachmentName(
        result.data.webViewLink ||
          (result.data.fileId ? `/api/files/${result.data.fileId}/download` : result.data.fileName)
      );
      toast.success(`Berkas "${result.data.fileName}" sudah diunggah ke penyimpanan proyek.`);
    } finally {
      setUploadingAttachment(false);
      e.target.value = "";
    }
  };

  const budgetSummary = useMemo(
    () =>
      computeProjectBudgetSummary({
        projectId: project.id,
        afces,
        pos,
        spkContracts,
      }),
    [project.id, afces, pos, spkContracts]
  );
  const projectedTotalCommitment = budgetSummary.totalCommitted + (Number(value) || 0);
  const isOverAfceBudget =
    budgetSummary.approvedAfceValue > 0 && projectedTotalCommitment > budgetSummary.approvedAfceValue;

  const handleSubmit = async () => {
    if (isSubmitting || uploadingAttachment) return;
    if (!activeUspk) {
      toast.error("Pilih USPK yang sudah direkomendasikan dan belum memiliki SPK.");
      return;
    }
    if (!spkNumber.trim()) {
      toast.error("Isi nomor SPK resmi terlebih dahulu.");
      return;
    }
    if (!value || Number(value) <= 0) {
      toast.error("Nilai kontrak SPK harus lebih dari Rp0.");
      return;
    }
    if (!startDate || !endDate || !releaseDate) {
      toast.error("Isi tanggal mulai, selesai, dan tanggal terbit kontrak.");
      return;
    }
    if (new Date(endDate) < new Date(startDate)) {
      toast.error("Tanggal akhir kontrak tidak boleh lebih awal dari tanggal mulai.");
      return;
    }
    if (activeSpkUspkIds.has(activeUspk.id)) {
      toast.error(`USPK ${activeUspk.uspkNumber} sudah memiliki kontrak SPK aktif (aturan 1:1).`);
      return;
    }
    if (isOverAfceBudget && (!overBudgetConfirmed || overBudgetReason.trim().length < 5)) {
      toast.error(
        "Komitmen SPK + PO melebihi plafon AFCE. Centang konfirmasi dan isi alasan minimal 5 karakter."
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const ok = await createSpkContract({
        uspkId: activeUspk.id,
        uspkNumber: activeUspk.uspkNumber,
        projectId: project.id,
        projectCode: project.code,
        workItemId: activeUspk.workItemId,
        workItemName: activeUspk.workItemName,
        spkNumber: spkNumber.trim(),
        vendorName: activeUspk.vendorName,
        vendorId: activeUspk.vendorId,
        value: Number(value),
        targetVolume: Number(targetVolume) || 0,
        unit: unit.trim().toUpperCase(),
        startDate,
        endDate,
        status,
        releasedAt: releaseDate,
        notes: notes.trim(),
        attachmentName: attachmentName.trim() || undefined,
        createdBy: userProfile?.fullName || "",
        overBudgetReason: isOverAfceBudget ? overBudgetReason.trim() : undefined,
      });

      if (!ok) return;

      toast.success(
        `SPK ${spkNumber.trim()} untuk ${activeUspk.vendorName} berhasil diterbitkan.`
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
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-status-info-bg border border-status-info-border text-status-info-text shrink-0">
              <FileCheck2 className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
            </div>
            <div>
              <DialogTitle className="text-base font-bold">
                Terbitkan Surat Perintah Kerja (SPK)
              </DialogTitle>
              <DialogDescription className="text-xs">
                Terbitkan kontrak kerja 1:1 berdasarkan USPK yang sudah lolos evaluasi teknis.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <DialogBody className="space-y-3 text-xs">
          {eligibleUspks.length === 0 && (
            <div className="p-2.5 rounded-lg border border-status-warning-border bg-status-warning-bg text-status-warning-text text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.75} aria-hidden="true" />
              <div>
                <p className="font-semibold">Belum ada USPK siap untuk SPK</p>
                <p className="text-[11px] mt-0.5">
                  Penerbitan SPK membutuhkan USPK yang direkomendasikan dan belum memiliki SPK aktif.
                </p>
              </div>
            </div>
          )}

          {/* Row 1: Pilih USPK Rujukan */}
          <div className="space-y-1">
            <label htmlFor={`${formId}-uspk`} className="font-semibold text-ink-primary block">
              Dasar USPK <span className="text-status-danger-text">*</span>
            </label>
            <Select value={selectedUspkId} onValueChange={handleUspkChange} disabled={eligibleUspks.length === 0}>
              <SelectTrigger id={`${formId}-uspk`} className="h-9 text-xs">
                <SelectValue placeholder="Pilih USPK yang lolos evaluasi" />
              </SelectTrigger>
              <SelectContent>
                {eligibleUspks.map((u) => (
                  <SelectItem key={u.id} value={u.id} className="text-xs">
                    <span className="font-mono tabular-nums">{u.uspkNumber}</span> - {u.vendorName} (
                    <span className="tabular-nums">{formatIDR(u.value)}</span>) [Lolos evaluasi]
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {activeUspk && (
              <div className="px-2.5 py-1.5 rounded bg-sidebar border border-line text-[11px] flex flex-wrap items-center justify-between gap-2">
                <span>
                  Kontraktor: <strong className="text-ink-primary">{activeUspk.vendorName}</strong>
                </span>
                <span className="text-ink-muted truncate max-w-sm">{activeUspk.scope}</span>
              </div>
            )}
          </div>

          {/* Row 2: Nomor SPK & Status */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor={`${formId}-spk-number`} className="font-semibold text-ink-primary block">
                Nomor SPK resmi <span className="text-status-danger-text">*</span>
              </label>
              <Input
                id={`${formId}-spk-number`}
                value={spkNumber}
                onChange={(e) => setSpkNumber(e.target.value)}
                placeholder="Contoh: SPK-2026-001"
                className="h-9 font-mono tabular-nums text-xs"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor={`${formId}-status`} className="font-semibold text-ink-primary block">
                Status kontrak SPK
              </label>
              <Select
                value={status}
                onValueChange={(val: SPKStatus) => setStatus(val)}
              >
                <SelectTrigger id={`${formId}-status`} className="h-9 text-xs font-semibold">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ACTIVE" className="text-status-success-text font-semibold">
                    Aktif (kontrak berjalan)
                  </SelectItem>
                  <SelectItem value="DRAFT">Draf (konsep kontrak)</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Row 3: Nilai Kontrak & Target Kerja (3 Kolom Ringkas) */}
          <div className="p-2.5 rounded-lg border bg-brand-subtle border-brand-border space-y-1.5">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="space-y-1">
                <label htmlFor={`${formId}-value`} className="text-[11px] font-semibold text-ink-primary block">
                  Nilai kontrak (Rp) <span className="text-status-danger-text">*</span>
                </label>
                <Input
                  id={`${formId}-value`}
                  type="number"
                  value={value || ""}
                  onChange={(e) => setValue(Number(e.target.value))}
                  className="h-8 font-mono tabular-nums text-xs bg-surface"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor={`${formId}-target-volume`} className="text-[11px] font-semibold text-ink-primary block">
                  Volume target <span className="text-status-danger-text">*</span>
                </label>
                <Input
                  id={`${formId}-target-volume`}
                  type="number"
                  min="0.1"
                  step="any"
                  value={targetVolume}
                  onChange={(e) => setTargetVolume(e.target.value === "" ? "" : Number(e.target.value))}
                  placeholder="Contoh: 500"
                  className="h-8 font-mono tabular-nums text-xs bg-surface"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor={`${formId}-unit`} className="text-[11px] font-semibold text-ink-primary block">
                  Satuan <span className="text-status-danger-text">*</span>
                </label>
                <Input
                  id={`${formId}-unit`}
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                  placeholder="Contoh: M3, M, Ha"
                  className="h-8 text-xs font-mono uppercase bg-surface"
                />
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <span className="text-ink-secondary">
                Target diambil dari USPK dan berkurang otomatis saat progres harian dicatat.
              </span>
              <span className="font-mono tabular-nums font-bold text-brand-subtle-text">
                {formatIDR(Number(value) || 0)}
              </span>
            </div>
          </div>

          {/* Row 4: 3 Tanggal Kontrak dalam 1 Baris */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1">
              <label htmlFor={`${formId}-start-date`} className="font-semibold text-ink-primary flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-ink-muted" strokeWidth={1.75} aria-hidden="true" /> Mulai kontrak
              </label>
              <Input
                id={`${formId}-start-date`}
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="h-9 text-xs font-mono tabular-nums"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor={`${formId}-end-date`} className="font-semibold text-ink-primary flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-ink-muted" strokeWidth={1.75} aria-hidden="true" /> Akhir kontrak
              </label>
              <Input
                id={`${formId}-end-date`}
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="h-9 text-xs font-mono tabular-nums"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor={`${formId}-release-date`} className="font-semibold text-ink-primary flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-ink-muted" strokeWidth={1.75} aria-hidden="true" /> Tanggal terbit
              </label>
              <Input
                id={`${formId}-release-date`}
                type="date"
                value={releaseDate}
                onChange={(e) => setReleaseDate(e.target.value)}
                className="h-9 text-xs font-mono tabular-nums"
              />
            </div>
          </div>

          {/* Row 5: Ketentuan Khusus & Lampiran */}
          <div className="space-y-1">
            <label htmlFor={`${formId}-notes`} className="font-semibold text-ink-primary block">
              Ketentuan khusus dan pembayaran (opsional)
            </label>
            <Textarea
              id={`${formId}-notes`}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Contoh: Pembayaran per termin dengan retensi 5%"
              rows={2}
              className="text-xs leading-relaxed resize-none"
            />
          </div>

          <div className="space-y-1">
            <label htmlFor={`${formId}-attachment`} className="font-semibold text-ink-primary flex items-center gap-1">
              <UploadCloud className="w-3.5 h-3.5 text-ink-muted" strokeWidth={1.75} aria-hidden="true" /> Lampiran dokumen SPK bertanda tangan (opsional)
            </label>
            <div className="flex items-center gap-2">
              <Input
                id={`${formId}-attachment`}
                value={attachmentName}
                onChange={(e) => setAttachmentName(e.target.value)}
                placeholder="Tautan dokumen SPK atau unggah ke penyimpanan proyek"
                className="h-9 text-xs"
              />
              <label htmlFor={`${formId}-attachment-file`} className="h-9 px-3 rounded-md border border-line-strong bg-surface hover:bg-surface-hover focus-within:ring-2 focus-within:ring-[var(--focus-ring)] focus-within:ring-offset-1 text-xs font-medium flex items-center justify-center cursor-pointer shrink-0 gap-1 text-ink-primary">
                {uploadingAttachment ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" strokeWidth={1.75} aria-hidden="true" />
                ) : (
                  <UploadCloud className="w-3.5 h-3.5 text-brand-subtle-text" strokeWidth={1.75} aria-hidden="true" />
                )}
                <span>Unggah</span>
                <input
                  id={`${formId}-attachment-file`}
                  type="file"
                  className="sr-only"
                  accept="image/*,application/pdf"
                  onChange={handleFileUpload}
                  disabled={uploadingAttachment || isSubmitting}
                />
              </label>
            </div>
          </div>

          {isOverAfceBudget && (
            <div className="rounded-lg border border-status-warning-border bg-status-warning-bg p-3 space-y-2 text-xs">
              <div className="flex items-start gap-2 text-status-warning-text">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.75} aria-hidden="true" />
                <div>
                  <p className="font-semibold">
                    Peringatan anggaran: total komitmen melebihi plafon AFCE
                  </p>
                  <p className="text-[11px] font-mono tabular-nums mt-0.5">
                    AFCE: {formatIDR(budgetSummary.approvedAfceValue)} | Proyeksi total:{" "}
                    {formatIDR(projectedTotalCommitment)} (selisih:{" "}
                    {formatIDR(projectedTotalCommitment - budgetSummary.approvedAfceValue)})
                  </p>
                </div>
              </div>
              <label htmlFor={`${formId}-over-budget`} className="flex items-center gap-2 text-[11px] font-medium text-ink-primary cursor-pointer">
                <input
                  id={`${formId}-over-budget`}
                  type="checkbox"
                  checked={overBudgetConfirmed}
                  onChange={(e) => setOverBudgetConfirmed(e.target.checked)}
                  className="rounded border-line-strong accent-[var(--accent-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                />
                <span>Saya tetap menerbitkan SPK meski melebihi anggaran AFCE</span>
              </label>
              <Input
                aria-label="Alasan melebihi plafon AFCE"
                value={overBudgetReason}
                onChange={(e) => setOverBudgetReason(e.target.value)}
                placeholder="Contoh: Penambahan panjang saluran (wajib diisi)"
                className="h-8 text-xs bg-surface"
              />
            </div>
          )}
        </DialogBody>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => handleDialogOpenChange(false)}
            disabled={isSubmitting || uploadingAttachment}
          >
            Batal
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={handleSubmit}
            isLoading={isSubmitting}
            disabled={isSubmitting || uploadingAttachment || eligibleUspks.length === 0}
            className="gap-1"
          >
            <FileCheck2 className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
            {isSubmitting ? "Menerbitkan SPK..." : "Terbitkan SPK"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
