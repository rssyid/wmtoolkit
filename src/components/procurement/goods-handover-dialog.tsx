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
import { useMasterDataState } from "@/context/domains/master-data-context";
import { Project, PurchaseOrder, GoodsHandoverStatus } from "@/types";
import { toast } from "sonner";
import { FileCheck, UploadCloud, CheckCircle2, Check, Clock } from "lucide-react";
import { formatIDR } from "@/lib/utils";
import { generateNextDocNumber } from "@/lib/doc-number-utils";
import { getTodayWibDateKey } from "@/lib/wib-date";
import { uploadFileToApi } from "@/lib/upload-client";

interface GoodsHandoverDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  project: Project;
  po: PurchaseOrder;
}

export function GoodsHandoverDialog({
  open,
  onOpenChange,
  project,
  po,
}: GoodsHandoverDialogProps) {
  const { recordGoodsHandover, goodsHandovers } = useProjectsWorkflowState();
  const { userProfile } = useUserUiState();
  const { suppliers } = useMasterDataState();

  const formId = useId();
  const prevOpenRef = useRef(false);
  const prevTargetKeyRef = useRef("");

  const [handoverNumber, setHandoverNumber] = useState(
    `BAST-2026-00${20 + goodsHandovers.length}`
  );
  const [handoverDate, setHandoverDate] = useState(() => getTodayWibDateKey());
  const [receiverName, setReceiverName] = useState(
    userProfile?.fullName || ""
  );
  const [receiverJabatan, setReceiverJabatan] = useState(
    userProfile?.role || ""
  );
  const [giverName, setGiverName] = useState("");
  const [giverCompany, setGiverCompany] = useState(po.supplierName);
  const [status, setStatus] = useState<GoodsHandoverStatus>("COMPLETED");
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

    const targetKey = `${project.id}:${po.id}`;
    if (prevOpenRef.current && prevTargetKeyRef.current === targetKey) {
      return;
    }

    prevOpenRef.current = true;
    prevTargetKeyRef.current = targetKey;

    setHandoverNumber(
      generateNextDocNumber("BAST", goodsHandovers.map((h) => h.handoverNumber))
    );
    setHandoverDate(getTodayWibDateKey());
    setReceiverName(userProfile?.fullName || "");
    setReceiverJabatan(userProfile?.role || "");
    setGiverCompany(po.supplierName);

    const sup = suppliers.find((s) => s.id === po.supplierId || s.name === po.supplierName);
    setGiverName(sup?.contactPerson || "");
    setStatus("COMPLETED");
    setNotes("");
    setAttachmentName("");
  }, [open, project.id, goodsHandovers, userProfile?.fullName, userProfile?.role, po, suppliers]);

  const handleDialogOpenChange = (nextOpen: boolean) => {
    if (!nextOpen && (isSubmitting || uploadingAttachment)) return;
    onOpenChange(nextOpen);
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

  const handleSubmit = async () => {
    if (isSubmitting || uploadingAttachment) return;
    if (!handoverNumber.trim()) {
      toast.error("Isi nomor BAST terlebih dahulu.");
      return;
    }
    if (!handoverDate) {
      toast.error("Isi tanggal serah terima terlebih dahulu.");
      return;
    }
    if (!receiverName.trim() || !giverName.trim()) {
      toast.error("Isi nama pihak penyerah dan penerima terlebih dahulu.");
      return;
    }
    if (!notes.trim()) {
      toast.error("Isi catatan kondisi dan hasil pemeriksaan barang terlebih dahulu.");
      return;
    }

    setIsSubmitting(true);
    try {
      const ok = await recordGoodsHandover({
        handoverNumber: handoverNumber.trim(),
        poId: po.id,
        poNumber: po.poNumber,
        projectId: project.id,
        supplierId: po.supplierId,
        supplierName: po.supplierName,
        handoverDate,
        receiverName: receiverName.trim(),
        receiverJabatan: receiverJabatan.trim(),
        giverName: giverName.trim(),
        giverCompany: giverCompany.trim(),
        notes: notes.trim(),
        status,
        attachmentName: attachmentName.trim() || undefined,
      });

      if (!ok) return;

      toast.success(
        `BAST ${handoverNumber.trim()} untuk PO ${po.poNumber} berhasil dicatat.`
      );
      onOpenChange(false);
      setNotes("");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleDialogOpenChange}>
      <DialogContent scrollable className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base font-semibold">
            <FileCheck className="w-4 h-4 text-brand-subtle-text shrink-0" strokeWidth={1.75} aria-hidden="true" />
            Catat Berita Acara Serah Terima (BAST)
          </DialogTitle>
          <DialogDescription className="text-xs">
            Catat serah terima resmi barang antara vendor dan pihak kebun.
          </DialogDescription>
        </DialogHeader>

        <DialogBody className="space-y-3 text-xs">
          {/* PO Target Info Strip */}
          <div className="px-3 py-2 rounded-md border border-brand-border bg-brand-subtle flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="space-y-0.5">
              <div className="font-semibold text-brand-subtle-text font-mono tabular-nums">
                PO: {po.poNumber} <span className="font-normal text-ink-secondary">(referensi PR: {po.relatedPrNumber})</span>
              </div>
              <div className="text-[11px] text-ink-secondary tabular-nums">
                {po.supplierName} | {po.items.length} item | GR gudang: {po.receiptProgressPercent}%
              </div>
            </div>
            <span className="font-mono tabular-nums font-bold text-brand-subtle-text">
              {formatIDR(po.poValue)}
            </span>
          </div>

          {/* Grid 3 Kolom: Nomor BAST, Tanggal & Status */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1">
              <label htmlFor={`${formId}-handover-number`} className="font-semibold text-ink-primary block">
                Nomor dokumen BAST <span className="text-status-danger-text">*</span>
              </label>
              <Input
                id={`${formId}-handover-number`}
                value={handoverNumber}
                onChange={(e) => setHandoverNumber(e.target.value)}
                className="h-9 text-xs font-mono tabular-nums font-bold text-brand-subtle-text"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor={`${formId}-handover-date`} className="font-semibold text-ink-primary block">
                Tanggal serah terima <span className="text-status-danger-text">*</span>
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
                Status serah terima <span className="text-status-danger-text">*</span>
              </label>
              <Select
                value={status}
                onValueChange={(val: GoodsHandoverStatus) => setStatus(val)}
              >
                <SelectTrigger id={`${formId}-status`} className="h-9 text-xs font-semibold">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="COMPLETED" className="text-status-success-text font-semibold">
                    <span className="flex items-center gap-1.5">
                      <Check className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                      <span>Selesai (diterima baik)</span>
                    </span>
                  </SelectItem>
                  <SelectItem value="PENDING" className="text-status-warning-text font-semibold">
                    <span className="flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                      <span>Menunggu (uji coba atau penyesuaian)</span>
                    </span>
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Pihak Penyerah & Pihak Penerima Berdampingan (2 Kolom) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-2.5 rounded-md border border-line-subtle bg-sidebar space-y-2">
              <div className="font-semibold text-xs text-ink-primary flex items-center justify-between">
                <span>Pihak penyerah (vendor)</span>
                <span className="text-[10px] text-ink-muted font-normal">Pihak 1</span>
              </div>
              <div className="space-y-2">
                <div>
                  <label htmlFor={`${formId}-giver-name`} className="text-[11px] font-medium text-ink-secondary block mb-0.5">
                    Nama penanggung jawab <span className="text-status-danger-text">*</span>
                  </label>
                  <Input
                    id={`${formId}-giver-name`}
                    value={giverName}
                    onChange={(e) => setGiverName(e.target.value)}
                    placeholder="Contoh: Budi Santoso"
                    className="h-8 text-xs bg-surface"
                  />
                </div>
                <div>
                  <label htmlFor={`${formId}-giver-company`} className="text-[11px] font-medium text-ink-secondary block mb-0.5">
                    Perusahaan atau ekspedisi
                  </label>
                  <Input
                    id={`${formId}-giver-company`}
                    value={giverCompany}
                    onChange={(e) => setGiverCompany(e.target.value)}
                    className="h-8 text-xs bg-surface"
                  />
                </div>
              </div>
            </div>

            <div className="p-2.5 rounded-md border border-line-subtle bg-sidebar space-y-2">
              <div className="font-semibold text-xs text-ink-primary flex items-center justify-between">
                <span>Pihak penerima (kebun)</span>
                <span className="text-[10px] text-ink-muted font-normal">Pihak 2</span>
              </div>
              <div className="space-y-2">
                <div>
                  <label htmlFor={`${formId}-receiver-name`} className="text-[11px] font-medium text-ink-secondary block mb-0.5">
                    Nama penerima <span className="text-status-danger-text">*</span>
                  </label>
                  <Input
                    id={`${formId}-receiver-name`}
                    value={receiverName}
                    onChange={(e) => setReceiverName(e.target.value)}
                    className="h-8 text-xs bg-surface"
                  />
                </div>
                <div>
                  <label htmlFor={`${formId}-receiver-jabatan`} className="text-[11px] font-medium text-ink-secondary block mb-0.5">
                    Jabatan penerima
                  </label>
                  <Input
                    id={`${formId}-receiver-jabatan`}
                    value={receiverJabatan}
                    onChange={(e) => setReceiverJabatan(e.target.value)}
                    className="h-8 text-xs bg-surface"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Catatan Pengujian & Pemeriksaan */}
          <div className="space-y-1">
            <label htmlFor={`${formId}-notes`} className="font-semibold text-ink-primary block">
              Catatan kondisi barang dan hasil uji lapangan <span className="text-status-danger-text">*</span>
            </label>
            <Textarea
              id={`${formId}-notes`}
              rows={2}
              placeholder="Contoh: Barang bebas cacat, kemasan utuh, dan lolos uji fungsi"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="text-xs resize-none"
            />
          </div>

          {/* Berkas Scan Dokumen BAST */}
          <div className="space-y-1">
            <label htmlFor={`${formId}-attachment`} className="font-semibold text-ink-primary block">
              Lampiran dokumen BAST bertanda tangan (opsional)
            </label>
            <div className="flex gap-2">
              <Input
                id={`${formId}-attachment`}
                placeholder="Tautan berkas BAST atau unggah ke penyimpanan proyek"
                value={attachmentName}
                onChange={(e) => setAttachmentName(e.target.value)}
                className="h-8 text-xs font-mono"
              />
              <label htmlFor={`${formId}-attachment-file`} className="h-8 px-3 rounded-md border border-line bg-surface hover:bg-surface-hover focus-within:ring-2 focus-within:ring-[var(--focus-ring)] focus-within:ring-offset-1 text-xs font-medium flex items-center justify-center cursor-pointer shrink-0 gap-1 text-ink-primary">
                <UploadCloud className="w-3.5 h-3.5 text-brand-subtle-text" strokeWidth={1.75} aria-hidden="true" />
                <span>{uploadingAttachment ? "Mengunggah berkas..." : "Unggah"}</span>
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
            {isSubmitting ? "Menyimpan BAST..." : "Simpan BAST"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
