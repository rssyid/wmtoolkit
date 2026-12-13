"use client";

import React, { useState, useEffect, useMemo, useRef, useId } from "react";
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
import { SearchableSelect } from "@/components/ui/searchable-select";
import { useMasterDataState } from "@/context/domains/master-data-context";
import { useProjectsWorkflowState } from "@/context/domains/projects-workflow-context";
import { useUserUiState } from "@/context/domains/user-ui-context";
import { selectPrimaryAfceForProject } from "@/lib/afce-selection";
import { filterWorkItemsForUspk } from "@/lib/work-item-progress-utils";
import { Project, USPKStatus } from "@/types";
import { toast } from "sonner";
import { Plus, UploadCloud, Briefcase, Calendar, Loader2, AlertTriangle } from "lucide-react";
import { formatIDR } from "@/lib/utils";
import { generateNextDocNumber } from "@/lib/doc-number-utils";
import { getTodayWibDateKey } from "@/lib/wib-date";
import { computeProjectBudgetSummary } from "@/components/shared/afce-budget-bar";
import { uploadFileToApi } from "@/lib/upload-client";

const SWAKELOLA_VENDOR_VALUE = "__SWAKELOLA__";

interface USPKCreateDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  project: Project;
}

export function USPKCreateDialog({
  open,
  onOpenChange,
  project,
}: USPKCreateDialogProps) {
  const { createUspk, uspks, afces, pos, spkContracts } = useProjectsWorkflowState();
  const { suppliers } = useMasterDataState();
  const { userProfile } = useUserUiState();

  const eligibleWorkItems = useMemo(
    () => filterWorkItemsForUspk(project.workItems),
    [project.workItems]
  );

  const formId = useId();
  const prevOpenRef = useRef(false);
  const prevProjectIdRef = useRef("");

  const [uspkNumber, setUspkNumber] = useState("");
  const [uspkDate, setUspkDate] = useState("");
  const [vendorId, setVendorId] = useState(
    project.procurementType === "Swakelola"
      ? SWAKELOLA_VENDOR_VALUE
      : suppliers[0]?.id || SWAKELOLA_VENDOR_VALUE
  );
  const [customVendorName, setCustomVendorName] = useState("");
  const [workItemId, setWorkItemId] = useState(eligibleWorkItems[0]?.id || "");
  const [scope, setScope] = useState("");
  const [targetVolume, setTargetVolume] = useState<number | "">(100);
  const [unit, setUnit] = useState<string>("M3");
  const [value, setValue] = useState<number>(50000000);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [status, setStatus] = useState<USPKStatus>("SUBMITTED");
  const [attachmentName, setAttachmentName] = useState("");
  const [uploadingAttachment, setUploadingAttachment] = useState(false);
  const [overBudgetConfirmed, setOverBudgetConfirmed] = useState(false);
  const [overBudgetReason, setOverBudgetReason] = useState("");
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

    const today = getTodayWibDateKey();
    const plus30 = getTodayWibDateKey(new Date(Date.now() + 30 * 24 * 60 * 60 * 1000));
    const defaultWi = eligibleWorkItems[0];
    const preferSwakelola =
      (defaultWi?.procurementType || project.procurementType) === "Swakelola";

    setUspkNumber(generateNextDocNumber("USPK", uspks.map((u) => u.uspkNumber)));
    setUspkDate(today);
    setVendorId(
      preferSwakelola
        ? SWAKELOLA_VENDOR_VALUE
        : suppliers[0]?.id || SWAKELOLA_VENDOR_VALUE
    );
    setWorkItemId(defaultWi?.id || "");
    setCustomVendorName("");
    setScope("");
    setAttachmentName("");
    setOverBudgetConfirmed(false);
    setOverBudgetReason("");
    setStartDate(today);
    setEndDate(plus30);
    setStatus("SUBMITTED");
  }, [open, project.id, uspks, suppliers, eligibleWorkItems, project.procurementType]);

  const handleDialogOpenChange = (nextOpen: boolean) => {
    if (!nextOpen && (isSubmitting || uploadingAttachment)) return;
    onOpenChange(nextOpen);
  };

  const budgetSummary = useMemo(
    () =>
      computeProjectBudgetSummary({
        projectId: project.id,
        afces,
        pos,
        spkContracts,
      }),
    [project.id, afces, pos, spkContracts]
  );
  const projectedTotalCommitment = budgetSummary.totalCommitted + (Number(value) || 0);
  const isOverAfceBudget =
    budgetSummary.approvedAfceValue > 0 && projectedTotalCommitment > budgetSummary.approvedAfceValue;

  const isSwakelola = vendorId === SWAKELOLA_VENDOR_VALUE;
  const selectedSupplier = isSwakelola ? undefined : suppliers.find((s) => s.id === vendorId);
  const effectiveVendorName =
    customVendorName.trim() ||
    (isSwakelola ? "Tim Swakelola Kebun" : selectedSupplier?.name || "");
  const selectedWorkItem = eligibleWorkItems.find((w) => w.id === workItemId);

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
    if (!uspkNumber.trim()) {
      toast.error("Isi nomor USPK terlebih dahulu.");
      return;
    }
    if (!uspkDate) {
      toast.error("Isi tanggal USPK terlebih dahulu.");
      return;
    }
    if (!effectiveVendorName) {
      toast.error("Pilih atau isi nama penyedia jasa terlebih dahulu.");
      return;
    }
    if (!scope.trim()) {
      toast.error("Isi lingkup pekerjaan teknis terlebih dahulu.");
      return;
    }
    if (!targetVolume || Number(targetVolume) <= 0) {
      toast.error("Target volume kerja harus lebih dari 0.");
      return;
    }
    if (!unit.trim()) {
      toast.error("Isi satuan ukuran pekerjaan terlebih dahulu.");
      return;
    }
    if (!value || Number(value) <= 0) {
      toast.error("Nilai penawaran harus lebih dari Rp0.");
      return;
    }
    if (!startDate || !endDate) {
      toast.error("Isi tanggal mulai dan tanggal selesai pelaksanaan.");
      return;
    }
    if (new Date(endDate) < new Date(startDate)) {
      toast.error("Tanggal target selesai tidak boleh lebih awal dari tanggal mulai.");
      return;
    }
    if (isOverAfceBudget && (!overBudgetConfirmed || overBudgetReason.trim().length < 5)) {
      toast.error(
        "Nilai estimasi USPK melebihi sisa plafon AFCE. Centang konfirmasi dan isi alasan minimal 5 karakter."
      );
      return;
    }

    const projectAfce = selectPrimaryAfceForProject(afces, project.id);

    setIsSubmitting(true);
    try {
      const ok = await createUspk({
        afceId: projectAfce?.id,
        projectId: project.id,
        projectCode: project.code,
        workItemId: selectedWorkItem?.id,
        workItemName: selectedWorkItem?.name,
        uspkNumber: uspkNumber.trim(),
        vendorName: effectiveVendorName,
        vendorId: selectedSupplier ? selectedSupplier.id : undefined,
        scope: scope.trim(),
        targetVolume: Number(targetVolume),
        unit: unit.trim().toUpperCase(),
        value: Number(value),
        startDate,
        endDate,
        status,
        submittedAt: status === "SUBMITTED" ? uspkDate : undefined,
        createdBy: userProfile?.fullName || "",
        attachmentName: attachmentName.trim() || undefined,
        overBudgetReason: isOverAfceBudget ? overBudgetReason.trim() : undefined,
      });

      if (!ok) return;

      toast.success(
        `USPK ${uspkNumber.trim()} untuk ${effectiveVendorName} berhasil dicatat.`
      );

      setScope("");
      setAttachmentName("");
      setCustomVendorName("");
      onOpenChange(false);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleDialogOpenChange}>
      <DialogContent scrollable className="sm:max-w-2xl">
        <DialogHeader>
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-status-info-bg border border-status-info-border text-status-info-text shrink-0">
              <Briefcase className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
            </div>
            <div>
              <DialogTitle className="text-base font-bold">
                Buat Usulan SPK (USPK) baru
              </DialogTitle>
              <DialogDescription className="text-xs">
                Catat usulan penyedia jasa, lingkup kerja, dan nilai penawaran untuk proyek{" "}
                <span className="font-mono tabular-nums">{project.code}</span>.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <DialogBody className="space-y-3 text-xs">
          {/* Row 1: Nomor USPK, Tanggal & Status Awal */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1">
              <label htmlFor={`${formId}-uspk-number`} className="font-semibold text-ink-primary block">
                Nomor USPK <span className="text-status-danger-text">*</span>
              </label>
              <Input
                id={`${formId}-uspk-number`}
                value={uspkNumber}
                onChange={(e) => setUspkNumber(e.target.value)}
                placeholder="Contoh: USPK-2026-001"
                className="h-9 font-mono tabular-nums text-xs"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor={`${formId}-uspk-date`} className="font-semibold text-ink-primary flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-ink-muted" strokeWidth={1.75} aria-hidden="true" /> Tanggal USPK <span className="text-status-danger-text">*</span>
              </label>
              <Input
                id={`${formId}-uspk-date`}
                type="date"
                value={uspkDate}
                onChange={(e) => setUspkDate(e.target.value)}
                className="h-9 text-xs font-mono tabular-nums"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor={`${formId}-status`} className="font-semibold text-ink-primary block">
                Status pengajuan
              </label>
              <Select
                value={status}
                onValueChange={(val: USPKStatus) => setStatus(val)}
              >
                <SelectTrigger id={`${formId}-status`} className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="SUBMITTED">Diajukan</SelectItem>
                  <SelectItem value="DRAFT">Draf</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Row 2: Rekanan Vendor & Work Item Terkait (2 Kolom) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor={`${formId}-vendor`} className="font-semibold text-ink-primary block">
                Kontraktor atau pelaksana jasa <span className="text-status-danger-text">*</span>
              </label>
              <SearchableSelect
                id={`${formId}-vendor`}
                value={vendorId}
                onValueChange={(val) => {
                  setVendorId(val);
                  setCustomVendorName("");
                }}
                options={[
                  {
                    value: SWAKELOLA_VENDOR_VALUE,
                    label: "Swakelola (tim internal kebun)",
                    subLabel: "Dikerjakan tim kebun tanpa kontraktor luar",
                    badge: "Internal",
                  },
                  ...suppliers.map((s) => ({
                    value: s.id,
                    label: `${s.name} (${s.category})`,
                  })),
                ]}
                placeholder="Cari atau pilih rekanan atau Swakelola"
              />
              <Input
                aria-label="Nama rekanan atau tim swakelola khusus"
                value={customVendorName}
                onChange={(e) => setCustomVendorName(e.target.value)}
                placeholder={
                  isSwakelola
                    ? "Opsional: nama tim Swakelola khusus"
                    : "Atau ketik nama rekanan baru"
                }
                className="h-8 text-xs placeholder:text-[11px]"
              />
            </div>

            {project.workItems.length > 0 && (
              <div className="space-y-1">
                {eligibleWorkItems.length > 0 ? (
                  <>
                    <label htmlFor={`${formId}-work-item`} className="font-semibold text-ink-primary block">
                      Item pekerjaan WBS
                    </label>
                    <Select
                      value={workItemId}
                      onValueChange={(nextId) => {
                        setWorkItemId(nextId);
                        const nextWi = eligibleWorkItems.find((w) => w.id === nextId);
                        if (nextWi?.procurementType === "Swakelola") {
                          setVendorId(SWAKELOLA_VENDOR_VALUE);
                          setCustomVendorName("");
                        }
                      }}
                    >
                      <SelectTrigger id={`${formId}-work-item`} className="h-9 text-xs">
                        <SelectValue placeholder="Pilih item WBS" />
                      </SelectTrigger>
                      <SelectContent>
                        {eligibleWorkItems.map((wi) => (
                          <SelectItem key={wi.id} value={wi.id} className="text-xs">
                            {wi.name} (bobot: {wi.weight}% | {wi.phase})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </>
                ) : (
                  <>
                    <span className="font-semibold text-ink-primary block">
                      Item pekerjaan WBS
                    </span>
                    <div className="px-3 py-2 rounded-md border bg-status-warning-bg border-status-warning-border text-status-warning-text text-[11px]">
                      Belum ada item pekerjaan fisik. Item material pendukung dikelola melalui jalur PR.
                    </div>
                  </>
                )}
              </div>
            )}
          </div>

          {/* Row 3: Lingkup Pekerjaan Teknis */}
          <div className="space-y-1">
            <label htmlFor={`${formId}-scope`} className="font-semibold text-ink-primary block">
              Lingkup pekerjaan teknis <span className="text-status-danger-text">*</span>
            </label>
            <Textarea
              id={`${formId}-scope`}
              value={scope}
              onChange={(e) => setScope(e.target.value)}
              placeholder="Contoh: Galian parit blok A12 sepanjang 500 m dengan alat berat"
              rows={2}
              className="text-xs leading-relaxed resize-none"
            />
          </div>

          {/* Row 4: Target Kerja, Satuan & Nilai Penawaran */}
          <div className="p-2.5 rounded-lg border bg-status-info-bg border-status-info-border space-y-2">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="space-y-1">
                <label htmlFor={`${formId}-target-volume`} className="text-[11px] font-semibold text-ink-primary block">
                  Volume target <span className="text-status-danger-text">*</span>
                </label>
                <Input
                  id={`${formId}-target-volume`}
                  type="number"
                  min="0.1"
                  step="any"
                  value={targetVolume}
                  onChange={(e) => setTargetVolume(e.target.value === "" ? "" : Number(e.target.value))}
                  placeholder="Contoh: 500"
                  className="h-8 font-mono tabular-nums text-xs bg-surface"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor={`${formId}-unit`} className="text-[11px] font-semibold text-ink-primary block">
                  Satuan <span className="text-status-danger-text">*</span>
                </label>
                <Input
                  id={`${formId}-unit`}
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                  placeholder="Contoh: M3, M, Ha"
                  className="h-8 text-xs font-mono uppercase bg-surface"
                />
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between gap-1">
                  <label htmlFor={`${formId}-value`} className="text-[11px] font-semibold text-ink-primary">
                    Nilai penawaran (Rp) <span className="text-status-danger-text">*</span>
                  </label>
                </div>
                <Input
                  id={`${formId}-value`}
                  type="number"
                  value={value || ""}
                  onChange={(e) => setValue(Number(e.target.value))}
                  placeholder="50000000"
                  className="h-8 font-mono tabular-nums text-xs bg-surface"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
              <div className="flex flex-wrap items-center gap-1">
                <span className="text-[10px] text-ink-secondary mr-0.5">Satuan cepat:</span>
                {["M3", "M", "Ha", "Titik", "Batang", "Unit", "Kg", "Ton", "Jam", "Hari"].map((u) => (
                  <button
                    key={u}
                    type="button"
                    aria-pressed={unit.toUpperCase() === u}
                    onClick={() => setUnit(u)}
                    className={`min-h-7 sm:min-h-6 text-[11px] px-2 py-0.5 rounded border transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] ${
                      unit.toUpperCase() === u
                        ? "bg-brand text-ink-on-accent border-brand-border font-bold"
                        : "bg-surface text-ink-secondary hover:bg-surface-hover border-line"
                    }`}
                  >
                    {u}
                  </button>
                ))}
              </div>
              <span className="font-mono tabular-nums text-[11px] font-bold text-status-info-text">
                {formatIDR(Number(value) || 0)}
              </span>
            </div>
          </div>

          {/* Row 5: Tanggal Pelaksanaan & Lampiran */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div className="space-y-1">
                <label htmlFor={`${formId}-start-date`} className="font-semibold text-ink-primary flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5 text-ink-muted" strokeWidth={1.75} aria-hidden="true" /> Tanggal mulai
                </label>
                <Input
                  id={`${formId}-start-date`}
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="h-9 text-xs font-mono tabular-nums"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor={`${formId}-end-date`} className="font-semibold text-ink-primary flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5 text-ink-muted" strokeWidth={1.75} aria-hidden="true" /> Target selesai
                </label>
                <Input
                  id={`${formId}-end-date`}
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="h-9 text-xs font-mono tabular-nums"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label htmlFor={`${formId}-attachment`} className="font-semibold text-ink-primary flex items-center gap-1">
                <UploadCloud className="w-3.5 h-3.5 text-ink-muted" strokeWidth={1.75} aria-hidden="true" /> Proposal teknis (opsional)
              </label>
              <div className="flex items-center gap-1.5">
                <Input
                  id={`${formId}-attachment`}
                  value={attachmentName}
                  onChange={(e) => setAttachmentName(e.target.value)}
                  placeholder="Tautan proposal atau unggah ke penyimpanan proyek"
                  className="h-9 text-xs"
                />
                <label htmlFor={`${formId}-attachment-file`} className="h-9 px-2.5 rounded-md border border-line-strong bg-surface hover:bg-surface-hover focus-within:ring-2 focus-within:ring-[var(--focus-ring)] focus-within:ring-offset-1 text-xs font-medium flex items-center justify-center cursor-pointer shrink-0 gap-1 text-ink-primary">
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
          </div>

          {isOverAfceBudget && (
            <div className="rounded-lg border border-status-warning-border bg-status-warning-bg p-3 space-y-2 text-xs">
              <div className="flex items-start gap-2 text-status-warning-text">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.75} aria-hidden="true" />
                <div>
                  <p className="font-semibold">
                    Peringatan anggaran: proyeksi komitmen melebihi plafon AFCE
                  </p>
                  <p className="text-[11px] font-mono tabular-nums mt-0.5">
                    AFCE: {formatIDR(budgetSummary.approvedAfceValue)} | Proyeksi total:{" "}
                    {formatIDR(projectedTotalCommitment)} (selisih:{" "}
                    {formatIDR(projectedTotalCommitment - budgetSummary.approvedAfceValue)})
                  </p>
                </div>
              </div>
              <label htmlFor={`${formId}-over-budget`} className="flex items-center gap-2 text-[11px] font-medium text-ink-primary cursor-pointer">
                <input
                  id={`${formId}-over-budget`}
                  type="checkbox"
                  checked={overBudgetConfirmed}
                  onChange={(e) => setOverBudgetConfirmed(e.target.checked)}
                  className="rounded border-line-strong accent-[var(--accent-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                />
                <span>Saya tetap membuat USPK meski melebihi sisa anggaran AFCE</span>
              </label>
              <Input
                aria-label="Alasan melebihi sisa plafon AFCE"
                value={overBudgetReason}
                onChange={(e) => setOverBudgetReason(e.target.value)}
                placeholder="Contoh: Penyesuaian volume galian di lapangan (wajib diisi)"
                className="h-8 text-xs bg-surface"
              />
            </div>
          )}
        </DialogBody>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => handleDialogOpenChange(false)}
            disabled={isSubmitting || uploadingAttachment}
          >
            Batal
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={handleSubmit}
            isLoading={isSubmitting}
            disabled={isSubmitting || uploadingAttachment}
            className="gap-1"
          >
            <Plus className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
            {isSubmitting ? "Menyimpan USPK..." : "Simpan USPK"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
