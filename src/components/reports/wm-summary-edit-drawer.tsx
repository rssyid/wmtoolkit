"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AlertCircle } from "lucide-react";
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
import { SlideOverDrawer } from "@/components/shared/slide-over-drawer";
import { StatusPill } from "@/components/shared/status-pill";
import {
  formatQuantityNumber,
  formatShortDayMonth,
  MONTHLY_RISK_OPTIONS,
  type WmSummaryRow,
} from "@/lib/report-wm-summary-utils";
import type {
  SaveWmSummaryRowInput,
  WorkItemInput,
} from "@/context/app-state-context";
import type { MonthlyRiskStatus } from "@/types";

interface WmSummaryEditDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  row: WmSummaryRow | null;
  onSaveRow: (payload: SaveWmSummaryRowInput) => Promise<boolean>;
}

const AUTO_RISK_OPTION = "__auto__";
const UNIT_SUGGESTIONS = [
  "Unit",
  "Btg",
  "Set",
  "m3",
  "Sak",
  "Tongkang",
  "Kg",
  "Lbr",
  "Ls",
];

export function WmSummaryEditDrawer({
  open,
  onOpenChange,
  row,
  onSaveRow,
}: WmSummaryEditDrawerProps) {
  const [unitInput, setUnitInput] = useState("");
  const [unitLabelInput, setUnitLabelInput] = useState("");
  const [poDeadlineInput, setPoDeadlineInput] = useState("");
  const [matDeadlineInput, setMatDeadlineInput] = useState("");
  const [riskChoice, setRiskChoice] = useState<string>(AUTO_RISK_OPTION);
  const [notesInput, setNotesInput] = useState("");
  const [unitError, setUnitError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const rowKey = row
    ? `${row.projectId}:${row.workItemId}:${row.prId ?? ""}:${row.poId ?? ""}`
    : null;
  const prevOpenRef = useRef(false);
  const prevRowKeyRef = useRef<string | null>(null);

  useEffect(() => {
    const wasOpen = prevOpenRef.current;
    const prevKey = prevRowKeyRef.current;
    prevOpenRef.current = open;
    prevRowKeyRef.current = open ? rowKey : null;

    if (!open || !row) return;
    const justOpened = !wasOpen;
    const targetChanged = prevKey !== rowKey;
    if (!justOpened && !targetChanged) return;

    setUnitInput(
      row.rawWorkItem.unitCount !== null && row.rawWorkItem.unitCount !== undefined
        ? String(row.rawWorkItem.unitCount)
        : ""
    );
    setUnitLabelInput(row.rawWorkItem.unitLabel || "");
    setPoDeadlineInput(row.poDeadlineDate || row.rawWorkItem.poDeadlineDate || "");
    setMatDeadlineInput(
      row.materialDeadlineDate || row.rawWorkItem.materialDeadlineDate || ""
    );
    setRiskChoice(row.rawWorkItem.monthlyRiskStatus || AUTO_RISK_OPTION);
    setNotesInput(row.rawWorkItem.reportNotes || "");
    setUnitError(null);
  }, [open, rowKey, row]);

  if (!row) return null;

  const isSplitWorkItem = row.siblingRowCount > 1;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;
    setUnitError(null);

    let parsedUnitCount: number | null = null;
    if (!isSplitWorkItem && unitInput.trim() !== "") {
      const numeric = Number(unitInput.trim().replace(",", "."));
      if (!Number.isFinite(numeric) || numeric < 0) {
        setUnitError("Jumlah / volume harus berupa angka 0 atau lebih.");
        return;
      }
      parsedUnitCount = numeric;
    }

    const parsedRisk: MonthlyRiskStatus | null =
      riskChoice === AUTO_RISK_OPTION
        ? null
        : (riskChoice as MonthlyRiskStatus);

    setIsSaving(true);
    try {
      const nextPoDeadline = poDeadlineInput.trim() || null;
      const nextMatDeadline = matDeadlineInput.trim() || null;

      const workItemPayload: Partial<WorkItemInput> = {
        ...(!row.prId ? { poDeadlineDate: nextPoDeadline } : {}),
        ...(!row.poId ? { materialDeadlineDate: nextMatDeadline } : {}),
        monthlyRiskStatus: parsedRisk,
        reportNotes: notesInput.trim() || null,
      };
      if (!isSplitWorkItem) {
        workItemPayload.unitCount = parsedUnitCount;
        workItemPayload.unitLabel =
          parsedUnitCount !== null
            ? unitLabelInput.trim() || "Unit"
            : null;
      }

      const ok = await onSaveRow({
        projectId: row.projectId,
        workItemId: row.workItemId,
        workItemUpdates: workItemPayload,
        ...(row.prId ? { prId: row.prId, prUpdates: { poDeadlineDate: nextPoDeadline } } : {}),
        ...(row.poId ? { poId: row.poId, poUpdates: { materialDeadlineDate: nextMatDeadline } } : {}),
      });
      if (ok) {
        onOpenChange(false);
      }
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <SlideOverDrawer
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && isSaving) return;
        onOpenChange(nextOpen);
      }}
      size="md"
      code={row.projectCode}
      status={<StatusPill status={row.rawWorkItem.status} size="sm" />}
      title={`Sunting item pembelian: ${row.itemName}`}
      description="Kosongkan kolom untuk menarik nilai otomatis dari PO, SPK, jadwal WBS, dan catatan terbaru."
      footer={
        <>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isSaving}
            onClick={() => onOpenChange(false)}
            className="h-9 sm:h-8 text-xs"
          >
            Batal
          </Button>
          <Button
            type="submit"
            form="wm-summary-edit-form"
            size="sm"
            isLoading={isSaving}
            className="h-9 sm:h-8 text-xs"
          >
            {isSaving ? "Menyimpan..." : "Simpan ringkasan"}
          </Button>
        </>
      }
    >
      <form
        id="wm-summary-edit-form"
        onSubmit={handleSubmit}
        className="space-y-4"
      >
        <div className="space-y-1.5 rounded-md border border-line-subtle bg-sidebar px-3 py-2.5 text-xs text-ink-secondary">
          <div>
            Proyek induk:{" "}
            <strong className="font-semibold text-ink-primary">
              {row.projectName}
            </strong>
          </div>
          <div>
            Item WBS:{" "}
            <strong className="font-semibold text-ink-primary">
              {row.workItemName || row.itemName}
            </strong>
          </div>
          {(row.poNumber || row.prNumber) && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              {row.poNumber && (
                <span>
                  Nomor PO:{" "}
                  <strong className="font-mono font-semibold text-ink-primary tabular-nums">
                    {row.poNumber}
                  </strong>
                </span>
              )}
              {row.prNumber && (
                <span>
                  Nomor PR:{" "}
                  <strong className="font-mono font-semibold text-ink-primary tabular-nums">
                    {row.prNumber}
                  </strong>
                </span>
              )}
              {row.supplierName && (
                <span>
                  Vendor:{" "}
                  <strong className="font-semibold text-ink-primary">
                    {row.supplierName}
                  </strong>
                </span>
              )}
            </div>
          )}
          {row.poItemDetails.length > 0 && (
            <div className="pt-1 border-t border-line-subtle">
              <span className="block text-[11px] font-semibold text-ink-primary">
                Rincian item PO:
              </span>
              <ul className="mt-0.5 list-disc pl-4 space-y-0.5 text-[11px] tabular-nums">
                {row.poItemDetails.map((item, idx) => (
                  <li key={`${item.materialName}-${idx}`}>
                    {item.materialName}: {formatQuantityNumber(item.quantity)} {item.unit}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
            <span>
              Kategori:{" "}
              <strong className="font-semibold text-ink-primary">
                {row.categoryName}
              </strong>
            </span>
            <span>
              Kebun:{" "}
              <strong className="font-semibold text-ink-primary">
                {row.locationName}
              </strong>
            </span>
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="wm-edit-unit"
                className="block text-xs font-semibold text-ink-primary"
              >
                Jumlah atau volume (manual)
              </label>
              <Input
                id="wm-edit-unit"
                type="number"
                min={0}
                step="any"
                disabled={isSplitWorkItem}
                value={unitInput}
                onChange={(e) => {
                  setUnitInput(e.target.value);
                  if (unitError) setUnitError(null);
                }}
                placeholder={
                  isSplitWorkItem ? "Otomatis per PO" : "Kosongkan untuk otomatis"
                }
                error={Boolean(unitError)}
                aria-invalid={Boolean(unitError)}
                aria-describedby={unitError ? "wm-edit-unit-error" : undefined}
                className="h-9 text-xs tabular-nums sm:h-8"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="wm-edit-unit-label"
                className="block text-xs font-semibold text-ink-primary"
              >
                Satuan
              </label>
              <Input
                id="wm-edit-unit-label"
                type="text"
                maxLength={30}
                disabled={isSplitWorkItem}
                list="wm-unit-suggestions"
                value={unitLabelInput}
                onChange={(e) => setUnitLabelInput(e.target.value)}
                placeholder="Unit / Btg / m3 / Sak"
                className="h-9 text-xs sm:h-8"
              />
              <datalist id="wm-unit-suggestions">
                {UNIT_SUGGESTIONS.map((u) => (
                  <option key={u} value={u} />
                ))}
              </datalist>
            </div>
          </div>

          {unitError ? (
            <p
              id="wm-edit-unit-error"
              role="alert"
              className="flex items-center gap-1 text-[11px] text-status-danger-text"
            >
              <AlertCircle className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <span>{unitError}</span>
            </p>
          ) : isSplitWorkItem ? (
            <p className="text-[11px] text-ink-muted tabular-nums">
              Item WBS ini memiliki {row.siblingRowCount} rincian PO atau PR terpisah. Jumlah dan satuan ditarik otomatis dari tiap PO agar subtotal tidak terhitung ganda.{" "}
              <Link
                href={`/workspace/${row.projectId}/procurement`}
                className="font-medium text-brand hover:underline"
              >
                Kelola PO di ruang kerja
              </Link>
            </p>
          ) : (
            <p className="text-[11px] text-ink-muted tabular-nums">
              {row.autoUnitDisplay !== "-"
                ? `Otomatis dari PO/SPK saat ini: ${row.autoUnitDisplay}`
                : "Belum ada volume item pada PO/SPK untuk item ini."}
            </p>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label
              htmlFor="wm-edit-deadline-po"
              className="block text-xs font-semibold text-ink-primary"
            >
              Tenggat PO
            </label>
            <Input
              id="wm-edit-deadline-po"
              type="date"
              value={poDeadlineInput}
              onChange={(e) => setPoDeadlineInput(e.target.value)}
              className="h-9 font-mono text-xs tabular-nums sm:h-8"
            />
            <p className="text-[11px] text-ink-muted tabular-nums">
              {row.prId && row.prNumber
                ? `Tersimpan khusus ke PR ${row.prNumber}.`
                : row.fallbackPoDeadlineDate
                ? `Nilai otomatis (${row.poDeadlineSource === "pr" ? "dokumen PR" : "jadwal atau WBS"}): ${formatShortDayMonth(row.fallbackPoDeadlineDate)}`
                : "Belum ada tenggat PO otomatis."}
            </p>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="wm-edit-deadline-mat"
              className="block text-xs font-semibold text-ink-primary"
            >
              Tenggat material
            </label>
            <Input
              id="wm-edit-deadline-mat"
              type="date"
              value={matDeadlineInput}
              onChange={(e) => setMatDeadlineInput(e.target.value)}
              className="h-9 font-mono text-xs tabular-nums sm:h-8"
            />
            <p className="text-[11px] text-ink-muted tabular-nums">
              {row.poId && row.poNumber
                ? `Tersimpan khusus ke PO ${row.poNumber}.`
                : row.fallbackMaterialDeadlineDate
                ? `Nilai otomatis (${row.materialDeadlineSource === "po" ? "dokumen PO" : "item WBS"}): ${formatShortDayMonth(row.fallbackMaterialDeadlineDate)}`
                : "Belum ada tenggat material otomatis."}
            </p>
          </div>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="wm-edit-risk"
            className="block text-xs font-semibold text-ink-primary"
          >
            Status risiko (bulan ini)
          </label>
          <Select value={riskChoice} onValueChange={setRiskChoice}>
            <SelectTrigger id="wm-edit-risk" className="h-9 text-xs sm:h-8">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={AUTO_RISK_OPTION}>
                Otomatis dari status dan jadwal ({row.autoRiskStatus})
              </SelectItem>
              {MONTHLY_RISK_OPTIONS.map((opt) => (
                <SelectItem key={opt} value={opt}>
                  {opt}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="text-[11px] text-ink-muted">
            Pilih Otomatis untuk mengikuti status item pembelian dan jadwal target secara langsung.
          </p>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="wm-edit-notes"
            className="block text-xs font-semibold text-ink-primary"
          >
            Keterangan laporan
          </label>
          <Textarea
            id="wm-edit-notes"
            rows={4}
            maxLength={2000}
            value={notesInput}
            onChange={(e) => setNotesInput(e.target.value)}
            placeholder="Contoh: Siphon 20 inci 40 btg/85 btg (47%), 10 btg tiba di KPP 29/11..."
            className="text-xs"
          />
          <div className="rounded-md border border-line-subtle bg-sidebar/70 p-2 text-[11px] text-ink-secondary">
            <span className="font-semibold text-ink-primary">
              Catatan otomatis saat ini:{" "}
            </span>
            <span>{row.autoRemarks || "Belum ada catatan penerimaan atau progres item."}</span>
          </div>
        </div>
      </form>
    </SlideOverDrawer>
  );
}
