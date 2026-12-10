"use client";

import React, { useState, useEffect, useMemo } from "react";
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
import { filterWorkItemsForPr } from "@/lib/work-item-progress-utils";
import { Project, PRType } from "@/types";
import { toast } from "sonner";
import { FilePlus2, UploadCloud, Loader2 } from "lucide-react";
import { generateNextDocNumber } from "@/lib/doc-number-utils";
import { uploadFileToApi } from "@/lib/upload-client";

interface PRRecordDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  project: Project;
}

export function PRRecordDialog({ open, onOpenChange, project }: PRRecordDialogProps) {
  const { createPr, prs } = useAppState();

  const [prNumber, setPrNumber] = useState("");
  const [sapPrNumber, setSapPrNumber] = useState("");
  const [releaseDate, setReleaseDate] = useState("");
  const [poDeadlineDate, setPoDeadlineDate] = useState("");
  const [workItemId, setWorkItemId] = useState("");
  const [prType, setPrType] = useState<PRType>("Material");
  const [description, setDescription] = useState("");
  const [attachmentName, setAttachmentName] = useState("");
  const [uploadingAttachment, setUploadingAttachment] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const eligibleWorkItems = useMemo(
    () => filterWorkItemsForPr(project.workItems),
    [project.workItems]
  );

  useEffect(() => {
    if (open) {
      setPrNumber(generateNextDocNumber("PR", prs.map((p) => p.prNumber)));
      setSapPrNumber(`10045${String(9700 + prs.length)}`);
      setReleaseDate(new Date().toISOString().split("T")[0]);
      setPoDeadlineDate("");
      setWorkItemId(eligibleWorkItems[0]?.id || "");
      setPrType("Material");
      setDescription("");
      setAttachmentName("");
    }
  }, [open, prs, eligibleWorkItems]);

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
      toast.success(`Berkas "${result.data.fileName}" berhasil diunggah ke Google Drive.`);
    } finally {
      setUploadingAttachment(false);
      e.target.value = "";
    }
  };

  const handleSubmit = async () => {
    if (!prNumber.trim() || !sapPrNumber.trim()) {
      toast.error("Isi nomor PR dan nomor dokumen SAP terlebih dahulu.");
      return;
    }
    if (!releaseDate) {
      toast.error("Isi tanggal persetujuan dan rilis PR terlebih dahulu.");
      return;
    }
    if (!workItemId) {
      toast.error("Pilih item pekerjaan untuk PR ini.");
      return;
    }

    const selectedWi = eligibleWorkItems.find((w) => w.id === workItemId);
    if (!selectedWi) {
      toast.error("Item pekerjaan untuk PR ini tidak ditemukan. Pilih item di luar tahap pelaksanaan fisik.");
      return;
    }

    setIsSubmitting(true);
    try {
      const ok = await createPr({
        prNumber: prNumber.trim(),
        sapPrNumber: sapPrNumber.trim(),
        projectId: project.id,
        projectCode: project.code,
        workItemId,
        workItemName: selectedWi.name,
        releaseDate,
        poDeadlineDate: poDeadlineDate.trim() || null,
        prType,
        description: description.trim() || `Pengadaan untuk ${selectedWi.name}`,
        status: "Released",
        linkedPoCount: 0,
        attachmentName: attachmentName.trim() || undefined,
      });

      if (!ok) return;

      toast.success(`PR ${prNumber.trim()} berhasil dicatat.`);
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
            <FilePlus2 className="w-4 h-4 text-status-info-text shrink-0" strokeWidth={1.75} aria-hidden="true" />
            Catat rilis Purchase Requisition (PR)
          </DialogTitle>
          <DialogDescription className="text-xs">
            Catat nomor PR dan nomor reservasi SAP untuk proyek {project.code}.
          </DialogDescription>
        </DialogHeader>

        <DialogBody className="space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="font-semibold text-ink-primary block">
                Nomor PR internal <span className="text-status-danger-text">*</span>
              </label>
              <Input
                value={prNumber}
                onChange={(e) => setPrNumber(e.target.value)}
                placeholder="Contoh: PR-2026-001"
                className="h-9 text-xs font-mono"
              />
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-ink-primary block">
                Nomor SAP PR <span className="text-status-danger-text">*</span>
              </label>
              <Input
                value={sapPrNumber}
                onChange={(e) => setSapPrNumber(e.target.value)}
                placeholder="Contoh: 100459701"
                className="h-9 text-xs font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1">
              <label htmlFor="pr-release-date" className="font-semibold text-ink-primary block">
                Tanggal persetujuan dan rilis PR <span className="text-status-danger-text">*</span>
              </label>
              <Input
                id="pr-release-date"
                type="date"
                value={releaseDate}
                onChange={(e) => setReleaseDate(e.target.value)}
                className="h-9 text-xs font-mono tabular-nums"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="pr-po-deadline" className="font-semibold text-ink-primary block">
                Tenggat PO (opsional)
              </label>
              <Input
                id="pr-po-deadline"
                type="date"
                value={poDeadlineDate}
                onChange={(e) => setPoDeadlineDate(e.target.value)}
                className="h-9 text-xs font-mono tabular-nums"
              />
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-ink-primary block">Tipe PR</label>
              <SearchableSelect
                value={prType}
                onValueChange={(val) => setPrType(val as PRType)}
                options={[
                  { value: "Material", label: "Material" },
                  { value: "Service", label: "Jasa" },
                ]}
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="font-semibold text-ink-primary block">
              Item pekerjaan WBS <span className="text-status-danger-text">*</span>
            </label>
            {eligibleWorkItems.length > 0 ? (
              <SearchableSelect
                value={workItemId}
                onValueChange={setWorkItemId}
                placeholder="Pilih item pekerjaan"
                searchPlaceholder="Cari nama item pekerjaan"
                options={eligibleWorkItems.map((wi) => ({
                  value: wi.id,
                  label: wi.name,
                  subLabel: `Bobot: ${wi.weight}% | ${wi.phase}`,
                }))}
              />
            ) : (
              <div className="px-3 py-2 rounded-md border bg-status-warning-bg border-status-warning-border text-status-warning-text text-[11px]">
                Proyek ini belum memiliki item pekerjaan pengadaan barang atau persiapan. Item pelaksanaan fisik dikelola di jalur jasa (USPK).
              </div>
            )}
          </div>

          <div className="space-y-1">
            <label className="font-semibold text-ink-primary block">Uraian kebutuhan PR</label>
            <Textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Contoh: Pengadaan sirtu 200 m3 untuk pengerasan jalan blok"
              rows={2}
              className="text-xs resize-none"
            />
          </div>

          <div className="space-y-1">
            <label className="font-semibold text-ink-primary block">
              Lampiran tangkapan layar SAP atau dokumen pendukung (opsional)
            </label>
            <div className="flex items-center gap-2">
              <Input
                value={attachmentName}
                onChange={(e) => setAttachmentName(e.target.value)}
                placeholder="Contoh: https://drive.google.com/... atau nama berkas"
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
            disabled={isSubmitting || uploadingAttachment || eligibleWorkItems.length === 0}
          >
            {isSubmitting ? "Menyimpan PR..." : "Simpan rilis PR"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
