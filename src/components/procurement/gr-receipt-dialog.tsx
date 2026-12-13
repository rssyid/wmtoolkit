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
import { SearchableSelect } from "@/components/ui/searchable-select";
import { useProjectsWorkflowState } from "@/context/domains/projects-workflow-context";
import { useUserUiState } from "@/context/domains/user-ui-context";
import { PurchaseOrder } from "@/types";
import { toast } from "sonner";
import { PackageCheck, UploadCloud, AlertCircle, Loader2 } from "lucide-react";
import { generateNextDocNumber } from "@/lib/doc-number-utils";
import { getTodayWibDateKey } from "@/lib/wib-date";
import { uploadFileToApi } from "@/lib/upload-client";

interface GRReceiptDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  po: PurchaseOrder;
  preselectedItemId?: string;
}

export function GRReceiptDialog({
  open,
  onOpenChange,
  po,
  preselectedItemId,
}: GRReceiptDialogProps) {
  const { recordGoodsReceipt, grs } = useProjectsWorkflowState();
  const { userProfile } = useUserUiState();

  const formId = useId();
  const prevOpenRef = useRef(false);
  const prevTargetKeyRef = useRef("");

  const [grNumber, setGrNumber] = useState("");
  const [receiptDate, setReceiptDate] = useState("");
  const [selectedItemId, setSelectedItemId] = useState(
    preselectedItemId || po.items[0]?.id || ""
  );
  const [receivedVolume, setReceivedVolume] = useState<number>(0);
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

    const targetKey = `${po.id}:${preselectedItemId || ""}`;
    if (prevOpenRef.current && prevTargetKeyRef.current === targetKey) {
      return;
    }

    prevOpenRef.current = true;
    prevTargetKeyRef.current = targetKey;

    setGrNumber(generateNextDocNumber("GR", grs.map((g) => g.grNumber)));
    setReceiptDate(getTodayWibDateKey());
    setSelectedItemId(preselectedItemId || po.items[0]?.id || "");
    setReceivedVolume(0);
    setNotes("");
    setAttachmentName("");
  }, [open, grs, po.id, po.items, preselectedItemId]);

  const handleDialogOpenChange = (nextOpen: boolean) => {
    if (!nextOpen && (isSubmitting || uploadingAttachment)) return;
    onOpenChange(nextOpen);
  };

  const selectedItem = po.items.find((it) => it.id === selectedItemId);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadingAttachment(true);
    try {
      const result = await uploadFileToApi({ file, projectId: po.projectId });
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
    if (!grNumber.trim()) {
      toast.error("Isi nomor dokumen GR terlebih dahulu.");
      return;
    }
    if (!receiptDate) {
      toast.error("Isi tanggal terima fisik terlebih dahulu.");
      return;
    }
    if (!selectedItem) {
      toast.error("Pilih item material yang diterima.");
      return;
    }
    if (receivedVolume <= 0) {
      toast.error("Jumlah penerimaan harus lebih dari 0.");
      return;
    }
    if (receivedVolume > selectedItem.remainingVolume) {
      toast.error(
        `Jumlah penerimaan (${receivedVolume}) melebihi sisa pesanan (${selectedItem.remainingVolume}).`
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const ok = await recordGoodsReceipt({
        grNumber: grNumber.trim(),
        poId: po.id,
        poNumber: po.poNumber,
        receiptDate,
        itemId: selectedItem.id,
        materialName: selectedItem.materialName,
        receivedVolume,
        unit: selectedItem.unit,
        notes: notes.trim() || `Penerimaan fisik material ${selectedItem.materialName} di gudang kebun`,
        attachmentName: attachmentName.trim() || undefined,
        recordedBy: userProfile?.fullName || "",
      });

      if (!ok) return;

      toast.success(
        `Penerimaan ${receivedVolume} ${selectedItem.unit} material berhasil dicatat. Sisa pesanan telah diperbarui.`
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
          <DialogTitle className="flex items-center gap-2 text-base">
            <PackageCheck className="w-4 h-4 text-brand-subtle-text shrink-0" strokeWidth={1.75} aria-hidden="true" />
            Catat penerimaan barang (GR)
          </DialogTitle>
          <DialogDescription className="text-xs">
            Catat penerimaan sebagian atau penuh material PO{" "}
            <span className="font-mono tabular-nums">{po.poNumber}</span> dari {po.supplierName}.
          </DialogDescription>
        </DialogHeader>

        <DialogBody className="space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor={`${formId}-gr-number`} className="font-semibold text-ink-primary block">
                Nomor dokumen GR <span className="text-status-danger-text">*</span>
              </label>
              <Input
                id={`${formId}-gr-number`}
                value={grNumber}
                onChange={(e) => setGrNumber(e.target.value)}
                placeholder="Contoh: GR-2026-001"
                className="h-9 font-mono tabular-nums text-xs"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor={`${formId}-receipt-date`} className="font-semibold text-ink-primary block">Tanggal terima fisik</label>
              <Input
                id={`${formId}-receipt-date`}
                type="date"
                value={receiptDate}
                onChange={(e) => setReceiptDate(e.target.value)}
                className="h-9 text-xs font-mono tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
            <div className="space-y-1">
              <label htmlFor={`${formId}-item`} className="font-semibold text-ink-primary block">
                Item material PO <span className="text-status-danger-text">*</span>
              </label>
              <SearchableSelect
                id={`${formId}-item`}
                value={selectedItemId}
                onValueChange={setSelectedItemId}
                placeholder="Pilih item material"
                searchPlaceholder="Cari nama material"
                options={po.items.map((it) => ({
                  value: it.id,
                  label: it.materialName,
                  subLabel: `Sisa: ${it.remainingVolume} ${it.unit} dari ${it.volume} ${it.unit}`,
                }))}
              />
            </div>

            <div className="space-y-1">
              <label htmlFor={`${formId}-received-volume`} className="font-semibold text-ink-primary block">
                Jumlah diterima ({selectedItem?.unit || "Unit"}) <span className="text-status-danger-text">*</span>
              </label>
              <Input
                id={`${formId}-received-volume`}
                type="number"
                min="1"
                max={selectedItem?.remainingVolume || 9999}
                value={receivedVolume || ""}
                onChange={(e) => setReceivedVolume(Number(e.target.value))}
                placeholder="Contoh: 50"
                className="h-9 font-mono tabular-nums font-bold text-sm"
              />
            </div>
          </div>

          {selectedItem && (
            <div className="px-3 py-2 rounded-md bg-sidebar border border-line-subtle flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <span>
                Dipesan: <strong className="font-mono tabular-nums text-ink-primary">{selectedItem.volume} {selectedItem.unit}</strong>
              </span>
              <span>
                Diterima: <strong className="font-mono tabular-nums text-brand-subtle-text">{selectedItem.receivedVolume} {selectedItem.unit}</strong>
              </span>
              <span>
                Sisa: <strong className="font-mono tabular-nums text-status-warning-text">{selectedItem.remainingVolume} {selectedItem.unit}</strong>
              </span>
            </div>
          )}

          {selectedItem && receivedVolume > selectedItem.remainingVolume && (
            <p className="text-[11px] text-status-danger-text flex items-center gap-1 tabular-nums">
              <AlertCircle className="w-3 h-3" strokeWidth={1.75} aria-hidden="true" /> Jumlah melebihi sisa pesanan ({selectedItem.remainingVolume}).
            </p>
          )}

          <div className="space-y-1">
            <label htmlFor={`${formId}-notes`} className="font-semibold text-ink-primary block">
              Catatan kondisi fisik dan pemeriksaan gudang
            </label>
            <Textarea
              id={`${formId}-notes`}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Contoh: Kemasan utuh dan sertifikat material terlampir"
              rows={2}
              className="text-xs resize-none"
            />
          </div>

          <div className="space-y-1">
            <label htmlFor={`${formId}-attachment`} className="font-semibold text-ink-primary block">
              Lampiran surat jalan atau tangkapan layar GR SAP (opsional)
            </label>
            <div className="flex items-center gap-2">
              <Input
                id={`${formId}-attachment`}
                value={attachmentName}
                onChange={(e) => setAttachmentName(e.target.value)}
                placeholder="Tautan berkas atau unggah ke penyimpanan proyek"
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
            disabled={isSubmitting || uploadingAttachment}
          >
            {isSubmitting ? "Menyimpan GR..." : "Simpan GR"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
