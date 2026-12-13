"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { AlertCircle, Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DatePickerInput } from "@/components/ui/date-picker-input";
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
import { formatIDDate, type StatusTone } from "@/lib/utils";
import { toWibDateKey } from "@/lib/wib-date";
import {
  formatMatrixNumber,
  type WeeklyMatrixRow,
  type WeeklyMatrixStatus,
} from "@/lib/report-wm-weekly-matrix-utils";
import type { SaveWeeklyMatrixRowInput } from "@/context/app-state-context";
import type { EstateLocation, WorkItem } from "@/types";

export interface WeeklyMatrixEditDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  row: WeeklyMatrixRow | null;
  year: number;
  month: number;
  monthLabel: string;
  locations: EstateLocation[];
  onSaveRow: (payload: SaveWeeklyMatrixRowInput) => Promise<boolean>;
}

interface WeekDraftValue {
  weekOrder: number;
  planInput: string;
  manualRealInput: string;
}

interface WeekDraftError {
  planError?: string;
  realError?: string;
}

const NO_LOCATION_VALUE = "__project_default__";

const MATRIX_STATUS_TONE: Record<WeeklyMatrixStatus, StatusTone> = {
  Done: "success",
  WIP: "warning",
  "Not yet": "neutral",
  Hold: "danger",
};

const WORK_ITEM_STATUS_OPTIONS: Array<{
  value: WorkItem["status"];
  label: string;
}> = [
  { value: "Planned", label: "Planned (Not yet)" },
  { value: "In Progress", label: "In Progress (WIP)" },
  { value: "Completed", label: "Completed (Done)" },
  { value: "On Hold", label: "On Hold (Hold)" },
];

const UOM_SUGGESTIONS = ["M", "U", "Unit", "Km", "Ha", "Titik", "m3", "Set", "Ls"];

function parseNonNegativeInput(
  raw: string,
  emptyDefault: number | null
): { ok: true; value: number | null } | { ok: false } {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: true, value: emptyDefault };
  }
  const normalized = trimmed.replace(",", ".");
  const numeric = Number(normalized);
  if (!Number.isFinite(numeric) || numeric < 0) {
    return { ok: false };
  }
  return { ok: true, value: numeric };
}

export function WeeklyMatrixEditDrawer({
  open,
  onOpenChange,
  row,
  year,
  month,
  monthLabel,
  locations,
  onSaveRow,
}: WeeklyMatrixEditDrawerProps) {
  const [locationIdInput, setLocationIdInput] = useState<string>(NO_LOCATION_VALUE);
  const [uomInput, setUomInput] = useState("");
  const [planQtyInput, setPlanQtyInput] = useState("");
  const [statusInput, setStatusInput] = useState<WorkItem["status"]>("Planned");
  const [targetEndDateInput, setTargetEndDateInput] = useState("");
  const [remarksInput, setRemarksInput] = useState("");
  const [weekDrafts, setWeekDrafts] = useState<Record<number, WeekDraftValue>>({});

  const [planQtyError, setPlanQtyError] = useState<string | null>(null);
  const [weekErrors, setWeekErrors] = useState<Record<number, WeekDraftError>>({});
  const [isSaving, setIsSaving] = useState(false);

  const rowKey = row ? `${row.projectId}:${row.workItemId}:${year}:${month}` : null;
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

    setLocationIdInput(row.rawWorkItem.locationId || NO_LOCATION_VALUE);
    setUomInput(row.rawWorkItem.unit || "");
    setPlanQtyInput(
      row.rawWorkItem.plannedVolume !== null && row.rawWorkItem.plannedVolume !== undefined
        ? String(row.rawWorkItem.plannedVolume)
        : ""
    );
    setStatusInput(row.rawWorkItem.status || "Planned");
    setTargetEndDateInput(
      toWibDateKey(row.rawWorkItem.endDate || row.targetEndDate) || ""
    );
    setRemarksInput(row.rawWorkItem.reportNotes || "");

    const initialDrafts: Record<number, WeekDraftValue> = {};
    for (const w of row.weeks) {
      initialDrafts[w.weekOrder] = {
        weekOrder: w.weekOrder,
        planInput: w.plan > 0 ? String(w.plan) : "",
        manualRealInput: w.hasManualReal ? String(w.real) : "",
      };
    }
    setWeekDrafts(initialDrafts);
    setPlanQtyError(null);
    setWeekErrors({});
  }, [open, rowKey, row]);

  const sortedLocations = useMemo(() => {
    const activeOrCurrent = locations.filter(
      (loc) => loc.status === "Active" || loc.id === row?.rawWorkItem.locationId
    );
    return [...activeOrCurrent].sort((a, b) => {
      const aMatchesCompany = row?.rawProject.companyId
        ? a.companyId === row.rawProject.companyId
        : false;
      const bMatchesCompany = row?.rawProject.companyId
        ? b.companyId === row.rawProject.companyId
        : false;
      if (aMatchesCompany !== bMatchesCompany) {
        return aMatchesCompany ? -1 : 1;
      }
      return a.code.localeCompare(b.code, "id", { numeric: true });
    });
  }, [locations, row]);

  if (!row) return null;

  const updateWeekField = (
    weekOrder: number,
    field: "planInput" | "manualRealInput",
    value: string
  ) => {
    setWeekDrafts((prev) => ({
      ...prev,
      [weekOrder]: {
        weekOrder,
        planInput: prev[weekOrder]?.planInput ?? "",
        manualRealInput: prev[weekOrder]?.manualRealInput ?? "",
        [field]: value,
      },
    }));
    setWeekErrors((prev) => {
      const current = prev[weekOrder];
      if (!current) return prev;
      const nextErr: WeekDraftError = { ...current };
      if (field === "planInput") delete nextErr.planError;
      if (field === "manualRealInput") delete nextErr.realError;
      return { ...prev, [weekOrder]: nextErr };
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;

    setPlanQtyError(null);
    setWeekErrors({});

    let hasError = false;
    const parsedPlanQtyResult = parseNonNegativeInput(planQtyInput, null);
    if (!parsedPlanQtyResult.ok) {
      setPlanQtyError("Target volume (Plan Qty) harus berupa angka 0 atau lebih.");
      hasError = true;
    }

    const nextWeekErrors: Record<number, WeekDraftError> = {};
    const entriesPayload: SaveWeeklyMatrixRowInput["entries"] = [];

    for (const week of row.weeks) {
      const draft = weekDrafts[week.weekOrder] || {
        weekOrder: week.weekOrder,
        planInput: "",
        manualRealInput: "",
      };

      const parsedPlan = parseNonNegativeInput(draft.planInput, 0);
      const parsedManualReal = parseNonNegativeInput(draft.manualRealInput, null);

      const errForWeek: WeekDraftError = {};
      if (!parsedPlan.ok) {
        errForWeek.planError = `Rencana ${week.weekName} harus berupa angka 0 atau lebih.`;
        hasError = true;
      }
      if (!parsedManualReal.ok) {
        errForWeek.realError = `Real manual ${week.weekName} harus berupa angka 0 atau lebih.`;
        hasError = true;
      }

      if (!parsedPlan.ok || !parsedManualReal.ok) {
        nextWeekErrors[week.weekOrder] = errForWeek;
      } else {
        entriesPayload.push({
          weekOrder: week.weekOrder,
          plannedVolume: parsedPlan.value ?? 0,
          manualActualVolume: parsedManualReal.value,
          notes: week.notes || null,
        });
      }
    }

    if (hasError) {
      setWeekErrors(nextWeekErrors);
      return;
    }

    setIsSaving(true);
    try {
      const ok = await onSaveRow({
        projectId: row.projectId,
        workItemId: row.workItemId,
        year,
        month,
        workItemUpdates: {
          locationId: locationIdInput === NO_LOCATION_VALUE ? null : locationIdInput,
          unit: uomInput.trim() || null,
          plannedVolume: parsedPlanQtyResult.ok ? parsedPlanQtyResult.value : null,
          status: statusInput,
          ...(targetEndDateInput.trim() ? { endDate: targetEndDateInput.trim() } : {}),
          reportNotes: remarksInput.trim() || null,
        },
        entries: entriesPayload,
      });

      if (ok) {
        onOpenChange(false);
      }
    } finally {
      setIsSaving(false);
    }
  };

  const statusOptions =
    statusInput === "Cancelled"
      ? [...WORK_ITEM_STATUS_OPTIONS, { value: "Cancelled" as const, label: "Cancelled (Hold)" }]
      : WORK_ITEM_STATUS_OPTIONS;

  return (
    <SlideOverDrawer
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && isSaving) return;
        onOpenChange(nextOpen);
      }}
      size="md"
      code={row.projectCode}
      status={<StatusPill tone={MATRIX_STATUS_TONE[row.status]} label={row.status} size="sm" />}
      title={`Ubah matriks: ${row.workItemName}`}
      description="Perbarui metadata item pekerjaan serta rencana dan realisasi mingguan. Kosongkan real manual untuk memakai hasil hitung otomatis."
      footer={
        <>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isSaving}
            onClick={() => onOpenChange(false)}
            className="min-h-[44px] text-xs sm:min-h-0 sm:h-8"
          >
            Batal
          </Button>
          <Button
            type="submit"
            form="weekly-matrix-edit-form"
            size="sm"
            isLoading={isSaving}
            className="min-h-[44px] text-xs sm:min-h-0 sm:h-8"
          >
            {isSaving ? "Menyimpan..." : "Simpan perubahan"}
          </Button>
        </>
      }
    >
      <form
        id="weekly-matrix-edit-form"
        onSubmit={handleSubmit}
        className="space-y-5"
      >
        {/* Ringkasan Item */}
        <div className="space-y-1 rounded-md border border-line-subtle bg-sidebar px-3 py-2.5 text-xs text-ink-secondary">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>
              Proyek:{" "}
              <strong className="font-semibold text-ink-primary">{row.projectName}</strong>
            </span>
            <span>
              Tipe:{" "}
              <strong className="font-semibold text-ink-primary">
                {row.workItemType === "Material" ? "Material" : "Pekerjaan fisik"}
              </strong>
            </span>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 tabular-nums">
            <span>
              To Date Plan:{" "}
              <strong className="font-semibold text-ink-primary">
                {formatMatrixNumber(row.toDatePlan)} {row.uom !== "-" ? row.uom : ""}
              </strong>
            </span>
            <span>
              To Date Real:{" "}
              <strong className="font-semibold text-ink-primary">
                {formatMatrixNumber(row.toDateReal)} {row.uom !== "-" ? row.uom : ""}
              </strong>
            </span>
          </div>
        </div>

        {/* Metadata Item Pekerjaan */}
        <div className="space-y-3">
          <h3 className="text-xs font-semibold text-ink-primary">Metadata item pekerjaan</h3>

          <div className="space-y-1.5">
            <label
              htmlFor="wm-matrix-uo"
              className="block text-xs font-semibold text-ink-primary"
            >
              Unit operasional (UO)
            </label>
            <Select value={locationIdInput} onValueChange={setLocationIdInput}>
              <SelectTrigger id="wm-matrix-uo" className="h-11 text-xs sm:h-8">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NO_LOCATION_VALUE}>
                  Ikuti lokasi proyek ({row.rawProject.locationName || "Belum ditentukan"})
                </SelectItem>
                {sortedLocations.map((loc) => (
                  <SelectItem key={loc.id} value={loc.id}>
                    {loc.code} - {loc.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="wm-matrix-uom"
                className="block text-xs font-semibold text-ink-primary"
              >
                Satuan (UoM)
              </label>
              <Input
                id="wm-matrix-uom"
                type="text"
                maxLength={30}
                list="wm-matrix-uom-list"
                value={uomInput}
                onChange={(e) => setUomInput(e.target.value)}
                placeholder="M atau U"
                className="h-11 text-xs sm:h-8"
              />
              <datalist id="wm-matrix-uom-list">
                {UOM_SUGGESTIONS.map((item) => (
                  <option key={item} value={item} />
                ))}
              </datalist>
              {row.uom !== "-" && !uomInput.trim() && (
                <p className="text-[11px] text-ink-muted">
                  Satuan otomatis saat ini: {row.uom}.
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="wm-matrix-plan-qty"
                className="block text-xs font-semibold text-ink-primary"
              >
                Target volume (Plan Qty)
              </label>
              <Input
                id="wm-matrix-plan-qty"
                type="number"
                min={0}
                step="any"
                value={planQtyInput}
                onChange={(e) => {
                  setPlanQtyInput(e.target.value);
                  if (planQtyError) setPlanQtyError(null);
                }}
                placeholder="0"
                error={Boolean(planQtyError)}
                aria-invalid={Boolean(planQtyError)}
                aria-describedby={planQtyError ? "wm-matrix-plan-qty-error" : undefined}
                className="h-11 text-xs tabular-nums sm:h-8"
              />
              {planQtyError ? (
                <p
                  id="wm-matrix-plan-qty-error"
                  role="alert"
                  className="flex items-center gap-1 text-[11px] text-status-danger-text"
                >
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                  <span>{planQtyError}</span>
                </p>
              ) : !planQtyInput.trim() && row.planQty > 0 ? (
                <p className="text-[11px] text-ink-muted tabular-nums">
                  Target otomatis saat ini: {formatMatrixNumber(row.planQty)}{" "}
                  {row.uom !== "-" ? row.uom : ""}.
                </p>
              ) : null}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="wm-matrix-status"
                className="block text-xs font-semibold text-ink-primary"
              >
                Status pekerjaan
              </label>
              <Select
                value={statusInput}
                onValueChange={(value) => setStatusInput(value as WorkItem["status"])}
              >
                <SelectTrigger id="wm-matrix-status" className="h-11 text-xs sm:h-8">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {statusOptions.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-[11px] text-ink-muted">
                Status item yang sudah terikat transaksi PO, SPK, atau log progres diperbarui otomatis dari transaksi terkait.
              </p>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="wm-matrix-target-end"
                className="block text-xs font-semibold text-ink-primary"
              >
                Target selesai
              </label>
              <DatePickerInput
                id="wm-matrix-target-end"
                value={targetEndDateInput}
                onChange={(e) => setTargetEndDateInput(e.target.value)}
                className="h-11 text-xs font-mono tabular-nums sm:h-8"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="wm-matrix-remarks"
              className="block text-xs font-semibold text-ink-primary"
            >
              Catatan (Remarks)
            </label>
            <Textarea
              id="wm-matrix-remarks"
              rows={2}
              maxLength={2000}
              value={remarksInput}
              onChange={(e) => setRemarksInput(e.target.value)}
              placeholder="Tulis kendala atau keterangan singkat item pekerjaan"
              className="text-xs"
            />
            {row.rawWorkItem.notes && !remarksInput.trim() && (
              <p className="text-[11px] text-ink-muted">
                Catatan bawaan WBS saat ini: {row.rawWorkItem.notes}
              </p>
            )}
          </div>
        </div>

        {/* Rencana & Realisasi Mingguan */}
        <div className="space-y-3 border-t border-line-subtle pt-4">
          <div className="space-y-0.5">
            <h3 className="text-xs font-semibold text-ink-primary">
              Rencana dan realisasi mingguan ({monthLabel})
            </h3>
            <p className="text-[11px] leading-relaxed text-ink-secondary">
              Isi target rencana per minggu. Kosongkan real manual agar sistem memakai hitung
              otomatis dari log progres lapangan atau penerimaan barang.
            </p>
          </div>

          {row.weeks.length === 0 ? (
            <p className="rounded-md border border-line-subtle bg-sidebar px-3 py-2 text-xs text-ink-secondary">
              Belum ada definisi minggu untuk periode {monthLabel}.
            </p>
          ) : (
            <div className="space-y-3">
              {row.weeks.map((week, idx) => {
                const draft = weekDrafts[week.weekOrder] || {
                  weekOrder: week.weekOrder,
                  planInput: "",
                  manualRealInput: "",
                };
                const prevWeek = idx > 0 ? row.weeks[idx - 1] : null;
                const prevDraftRaw = prevWeek
                  ? weekDrafts[prevWeek.weekOrder]?.planInput ?? ""
                  : "";
                const prevPlanParsed = prevWeek
                  ? parseNonNegativeInput(prevDraftRaw, 0)
                  : null;
                const prevPlanValue =
                  prevPlanParsed && prevPlanParsed.ok && (prevPlanParsed.value ?? 0) > 0
                    ? prevPlanParsed.value!
                    : 0;
                const err = weekErrors[week.weekOrder];
                const planId = `wm-week-plan-${week.weekOrder}`;
                const realId = `wm-week-real-${week.weekOrder}`;

                return (
                  <div
                    key={`${year}-${month}-${week.weekOrder}`}
                    className="space-y-2 rounded-md border border-line-subtle bg-sidebar/60 p-3"
                  >
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <span className="text-xs font-semibold text-ink-primary">
                        {week.weekName}
                      </span>
                      <span className="text-[11px] text-ink-secondary tabular-nums">
                        {formatIDDate(week.startDate, true)} sampai{" "}
                        {formatIDDate(week.endDate, true)}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <label
                            htmlFor={planId}
                            className="block text-[11px] font-semibold text-ink-primary"
                          >
                            Plan ({row.uom !== "-" ? row.uom : "volume"})
                          </label>
                          {prevWeek && prevPlanValue > 0 && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="xs"
                              onClick={() =>
                                updateWeekField(
                                  week.weekOrder,
                                  "planInput",
                                  String(prevPlanValue)
                                )
                              }
                              className="min-h-[44px] gap-1 px-2 text-[11px] text-brand-subtle-text hover:bg-brand-subtle sm:min-h-0 sm:h-6"
                            >
                              <Copy className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                              <span>Salin rencana minggu lalu</span>
                            </Button>
                          )}
                        </div>
                        <Input
                          id={planId}
                          type="number"
                          min={0}
                          step="any"
                          value={draft.planInput}
                          onChange={(e) =>
                            updateWeekField(week.weekOrder, "planInput", e.target.value)
                          }
                          placeholder="0"
                          error={Boolean(err?.planError)}
                          aria-invalid={Boolean(err?.planError)}
                          aria-describedby={err?.planError ? `${planId}-error` : undefined}
                          className="h-11 bg-surface text-xs tabular-nums sm:h-8"
                        />
                        {err?.planError && (
                          <p
                            id={`${planId}-error`}
                            role="alert"
                            className="flex items-center gap-1 text-[11px] text-status-danger-text"
                          >
                            <AlertCircle
                              className="h-3.5 w-3.5 shrink-0"
                              strokeWidth={1.75}
                              aria-hidden="true"
                            />
                            <span>{err.planError}</span>
                          </p>
                        )}
                      </div>

                      <div className="space-y-1">
                        <label
                          htmlFor={realId}
                          className="block text-[11px] font-semibold text-ink-primary"
                        >
                          Real manual (opsional)
                        </label>
                        <Input
                          id={realId}
                          type="number"
                          min={0}
                          step="any"
                          value={draft.manualRealInput}
                          onChange={(e) =>
                            updateWeekField(week.weekOrder, "manualRealInput", e.target.value)
                          }
                          placeholder={`Otomatis: ${formatMatrixNumber(week.autoReal)}`}
                          error={Boolean(err?.realError)}
                          aria-invalid={Boolean(err?.realError)}
                          aria-describedby={err?.realError ? `${realId}-error` : undefined}
                          className="h-11 bg-surface text-xs tabular-nums sm:h-8"
                        />
                        {err?.realError ? (
                          <p
                            id={`${realId}-error`}
                            role="alert"
                            className="flex items-center gap-1 text-[11px] text-status-danger-text"
                          >
                            <AlertCircle
                              className="h-3.5 w-3.5 shrink-0"
                              strokeWidth={1.75}
                              aria-hidden="true"
                            />
                            <span>{err.realError}</span>
                          </p>
                        ) : (
                          <p className="text-[11px] text-ink-muted tabular-nums">
                            Real otomatis: {formatMatrixNumber(week.autoReal)}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </form>
    </SlideOverDrawer>
  );
}
