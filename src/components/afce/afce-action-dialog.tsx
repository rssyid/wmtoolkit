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
import { useProjectsWorkflowState } from "@/context/domains/projects-workflow-context";
import { useUserUiState } from "@/context/domains/user-ui-context";
import { AFCEApprovalLevelItem, AFCEDocument } from "@/types";
import { formatIDDate } from "@/lib/utils";
import { getTodayWibDateKey } from "@/lib/wib-date";
import { uploadFileToApi } from "@/lib/upload-client";
import { toast } from "sonner";
import { ShieldCheck, Calendar, AlertTriangle, CheckCircle2, UploadCloud, Loader2 } from "lucide-react";

interface AFCEActionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  afce: AFCEDocument;
  targetLevelItem?: AFCEApprovalLevelItem;
  initialAction?: "Approve" | "Revise" | "Reject";
}

export function AFCEActionDialog({
  open,
  onOpenChange,
  afce,
  targetLevelItem,
  initialAction = "Approve",
}: AFCEActionDialogProps) {
  const { processAfceAction } = useProjectsWorkflowState();
  const { userProfile } = useUserUiState();

  // Find active level
  const activeLevelItem =
    targetLevelItem ||
    (afce.approvalMatrixLevels &&
      afce.approvalMatrixLevels.find((l) => l.status === "Pending")) ||
    (afce.approvalMatrixLevels && afce.approvalMatrixLevels[afce.currentLevel - 1]);

  const levelNum = activeLevelItem ? activeLevelItem.level : afce.currentLevel;
  const defaultRole = activeLevelItem ? activeLevelItem.label : afce.currentApproverRole;

  const formId = useId();
  const prevOpenRef = useRef(false);
  const prevTargetKeyRef = useRef("");

  const [action, setAction] = useState<"Approve" | "Revise" | "Reject">(initialAction);
  const [approvalDate, setApprovalDate] = useState(() => getTodayWibDateKey());
  const [note, setNote] = useState("");
  const [approverName, setApproverName] = useState(userProfile?.fullName || "");
  const [approverRole, setApproverRole] = useState(defaultRole);
  const [sapDocNumber, setSapDocNumber] = useState(afce.sapDocNumber || "");
  const [sapEvidenceUrl, setSapEvidenceUrl] = useState(
    afce.sapScreenshotPlaceholder || ""
  );
  const [uploadingEvidence, setUploadingEvidence] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadingEvidence(true);
    try {
      const result = await uploadFileToApi({ file, projectId: afce.projectId });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }

      setSapEvidenceUrl(
        result.data.webViewLink ||
          (result.data.fileId ? `/api/files/${result.data.fileId}/download` : result.data.fileName)
      );
      toast.success(`Berkas "${result.data.fileName}" sudah diunggah ke penyimpanan proyek.`);
    } finally {
      setUploadingEvidence(false);
      e.target.value = "";
    }
  };

  useEffect(() => {
    if (!open) {
      prevOpenRef.current = false;
      prevTargetKeyRef.current = "";
      return;
    }

    const targetKey = `${afce.id}:${levelNum}:${initialAction}`;
    if (prevOpenRef.current && prevTargetKeyRef.current === targetKey) {
      return;
    }

    prevOpenRef.current = true;
    prevTargetKeyRef.current = targetKey;

    setAction(initialAction);
    setApprovalDate(getTodayWibDateKey());
    setNote("");
    setError(null);

    const targetRole = activeLevelItem ? activeLevelItem.label : afce.currentApproverRole;
    // Default nama & jabatan pejabat dari profil pengguna yang masuk
    setApproverName(userProfile?.fullName || "");
    setApproverRole(targetRole);

    setSapDocNumber(afce.sapDocNumber || "");
    setSapEvidenceUrl(afce.sapScreenshotPlaceholder || "");
  }, [open, initialAction, activeLevelItem, afce, levelNum, userProfile?.fullName]);

  const handleDialogOpenChange = (nextOpen: boolean) => {
    if (!nextOpen && (isSubmitting || uploadingEvidence)) return;
    onOpenChange(nextOpen);
  };

  const handleSubmit = async () => {
    if (isSubmitting || uploadingEvidence) return;
    if (!approvalDate) {
      setError("Isi tanggal persetujuan SAP terlebih dahulu.");
      return;
    }
    if (!approverName.trim()) {
      setError("Isi nama pejabat penyetuju terlebih dahulu.");
      return;
    }
    if (!note.trim()) {
      setError("Isi catatan atau alasan keputusan terlebih dahulu.");
      return;
    }

    const targetLevelIndex = activeLevelItem ? activeLevelItem.level - 1 : afce.currentLevel - 1;
    setIsSubmitting(true);
    try {
      const ok = await processAfceAction(
        afce.id,
        action,
        note.trim(),
        approverName.trim(),
        approverRole,
        approvalDate,
        sapDocNumber.trim() || undefined,
        sapEvidenceUrl.trim() || undefined,
        targetLevelIndex
      );

      if (!ok) {
        setError("Persetujuan AFCE belum bisa dicatat. Periksa hak akses dan kelengkapan data, lalu coba lagi.");
        return;
      }

      const actionText =
        action === "Approve"
          ? "disetujui"
          : action === "Revise"
          ? "diminta revisi"
          : "ditolak";

      toast.success(
        `Catatan persetujuan Level ${levelNum} (${approverRole}) dengan hasil ${actionText} pada ${formatIDDate(
          approvalDate
        )} sudah disimpan.`
      );

      setNote("");
      setError(null);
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
            <ShieldCheck className="w-4 h-4 text-brand-subtle-text shrink-0" strokeWidth={1.75} aria-hidden="true" />
            Catat hasil persetujuan SAP
          </DialogTitle>
          <DialogDescription className="text-xs">
            <span className="font-mono tabular-nums">{afce.afceNumber}</span> | Proyek: {afce.projectName}
          </DialogDescription>
        </DialogHeader>

        <DialogBody className="space-y-3 text-xs">
          {error && (
            <div role="alert" className="p-2.5 rounded-md bg-status-danger-bg border border-status-danger-border text-status-danger-text flex items-center gap-2 text-xs">
              <AlertTriangle className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {/* Level Info & Action Choice */}
          <div className="px-3 py-2 rounded-md bg-sidebar border border-line-subtle flex items-center justify-between text-xs">
            <div>
              <span className="text-[10px] font-bold text-ink-muted uppercase tracking-wider block">
                Tingkat persetujuan
              </span>
              <span className="font-semibold text-ink-primary">
                Level {levelNum}: {defaultRole}
              </span>
            </div>
            <span className="text-[11px] font-mono tabular-nums font-bold text-ink-secondary bg-surface px-2 py-0.5 rounded border border-line-subtle">
              WBS SAP
            </span>
          </div>

          <div className="space-y-1">
            <span id={`${formId}-decision-label`} className="font-semibold text-ink-primary block">
              Keputusan persetujuan <span className="text-status-danger-text">*</span>
            </span>
            <div role="group" aria-labelledby={`${formId}-decision-label`} className="grid grid-cols-3 gap-2">
              <button
                type="button"
                aria-pressed={action === "Approve"}
                onClick={() => setAction("Approve")}
                className={`py-2 px-2 rounded-md font-medium border text-xs text-center transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] ${
                  action === "Approve"
                    ? "bg-status-success-bg border-status-success-border text-status-success-text font-bold"
                    : "border-line bg-surface text-ink-secondary hover:bg-surface-hover"
                }`}
              >
                Setujui
              </button>
              <button
                type="button"
                aria-pressed={action === "Revise"}
                onClick={() => setAction("Revise")}
                className={`py-2 px-2 rounded-md font-medium border text-xs text-center transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] ${
                  action === "Revise"
                    ? "bg-status-warning-bg border-status-warning-border text-status-warning-text font-bold"
                    : "border-line bg-surface text-ink-secondary hover:bg-surface-hover"
                }`}
              >
                Minta revisi
              </button>
              <button
                type="button"
                aria-pressed={action === "Reject"}
                onClick={() => setAction("Reject")}
                className={`py-2 px-2 rounded-md font-medium border text-xs text-center transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] ${
                  action === "Reject"
                    ? "bg-status-danger-bg border-status-danger-border text-status-danger-text font-bold"
                    : "border-line bg-surface text-ink-secondary hover:bg-surface-hover"
                }`}
              >
                Tolak
              </button>
            </div>
          </div>

          {/* Tanggal & Nomor Referensi SAP */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor={`${formId}-approval-date`} className="font-semibold text-ink-primary flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-ink-muted" strokeWidth={1.75} aria-hidden="true" />
                Tanggal persetujuan SAP <span className="text-status-danger-text">*</span>
              </label>
              <Input
                id={`${formId}-approval-date`}
                type="date"
                value={approvalDate}
                onChange={(e) => {
                  setApprovalDate(e.target.value);
                  if (error) setError(null);
                }}
                className="h-9 text-xs font-mono tabular-nums"
                required
              />
            </div>

            <div className="space-y-1">
              <label htmlFor={`${formId}-sap-doc`} className="font-semibold text-ink-primary block">
                Nomor referensi SAP
              </label>
              <Input
                id={`${formId}-sap-doc`}
                value={sapDocNumber}
                onChange={(e) => setSapDocNumber(e.target.value)}
                placeholder="Contoh: AFCE-SAP-9901428"
                className="h-9 text-xs font-mono tabular-nums"
              />
            </div>
          </div>

          {/* Nama Pejabat & Jabatan */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor={`${formId}-approver-name`} className="font-semibold text-ink-primary block">
                Nama pejabat penyetuju <span className="text-status-danger-text">*</span>
              </label>
              <Input
                id={`${formId}-approver-name`}
                value={approverName}
                onChange={(e) => {
                  setApproverName(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="Nama lengkap pejabat"
                className="h-9 text-xs"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor={`${formId}-approver-role`} className="font-semibold text-ink-primary block">
                Jabatan atau tingkat wewenang
              </label>
              <Input
                id={`${formId}-approver-role`}
                value={approverRole}
                onChange={(e) => setApproverRole(e.target.value)}
                placeholder="Jabatan resmi"
                className="h-9 text-xs font-medium"
              />
            </div>
          </div>

          {/* Bukti Persetujuan SAP */}
          <div className="space-y-1">
            <label htmlFor={`${formId}-sap-evidence`} className="font-semibold text-ink-primary flex items-center justify-between">
              <span>Bukti persetujuan SAP (opsional)</span>
              {uploadingEvidence && (
                <span className="text-[10px] text-brand-subtle-text flex items-center gap-1 font-normal">
                  <Loader2 className="w-3 h-3 animate-spin" strokeWidth={1.75} aria-hidden="true" /> Mengunggah...
                </span>
              )}
            </label>
            <div className="flex items-center gap-2">
              <Input
                id={`${formId}-sap-evidence`}
                value={sapEvidenceUrl}
                onChange={(e) => setSapEvidenceUrl(e.target.value)}
                placeholder="Tautan bukti SAP atau unggah ke penyimpanan proyek"
                className="h-9 text-xs font-mono flex-1"
              />
              <label htmlFor={`${formId}-sap-evidence-file`} className="h-9 px-3 rounded-md border border-line bg-surface hover:bg-surface-hover focus-within:ring-2 focus-within:ring-[var(--focus-ring)] focus-within:ring-offset-1 text-xs font-medium flex items-center justify-center cursor-pointer shrink-0 text-ink-primary transition-colors duration-150 gap-1">
                <UploadCloud className="w-3.5 h-3.5 text-brand-subtle-text" strokeWidth={1.75} aria-hidden="true" />
                <span>Unggah</span>
                <input
                  id={`${formId}-sap-evidence-file`}
                  type="file"
                  className="sr-only"
                  accept="image/*,application/pdf"
                  onChange={handleFileUpload}
                  disabled={uploadingEvidence || isSubmitting}
                />
              </label>
            </div>
          </div>

          {/* Mandatory Note */}
          <div className="space-y-1">
            <label htmlFor={`${formId}-note`} className="font-semibold text-ink-primary block">
              Catatan atau alasan keputusan <span className="text-status-danger-text">*</span>
            </label>
            <Textarea
              id={`${formId}-note`}
              value={note}
              onChange={(e) => {
                setNote(e.target.value);
                if (error) setError(null);
              }}
              placeholder="Contoh: Nilai anggaran sesuai BOQ dan sudah disetujui di SAP"
              rows={2}
              className="text-xs resize-none"
            />
          </div>
        </DialogBody>

        <DialogFooter>
          <Button variant="outline" size="sm" disabled={isSubmitting || uploadingEvidence} onClick={() => handleDialogOpenChange(false)}>
            Batal
          </Button>
          <Button
            size="sm"
            variant={action === "Reject" ? "destructive" : "default"}
            onClick={handleSubmit}
            isLoading={isSubmitting}
            disabled={uploadingEvidence || isSubmitting}
            className={
              action === "Revise"
                ? "border border-status-warning-border bg-status-warning-bg text-status-warning-text hover:bg-status-warning-bg/80 font-semibold"
                : "font-semibold"
            }
          >
            {action === "Approve" ? (
              <>
                <CheckCircle2 className="w-3.5 h-3.5 mr-1" strokeWidth={1.75} aria-hidden="true" /> Simpan persetujuan
              </>
            ) : action === "Revise" ? (
              <>
                <AlertTriangle className="w-3.5 h-3.5 mr-1" strokeWidth={1.75} aria-hidden="true" /> Simpan permintaan revisi
              </>
            ) : (
              <>
                <AlertTriangle className="w-3.5 h-3.5 mr-1" strokeWidth={1.75} aria-hidden="true" /> Simpan penolakan
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
