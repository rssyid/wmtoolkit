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
import { SearchableSelect } from "@/components/ui/searchable-select";
import { useProjectsWorkflowState } from "@/context/domains/projects-workflow-context";
import { useMasterDataState } from "@/context/domains/master-data-context";
import { useUserUiState } from "@/context/domains/user-ui-context";
import { Project, PurchaseRequisition, VendorEvaluationResult } from "@/types";
import { getTodayWibDateKey } from "@/lib/wib-date";
import { uploadFileToApi } from "@/lib/upload-client";
import { toast } from "sonner";
import { CheckCircle2, ClipboardCheck, UploadCloud, Check, X, Loader2 } from "lucide-react";

interface VendorEvaluationDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  project: Project;
  pr: PurchaseRequisition;
}

export function VendorEvaluationDialog({
  open,
  onOpenChange,
  project,
  pr,
}: VendorEvaluationDialogProps) {
  const { recordVendorEvaluation } = useProjectsWorkflowState();
  const { suppliers } = useMasterDataState();
  const { userProfile } = useUserUiState();

  const formId = useId();
  const prevOpenRef = useRef(false);
  const prevTargetKeyRef = useRef("");

  const [supplierId, setSupplierId] = useState("");
  const [evaluationDate, setEvaluationDate] = useState("");
  const [result, setResult] = useState<VendorEvaluationResult>("RECOMMENDED");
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

    const targetKey = `${project.id}:${pr.id}`;
    if (prevOpenRef.current && prevTargetKeyRef.current === targetKey) {
      return;
    }

    prevOpenRef.current = true;
    prevTargetKeyRef.current = targetKey;

    setSupplierId(suppliers[0]?.id || "");
    setEvaluationDate(getTodayWibDateKey());
    setResult("RECOMMENDED");
    setScore(90);
    setEvaluatorName(userProfile?.fullName || "");
    setEvaluatorJabatan(userProfile?.role || "");
    setNotes("");
    setAttachmentName("");
  }, [open, project.id, pr.id, suppliers, userProfile?.fullName, userProfile?.role]);

  const handleDialogOpenChange = (nextOpen: boolean) => {
    if (!nextOpen && (isSubmitting || uploadingAttachment)) return;
    onOpenChange(nextOpen);
  };

  const selectedSupplier = suppliers.find((s) => s.id === supplierId);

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
    if (!supplierId || !selectedSupplier) {
      toast.error("Pilih rekanan vendor yang akan dievaluasi.");
      return;
    }
    if (!evaluationDate) {
      toast.error("Isi tanggal evaluasi terlebih dahulu.");
      return;
    }
    const parsedScore = Number(score);
    if (Number.isNaN(parsedScore) || parsedScore < 0 || parsedScore > 100) {
      toast.error("Skor penilaian harus antara 0 sampai 100.");
      return;
    }
    if (!evaluatorName.trim()) {
      toast.error("Isi nama evaluator pengadaan terlebih dahulu.");
      return;
    }
    if (!notes.trim()) {
      toast.error("Isi catatan evaluasi teknis dan komersial terlebih dahulu.");
      return;
    }

    setIsSubmitting(true);
    try {
      const ok = await recordVendorEvaluation({
        prId: pr.id,
        prNumber: pr.prNumber,
        projectId: project.id,
        supplierId,
        supplierName: selectedSupplier.name,
        evaluatorName: evaluatorName.trim(),
        evaluatorJabatan: evaluatorJabatan.trim(),
        evaluationDate,
        result,
        score: parsedScore,
        notes: notes.trim(),
        attachmentName: attachmentName.trim() || undefined,
      });

      if (!ok) return;

      toast.success(
        `Evaluasi vendor ${selectedSupplier.name} untuk PR ${pr.prNumber} berhasil dicatat (${result === "RECOMMENDED" ? "Direkomendasikan" : "Tidak direkomendasikan"}).`
      );
      onOpenChange(false);
      setNotes("");
      setAttachmentName("");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleDialogOpenChange}>
      <DialogContent scrollable className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base font-semibold">
            <ClipboardCheck className="w-4 h-4 text-status-info-text shrink-0" strokeWidth={1.75} aria-hidden="true" />
            Catat evaluasi vendor barang
          </DialogTitle>
          <DialogDescription className="text-xs">
            Catat penilaian teknis, perbandingan harga, dan kapasitas rekanan sebelum menerbitkan PO.
          </DialogDescription>
        </DialogHeader>

        <DialogBody className="space-y-3 text-xs">
          {/* PR Target Summary Strip */}
          <div className="px-3 py-2 rounded-md border border-status-info-border bg-status-info-bg flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="min-w-0 flex-1">
              <div className="font-semibold text-status-info-text font-mono tabular-nums">
                PR: {pr.prNumber} ({pr.sapPrNumber}) - {pr.workItemName}
              </div>
              <div className="text-[11px] text-ink-secondary truncate">{pr.description}</div>
            </div>
            <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-surface border border-status-info-border text-status-info-text shrink-0">
              {pr.prType}
            </span>
          </div>

          {/* Supplier & Tanggal & Hasil */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor={`${formId}-supplier`} className="font-semibold text-ink-primary block">
                Rekanan vendor <span className="text-status-danger-text">*</span>
              </label>
              <SearchableSelect
                id={`${formId}-supplier`}
                options={suppliers.map((s) => ({
                  value: s.id,
                  label: `${s.name} (${s.category})`,
                  description: `NPWP: ${s.npwp} | Rating: ${s.rating}/5`,
                }))}
                value={supplierId}
                onValueChange={setSupplierId}
                placeholder="Cari dan pilih vendor rekanan"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor={`${formId}-result`} className="font-semibold text-ink-primary block">
                Hasil rekomendasi <span className="text-status-danger-text">*</span>
              </label>
              <Select
                value={result}
                onValueChange={(val: VendorEvaluationResult) => setResult(val)}
              >
                <SelectTrigger id={`${formId}-result`} className="h-9 text-xs font-semibold">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="RECOMMENDED" className="text-status-success-text font-semibold">
                    <span className="flex items-center gap-1.5">
                      <Check className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                      <span>Direkomendasikan</span>
                    </span>
                  </SelectItem>
                  <SelectItem value="NOT_RECOMMENDED" className="text-status-danger-text font-semibold">
                    <span className="flex items-center gap-1.5">
                      <X className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                      <span>Tidak direkomendasikan (tidak layak)</span>
                    </span>
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Grid: Tanggal, Skor, Evaluator & Jabatan */}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div className="space-y-1">
              <label htmlFor={`${formId}-eval-date`} className="font-semibold text-ink-primary block">
                Tanggal evaluasi <span className="text-status-danger-text">*</span>
              </label>
              <Input
                id={`${formId}-eval-date`}
                type="date"
                value={evaluationDate}
                onChange={(e) => setEvaluationDate(e.target.value)}
                className="h-9 text-xs font-mono tabular-nums"
              />
            </div>

            <div className="space-y-1">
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
                className="h-9 text-xs font-mono tabular-nums font-bold"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor={`${formId}-evaluator-name`} className="font-semibold text-ink-primary block">
                Nama evaluator <span className="text-status-danger-text">*</span>
              </label>
              <Input
                id={`${formId}-evaluator-name`}
                value={evaluatorName}
                onChange={(e) => setEvaluatorName(e.target.value)}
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
                className="h-9 text-xs"
              />
            </div>
          </div>

          {/* Catatan Evaluasi Teknis & Komersial */}
          <div className="space-y-1">
            <label htmlFor={`${formId}-notes`} className="font-semibold text-ink-primary block">
              Catatan evaluasi teknis dan komersial <span className="text-status-danger-text">*</span>
            </label>
            <Textarea
              id={`${formId}-notes`}
              rows={2}
              placeholder="Contoh: Harga kompetitif, stok tersedia, dan spesifikasi sesuai syarat teknis"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="text-xs resize-none"
            />
          </div>

          {/* Dokumen Bukti Komparasi / Berita Acara */}
          <div className="space-y-1">
            <label htmlFor={`${formId}-attachment`} className="font-semibold text-ink-primary block">
              Lampiran berita acara perbandingan atau evaluasi (opsional)
            </label>
            <div className="flex gap-2">
              <Input
                id={`${formId}-attachment`}
                placeholder="Tautan berkas evaluasi atau unggah ke penyimpanan proyek"
                value={attachmentName}
                onChange={(e) => setAttachmentName(e.target.value)}
                className="h-8 text-xs font-mono"
              />
              <label htmlFor={`${formId}-attachment-file`} className="h-8 px-3 rounded-md border border-line bg-surface hover:bg-surface-hover focus-within:ring-2 focus-within:ring-[var(--focus-ring)] focus-within:ring-offset-1 text-xs font-medium flex items-center justify-center cursor-pointer shrink-0 gap-1 text-ink-primary">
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
            variant="outline"
            size="sm"
            onClick={() => handleDialogOpenChange(false)}
            disabled={isSubmitting || uploadingAttachment}
            className="text-xs"
          >
            Batal
          </Button>
          <Button
            size="sm"
            onClick={handleSubmit}
            isLoading={isSubmitting}
            disabled={isSubmitting || uploadingAttachment}
            className="text-xs gap-1"
          >
            <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
            {isSubmitting ? "Menyimpan evaluasi..." : "Simpan evaluasi vendor"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
