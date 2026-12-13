"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useProjectsWorkflowState } from "@/context/domains/projects-workflow-context";
import { useMasterDataState } from "@/context/domains/master-data-context";
import { findMatchingApprovalTier } from "@/lib/approval-matrix-utils";
import { formatIDR } from "@/lib/utils";
import { getTodayWibDateKey } from "@/lib/wib-date";
import { Project } from "@/types";
import { AlertCircle, FilePlus2, Send } from "lucide-react";
import { toast } from "sonner";

interface AFCECreateDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  project: Project;
}

export function AFCECreateDialog({
  open,
  onOpenChange,
  project,
}: AFCECreateDialogProps) {
  const { createAfce, afces } = useProjectsWorkflowState();
  const { approvalMatrix } = useMasterDataState();

  const formId = useId();
  const prevOpenRef = useRef(false);
  const prevProjectIdRef = useRef("");

  const [afceNumber, setAfceNumber] = useState("");
  const [value, setValue] = useState("250000000");
  const [sapDocNumber, setSapDocNumber] = useState("");
  const [sapScreenshotPlaceholder, setSapScreenshotPlaceholder] = useState("");
  const [status, setStatus] = useState<"Draft" | "Pending Approval">("Pending Approval");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      prevOpenRef.current = false;
      prevProjectIdRef.current = "";
      return;
    }

    if (prevOpenRef.current && prevProjectIdRef.current === project.id) {
      return;
    }

    prevOpenRef.current = true;
    prevProjectIdRef.current = project.id;

    const year = getTodayWibDateKey().slice(0, 4);
    const seq = String(afces.length + 1).padStart(4, "0");
    setAfceNumber(`AFCE-${year}-${seq}`);
    setValue(project.afceValue > 0 ? String(project.afceValue) : "250000000");
    setSapDocNumber("");
    setSapScreenshotPlaceholder("");
    setStatus("Pending Approval");
    setError(null);
  }, [open, afces.length, project.afceValue, project.id]);

  const handleDialogOpenChange = (nextOpen: boolean) => {
    if (!nextOpen && isSubmitting) return;
    onOpenChange(nextOpen);
  };

  const numericValue = Number(value);
  const matchedTier = findMatchingApprovalTier(
    Number.isFinite(numericValue) && numericValue > 0 ? numericValue : 0,
    approvalMatrix
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    if (!afceNumber.trim() || afceNumber.trim().length < 3) {
      setError("Nomor dokumen AFCE minimal 3 karakter.");
      return;
    }
    if (!Number.isFinite(numericValue) || numericValue <= 0) {
      setError("Nilai anggaran AFCE harus lebih besar dari Rp0.");
      return;
    }

    setIsSubmitting(true);
    try {
      const ok = await createAfce({
        projectId: project.id,
        afceNumber: afceNumber.trim(),
        value: numericValue,
        status,
        sapDocNumber: sapDocNumber.trim() || undefined,
        sapScreenshotPlaceholder: sapScreenshotPlaceholder.trim() || undefined,
      });
      if (!ok) {
        setError("Dokumen AFCE belum bisa disimpan. Periksa data lalu coba lagi.");
        return;
      }
      toast.success(`Dokumen AFCE ${afceNumber.trim()} sudah dicatat.`);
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
            <FilePlus2 className="w-4 h-4 text-brand-subtle-text shrink-0" strokeWidth={1.75} aria-hidden="true" />
            Buat dokumen AFCE baru
          </DialogTitle>
          <DialogDescription className="text-xs">
            Catat pengajuan AFCE baru atau pengajuan ulang untuk proyek{" "}
            <span className="font-mono tabular-nums">{project.code}</span> ({project.name}).
          </DialogDescription>
        </DialogHeader>

        <form id={`${formId}-form`} onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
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
                  placeholder="Contoh: AFCE-2026-0126"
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
              {numericValue > 0 && (
                <div className="mt-1 flex flex-wrap items-center justify-between gap-1 text-[11px]">
                  <span className="text-ink-muted font-mono tabular-nums">
                    Terbaca: <strong className="text-ink-primary">{formatIDR(numericValue)}</strong>
                  </span>
                  {matchedTier && (
                    <span className="text-brand-subtle-text bg-brand-subtle px-2 py-0.5 rounded text-[10px] font-semibold border border-brand-border">
                      SOP: {matchedTier.tierName} ({(matchedTier.levels.filter(Boolean) as string[]).length} tingkat)
                    </span>
                  )}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label htmlFor={`${formId}-status`} className="font-semibold text-ink-primary block">
                  Status awal pengajuan
                </label>
                <Select
                  value={status}
                  onValueChange={(v) => setStatus(v as "Draft" | "Pending Approval")}
                >
                  <SelectTrigger id={`${formId}-status`} className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Pending Approval">Ajukan langsung (menunggu persetujuan)</SelectItem>
                    <SelectItem value="Draft">Simpan sebagai draf</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <label htmlFor={`${formId}-evidence`} className="font-semibold text-ink-primary block">
                  Tautan atau nama bukti SAP
                </label>
                <Input
                  id={`${formId}-evidence`}
                  value={sapScreenshotPlaceholder}
                  onChange={(e) => setSapScreenshotPlaceholder(e.target.value)}
                  placeholder="Contoh: tautan berkas bukti SAP"
                  className="h-9 text-xs font-mono"
                />
              </div>
            </div>
          </DialogBody>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isSubmitting}
              onClick={() => handleDialogOpenChange(false)}
            >
              Batal
            </Button>
            <Button type="submit" size="sm" isLoading={isSubmitting} className="gap-1.5 font-semibold">
              <Send className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
              {isSubmitting ? "Menyimpan AFCE..." : "Simpan dokumen AFCE"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
