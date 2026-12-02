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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAppState } from "@/context/app-state-context";
import { Project, PurchaseOrder, GoodsHandoverStatus } from "@/types";
import { toast } from "sonner";
import { FileCheck, UploadCloud, CheckCircle2, Check, Clock } from "lucide-react";
import { formatIDR } from "@/lib/utils";
import { generateNextDocNumber } from "@/lib/doc-number-utils";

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
  const { recordGoodsHandover, goodsHandovers, userProfile, suppliers } = useAppState();

  const [handoverNumber, setHandoverNumber] = useState(
    `BAST-2026-00${20 + goodsHandovers.length}`
  );
  const [handoverDate, setHandoverDate] = useState(
    new Date().toISOString().split("T")[0]
  );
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
    if (open) {
      setHandoverNumber(
        generateNextDocNumber("BAST", goodsHandovers.map((h) => h.handoverNumber))
      );
      setHandoverDate(new Date().toISOString().split("T")[0]);
      setReceiverName(userProfile?.fullName || "");
      setReceiverJabatan(userProfile?.role || "");
      setGiverCompany(po.supplierName);

      const sup = suppliers.find((s) => s.id === po.supplierId || s.name === po.supplierName);
      setGiverName(sup?.contactPerson || "");
      setNotes("");
      setAttachmentName("");
    }
  }, [open, goodsHandovers, userProfile?.fullName, userProfile?.role, po, suppliers]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadingAttachment(true);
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
        toast.error(json.error || "Gagal mengunggah dokumen BAST ke Google Drive.");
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
    if (!handoverNumber.trim()) {
      toast.error("Nomor BAST wajib diisi");
      return;
    }
    if (!handoverDate) {
      toast.error("Tanggal serah terima wajib diisi");
      return;
    }
    if (!receiverName.trim() || !giverName.trim()) {
      toast.error("Nama pihak penyerah dan penerima wajib diisi");
      return;
    }
    if (!notes.trim()) {
      toast.error("Catatan pemeriksaan kondisi dan fungsi barang wajib diisi");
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
        `Berita Acara Serah Terima ${handoverNumber.trim()} untuk PO ${po.poNumber} berhasil dicatat!`
      );
      onOpenChange(false);
      setNotes("");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent scrollable className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base font-semibold">
            <FileCheck className="w-4 h-4 text-brand-subtle-text shrink-0" strokeWidth={1.75} aria-hidden="true" />
            Catat Berita Acara Serah Terima (BAST Formal)
          </DialogTitle>
          <DialogDescription className="text-xs">
            Pencatatan penyerahan resmi barang pesanan antara vendor penyedia dan pihak kebun.
          </DialogDescription>
        </DialogHeader>

        <DialogBody className="space-y-3 text-xs">
          {/* PO Target Info Strip */}
          <div className="px-3 py-2 rounded-md border border-brand-border bg-brand-subtle flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="space-y-0.5">
              <div className="font-semibold text-brand-subtle-text font-mono tabular-nums">
                PO: {po.poNumber} <span className="font-normal text-ink-secondary">(Ref PR: {po.relatedPrNumber})</span>
              </div>
              <div className="text-[11px] text-ink-secondary tabular-nums">
                {po.supplierName} | {po.items.length} Item | GR Gudang: {po.receiptProgressPercent}%
              </div>
            </div>
            <span className="font-mono tabular-nums font-bold text-brand-subtle-text">
              {formatIDR(po.poValue)}
            </span>
          </div>

          {/* Grid 3 Kolom: Nomor BAST, Tanggal & Status */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1">
              <label className="font-semibold text-ink-primary block">
                Nomor Dokumen BAST <span className="text-status-danger-text">*</span>
              </label>
              <Input
                value={handoverNumber}
                onChange={(e) => setHandoverNumber(e.target.value)}
                className="h-9 text-xs font-mono font-bold text-brand-subtle-text"
              />
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-ink-primary block">
                Tanggal Serah Terima <span className="text-status-danger-text">*</span>
              </label>
              <Input
                type="date"
                value={handoverDate}
                onChange={(e) => setHandoverDate(e.target.value)}
                className="h-9 text-xs font-mono"
              />
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-ink-primary block">
                Status Kesepakatan <span className="text-status-danger-text">*</span>
              </label>
              <Select
                value={status}
                onValueChange={(val: GoodsHandoverStatus) => setStatus(val)}
              >
                <SelectTrigger className="h-9 text-xs font-semibold">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="COMPLETED" className="text-status-success-text font-semibold">
                    <span className="flex items-center gap-1.5">
                      <Check className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                      <span>COMPLETED (Diterima Baik)</span>
                    </span>
                  </SelectItem>
                  <SelectItem value="PENDING" className="text-status-warning-text font-semibold">
                    <span className="flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                      <span>PENDING (Uji Coba / Penyesuaian)</span>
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
                <span>Pihak Penyerah (Vendor)</span>
                <span className="text-[10px] text-ink-muted font-normal">Pihak 1</span>
              </div>
              <div className="space-y-2">
                <div>
                  <label className="text-[11px] font-medium text-ink-secondary block mb-0.5">
                    Nama Penanggung Jawab <span className="text-status-danger-text">*</span>
                  </label>
                  <Input
                    value={giverName}
                    onChange={(e) => setGiverName(e.target.value)}
                    placeholder="Nama perwakilan vendor"
                    className="h-8 text-xs bg-surface"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-medium text-ink-secondary block mb-0.5">
                    Perusahaan / Ekspedisi
                  </label>
                  <Input
                    value={giverCompany}
                    onChange={(e) => setGiverCompany(e.target.value)}
                    className="h-8 text-xs bg-surface"
                  />
                </div>
              </div>
            </div>

            <div className="p-2.5 rounded-md border border-line-subtle bg-sidebar space-y-2">
              <div className="font-semibold text-xs text-ink-primary flex items-center justify-between">
                <span>Pihak Penerima (Kebun)</span>
                <span className="text-[10px] text-ink-muted font-normal">Pihak 2</span>
              </div>
              <div className="space-y-2">
                <div>
                  <label className="text-[11px] font-medium text-ink-secondary block mb-0.5">
                    Nama Penerima <span className="text-status-danger-text">*</span>
                  </label>
                  <Input
                    value={receiverName}
                    onChange={(e) => setReceiverName(e.target.value)}
                    className="h-8 text-xs bg-surface"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-medium text-ink-secondary block mb-0.5">
                    Jabatan Penerima
                  </label>
                  <Input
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
            <label className="font-semibold text-ink-primary block">
              Catatan Kondisi Barang &amp; Hasil Uji Fisik Lapangan <span className="text-status-danger-text">*</span>
            </label>
            <Textarea
              rows={2}
              placeholder="Catat kondisi fisik barang (bebas cacat, kemasan utuh, sertifikasi sesuai) dan hasil pengujian lapangan bila ada..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="text-xs resize-none"
            />
          </div>

          {/* Berkas Scan Dokumen BAST */}
          <div className="space-y-1">
            <label className="font-semibold text-ink-primary block">
              Lampiran Dokumen BAST Bertanda Tangan (Opsional)
            </label>
            <div className="flex gap-2">
              <Input
                placeholder="Tautan Google Drive atau nama berkas BAST"
                value={attachmentName}
                onChange={(e) => setAttachmentName(e.target.value)}
                className="h-8 text-xs font-mono"
              />
              <label className="h-8 px-3 rounded-md border border-line bg-surface hover:bg-surface-hover focus-within:ring-2 focus-within:ring-[var(--focus-ring)] focus-within:ring-offset-1 text-xs font-medium flex items-center justify-center cursor-pointer shrink-0 gap-1 text-ink-primary">
                <UploadCloud className="w-3.5 h-3.5 text-brand-subtle-text" strokeWidth={1.75} aria-hidden="true" />
                <span>{uploadingAttachment ? "Mengunggah..." : "Unggah"}</span>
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
          <Button
            variant="outline"
            size="sm"
            onClick={() => onOpenChange(false)}
            disabled={isSubmitting}
            className="text-xs"
          >
            Batal
          </Button>
          <Button
            size="sm"
            onClick={handleSubmit}
            disabled={isSubmitting || uploadingAttachment}
            className="text-xs gap-1"
          >
            <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
            {isSubmitting ? "Menyimpan..." : "Simpan Berita Acara (BAST)"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
