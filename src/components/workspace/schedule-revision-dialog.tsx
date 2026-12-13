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
import { useMasterDataState } from "@/context/domains/master-data-context";
import { useUserUiState } from "@/context/domains/user-ui-context";
import { Project } from "@/types";
import { toast } from "sonner";
import { CalendarClock, UploadCloud, AlertTriangle, Calendar, ShieldCheck, Loader2 } from "lucide-react";
import { formatIDDate, calculateDaysBetween } from "@/lib/utils";
import { addCalendarDaysUtc, getTodayWibDateKey, toWibCalendarUtcMidnight } from "@/lib/wib-date";
import { uploadFileToApi } from "@/lib/upload-client";

function computeDefaultNewEndDate(targetEndDate?: string): string {
  const baseUtc = toWibCalendarUtcMidnight(targetEndDate || getTodayWibDateKey());
  if (!baseUtc) {
    return getTodayWibDateKey(new Date(Date.now() + 14 * 24 * 60 * 60 * 1000));
  }
  return addCalendarDaysUtc(baseUtc, 14).toISOString().slice(0, 10);
}

interface ScheduleRevisionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  project: Project;
}

export function ScheduleRevisionDialog({
  open,
  onOpenChange,
  project,
}: ScheduleRevisionDialogProps) {
  const { reviseProjectSchedule } = useProjectsWorkflowState();
  const { users } = useMasterDataState();
  const { userProfile } = useUserUiState();

  const formId = useId();
  const prevOpenRef = useRef(false);
  const prevProjectIdRef = useRef("");

  const [newEndDate, setNewEndDate] = useState(() =>
    computeDefaultNewEndDate(project.targetEndDate)
  );
  const [approvalDate, setApprovalDate] = useState(() => getTodayWibDateKey());
  const [approvedBy, setApprovedBy] = useState(userProfile?.fullName || "");
  const [revisedBy, setRevisedBy] = useState(userProfile?.fullName || "");
  const [reason, setReason] = useState("");
  const [attachmentName, setAttachmentName] = useState("");
  const [uploadingAttachment, setUploadingAttachment] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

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

    setNewEndDate(computeDefaultNewEndDate(project.targetEndDate));
    setApprovalDate(getTodayWibDateKey());
    setRevisedBy(userProfile?.fullName || "");
    const defaultApprover =
      users.find((u) => u.status === "Active" && u.role !== "VIEWER")?.name ||
      userProfile?.fullName ||
      "";
    setApprovedBy(defaultApprover);
    setReason("");
    setAttachmentName("");
  }, [open, project.id, project.targetEndDate, users, userProfile?.fullName]);

  const handleDialogOpenChange = (nextOpen: boolean) => {
    if (!nextOpen && (isSubmitting || uploadingAttachment)) return;
    onOpenChange(nextOpen);
  };

  const daysExtended = calculateDaysBetween(project.targetEndDate, newEndDate);
  const weeksExtended = Math.max(1, Math.ceil(daysExtended / 7));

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
    if (!newEndDate) {
      toast.error("Pilih tanggal target penyelesaian baru.");
      return;
    }
    if (new Date(newEndDate) <= new Date(project.targetEndDate)) {
      toast.error("Tanggal target baru harus setelah target saat ini.");
      return;
    }
    if (!approvalDate) {
      toast.error("Isi tanggal pengesahan addendum terlebih dahulu.");
      return;
    }
    if (!approvedBy.trim()) {
      toast.error("Pilih pejabat penyetuju addendum terlebih dahulu.");
      return;
    }
    if (!reason.trim()) {
      toast.error("Isi alasan perpanjangan jadwal terlebih dahulu.");
      return;
    }

    setIsSubmitting(true);
    try {
      const ok = await reviseProjectSchedule(project.id, {
        revisionNumber: project.revisions.length + 1,
        previousEndDate: project.targetEndDate,
        newEndDate,
        extendedWeeks: weeksExtended,
        reason: reason.trim(),
        revisedAt: getTodayWibDateKey(),
        approvalDate,
        approvedBy: approvedBy.trim(),
        revisedBy: revisedBy.trim() || userProfile?.fullName || "",
        approvalStatus: "Approved",
        attachmentName: attachmentName.trim() || undefined,
      });

      if (!ok) return;

      toast.success(
        `Jadwal proyek diperpanjang ${weeksExtended} minggu dan disahkan pada ${formatIDDate(approvalDate)}.`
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
            <CalendarClock className="w-4 h-4 text-status-warning-text shrink-0" strokeWidth={1.75} aria-hidden="true" />
            Revisi jadwal proyek (addendum waktu)
          </DialogTitle>
          <DialogDescription className="text-xs">
            Perubahan tanggal target penyelesaian tidak menghapus jadwal baseline awal proyek.
          </DialogDescription>
        </DialogHeader>

        <DialogBody className="space-y-3 text-xs">
          {/* Baseline Info Strip */}
          <div className="px-3 py-2 rounded-md bg-sidebar border border-line-subtle flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <span>
              Baseline: <strong className="font-mono tabular-nums text-ink-primary">{formatIDDate(project.baselineStartDate)} sampai {formatIDDate(project.baselineEndDate)}</strong>
            </span>
            <span>
              Target saat ini: <strong className="font-mono tabular-nums text-ink-primary">{formatIDDate(project.targetEndDate)}</strong> ({project.revisions.length} kali revisi)
            </span>
          </div>

          {/* 3 Kolom: Target Baru, Tanggal Persetujuan & Pejabat */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1">
              <label htmlFor={`${formId}-new-end-date`} className="font-semibold text-ink-primary block">
                Target selesai baru <span className="text-status-danger-text">*</span>
              </label>
              <Input
                id={`${formId}-new-end-date`}
                type="date"
                value={newEndDate}
                onChange={(e) => setNewEndDate(e.target.value)}
                className="h-9 font-mono tabular-nums text-xs"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor={`${formId}-approval-date`} className="font-semibold text-ink-primary flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-status-warning-text" strokeWidth={1.75} aria-hidden="true" />
                Tanggal persetujuan <span className="text-status-danger-text">*</span>
              </label>
              <Input
                id={`${formId}-approval-date`}
                type="date"
                value={approvalDate}
                onChange={(e) => setApprovalDate(e.target.value)}
                className="h-9 font-mono tabular-nums text-xs"
                required
              />
            </div>

            <div className="space-y-1">
              <label htmlFor={`${formId}-approved-by`} className="font-semibold text-ink-primary flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5 text-status-warning-text" strokeWidth={1.75} aria-hidden="true" />
                Pejabat penyetuju <span className="text-status-danger-text">*</span>
              </label>
              <SearchableSelect
                id={`${formId}-approved-by`}
                value={approvedBy}
                onValueChange={setApprovedBy}
                placeholder="Pilih pejabat..."
                searchPlaceholder="Cari nama pejabat..."
                options={users
                  .filter((u) => u.status === "Active")
                  .map((u) => ({
                    value: u.name,
                    label: `${u.name} (${u.role})`,
                  }))}
              />
            </div>
          </div>

          <div className="px-3 py-2 rounded-md bg-status-warning-bg border border-status-warning-border flex items-center justify-between text-xs text-status-warning-text">
            <span className="flex items-center gap-1.5 font-medium">
              <AlertTriangle className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
              Perpanjangan waktu
            </span>
            <span className="font-mono tabular-nums font-bold">
              +{daysExtended} hari (+{weeksExtended} minggu)
            </span>
          </div>

          <div className="space-y-1">
            <label htmlFor={`${formId}-reason`} className="font-semibold text-ink-primary block">
              Alasan perpanjangan jadwal <span className="text-status-danger-text">*</span>
            </label>
            <Textarea
              id={`${formId}-reason`}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Contoh: Curah hujan tinggi menghambat penggalian saluran"
              rows={2}
              className="text-xs resize-none"
            />
          </div>

          <div className="space-y-1">
            <label htmlFor={`${formId}-attachment`} className="font-semibold text-ink-primary block">
              Lampiran Berita Acara atau bukti pendukung (opsional)
            </label>
            <div className="flex items-center gap-2">
              <Input
                id={`${formId}-attachment`}
                value={attachmentName}
                onChange={(e) => setAttachmentName(e.target.value)}
                placeholder="Tautan berkas Berita Acara atau unggah ke penyimpanan proyek"
                className="h-9 text-xs"
              />
              <label htmlFor={`${formId}-attachment-file`} className="h-9 px-3 rounded-md border border-line bg-surface hover:bg-surface-hover focus-within:ring-2 focus-within:ring-[var(--focus-ring)] focus-within:ring-offset-1 text-xs font-medium flex items-center justify-center cursor-pointer shrink-0 gap-1 text-ink-primary">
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
            className="border border-status-warning-border bg-status-warning-bg text-status-warning-text hover:bg-status-warning-bg/80 font-semibold"
          >
            {isSubmitting ? "Menyimpan revisi..." : "Simpan revisi jadwal"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
