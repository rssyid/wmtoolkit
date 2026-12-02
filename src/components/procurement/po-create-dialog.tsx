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
import { SearchableSelect } from "@/components/ui/searchable-select";
import { useAppState } from "@/context/app-state-context";
import { Project, POMaterialItem } from "@/types";
import { toast } from "sonner";
import { ShoppingCart, Plus, Trash2, Check, AlertCircle, AlertTriangle, Loader2, UploadCloud } from "lucide-react";
import { formatIDR } from "@/lib/utils";
import { generateNextDocNumber } from "@/lib/doc-number-utils";
import { computeProjectBudgetSummary } from "@/components/shared/afce-budget-bar";

interface POCreateDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  project: Project;
  preselectedPrId?: string;
}

export function POCreateDialog({
  open,
  onOpenChange,
  project,
  preselectedPrId,
}: POCreateDialogProps) {
  const { createPo, pos, prs, afces, spkContracts, suppliers, materials, vendorEvaluations } = useAppState();

  const recommendedPrs = useMemo(
    () =>
      prs.filter(
        (p) =>
          p.projectId === project.id &&
          !p.deletedAt &&
          vendorEvaluations.some((e) => e.prId === p.id && e.result === "RECOMMENDED")
      ),
    [prs, project.id, vendorEvaluations]
  );

  const [poNumber, setPoNumber] = useState("");
  const [relatedPrId, setRelatedPrId] = useState(
    preselectedPrId || recommendedPrs[0]?.id || ""
  );
  const [supplierId, setSupplierId] = useState(suppliers[0]?.id || "");
  const [poDate, setPoDate] = useState("");
  const [releaseDate, setReleaseDate] = useState("");
  const [materialDeadlineDate, setMaterialDeadlineDate] = useState("");
  const [attachmentName, setAttachmentName] = useState("");
  const [uploadingAttachment, setUploadingAttachment] = useState(false);
  const [overBudgetConfirmed, setOverBudgetConfirmed] = useState(false);
  const [overBudgetReason, setOverBudgetReason] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const recommendedEvalsForPr = vendorEvaluations.filter(
    (e) => e.prId === relatedPrId && e.result === "RECOMMENDED"
  );
  const recommendedSupplierIds = new Set(recommendedEvalsForPr.map((e) => e.supplierId));

  useEffect(() => {
    if (open) {
      const preferredPr = recommendedPrs.find((p) => p.id === preselectedPrId);
      const activePrId = preferredPr?.id || recommendedPrs[0]?.id || "";
      setRelatedPrId(activePrId);
      setPoNumber(generateNextDocNumber("PO", pos.map((p) => p.poNumber)));
      setPoDate(new Date().toISOString().split("T")[0]);
      setReleaseDate(new Date().toISOString().split("T")[0]);
      setMaterialDeadlineDate("");
      setAttachmentName("");
      setOverBudgetConfirmed(false);
      setOverBudgetReason("");

      const defaultMat = materials[0];
      const defaultPrice = defaultMat?.standardPrice || 78500;
      setItems([
        {
          id: `poi-new-${Date.now()}`,
          poId: "",
          materialName: defaultMat?.name || "Material Konstruksi",
          sapMaterialCode: defaultMat?.sapCode || "10023401",
          volume: 100,
          unit: defaultMat?.unit || "Sak",
          unitPrice: defaultPrice,
          totalPrice: 100 * defaultPrice,
          receivedVolume: 0,
          remainingVolume: 100,
          status: "Ordered",
        },
      ]);

      const recEvals = vendorEvaluations.filter(
        (e) => e.prId === activePrId && e.result === "RECOMMENDED"
      );
      if (recEvals.length > 0) {
        setSupplierId(recEvals[0].supplierId);
      } else if (suppliers.length > 0) {
        setSupplierId(suppliers[0].id);
      } else {
        setSupplierId("");
      }
    }
  }, [open, preselectedPrId, recommendedPrs, pos, vendorEvaluations, suppliers, materials]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingAttachment(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("projectId", project.id);
      const res = await fetch("/api/upload", { method: "POST", body: formData });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast.error(json.error || "Gagal mengunggah lampiran PO ke Google Drive.");
        return;
      }
      setAttachmentName(
        json.data.webViewLink ||
          (json.data.fileId ? `/api/files/${json.data.fileId}/download` : json.data.fileName)
      );
      toast.success(`Lampiran "${json.data.fileName}" berhasil diunggah.`);
    } catch {
      toast.error("Gagal mengunggah lampiran PO.");
    } finally {
      setUploadingAttachment(false);
    }
  };

  const handlePrChange = (newPrId: string) => {
    setRelatedPrId(newPrId);
    const recEvals = vendorEvaluations.filter(
      (e) => e.prId === newPrId && e.result === "RECOMMENDED"
    );
    if (recEvals.length > 0) {
      setSupplierId(recEvals[0].supplierId);
    }
  };

  const [items, setItems] = useState<POMaterialItem[]>([
    {
      id: `poi-new-${Date.now()}`,
      poId: "",
      materialName: materials[0]?.name || "Material Konstruksi",
      sapMaterialCode: materials[0]?.sapCode || "10023401",
      volume: 100,
      unit: materials[0]?.unit || "Sak",
      unitPrice: materials[0]?.standardPrice || 78500,
      totalPrice: 7850000,
      receivedVolume: 0,
      remainingVolume: 100,
      status: "Ordered",
    },
  ]);

  const totalPoValue = items.reduce((acc, it) => acc + (it.totalPrice || 0), 0);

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

  const projectedTotalCommitment = budgetSummary.totalCommitted + totalPoValue;
  const isOverAfceBudget =
    budgetSummary.approvedAfceValue > 0 && projectedTotalCommitment > budgetSummary.approvedAfceValue;

  const handleSelectCatalogMaterial = (itemId: string, materialId: string) => {
    const mat = materials.find((m) => m.id === materialId);
    if (!mat) return;
    setItems((prev) =>
      prev.map((it) => {
        if (it.id !== itemId) return it;
        const unitPrice = Number(mat.standardPrice || 0);
        const vol = Number(it.volume || 0);
        return {
          ...it,
          materialName: mat.name,
          sapMaterialCode: mat.sapCode || it.sapMaterialCode,
          unit: mat.unit || it.unit,
          unitPrice,
          totalPrice: vol * unitPrice,
        };
      })
    );
  };

  const handleAddItem = () => {
    const defaultMat = materials[items.length % materials.length] || materials[0];
    const newItem: POMaterialItem = {
      id: `poi-new-${Date.now()}-${items.length}`,
      poId: "",
      materialName: defaultMat?.name || "Item Material",
      sapMaterialCode: defaultMat?.sapCode || "10023499",
      volume: 50,
      unit: defaultMat?.unit || "Unit",
      unitPrice: defaultMat?.standardPrice || 100000,
      totalPrice: 50 * (defaultMat?.standardPrice || 100000),
      receivedVolume: 0,
      remainingVolume: 50,
      status: "Ordered",
    };
    setItems((prev) => [...prev, newItem]);
  };

  const handleRemoveItem = (id: string) => {
    if (items.length <= 1) {
      toast.error("Minimal harus memiliki 1 item material");
      return;
    }
    setItems((prev) => prev.filter((it) => it.id !== id));
  };

  const handleUpdateItem = (id: string, field: keyof POMaterialItem, value: any) => {
    setItems((prev) =>
      prev.map((it) => {
        if (it.id !== id) return it;
        const updated = { ...it, [field]: value };
        if (field === "volume" || field === "unitPrice") {
          const vol = field === "volume" ? Number(value) || 0 : it.volume;
          const price = field === "unitPrice" ? Number(value) || 0 : it.unitPrice;
          updated.volume = vol;
          updated.unitPrice = price;
          updated.totalPrice = vol * price;
          updated.remainingVolume = vol - it.receivedVolume;
        }
        return updated;
      })
    );
  };

  const handleSubmit = async () => {
    if (!poNumber.trim()) {
      toast.error("Nomor PO wajib diisi");
      return;
    }
    const selectedPr = recommendedPrs.find((p) => p.id === relatedPrId);
    if (!selectedPr) {
      toast.error("Pilih PR yang telah memiliki evaluasi vendor RECOMMENDED");
      return;
    }
    const selectedSupplier = suppliers.find((s) => s.id === supplierId);
    if (!selectedSupplier) {
      toast.error("Pilih supplier rekanan yang valid");
      return;
    }
    if (!poDate || !releaseDate) {
      toast.error("Tanggal terbit dan rilis PO wajib diisi");
      return;
    }
    const invalidItem = items.find(
      (it) => !it.materialName.trim() || !it.unit.trim() || it.volume <= 0 || it.unitPrice < 0
    );
    if (invalidItem) {
      toast.error("Setiap item material wajib memiliki nama, satuan, dan volume > 0");
      return;
    }
    if (isOverAfceBudget && (!overBudgetConfirmed || overBudgetReason.trim().length < 5)) {
      toast.error(
        "Komitmen PO + SPK melebihi plafon AFCE. Centang konfirmasi dan isi alasan minimal 5 karakter."
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const ok = await createPo({
        poNumber: poNumber.trim(),
        relatedPrId,
        relatedPrNumber: selectedPr.prNumber,
        projectId: project.id,
        projectCode: project.code,
        workItemId: selectedPr.workItemId || project.workItems[0]?.id || "",
        supplierId,
        supplierName: selectedSupplier.name,
        poDate,
        releaseDate,
        materialDeadlineDate: materialDeadlineDate.trim() || null,
        poValue: totalPoValue,
        status: "Released",
        items,
        attachmentName: attachmentName.trim() || undefined,
        overBudgetReason: isOverAfceBudget ? overBudgetReason.trim() : undefined,
      });

      if (!ok) return;

      toast.success(`Purchase Order ${poNumber.trim()} berhasil diterbitkan!`);
      onOpenChange(false);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent scrollable className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <ShoppingCart className="w-4 h-4 text-brand-subtle-text shrink-0" strokeWidth={1.75} aria-hidden="true" />
            Terbitkan Purchase Order (PO)
          </DialogTitle>
          <DialogDescription className="text-xs">
            Hubungkan PO dengan PR terilis dan tentukan item material serta kuantum pengadaan.
          </DialogDescription>
        </DialogHeader>

        <DialogBody className="space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="font-semibold text-ink-primary block mb-1">
                Nomor PO SAP <span className="text-status-danger-text">*</span>
              </label>
              <Input
                value={poNumber}
                onChange={(e) => setPoNumber(e.target.value)}
                placeholder="PO-2026-..."
                className="font-mono"
              />
            </div>

            <div>
              <label className="font-semibold text-ink-primary block mb-1">
                Terkait Dokumen PR (Terverifikasi Vendor) <span className="text-status-danger-text">*</span>
              </label>
              <SearchableSelect
                value={relatedPrId}
                onValueChange={handlePrChange}
                placeholder={
                  recommendedPrs.length === 0
                    ? "Belum ada PR dengan evaluasi RECOMMENDED"
                    : "Pilih PR..."
                }
                searchPlaceholder="Cari nomor PR atau deskripsi..."
                triggerClassName="h-9 text-xs"
                options={recommendedPrs.map((pr) => {
                  const evals = vendorEvaluations.filter((e) => e.prId === pr.id && e.result === "RECOMMENDED");
                  return {
                    value: pr.id,
                    label: `${pr.prNumber} (${pr.description.slice(0, 30)})`,
                    subLabel: `${pr.workItemName} | ${evals.length} Vendor Direkomendasikan`,
                  };
                })}
              />
              {recommendedPrs.length === 0 && (
                <p className="text-[11px] text-status-warning-text mt-1 flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                  <span>Belum ada PR dengan status Evaluasi Vendor RECOMMENDED pada proyek ini.</span>
                </p>
              )}
            </div>

            <div>
              <label className="font-semibold text-ink-primary block mb-1">
                Supplier / Rekanan <span className="text-status-danger-text">*</span>
              </label>
              <SearchableSelect
                value={supplierId}
                onValueChange={setSupplierId}
                placeholder="Pilih Supplier..."
                searchPlaceholder="Cari nama rekanan/supplier..."
                triggerClassName="h-9 text-xs"
                options={suppliers.map((sup) => {
                  const isRec = recommendedSupplierIds.has(sup.id);
                  return {
                    value: sup.id,
                    label: isRec ? `[Rekomendasi] ${sup.name}` : sup.name,
                    subLabel: `${isRec ? "[DIREKOMENDASIKAN] " : ""}${sup.category} | NPWP: ${sup.npwp || "-"}`,
                  };
                })}
              />
              {recommendedSupplierIds.has(supplierId) && (
                <p className="text-[10px] text-status-success-text font-semibold mt-1 flex items-center gap-1">
                  <Check className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                  <span>Vendor terverifikasi dari Evaluasi Rekanan PR</span>
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="po-date-input" className="font-semibold text-ink-primary block mb-1">
                Tanggal Terbit Kontrak PO <span className="text-status-danger-text">*</span>
              </label>
              <Input
                id="po-date-input"
                type="date"
                value={poDate}
                onChange={(e) => setPoDate(e.target.value)}
                className="font-mono tabular-nums"
              />
            </div>

            <div>
              <label htmlFor="po-release-date" className="font-semibold text-ink-primary block mb-1">
                Tanggal Approval &amp; Rilis PO <span className="text-status-danger-text">*</span>
              </label>
              <Input
                id="po-release-date"
                type="date"
                value={releaseDate}
                onChange={(e) => setReleaseDate(e.target.value)}
                className="font-mono tabular-nums"
              />
            </div>

            <div>
              <label htmlFor="po-material-deadline" className="font-semibold text-ink-primary block mb-1">
                Deadline Material Onsite (Opsional)
              </label>
              <Input
                id="po-material-deadline"
                type="date"
                value={materialDeadlineDate}
                onChange={(e) => setMaterialDeadlineDate(e.target.value)}
                className="font-mono tabular-nums"
              />
            </div>
          </div>

          {/* Material Items Sub-table */}
          <div className="border border-line rounded-lg p-3 bg-sidebar space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-xs text-ink-primary">
                Daftar Item Material PO ({items.length} item)
              </span>
              <Button size="sm" variant="outline" onClick={handleAddItem} className="gap-1 h-7 text-xs">
                <Plus className="w-3.5 h-3.5" /> Tambah Item Material
              </Button>
            </div>

            <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
              {items.map((it, idx) => (
                <div key={it.id} className="bg-surface p-2 rounded border border-line text-xs space-y-1.5">
                  {materials.length > 0 && (
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-medium text-ink-muted shrink-0">
                        Katalog:
                      </span>
                      <SearchableSelect
                        value=""
                        onValueChange={(matId) => handleSelectCatalogMaterial(it.id, matId)}
                        placeholder="Pilih dari Master Material (opsional)..."
                        searchPlaceholder="Cari nama / kode SAP material..."
                        triggerClassName="h-7 text-[11px]"
                        options={materials.map((m) => ({
                          value: m.id,
                          label: `${m.name} (${m.unit} - ${formatIDR(m.standardPrice)})`,
                          keywords: [m.sapCode || "", m.category || "", m.unit],
                        }))}
                      />
                    </div>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                    <div className="sm:col-span-4">
                      <Input
                        aria-label={`Nama material baris ${idx + 1}`}
                        value={it.materialName}
                        onChange={(e) => handleUpdateItem(it.id, "materialName", e.target.value)}
                        placeholder="Nama material..."
                        className="h-8 text-xs"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <Input
                        aria-label={`Volume baris ${idx + 1}`}
                        type="number"
                        value={it.volume}
                        onChange={(e) => handleUpdateItem(it.id, "volume", e.target.value)}
                        placeholder="Volume"
                        className="h-8 text-xs font-mono font-medium"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <Input
                        aria-label={`Satuan baris ${idx + 1}`}
                        value={it.unit}
                        onChange={(e) => handleUpdateItem(it.id, "unit", e.target.value)}
                        placeholder="Satuan"
                        className="h-8 text-xs"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <Input
                        aria-label={`Harga satuan baris ${idx + 1}`}
                        type="number"
                        value={it.unitPrice}
                        onChange={(e) => handleUpdateItem(it.id, "unitPrice", e.target.value)}
                        placeholder="Harga Satuan"
                        className="h-8 text-xs font-mono"
                      />
                    </div>
                    <div className="sm:col-span-1 text-right">
                      <Button
                        size="icon"
                        variant="ghost"
                        aria-label={`Hapus item material ${it.materialName || idx + 1}`}
                        onClick={() => handleRemoveItem(it.id)}
                        className="h-7 w-7 text-ink-muted hover:text-status-danger-text hover:bg-status-danger-bg"
                      >
                        <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                      </Button>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Total Value Summary */}
            <div className="flex items-center justify-between border-t border-line-subtle pt-2 text-xs font-medium">
              <span className="text-ink-secondary">Total Nilai Kontrak PO:</span>
              <span className="font-mono tabular-nums text-sm font-bold text-ink-primary">
                {formatIDR(totalPoValue)}
              </span>
            </div>
          </div>

          {isOverAfceBudget && (
            <div className="rounded-lg border border-status-warning-border bg-status-warning-bg p-3 space-y-2 text-xs">
              <div className="flex items-start gap-2 text-status-warning-text">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.75} aria-hidden="true" />
                <div>
                  <p className="font-semibold">
                    Peringatan Anggaran: Total Komitmen Melebihi Plafon AFCE
                  </p>
                  <p className="text-[11px] font-mono tabular-nums mt-0.5">
                    AFCE: {formatIDR(budgetSummary.approvedAfceValue)} | Proyeksi Total:{" "}
                    {formatIDR(projectedTotalCommitment)} (Selisih:{" "}
                    {formatIDR(projectedTotalCommitment - budgetSummary.approvedAfceValue)})
                  </p>
                </div>
              </div>
              <label className="flex items-center gap-2 text-[11px] font-medium text-ink-primary cursor-pointer">
                <input
                  type="checkbox"
                  checked={overBudgetConfirmed}
                  onChange={(e) => setOverBudgetConfirmed(e.target.checked)}
                  className="rounded border-line"
                />
                <span>Saya mengonfirmasi penerbitan PO meskipun melebihi anggaran AFCE</span>
              </label>
              <Input
                value={overBudgetReason}
                onChange={(e) => setOverBudgetReason(e.target.value)}
                placeholder="Alasan wajib (dicatat ke Audit Log), misal: Kenaikan harga material atau addendum..."
                className="h-8 text-xs bg-surface"
              />
            </div>
          )}

          {/* Lampiran PO */}
          <div className="space-y-1">
            <label htmlFor="po-attachment-input" className="font-semibold text-ink-primary block">
              Lampiran Dokumen PO SAP (Opsional)
            </label>
            <div className="flex items-center gap-2">
              <Input
                id="po-attachment-input"
                value={attachmentName}
                onChange={(e) => setAttachmentName(e.target.value)}
                placeholder="Tautan Google Drive atau nama berkas PDF PO"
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
            disabled={isSubmitting || uploadingAttachment || recommendedPrs.length === 0}
          >
            {isSubmitting ? "Menyimpan..." : "Terbitkan Purchase Order"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
