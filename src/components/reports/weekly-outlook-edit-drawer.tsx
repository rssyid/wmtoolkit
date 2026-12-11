"use client";

import React, { useEffect, useRef, useState } from "react";
import { AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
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
  formatProgressPercent,
  formatWorkVolumeNumber,
  WEEKLY_OUTLOOK_OPTIONS,
  type WeeklyOutlookRow,
} from "@/lib/report-weekly-outlook-utils";
import type { SaveWeeklyOutlookRowInput } from "@/context/app-state-context";
import type { WeeklyOutlookStatus } from "@/types";

interface WeeklyOutlookEditDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  row: WeeklyOutlookRow | null;
  onSaveRow: (payload: SaveWeeklyOutlookRowInput) => Promise<boolean>;
}

const AUTO_OUTLOOK_VALUE = "__auto__";
const UOM_SUGGESTIONS = ["Project", "Unit", "Meter", "Km", "Ha", "Titik", "Paket"];

export function WeeklyOutlookEditDrawer({
  open,
  onOpenChange,
  row,
  onSaveRow,
}: WeeklyOutlookEditDrawerProps) {
  const [volumeInput, setVolumeInput] = useState("");
  const [uomInput, setUomInput] = useState("");
  const [outlookChoice, setOutlookChoice] = useState<string>(AUTO_OUTLOOK_VALUE);
  const [notesInput, setNotesInput] = useState("");
  const [needsAttention, setNeedsAttention] = useState(false);
  const [issueInput, setIssueInput] = useState("");
  const [correctiveInput, setCorrectiveInput] = useState("");
  const [volumeError, setVolumeError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const rowKey = row ? row.projectId : null;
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

    setVolumeInput(
      row.rawProject.reportVolume !== null &&
        row.rawProject.reportVolume !== undefined
        ? String(row.rawProject.reportVolume)
        : ""
    );
    setUomInput(row.rawProject.reportUom || "");
    setOutlookChoice(row.rawProject.weeklyOutlook || AUTO_OUTLOOK_VALUE);
    setNotesInput(row.rawProject.reportNotes || "");
    setNeedsAttention(Boolean(row.rawProject.needsAttention));
    setIssueInput(row.rawProject.weeklyIssue || "");
    setCorrectiveInput(row.rawProject.correctiveAction || "");
    setVolumeError(null);
  }, [open, rowKey, row]);

  if (!row) return null;

  const isCarryForwardSelected =
    outlookChoice === "Potensi Carry Forward" ||
    (outlookChoice === AUTO_OUTLOOK_VALUE &&
      row.autoOutlook === "Potensi Carry Forward");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;
    setVolumeError(null);

    let parsedVolume: number | null = null;
    if (volumeInput.trim() !== "") {
      const numeric = Number(volumeInput.trim().replace(",", "."));
      if (!Number.isFinite(numeric) || numeric < 0) {
        setVolumeError("Jumlah item kerja harus berupa angka 0 atau lebih.");
        return;
      }
      parsedVolume = numeric;
    }

    const parsedOutlook: WeeklyOutlookStatus | null =
      outlookChoice === AUTO_OUTLOOK_VALUE
        ? null
        : (outlookChoice as WeeklyOutlookStatus);

    setIsSaving(true);
    try {
      const ok = await onSaveRow({
        projectId: row.projectId,
        weeklyOutlook: parsedOutlook,
        reportUom: uomInput.trim() || null,
        reportVolume: parsedVolume,
        reportNotes: notesInput.trim() || null,
        needsAttention,
        weeklyIssue: issueInput.trim() || null,
        correctiveAction: correctiveInput.trim() || null,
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
      status={<StatusPill status={row.rawProject.status} size="sm" />}
      title={`Sunting laporan mingguan: ${row.projectName}`}
      description="Kosongkan nilai manual agar sistem menghitung otomatis dari transaksi AFCE, PR, PO, USPK, SPK, dan progres lapangan."
      footer={
        <>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isSaving}
            onClick={() => onOpenChange(false)}
            className="h-9 text-xs sm:h-8"
          >
            Batal
          </Button>
          <Button
            type="submit"
            form="weekly-outlook-edit-form"
            size="sm"
            isLoading={isSaving}
            className="h-9 text-xs sm:h-8"
          >
            {isSaving ? "Menyimpan..." : "Simpan laporan mingguan"}
          </Button>
        </>
      }
    >
      <form
        id="weekly-outlook-edit-form"
        onSubmit={handleSubmit}
        className="space-y-4"
      >
        {/* Ringkasan Konteks Proyek */}
        <div className="space-y-1.5 rounded-md border border-line-subtle bg-sidebar px-3 py-2.5 text-xs text-ink-secondary">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>
              Perusahaan:{" "}
              <strong className="font-semibold text-ink-primary">{row.companyName}</strong>
            </span>
            <span>
              Kebun:{" "}
              <strong className="font-semibold text-ink-primary">{row.locationName}</strong>
            </span>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>
              Kategori:{" "}
              <strong className="font-semibold text-ink-primary">{row.categoryName}</strong>
            </span>
            <span className="tabular-nums">
              Progres:{" "}
              <strong className="font-mono font-semibold text-ink-primary">
                {formatProgressPercent(row.lastWeekProgress)} -&gt;{" "}
                {formatProgressPercent(row.thisWeekProgress)}
              </strong>
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px]">
            <span>
              AR:{" "}
              <strong className="text-ink-primary">
                {row.arStatus === "done" ? "Rilis" : row.arStatus === "wip" ? "WIP" : "-"}
              </strong>
            </span>
            <span>
              PO:{" "}
              <strong className="text-ink-primary">
                {row.poStatus === "done" ? "Rilis" : row.poStatus === "wip" ? "WIP" : "-"}
              </strong>
            </span>
            <span>
              SPK:{" "}
              <strong className="text-ink-primary">
                {row.spkStatus === "done" ? "Aktif" : row.spkStatus === "wip" ? "WIP" : "-"}
              </strong>
            </span>
            <span className="tabular-nums">
              Target:{" "}
              <strong className="font-mono text-ink-primary">{row.targetCompletionLabel}</strong>
            </span>
          </div>
        </div>

        {/* Item Kerja & UoM */}
        <div className="space-y-1.5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="wk-edit-volume"
                className="block text-xs font-semibold text-ink-primary"
              >
                Item kerja atau volume (manual)
              </label>
              <Input
                id="wk-edit-volume"
                type="number"
                min={0}
                step="any"
                value={volumeInput}
                onChange={(e) => {
                  setVolumeInput(e.target.value);
                  if (volumeError) setVolumeError(null);
                }}
                placeholder={`Otomatis: ${formatWorkVolumeNumber(row.autoWorkVolume)}`}
                error={Boolean(volumeError)}
                aria-invalid={Boolean(volumeError)}
                aria-describedby={volumeError ? "wk-edit-volume-error" : undefined}
                className="h-9 text-xs tabular-nums sm:h-8"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="wk-edit-uom"
                className="block text-xs font-semibold text-ink-primary"
              >
                Satuan
              </label>
              <Input
                id="wk-edit-uom"
                type="text"
                maxLength={30}
                list="wk-uom-suggestions"
                value={uomInput}
                onChange={(e) => setUomInput(e.target.value)}
                placeholder={`Otomatis: ${row.autoUom}`}
                className="h-9 text-xs sm:h-8"
              />
              <datalist id="wk-uom-suggestions">
                {UOM_SUGGESTIONS.map((u) => (
                  <option key={u} value={u} />
                ))}
              </datalist>
            </div>
          </div>

          {volumeError ? (
            <p
              id="wk-edit-volume-error"
              role="alert"
              className="flex items-center gap-1 text-[11px] text-status-danger-text"
            >
              <AlertCircle className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <span>{volumeError}</span>
            </p>
          ) : (
            <p className="text-[11px] text-ink-muted tabular-nums">
              Nilai otomatis saat ini: {formatWorkVolumeNumber(row.autoWorkVolume)} {row.autoUom}.
            </p>
          )}
        </div>

        {/* Outlook Tahunan */}
        <div className="space-y-1.5">
          <label
            htmlFor="wk-edit-outlook"
            className="block text-xs font-semibold text-ink-primary"
          >
            Outlook {row.targetEndDate ? row.targetEndDate.slice(0, 4) : ""}
          </label>
          <Select value={outlookChoice} onValueChange={setOutlookChoice}>
            <SelectTrigger id="wk-edit-outlook" className="h-9 text-xs sm:h-8">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={AUTO_OUTLOOK_VALUE}>
                Otomatis dari status dan jadwal ({row.autoOutlook})
              </SelectItem>
              {WEEKLY_OUTLOOK_OPTIONS.map((opt) => (
                <SelectItem key={opt} value={opt}>
                  {opt}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Keterangan Singkat */}
        <div className="space-y-1.5">
          <label
            htmlFor="wk-edit-notes"
            className="block text-xs font-semibold text-ink-primary"
          >
            Keterangan singkat
          </label>
          <Textarea
            id="wk-edit-notes"
            rows={3}
            maxLength={2000}
            value={notesInput}
            onChange={(e) => setNotesInput(e.target.value)}
            placeholder="Contoh: Sisa 2 unit, mulai pasang minggu 1 Des, terpasang 3 dari 5 unit"
            className="text-xs"
          />
          <div className="rounded-md border border-line-subtle bg-sidebar/70 p-2 text-[11px] text-ink-secondary">
            <span className="font-semibold text-ink-primary">Catatan otomatis saat ini: </span>
            <span>{row.autoRemarks || "Belum ada catatan progres lapangan."}</span>
          </div>
        </div>

        {/* Blok Perhatian Khusus + Issue & Corrective Action */}
        <div className="space-y-3 rounded-lg border border-line bg-sidebar/40 p-3">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-0.5">
              <label
                htmlFor="wk-edit-attention"
                className="block text-xs font-semibold text-ink-primary"
              >
                Tampilkan di daftar proyek perlu perhatian khusus
              </label>
              <p className="text-[11px] text-ink-secondary">
                {isCarryForwardSelected
                  ? "Proyek otomatis tampil pada daftar perhatian khusus karena berstatus Potensi Carry Forward."
                  : "Aktifkan bila proyek membutuhkan eskalasi kendala dan rencana tindakan perbaikan di bagian bawah laporan."}
              </p>
            </div>
            <Switch
              id="wk-edit-attention"
              checked={needsAttention}
              onCheckedChange={setNeedsAttention}
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="wk-edit-issue"
              className="block text-xs font-semibold text-ink-primary"
            >
              Kendala utama
            </label>
            <Textarea
              id="wk-edit-issue"
              rows={2}
              maxLength={2000}
              value={issueInput}
              onChange={(e) => setIssueInput(e.target.value)}
              placeholder="Contoh: Sisa 2 unit dijadwalkan ulang karena muka air sungai masih tinggi."
              className="text-xs"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="wk-edit-corrective"
              className="block text-xs font-semibold text-ink-primary"
            >
              Tindakan perbaikan
            </label>
            <Textarea
              id="wk-edit-corrective"
              rows={3}
              maxLength={3000}
              value={correctiveInput}
              onChange={(e) => setCorrectiveInput(e.target.value)}
              placeholder="Tulis satu poin tindak lanjut per baris agar tampil sebagai daftar rapi."
              className="text-xs"
            />
            <p className="text-[11px] text-ink-muted">
              Pisahkan setiap langkah tindak lanjut dengan tombol Enter (satu poin per baris).
            </p>
          </div>
        </div>
      </form>
    </SlideOverDrawer>
  );
}
