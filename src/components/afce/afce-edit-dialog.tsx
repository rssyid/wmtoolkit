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
import { AFCEDocument } from "@/types";
import { useProjectsWorkflowState } from "@/context/domains/projects-workflow-context";
import { useMasterDataState } from "@/context/domains/master-data-context";
import { formatIDR } from "@/lib/utils";
import { findMatchingApprovalTier } from "@/lib/approval-matrix-utils";
import { toast } from "sonner";
import { FileEdit, Send, Save, AlertCircle } from "lucide-react";

interface AFCEEditDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  afce: AFCEDocument;
}

export function AFCEEditDialog({
  open,
  onOpenChange,
  afce,
}: AFCEEditDialogProps) {
  const { updateAfceDocument, submitAfceApproval } = useProjectsWorkflowState();
  const { approvalMatrix } = useMasterDataState();

  const formId = useId();
  const prevOpenRef = useRef(false);
  const prevAfceIdRef = useRef("");

  const [afceNumber, setAfceNumber] = useState(afce.afceNumber);
  const [value, setValue] = useState(afce.value.toString());
  const [sapDocNumber, setSapDocNumber] = useState(afce.sapDocNumber || "");
  const [sapScreenshotPlaceholder, setSapScreenshotPlaceholder] = useState(
    afce.sapScreenshotPlaceholder || ""
  );
  const [note, setNote] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const matchedTier = findMatchingApprovalTier(Number(value) || 0, approvalMatrix);

  useEffect(() => {
    if (!open) {
      prevOpenRef.current = false;
      prevAfceIdRef.current = "";
      return;
    }

    if (prevOpenRef.current && prevAfceIdRef.current === afce.id) {
      return;
    }

    prevOpenRef.current = true;
    prevAfceIdRef.current = afce.id;

    setAfceNumber(afce.afceNumber);
    setValue(afce.value.toString());
    setSapDocNumber(afce.sapDocNumber || "");
    setSapScreenshotPlaceholder(afce.sapScreenshotPlaceholder || "");
    setNote("");
    setError(null);
  }, [open, afce]);

  const handleDialogOpenChange = (nextOpen: boolean) => {
    if (!nextOpen && isSubmitting) return;
    onOpenChange(nextOpen);
  };

  const handleSave = async (submitForApproval: boolean = false) => {
    if (isSubmitting) return;
    if (!afceNumber.trim()) {
      setError("Isi nomor dokumen AFCE terlebih dahulu.");
      return;
    }

    const numValue = Number(value);
    if (isNaN(numValue) || numValue <= 0) {
      setError("Nilai anggaran AFCE harus lebih besar dari Rp0.");
      return;
    }

    setIsSubmitting(true);
    try {
      const updated = await updateAfceDocument(afce.id, {
        afceNumber: afceNumber.trim(),
        value: numValue,
        sapDocNumber: sapDocNumber.trim() || undefined,
        sapScreenshotPlaceholder: sapScreenshotPlaceholder.trim() || undefined,
      });

      if (!updated) {
        setError("Perubahan dokumen AFCE belum bisa disimpan. Silakan coba lagi.");
        return;
      }

      if (submitForApproval) {
        const submitted = await submitAfceApproval(
          afce.id,
          note.trim() || "Pengajuan persetujuan AFCE oleh tim teknis kebun."
        );
        if (!submitted) {
          setError("Data AFCE sudah tersimpan, tetapi pengajuan persetujuan gagal. Coba ajukan ulang.");
          return;
        }
        toast.success(
          "Dokumen AFCE sudah diperbarui dan diajukan ke Level 1."
        );
      } else {
        toast.success("Perubahan dokumen AFCE sudah disimpan.");
      }

      onOpenChange(false);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleDialogOpenChange}>
      <DialogContent scrollable className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <FileEdit className="w-4 h-4 text-brand-subtle-text shrink-0" strokeWidth={1.75} aria-hidden="true" />
            Ubah data dokumen AFCE
          </DialogTitle>
          <DialogDescription className="text-xs">
            Perbarui nomor dokumen AFCE, nilai anggaran, atau nomor referensi SAP ERP untuk proyek {afce.projectName}.
          </DialogDescription>
        </DialogHeader>

        <DialogBody className="space-y-3 text-xs">
          {error && (
            <div role="alert" className="p-2.5 rounded-md bg-status-danger-bg border border-status-danger-border text-status-danger-text flex items-center gap-2 text-xs">
              <AlertCircle className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor={`${formId}-number`} className="font-semibold text-ink-primary block">
                Nomor dokumen AFCE <span className="text-status-danger-text">*</span>
              </label>
              <Input
                id={`${formId}-number`}
                value={afceNumber}
                onChange={(e) => {
                  setAfceNumber(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="Contoh: AFCE-2026-0125"
                className="h-9 text-xs font-mono tabular-nums"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor={`${formId}-sap`} className="font-semibold text-ink-primary block">
                Nomor referensi SAP ERP
              </label>
              <Input
                id={`${formId}-sap`}
                value={sapDocNumber}
                onChange={(e) => setSapDocNumber(e.target.value)}
                placeholder="Contoh: AFCE-SAP-9901428"
                className="h-9 text-xs font-mono tabular-nums"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label htmlFor={`${formId}-value`} className="font-semibold text-ink-primary block">
              Nilai anggaran investasi (Rp) <span className="text-status-danger-text">*</span>
            </label>
            <Input
              id={`${formId}-value`}
              type="number"
              value={value}
              onChange={(e) => {
                setValue(e.target.value);
                if (error) setError(null);
              }}
              placeholder="Contoh: 420000000"
              className="h-9 text-xs font-mono tabular-nums"
            />
            {Number(value) > 0 && (
              <div className="mt-1 flex flex-wrap items-center justify-between gap-1 text-[11px]">
                <span className="text-ink-muted font-mono tabular-nums">
                  Terbaca: <strong className="font-semibold text-ink-primary">{formatIDR(Number(value))}</strong>
                </span>
                {matchedTier && (
                  <span className="text-brand-subtle-text bg-brand-subtle px-2 py-0.5 rounded text-[10px] font-semibold border border-brand-border">
                    SOP: {matchedTier.tierName} ({(matchedTier.levels.filter(Boolean) as string[]).length} tingkat)
                  </span>
                )}
              </div>
            )}
          </div>

          <div className="space-y-1">
            <label htmlFor={`${formId}-evidence`} className="font-semibold text-ink-primary block">
              Tautan atau nama berkas bukti SAP
            </label>
            <Input
              id={`${formId}-evidence`}
              value={sapScreenshotPlaceholder}
              onChange={(e) => setSapScreenshotPlaceholder(e.target.value)}
              placeholder="Contoh: tautan berkas bukti SAP"
              className="h-9 text-xs font-mono"
            />
          </div>

          {afce.status === "Draft" && (
            <div className="space-y-1">
              <label htmlFor={`${formId}-note`} className="font-semibold text-ink-primary block">
                Catatan pengajuan (opsional)
              </label>
              <Textarea
                id={`${formId}-note`}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Contoh: Pengajuan ulang setelah penyesuaian volume pekerjaan"
                rows={2}
                className="text-xs resize-none"
              />
            </div>
          )}
        </DialogBody>

        <DialogFooter>
          <Button variant="outline" size="sm" disabled={isSubmitting} onClick={() => handleDialogOpenChange(false)}>
            Batal
          </Button>

          <Button
            size="sm"
            isLoading={isSubmitting}
            disabled={isSubmitting}
            onClick={() => handleSave(false)}
            className="gap-1.5"
          >
            <Save className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" /> Simpan perubahan
          </Button>

          {afce.status === "Draft" && (
            <Button
              size="sm"
              variant="outline"
              disabled={isSubmitting}
              onClick={() => handleSave(true)}
              className="gap-1.5 border-status-info-border bg-status-info-bg text-status-info-text hover:opacity-90 font-semibold"
            >
              <Send className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" /> Simpan dan ajukan AFCE
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
