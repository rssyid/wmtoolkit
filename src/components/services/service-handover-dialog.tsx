"use client";

import React, { useEffect, useId, useMemo, useRef, useState } from "react";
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
import { generateNextDocNumber } from "@/lib/doc-number-utils";
import { getTodayWibDateKey } from "@/lib/wib-date";
import { Project, ServiceHandover, ServiceHandoverType, SPKContract } from "@/types";
import { uploadFileToApi } from "@/lib/upload-client";
import { toast } from "sonner";
import { CheckCircle2, ClipboardCheck, Loader2, UploadCloud } from "lucide-react";

interface ServiceHandoverDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  project: Project;
  spk?: SPKContract | null;
  existingHandover?: ServiceHandover | null;
  defaultType?: ServiceHandoverType;
}

export function ServiceHandoverDialog({
  open,
  onOpenChange,
  project,
  spk,
  existingHandover,
  defaultType = "PHO",
}: ServiceHandoverDialogProps) {
  const {
    serviceHandovers,
    spkContracts,
    recordServiceHandover,
    updateServiceHandover,
  } = useProjectsWorkflowState();
  const { userProfile } = useUserUiState();

  const eligibleSpks = useMemo(
    () =>
      spkContracts.filter(
        (s) => s.projectId === project.id && !s.deletedAt && s.status !== "DRAFT"
      ),
    [spkContracts, project.id]
  );

  const formId = useId();
  const prevOpenRef = useRef(false);
  const prevTargetKeyRef = useRef("");

  const [selectedSpkId, setSelectedSpkId] = useState("");
  const [handoverType, setHandoverType] = useState<ServiceHandoverType>(defaultType);
  const [handoverNumber, setHandoverNumber] = useState("");
  const [handoverDate, setHandoverDate] = useState("");
  const [retentionEndDate, setRetentionEndDate] = useState("");
  const [receiverName, setReceiverName] = useState("");
  const [receiverJabatan, setReceiverJabatan] = useState("");
  const [giverName, setGiverName] = useState("");
  const [giverCompany, setGiverCompany] = useState("");
  const [status, setStatus] = useState<"PENDING" | "COMPLETED">("COMPLETED");
  const [notes, setNotes] = useState("");
  const [attachmentName, setAttachmentName] = useState("");
  const [uploadingAttachment, setUploadingAttachment] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const isEditMode = Boolean(existingHandover);

  useEffect(() => {
    if (!open) {
      prevOpenRef.current = false;
      prevTargetKeyRef.current = "";
      return;
    }

    const targetKey = `${project.id}:${existingHandover?.id || "new"}:${spk?.id || ""}:${defaultType}`;
    if (prevOpenRef.current && prevTargetKeyRef.current === targetKey) {
      return;
    }

    prevOpenRef.current = true;
    prevTargetKeyRef.current = targetKey;

    if (existingHandover) {
      setSelectedSpkId(existingHandover.spkId);
      setHandoverType(existingHandover.handoverType);
      setHandoverNumber(existingHandover.handoverNumber);
      setHandoverDate(existingHandover.handoverDate);
      setRetentionEndDate(existingHandover.retentionEndDate || "");
      setReceiverName(existingHandover.receiverName);
      setReceiverJabatan(existingHandover.receiverJabatan || "");
      setGiverName(existingHandover.giverName);
      setGiverCompany(existingHandover.giverCompany || "");
      setStatus(existingHandover.status);
      setNotes(existingHandover.notes || "");
      setAttachmentName(existingHandover.attachmentName || "");
      return;
    }

    const activeSpk = spk || eligibleSpks[0];
    setSelectedSpkId(activeSpk?.id || "");
    setHandoverType(defaultType);
    const matchingNumbers = serviceHandovers
      .filter((h) => h.handoverType === defaultType)
      .map((h) => h.handoverNumber);
    setHandoverNumber(generateNextDocNumber(defaultType, matchingNumbers));
    setHandoverDate(getTodayWibDateKey());
    setRetentionEndDate("");
    setReceiverName(userProfile?.fullName || "");
    setReceiverJabatan(userProfile?.role || "PIC Proyek");
    setGiverName(activeSpk?.vendorName || "");
    setGiverCompany(activeSpk?.vendorName || "");
    setStatus("COMPLETED");
    setNotes("");
    setAttachmentName("");
  }, [
    open,
    project.id,
    existingHandover,
    spk,
    defaultType,
    eligibleSpks,
    serviceHandovers,
    userProfile?.fullName,
    userProfile?.role,
  ]);

  const handleDialogOpenChange = (nextOpen: boolean) => {
    if (!nextOpen && (isSubmitting || uploadingAttachment)) return;
    onOpenChange(nextOpen);
  };

  const handleTypeChange = (nextType: ServiceHandoverType) => {
    setHandoverType(nextType);
    if (!isEditMode) {
      const matchingNumbers = serviceHandovers
        .filter((h) => h.handoverType === nextType)
        .map((h) => h.handoverNumber);
      setHandoverNumber(generateNextDocNumber(nextType, matchingNumbers));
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
      toast.success(`Lampiran "${result.data.fileName}" sudah diunggah ke penyimpanan proyek.`);
    } finally {
      setUploadingAttachment(false);
      e.target.value = "";
    }
  };

  const handleSubmit = async () => {
    if (isSubmitting || uploadingAttachment) return;
    if (!selectedSpkId) {
      toast.error("Pilih kontrak SPK terlebih dahulu.");
      return;
    }
    if (!handoverNumber.trim()) {
      toast.error("Nomor dokumen PHO/FHO wajib diisi.");
      return;
    }
    if (!handoverDate) {
      toast.error("Tanggal serah terima jasa wajib diisi.");
      return;
    }
    if (!receiverName.trim() || !giverName.trim()) {
      toast.error("Nama penerima dan pihak penyerah wajib diisi.");
      return;
    }

    setIsSubmitting(true);
    try {
      const ok = existingHandover
        ? await updateServiceHandover(existingHandover.id, {
            handoverNumber: handoverNumber.trim(),
            handoverType,
            handoverDate,
            retentionEndDate: handoverType === "PHO" ? retentionEndDate || null : null,
            receiverName: receiverName.trim(),
            receiverJabatan: receiverJabatan.trim() || undefined,
            giverName: giverName.trim(),
            giverCompany: giverCompany.trim() || undefined,
            status,
            notes: notes.trim() || undefined,
            attachmentName: attachmentName.trim() || undefined,
          })
        : await recordServiceHandover({
            projectId: project.id,
            spkId: selectedSpkId,
            handoverNumber: handoverNumber.trim(),
            handoverType,
            handoverDate,
            retentionEndDate: handoverType === "PHO" ? retentionEndDate || undefined : undefined,
            receiverName: receiverName.trim(),
            receiverJabatan: receiverJabatan.trim() || undefined,
            giverName: giverName.trim(),
            giverCompany: giverCompany.trim() || undefined,
            status,
            notes: notes.trim() || undefined,
            attachmentName: attachmentName.trim() || undefined,
          });

      if (!ok) return;

      toast.success(
        existingHandover
          ? `Dokumen ${handoverType} ${handoverNumber.trim()} berhasil diperbarui.`
          : `BAST jasa ${handoverType} (${handoverNumber.trim()}) berhasil dicatat.`
      );
      onOpenChange(false);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleDialogOpenChange}>
      <DialogContent scrollable className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base font-bold">
            <ClipboardCheck className="w-4 h-4 text-brand-subtle-text shrink-0" strokeWidth={1.75} aria-hidden="true" />
            {isEditMode ? "Ubah dokumen serah terima jasa" : "Catat serah terima jasa (PHO / FHO)"}
          </DialogTitle>
          <DialogDescription className="text-xs">
            Catat Provisional Handover (PHO) atau Final Handover (FHO) untuk kontrak SPK jasa proyek{" "}
            <span className="font-mono tabular-nums">{project.code}</span>.
          </DialogDescription>
        </DialogHeader>

        <DialogBody className="space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor={`${formId}-spk`} className="font-semibold text-ink-primary block">
                Kontrak SPK jasa <span className="text-status-danger-text">*</span>
              </label>
              <Select
                value={selectedSpkId}
                onValueChange={(val) => {
                  setSelectedSpkId(val);
                  const matched = eligibleSpks.find((s) => s.id === val);
                  if (matched && !isEditMode) {
                    setGiverName(matched.vendorName);
                    setGiverCompany(matched.vendorName);
                  }
                }}
                disabled={isEditMode || Boolean(spk)}
              >
                <SelectTrigger id={`${formId}-spk`} className="h-9 text-xs font-mono tabular-nums">
                  <SelectValue placeholder="Pilih SPK aktif" />
                </SelectTrigger>
                <SelectContent>
                  {eligibleSpks.map((item) => (
                    <SelectItem key={item.id} value={item.id} className="text-xs">
                      {item.spkNumber} - {item.vendorName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <label htmlFor={`${formId}-handover-type`} className="font-semibold text-ink-primary block">
                Tahapan serah terima <span className="text-status-danger-text">*</span>
              </label>
              <Select
                value={handoverType}
                onValueChange={(val: ServiceHandoverType) => handleTypeChange(val)}
                disabled={isEditMode}
              >
                <SelectTrigger id={`${formId}-handover-type`} className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="PHO">PHO (serah terima pertama)</SelectItem>
                  <SelectItem value="FHO">FHO (serah terima akhir)</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1">
              <label htmlFor={`${formId}-handover-number`} className="font-semibold text-ink-primary block">
                Nomor dokumen <span className="text-status-danger-text">*</span>
              </label>
              <Input
                id={`${formId}-handover-number`}
                value={handoverNumber}
                onChange={(e) => setHandoverNumber(e.target.value)}
                className="h-9 text-xs font-mono tabular-nums"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor={`${formId}-handover-date`} className="font-semibold text-ink-primary block">
                Tanggal BAST <span className="text-status-danger-text">*</span>
              </label>
              <Input
                id={`${formId}-handover-date`}
                type="date"
                value={handoverDate}
                onChange={(e) => setHandoverDate(e.target.value)}
                className="h-9 text-xs font-mono tabular-nums"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor={`${formId}-status`} className="font-semibold text-ink-primary block">
                Status BAST
              </label>
              <Select
                value={status}
                onValueChange={(val: "PENDING" | "COMPLETED") => setStatus(val)}
              >
                <SelectTrigger id={`${formId}-status`} className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="COMPLETED">Selesai (sah)</SelectItem>
                  <SelectItem value="PENDING">Menunggu (dalam pemeriksaan)</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {handoverType === "PHO" && (
            <div className="space-y-1">
              <label htmlFor={`${formId}-retention-end-date`} className="font-semibold text-ink-primary block">
                Akhir masa pemeliharaan atau retensi (opsional)
              </label>
              <Input
                id={`${formId}-retention-end-date`}
                type="date"
                value={retentionEndDate}
                onChange={(e) => setRetentionEndDate(e.target.value)}
                className="h-9 text-xs font-mono tabular-nums"
              />
            </div>
          )}

          {handoverType === "FHO" && status === "COMPLETED" && (
            <div className="px-3 py-2 rounded-md border border-status-info-border bg-status-info-bg text-status-info-text text-[11px] flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <span>
                Menyelesaikan FHO otomatis menutup kontrak SPK ini.
              </span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor={`${formId}-receiver-name`} className="font-semibold text-ink-primary block">
                Pihak penerima (perusahaan) <span className="text-status-danger-text">*</span>
              </label>
              <Input
                id={`${formId}-receiver-name`}
                value={receiverName}
                onChange={(e) => setReceiverName(e.target.value)}
                placeholder="Contoh: Budi Santoso"
                className="h-9 text-xs"
              />
              <Input
                aria-label="Jabatan pihak penerima"
                value={receiverJabatan}
                onChange={(e) => setReceiverJabatan(e.target.value)}
                placeholder="Contoh: Manajer Kebun"
                className="h-8 text-xs mt-1"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor={`${formId}-giver-name`} className="font-semibold text-ink-primary block">
                Pihak penyerah (kontraktor) <span className="text-status-danger-text">*</span>
              </label>
              <Input
                id={`${formId}-giver-name`}
                value={giverName}
                onChange={(e) => setGiverName(e.target.value)}
                placeholder="Contoh: Hendra Wijaya"
                className="h-9 text-xs"
              />
              <Input
                aria-label="Perusahaan pihak penyerah"
                value={giverCompany}
                onChange={(e) => setGiverCompany(e.target.value)}
                placeholder="Contoh: CV Karya Sawit"
                className="h-8 text-xs mt-1"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label htmlFor={`${formId}-notes`} className="font-semibold text-ink-primary block">Catatan pemeriksaan lapangan</label>
            <Textarea
              id={`${formId}-notes`}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={2}
              placeholder="Contoh: Pekerjaan sesuai volume akhir, masa retensi 90 hari"
              className="text-xs resize-none"
            />
          </div>

          <div className="space-y-1">
            <label htmlFor={`${formId}-attachment`} className="font-semibold text-ink-primary block">Lampiran berita acara (opsional)</label>
            <div className="flex items-center gap-2">
              <Input
                id={`${formId}-attachment`}
                value={attachmentName}
                onChange={(e) => setAttachmentName(e.target.value)}
                placeholder="Tautan berita acara atau unggah ke penyimpanan proyek"
                className="h-9 text-xs"
              />
              <label htmlFor={`${formId}-attachment-file`} className="h-9 px-3 rounded-md border border-line bg-surface hover:bg-surface-hover focus-within:ring-2 focus-within:ring-[var(--focus-ring)] focus-within:ring-offset-1 text-xs font-medium flex items-center justify-center cursor-pointer shrink-0 gap-1.5 text-ink-primary">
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
          <Button variant="outline" size="sm" onClick={() => handleDialogOpenChange(false)} disabled={isSubmitting || uploadingAttachment}>
            Batal
          </Button>
          <Button
            size="sm"
            onClick={handleSubmit}
            isLoading={isSubmitting}
            disabled={isSubmitting || uploadingAttachment || eligibleSpks.length === 0}
          >
            {isSubmitting ? "Menyimpan BAST..." : isEditMode ? "Simpan perubahan" : `Simpan BAST ${handoverType}`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
