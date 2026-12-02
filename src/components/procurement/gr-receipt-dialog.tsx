"use client";

import React, { useState, useEffect } from "react";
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
import { useAppState } from "@/context/app-state-context";
import { PurchaseOrder } from "@/types";
import { toast } from "sonner";
import { PackageCheck, UploadCloud, AlertCircle, Loader2 } from "lucide-react";
import { generateNextDocNumber } from "@/lib/doc-number-utils";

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
  const { recordGoodsReceipt, grs, userProfile } = useAppState();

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
    if (open) {
      setGrNumber(generateNextDocNumber("GR", grs.map((g) => g.grNumber)));
      setReceiptDate(new Date().toISOString().split("T")[0]);
      setSelectedItemId(preselectedItemId || po.items[0]?.id || "");
      setReceivedVolume(0);
      setNotes("");
      setAttachmentName("");
    }
  }, [open, grs, po.items, preselectedItemId]);

  const selectedItem = po.items.find((it) => it.id === selectedItemId);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadingAttachment(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("projectId", po.projectId);

      const res = await fetch("/api/upload", {
        method: "POST",
        body: formData,
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast.error(json.error || "Gagal mengunggah lampiran GR ke Google Drive.");
        return;
      }

      setAttachmentName(
        json.data.webViewLink ||
          (json.data.fileId ? `/api/files/${json.data.fileId}/download` : json.data.fileName)
      );
      toast.success(`Berkas "${json.data.fileName}" berhasil diunggah ke Google Drive.`);
    } catch {
      toast.error("Gagal terhubung ke server saat mengunggah berkas.");
    } finally {
      setUploadingAttachment(false);
    }
  };

  const handleSubmit = async () => {
    if (!grNumber.trim()) {
      toast.error("Nomor GR wajib diisi");
      return;
    }
    if (!receiptDate) {
      toast.error("Tanggal terima fisik wajib diisi");
      return;
    }
    if (!selectedItem) {
      toast.error("Pilih item material yang diterima");
      return;
    }
    if (receivedVolume <= 0) {
      toast.error("Volume penerimaan harus lebih dari 0");
      return;
    }
    if (receivedVolume > selectedItem.remainingVolume) {
      toast.error(
        `Volume penerimaan (${receivedVolume}) melebihi sisa pesanan (${selectedItem.remainingVolume})`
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
        notes: notes.trim() || `Penerimaan fisik material ${selectedItem.materialName} di gudang estate`,
        attachmentName: attachmentName.trim() || undefined,
        recordedBy: userProfile?.fullName || "",
      });

      if (!ok) return;

      toast.success(
        `Penerimaan ${receivedVolume} ${selectedItem.unit} material berhasil dicatat! Sisa diperbarui.`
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
          <DialogTitle className="flex items-center gap-2 text-base">
            <PackageCheck className="w-4 h-4 text-brand-subtle-text shrink-0" strokeWidth={1.75} aria-hidden="true" />
            Catat Penerimaan Barang (Goods Receipt)
          </DialogTitle>
          <DialogDescription className="text-xs">
            Pencatatan parsial atau penuh material PO {po.poNumber} dari {po.supplierName}.
          </DialogDescription>
        </DialogHeader>

        <DialogBody className="space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="font-semibold text-ink-primary block">
                Nomor Dokumen GR <span className="text-status-danger-text">*</span>
              </label>
              <Input
                value={grNumber}
                onChange={(e) => setGrNumber(e.target.value)}
                placeholder="GR-2026-..."
                className="h-9 font-mono text-xs"
              />
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-ink-primary block">Tanggal Terima Fisik</label>
              <Input
                type="date"
                value={receiptDate}
                onChange={(e) => setReceiptDate(e.target.value)}
                className="h-9 text-xs font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
            <div className="space-y-1">
              <label className="font-semibold text-ink-primary block">
                Pilih Item Material PO <span className="text-status-danger-text">*</span>
              </label>
              <SearchableSelect
                value={selectedItemId}
                onValueChange={setSelectedItemId}
                placeholder="Pilih item..."
                searchPlaceholder="Cari item material..."
                options={po.items.map((it) => ({
                  value: it.id,
                  label: it.materialName,
                  subLabel: `Sisa: ${it.remainingVolume} ${it.unit} dari ${it.volume} ${it.unit}`,
                }))}
              />
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-ink-primary block">
                Kuantitas Diterima ({selectedItem?.unit || "Unit"}) <span className="text-status-danger-text">*</span>
              </label>
              <Input
                type="number"
                min="1"
                max={selectedItem?.remainingVolume || 9999}
                value={receivedVolume || ""}
                onChange={(e) => setReceivedVolume(Number(e.target.value))}
                placeholder="Masukkan jumlah diterima..."
                className="h-9 font-mono font-bold text-sm"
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
            <p className="text-[11px] text-status-danger-text flex items-center gap-1">
              <AlertCircle className="w-3 h-3" strokeWidth={1.75} aria-hidden="true" /> Melebihi sisa pemesanan ({selectedItem.remainingVolume})
            </p>
          )}

          <div className="space-y-1">
            <label className="font-semibold text-ink-primary block">
              Catatan Kondisi Fisik / Hasil Pemeriksaan Gudang
            </label>
            <Textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Kondisi kemasan utuh, sertifikat mill sheet terlampir..."
              rows={2}
              className="text-xs resize-none"
            />
          </div>

          <div className="space-y-1">
            <label className="font-semibold text-ink-primary block">
              Lampiran Surat Jalan / Screenshot GR SAP (Opsional)
            </label>
            <div className="flex items-center gap-2">
              <Input
                value={attachmentName}
                onChange={(e) => setAttachmentName(e.target.value)}
                placeholder="Tautan Google Drive atau nama berkas"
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
            disabled={isSubmitting || uploadingAttachment}
          >
            {isSubmitting ? "Menyimpan..." : "Konfirmasi Simpan GR"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
