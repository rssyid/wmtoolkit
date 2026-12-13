"use client";

import React, { useState, useEffect, useRef, useId } from "react";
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
import { Project, USPKItem, TechnicalEvaluationResult } from "@/types";
import { getTodayWibDateKey } from "@/lib/wib-date";
import { uploadFileToApi } from "@/lib/upload-client";
import { toast } from "sonner";
import {
  ClipboardCheck,
  CheckCircle2,
  XCircle,
  UploadCloud,
  Check,
  X,
  UserCheck,
  Calendar,
  Loader2,
} from "lucide-react";
import { formatIDR, formatIDDate } from "@/lib/utils";

interface TechnicalEvaluationDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  project: Project;
  uspk: USPKItem | null;
}

export function TechnicalEvaluationDialog({
  open,
  onOpenChange,
  project,
  uspk,
}: TechnicalEvaluationDialogProps) {
  const { recordTechnicalEvaluation } = useProjectsWorkflowState();
  const { userProfile } = useUserUiState();

  const formId = useId();
  const prevOpenRef = useRef(false);
  const prevTargetKeyRef = useRef("");

  const [evaluationDate, setEvaluationDate] = useState("");
  const [result, setResult] = useState<TechnicalEvaluationResult>("RECOMMENDED");
  const [rekomendasi, setRekomendasi] = useState("Disetujui untuk penerbitan kontrak SPK");
  const [score, setScore] = useState<number>(90);
  const [evaluatorName, setEvaluatorName] = useState(userProfile?.fullName || "");
  const [evaluatorJabatan, setEvaluatorJabatan] = useState(userProfile?.role || "");
  const [notes, setNotes] = useState("");
  const [attachmentName, setAttachmentName] = useState("");
  const [uploadingAttachment, setUploadingAttachment] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!open) {
      prevOpenRef.current = false;
      prevTargetKeyRef.current = "";
      return;
    }

    const targetKey = `${project.id}:${uspk?.id || ""}`;
    if (prevOpenRef.current && prevTargetKeyRef.current === targetKey) {
      return;
    }

    prevOpenRef.current = true;
    prevTargetKeyRef.current = targetKey;

    setEvaluationDate(getTodayWibDateKey());
    setEvaluatorName(userProfile?.fullName || "");
    setEvaluatorJabatan(userProfile?.role || "");
    setResult("RECOMMENDED");
    setRekomendasi("Disetujui untuk penerbitan kontrak SPK");
    setScore(90);
    setNotes("");
    setAttachmentName("");
  }, [open, project.id, uspk?.id, userProfile?.fullName, userProfile?.role]);

  const handleDialogOpenChange = (nextOpen: boolean) => {
    if (!nextOpen && (isSubmitting || uploadingAttachment)) return;
    onOpenChange(nextOpen);
  };

  if (!uspk) return null;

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

  const handleSubmit = async () => {
    if (isSubmitting || uploadingAttachment) return;
    if (!evaluationDate) {
      toast.error("Isi tanggal evaluasi teknis terlebih dahulu.");
      return;
    }
    const parsedScore = Number(score);
    if (Number.isNaN(parsedScore) || parsedScore < 0 || parsedScore > 100) {
      toast.error("Skor evaluasi teknis harus antara 0 sampai 100.");
      return;
    }
    if (!evaluatorName.trim()) {
      toast.error("Isi nama evaluator teknis terlebih dahulu.");
      return;
    }
    if (!rekomendasi.trim()) {
      toast.error("Isi rekomendasi formal terlebih dahulu.");
      return;
    }
    if (!notes.trim()) {
      toast.error("Isi catatan evaluasi teknis sebagai dasar rekomendasi.");
      return;
    }

    setIsSubmitting(true);
    try {
      const ok = await recordTechnicalEvaluation({
        uspkId: uspk.id,
        uspkNumber: uspk.uspkNumber,
        projectId: project.id,
        evaluatorName: evaluatorName.trim(),
        evaluatorJabatan: evaluatorJabatan.trim(),
        evaluationDate,
        result,
        rekomendasi: rekomendasi.trim(),
        score: parsedScore,
        notes: notes.trim(),
        attachmentName: attachmentName.trim() || undefined,
      });

      if (!ok) return;

      toast.success(
        `Evaluasi teknis ${uspk.uspkNumber} (${uspk.vendorName}) berhasil dicatat: ${
          result === "RECOMMENDED" ? "Direkomendasikan" : "Tidak direkomendasikan"
        }.`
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
            <div className="p-2 rounded-lg bg-brand-subtle border border-brand-border text-brand-subtle-text shrink-0">
              <ClipboardCheck className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
            </div>
            <div>
              <DialogTitle className="text-base font-bold">
                Catat evaluasi teknis rekanan jasa
              </DialogTitle>
              <DialogDescription className="text-xs">
                Nilai metode kerja, kesiapan alat, dan kapasitas kontraktor untuk{" "}
                <span className="font-mono tabular-nums">{uspk.uspkNumber}</span>.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <DialogBody className="space-y-3 text-xs">
          {/* USPK Summary Strip */}
          <div className="px-3 py-2 bg-sidebar rounded-md border border-line-subtle space-y-1 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono tabular-nums font-bold text-ink-primary">{uspk.uspkNumber}</span>
                <span className="font-semibold text-ink-primary">{uspk.vendorName}</span>
                <span className="text-[11px] text-ink-secondary font-mono tabular-nums">
                  ({formatIDDate(uspk.startDate)} sampai {formatIDDate(uspk.endDate)})
                </span>
              </div>
              <div className="flex items-center gap-2">
                {uspk.targetVolume && (
                  <span className="font-mono tabular-nums text-[11px] font-bold px-2 py-0.5 rounded bg-status-info-bg text-status-info-text border border-status-info-border">
                    {uspk.targetVolume} {uspk.unit || "Unit"}
                  </span>
                )}
                <span className="font-mono tabular-nums font-semibold text-brand-subtle-text">
                  {formatIDR(uspk.value)}
                </span>
              </div>
            </div>
            <p className="text-ink-secondary truncate text-[11px]">
              &quot;{uspk.scope}&quot;
            </p>
          </div>

          {/* Row 1: Hasil, Skor & Tanggal (3 Kolom) */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-6 space-y-1">
              <label htmlFor={`${formId}-result`} className="font-semibold text-ink-primary block">
                Hasil evaluasi <span className="text-status-danger-text">*</span>
              </label>
              <Select
                value={result}
                onValueChange={(val: TechnicalEvaluationResult) => setResult(val)}
              >
                <SelectTrigger id={`${formId}-result`} className="h-9 text-xs font-semibold">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="RECOMMENDED" className="text-status-success-text font-semibold">
                    <span className="flex items-center gap-1.5">
                      <Check className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                      <span>Direkomendasikan (memenuhi syarat)</span>
                    </span>
                  </SelectItem>
                  <SelectItem value="NOT_RECOMMENDED" className="text-status-danger-text font-semibold">
                    <span className="flex items-center gap-1.5">
                      <X className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                      <span>Tidak direkomendasikan (tidak memenuhi syarat)</span>
                    </span>
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="sm:col-span-3 space-y-1">
              <label htmlFor={`${formId}-score`} className="font-semibold text-ink-primary block">
                Skor (0 sampai 100)
              </label>
              <Input
                id={`${formId}-score`}
                type="number"
                min={0}
                max={100}
                value={score}
                onChange={(e) => setScore(Number(e.target.value))}
                className="h-9 font-mono tabular-nums text-xs"
              />
            </div>

            <div className="sm:col-span-3 space-y-1">
              <label htmlFor={`${formId}-eval-date`} className="font-semibold text-ink-primary flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-ink-muted" strokeWidth={1.75} aria-hidden="true" /> Tanggal evaluasi <span className="text-status-danger-text">*</span>
              </label>
              <Input
                id={`${formId}-eval-date`}
                type="date"
                value={evaluationDate}
                onChange={(e) => setEvaluationDate(e.target.value)}
                className="h-9 text-xs font-mono tabular-nums"
              />
            </div>
          </div>

          {/* Row 2: Evaluator & Jabatan */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor={`${formId}-evaluator-name`} className="font-semibold text-ink-primary flex items-center gap-1">
                <UserCheck className="w-3.5 h-3.5 text-ink-muted" strokeWidth={1.75} aria-hidden="true" /> Nama evaluator teknis <span className="text-status-danger-text">*</span>
              </label>
              <Input
                id={`${formId}-evaluator-name`}
                value={evaluatorName}
                onChange={(e) => setEvaluatorName(e.target.value)}
                placeholder="Contoh: Andi Wijaya"
                className="h-9 text-xs"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor={`${formId}-evaluator-jabatan`} className="font-semibold text-ink-primary block">
                Jabatan evaluator
              </label>
              <Input
                id={`${formId}-evaluator-jabatan`}
                value={evaluatorJabatan}
                onChange={(e) => setEvaluatorJabatan(e.target.value)}
                placeholder="Contoh: Manajer Kebun atau Water Management"
                className="h-9 text-xs"
              />
            </div>
          </div>

          {/* Row 3: Rekomendasi Formal */}
          <div className="space-y-1">
            <label htmlFor={`${formId}-rekomendasi`} className="font-semibold text-ink-primary block">
              Rekomendasi formal <span className="text-status-danger-text">*</span>
            </label>
            <Input
              id={`${formId}-rekomendasi`}
              value={rekomendasi}
              onChange={(e) => setRekomendasi(e.target.value)}
              placeholder="Contoh: Disetujui untuk penerbitan SPK"
              className="h-9 text-xs"
            />
          </div>

          {/* Row 4: Catatan Evaluasi Teknis */}
          <div className="space-y-1">
            <label htmlFor={`${formId}-notes`} className="font-semibold text-ink-primary block">
              Catatan dan dasar teknis lapangan <span className="text-status-danger-text">*</span>
            </label>
            <Textarea
              id={`${formId}-notes`}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Contoh: Alat berat siap, tenaga kerja cukup, dan memenuhi syarat K3"
              rows={3}
              className="text-xs leading-relaxed resize-none"
            />
          </div>

          {/* Row 5: Berita Acara Evaluasi */}
          <div className="space-y-1">
            <label htmlFor={`${formId}-attachment`} className="font-semibold text-ink-primary flex items-center gap-1">
              <UploadCloud className="w-3.5 h-3.5 text-ink-muted" strokeWidth={1.75} aria-hidden="true" /> Lampiran berita acara evaluasi teknis (opsional)
            </label>
            <div className="flex items-center gap-2">
              <Input
                id={`${formId}-attachment`}
                value={attachmentName}
                onChange={(e) => setAttachmentName(e.target.value)}
                placeholder="Tautan berita acara atau unggah ke penyimpanan proyek"
                className="h-9 text-xs"
              />
              <label htmlFor={`${formId}-attachment-file`} className="h-9 px-3 rounded-md border border-line bg-surface hover:bg-surface-hover focus-within:ring-2 focus-within:ring-[var(--focus-ring)] focus-within:ring-offset-1 text-xs font-medium flex items-center justify-center cursor-pointer shrink-0 gap-1 text-ink-primary">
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
            variant={result === "RECOMMENDED" ? "default" : "destructive"}
            size="sm"
            onClick={handleSubmit}
            isLoading={isSubmitting}
            disabled={isSubmitting || uploadingAttachment}
            className="gap-1"
          >
            {result === "RECOMMENDED" ? (
              <>
                <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                {isSubmitting ? "Menyimpan evaluasi..." : "Simpan dan rekomendasikan"}
              </>
            ) : (
              <>
                <XCircle className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                {isSubmitting ? "Menyimpan evaluasi..." : "Simpan penolakan"}
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
