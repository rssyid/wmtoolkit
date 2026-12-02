"use client";

import React, { useEffect, useMemo, useState } from "react";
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
import { useAppState } from "@/context/app-state-context";
import { generateNextDocNumber } from "@/lib/doc-number-utils";
import { Project, ServiceHandover, ServiceHandoverType, SPKContract } from "@/types";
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
    userProfile,
  } = useAppState();

  const eligibleSpks = useMemo(
    () =>
      spkContracts.filter(
        (s) => s.projectId === project.id && !s.deletedAt && s.status !== "DRAFT"
      ),
    [spkContracts, project.id]
  );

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
    if (!open) return;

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
    setHandoverDate(new Date().toISOString().split("T")[0]);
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
    existingHandover,
    spk,
    defaultType,
    eligibleSpks,
    serviceHandovers,
    userProfile?.fullName,
    userProfile?.role,
  ]);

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
      const formData = new FormData();
      formData.append("file", file);
      formData.append("projectId", project.id);

      const res = await fetch("/api/upload", { method: "POST", body: formData });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast.error(json.error || "Gagal mengunggah dokumen BAST Jasa ke Google Drive.");
        return;
      }

      setAttachmentName(
        json.data.webViewLink ||
          (json.data.fileId ? `/api/files/${json.data.fileId}/download` : json.data.fileName)
      );
      toast.success(`Lampiran "${json.data.fileName}" berhasil diunggah.`);
    } catch {
      toast.error("Gagal mengunggah lampiran BAST Jasa.");
    } finally {
      setUploadingAttachment(false);
    }
  };

  const handleSubmit = async () => {
    if (!selectedSpkId) {
      toast.error("Pilih kontrak SPK referensi terlebih dahulu.");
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
          ? `Dokumen ${handoverType} ${handoverNumber.trim()} diperbarui.`
          : `Dokumen BAST Jasa ${handoverType} (${handoverNumber.trim()}) berhasil dicatat.`
      );
      onOpenChange(false);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent scrollable className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base font-bold">
            <ClipboardCheck className="w-4 h-4 text-brand-subtle-text shrink-0" strokeWidth={1.75} aria-hidden="true" />
            {isEditMode ? "Ubah Dokumen Serah Terima Jasa" : "Catat Serah Terima Jasa (PHO / FHO)"}
          </DialogTitle>
          <DialogDescription className="text-xs">
            Catat Provisional Handover (PHO) atau Final Handover (FHO) untuk kontrak SPK jasa proyek {project.code}.
          </DialogDescription>
        </DialogHeader>

        <DialogBody className="space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="font-semibold text-ink-primary block">
                Kontrak SPK Jasa <span className="text-status-danger-text">*</span>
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
                <SelectTrigger className="h-9 text-xs font-mono">
                  <SelectValue placeholder="Pilih SPK aktif..." />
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
              <label className="font-semibold text-ink-primary block">
                Tahapan Serah Terima <span className="text-status-danger-text">*</span>
              </label>
              <Select
                value={handoverType}
                onValueChange={(val: ServiceHandoverType) => handleTypeChange(val)}
                disabled={isEditMode}
              >
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="PHO">PHO (Provisional Handover - Serah Terima I)</SelectItem>
                  <SelectItem value="FHO">FHO (Final Handover - Serah Terima II)</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1">
              <label className="font-semibold text-ink-primary block">
                Nomor Dokumen <span className="text-status-danger-text">*</span>
              </label>
              <Input
                value={handoverNumber}
                onChange={(e) => setHandoverNumber(e.target.value)}
                className="h-9 text-xs font-mono"
              />
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-ink-primary block">
                Tanggal BAST <span className="text-status-danger-text">*</span>
              </label>
              <Input
                type="date"
                value={handoverDate}
                onChange={(e) => setHandoverDate(e.target.value)}
                className="h-9 text-xs font-mono tabular-nums"
              />
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-ink-primary block">
                Status BAST
              </label>
              <Select
                value={status}
                onValueChange={(val: "PENDING" | "COMPLETED") => setStatus(val)}
              >
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="COMPLETED">COMPLETED (Sah / Selesai)</SelectItem>
                  <SelectItem value="PENDING">PENDING (Dalam Pemeriksaan)</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {handoverType === "PHO" && (
            <div className="space-y-1">
              <label className="font-semibold text-ink-primary block">
                Akhir Masa Pemeliharaan / Retensi (Opsional)
              </label>
              <Input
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
                Menyelesaikan FHO otomatis menutup kontrak SPK terkait menjadi status Selesai (CLOSED).
              </span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="font-semibold text-ink-primary block">
                Pihak Penerima (Perusahaan) <span className="text-status-danger-text">*</span>
              </label>
              <Input
                value={receiverName}
                onChange={(e) => setReceiverName(e.target.value)}
                placeholder="Nama penerima BAST..."
                className="h-9 text-xs"
              />
              <Input
                value={receiverJabatan}
                onChange={(e) => setReceiverJabatan(e.target.value)}
                placeholder="Jabatan penerima (mis: Estate Manager)..."
                className="h-8 text-xs mt-1"
              />
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-ink-primary block">
                Pihak Penyerah (Kontraktor) <span className="text-status-danger-text">*</span>
              </label>
              <Input
                value={giverName}
                onChange={(e) => setGiverName(e.target.value)}
                placeholder="Nama wakil kontraktor..."
                className="h-9 text-xs"
              />
              <Input
                value={giverCompany}
                onChange={(e) => setGiverCompany(e.target.value)}
                placeholder="Nama badan usaha kontraktor..."
                className="h-8 text-xs mt-1"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="font-semibold text-ink-primary block">Catatan Pemeriksaan Lapangan</label>
            <Textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={2}
              placeholder="Catatan punch-list, volume terukur akhir, atau kondisi retensi..."
              className="text-xs resize-none"
            />
          </div>

          <div className="space-y-1">
            <label className="font-semibold text-ink-primary block">Lampiran Berita Acara (Opsional)</label>
            <div className="flex items-center gap-2">
              <Input
                value={attachmentName}
                onChange={(e) => setAttachmentName(e.target.value)}
                placeholder="Tautan Google Drive atau nama berkas PDF BAST"
                className="h-9 text-xs"
              />
              <label className="h-9 px-3 rounded-md border border-line bg-surface hover:bg-surface-hover focus-within:ring-2 focus-within:ring-[var(--focus-ring)] focus-within:ring-offset-1 text-xs font-medium flex items-center justify-center cursor-pointer shrink-0 gap-1.5 text-ink-primary">
                {uploadingAttachment ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" strokeWidth={1.75} aria-hidden="true" />
                ) : (
                  <UploadCloud className="w-3.5 h-3.5 text-brand-subtle-text" strokeWidth={1.75} aria-hidden="true" />
                )}
                <span>Unggah</span>
                <input
                  type="file"
                  className="sr-only"
                  accept="image/*,application/pdf"
                  onChange={handleFileUpload}
                  disabled={uploadingAttachment}
                />
              </label>
            </div>
          </div>
        </DialogBody>

        <DialogFooter>
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)} disabled={isSubmitting}>
            Batal
          </Button>
          <Button
            size="sm"
            onClick={handleSubmit}
            disabled={isSubmitting || uploadingAttachment || eligibleSpks.length === 0}
          >
            {isSubmitting ? "Menyimpan..." : isEditMode ? "Simpan Perubahan" : `Simpan BAST ${handoverType}`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
