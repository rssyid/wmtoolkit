"use client";

import React, { useState } from "react";
import {
  Check,
  CheckCircle2,
  Laptop,
  Moon,
  Rows3,
  Sun,
} from "lucide-react";
import { useTheme } from "next-themes";
import { Button } from "@/components/ui/button";
import { StatusPill } from "@/components/shared/status-pill";
import { useAppState } from "@/context/app-state-context";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

type ThemeOptionValue = "light" | "dark" | "system";
type DensityOptionValue = "comfortable" | "compact";

const THEME_OPTIONS: Array<{
  value: ThemeOptionValue;
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}> = [
  {
    value: "light",
    label: "Terang",
    description: "Optimal untuk kondisi lapangan dan pencahayaan ruang terang.",
    icon: Sun,
  },
  {
    value: "dark",
    label: "Gelap",
    description: "Mengurangi silau saat pemantauan malam atau ruang kontrol.",
    icon: Moon,
  },
  {
    value: "system",
    label: "Ikuti Sistem",
    description: "Menyesuaikan otomatis dengan preferensi sistem operasi.",
    icon: Laptop,
  },
];

const DENSITY_OPTIONS: Array<{
  value: DensityOptionValue;
  label: string;
  rowHeightLabel: string;
  description: string;
}> = [
  {
    value: "comfortable",
    label: "Nyaman",
    rowHeightLabel: "44px/baris",
    description:
      "Jarak baris lebih lega untuk pembacaan nyaman di tablet dan layar sentuh.",
  },
  {
    value: "compact",
    label: "Padat",
    rowHeightLabel: "38px/baris",
    description:
      "Menampilkan lebih banyak baris proyek dan transaksi dalam satu layar.",
  },
];

function ThemeWireframe({ mode }: { mode: ThemeOptionValue }) {
  if (mode === "system") {
    return (
      <div
        aria-hidden="true"
        className="h-16 w-full rounded-md border border-line overflow-hidden grid grid-cols-2"
      >
        <div className="theme-preview-light bg-canvas p-1.5 flex gap-1.5 border-r border-line">
          <div className="w-3 rounded-xs bg-sidebar border border-line-subtle" />
          <div className="flex-1 space-y-1">
            <div className="h-2 rounded-xs bg-surface border border-line-subtle" />
            <div className="h-2 w-4/5 rounded-xs bg-brand" />
            <div className="h-2 rounded-xs bg-surface border border-line-subtle" />
          </div>
        </div>
        <div className="theme-preview-dark bg-canvas p-1.5 flex gap-1.5">
          <div className="w-3 rounded-xs bg-sidebar border border-line-subtle" />
          <div className="flex-1 space-y-1">
            <div className="h-2 rounded-xs bg-surface border border-line-subtle" />
            <div className="h-2 w-4/5 rounded-xs bg-brand" />
            <div className="h-2 rounded-xs bg-surface border border-line-subtle" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      aria-hidden="true"
      className={cn(
        "h-16 w-full rounded-md border border-line overflow-hidden bg-canvas p-2 flex gap-2",
        mode === "light" ? "theme-preview-light" : "theme-preview-dark"
      )}
    >
      <div className="w-6 rounded-xs bg-sidebar border border-line-subtle p-1 space-y-1 shrink-0">
        <div className="h-1.5 rounded-xs bg-brand" />
        <div className="h-1.5 rounded-xs bg-line" />
        <div className="h-1.5 rounded-xs bg-line" />
      </div>
      <div className="flex-1 flex flex-col gap-1.5 min-w-0">
        <div className="h-2.5 rounded-xs bg-surface border border-line-subtle flex items-center px-1 gap-1">
          <span className="h-1 w-4 rounded-xs bg-ink-primary" />
          <span className="h-1 w-2 rounded-xs bg-brand ml-auto" />
        </div>
        <div className="flex-1 rounded-xs bg-surface border border-line-subtle p-1 space-y-1">
          <div className="h-1.5 w-3/4 rounded-xs bg-ink-muted" />
          <div className="h-1.5 w-1/2 rounded-xs bg-line" />
        </div>
      </div>
    </div>
  );
}

export function AppearanceScheduleTab() {
  const { theme, setTheme } = useTheme();
  const { tableDensity, setTableDensity } = useAppState();
  const [mounted, setMounted] = useState(false);
  const [draftTheme, setDraftTheme] = useState<ThemeOptionValue>("system");
  const [draftDensity, setDraftDensity] =
    useState<DensityOptionValue>(tableDensity);

  React.useEffect(() => {
    setMounted(true);
  }, []);

  React.useEffect(() => {
    if (mounted && theme) {
      if (theme === "light" || theme === "dark" || theme === "system") {
        setDraftTheme(theme);
      }
    }
  }, [mounted, theme]);

  React.useEffect(() => {
    setDraftDensity(tableDensity);
  }, [tableDensity]);

  const activeTheme: ThemeOptionValue = mounted ? draftTheme : "system";
  const hasUnsaved =
    (mounted && Boolean(theme) && draftTheme !== theme) ||
    draftDensity !== tableDensity;

  const handleSave = () => {
    if (mounted) {
      setTheme(draftTheme);
    }
    setTableDensity(draftDensity);
    toast.success("Preferensi tampilan antarmuka berhasil diterapkan.");
  };

  const handleReset = () => {
    if (mounted && (theme === "light" || theme === "dark" || theme === "system")) {
      setDraftTheme(theme);
    }
    setDraftDensity(tableDensity);
    toast.info("Perubahan tampilan dibatalkan.");
  };

  return (
    <div className="rounded-lg border border-line bg-surface text-ink-primary overflow-hidden">
      <div className="p-5 border-b border-line-subtle bg-sidebar">
        <h2 className="text-sm font-semibold tracking-tight text-ink-primary">
          Tampilan &amp; Antarmuka
        </h2>
        <p className="text-xs text-ink-secondary mt-0.5">
          Sesuaikan mode tema visual dan kepadatan baris tabel operasional sesuai kondisi kerja Anda.
        </p>
      </div>

      {/* Seksi 1: Mode Tema Visual */}
      <div className="p-5 border-b border-line-subtle space-y-3">
        <div>
          <h3 className="text-xs font-semibold text-ink-primary">
            Mode Tema Visual
          </h3>
          <p className="text-[11px] text-ink-muted mt-0.5">
            Pilih tema tampilan yang paling nyaman untuk pencahayaan area kerja Anda.
          </p>
        </div>

        <div
          role="radiogroup"
          aria-label="Mode tema visual"
          className="grid grid-cols-1 sm:grid-cols-3 gap-3"
        >
          {THEME_OPTIONS.map((option) => {
            const Icon = option.icon;
            const selected = activeTheme === option.value;
            return (
              <button
                key={option.value}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => setDraftTheme(option.value)}
                className={cn(
                  "text-left rounded-lg border p-3 transition-colors duration-150 space-y-2.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
                  selected
                    ? "border-brand bg-brand-subtle/35"
                    : "border-line bg-surface hover:bg-surface-hover"
                )}
              >
                <ThemeWireframe mode={option.value} />
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-primary">
                      <Icon
                        className={cn(
                          "w-3.5 h-3.5",
                          selected ? "text-brand-subtle-text" : "text-ink-muted"
                        )}
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
                      <span>{option.label}</span>
                    </span>
                    {selected && (
                      <span className="inline-flex items-center gap-0.5 rounded-xs bg-brand text-ink-on-accent px-1.5 py-0.5 text-[10px] font-semibold">
                        <Check className="w-2.5 h-2.5" strokeWidth={2.25} aria-hidden="true" />
                        <span>Dipilih</span>
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-ink-secondary leading-snug">
                    {option.description}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Seksi 2: Kepadatan Tabel Data + Pratinjau Langsung */}
      <div className="p-5 space-y-4">
        <div>
          <h3 className="text-xs font-semibold text-ink-primary">
            Kepadatan Baris Tabel Data
          </h3>
          <p className="text-[11px] text-ink-muted mt-0.5">
            Berlaku pada daftar proyek, daftar pengadaan PR/PO/SPK, serta tabel laporan operasional.
          </p>
        </div>

        <div
          role="radiogroup"
          aria-label="Kepadatan baris tabel data"
          className="grid grid-cols-1 sm:grid-cols-2 gap-3"
        >
          {DENSITY_OPTIONS.map((option) => {
            const selected = draftDensity === option.value;
            return (
              <button
                key={option.value}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => setDraftDensity(option.value)}
                className={cn(
                  "text-left rounded-lg border p-3.5 min-h-[44px] transition-colors duration-150 space-y-1.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
                  selected
                    ? "border-brand bg-brand-subtle/35"
                    : "border-line bg-surface hover:bg-surface-hover"
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-primary">
                    <Rows3
                      className={cn(
                        "w-3.5 h-3.5",
                        selected ? "text-brand-subtle-text" : "text-ink-muted"
                      )}
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                    <span>{option.label}</span>
                  </span>
                  <span className="text-[11px] font-mono tabular-nums text-ink-muted">
                    {option.rowHeightLabel}
                  </span>
                </div>
                <p className="text-[11px] text-ink-secondary leading-snug">
                  {option.description}
                </p>
              </button>
            );
          })}
        </div>

        {/* Pratinjau Kepadatan Langsung */}
        <div className="rounded-lg border border-line bg-canvas p-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-[0.04em] text-ink-muted">
              [Pratinjau Kepadatan] Contoh Baris Tabel
            </span>
            <span className="text-[11px] font-mono tabular-nums text-brand-subtle-text font-semibold">
              {draftDensity === "compact" ? "Mode Padat (38px)" : "Mode Nyaman (44px)"}
            </span>
          </div>

          <div className="rounded-md border border-line bg-surface overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[440px]">
              <thead>
                <tr className="border-b border-line-subtle bg-sidebar text-[11px] font-semibold text-ink-muted">
                  <th className="px-3 py-1.5">Kode</th>
                  <th className="px-3 py-1.5">Pekerjaan Contoh</th>
                  <th className="px-3 py-1.5">Status</th>
                  <th className="px-3 py-1.5 text-right">Progres</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line-subtle text-xs">
                <tr
                  className={cn(
                    "transition-colors",
                    draftDensity === "compact" ? "h-[38px]" : "h-[44px]"
                  )}
                >
                  <td
                    className={cn(
                      "px-3 font-mono tabular-nums text-ink-secondary whitespace-nowrap",
                      draftDensity === "compact" ? "py-1.5" : "py-2.5"
                    )}
                  >
                    PRJ-CONTOH-01
                  </td>
                  <td
                    className={cn(
                      "px-3 font-medium text-ink-primary",
                      draftDensity === "compact" ? "py-1.5" : "py-2.5"
                    )}
                  >
                    Perbaikan Jalan Poros Afdeling II
                  </td>
                  <td
                    className={cn(
                      "px-3",
                      draftDensity === "compact" ? "py-1.5" : "py-2.5"
                    )}
                  >
                    <StatusPill status="IN_PROGRESS" size="sm" />
                  </td>
                  <td
                    className={cn(
                      "px-3 text-right font-mono tabular-nums text-ink-primary font-semibold",
                      draftDensity === "compact" ? "py-1.5" : "py-2.5"
                    )}
                  >
                    64%
                  </td>
                </tr>
                <tr
                  className={cn(
                    "transition-colors",
                    draftDensity === "compact" ? "h-[38px]" : "h-[44px]"
                  )}
                >
                  <td
                    className={cn(
                      "px-3 font-mono tabular-nums text-ink-secondary whitespace-nowrap",
                      draftDensity === "compact" ? "py-1.5" : "py-2.5"
                    )}
                  >
                    PRJ-CONTOH-02
                  </td>
                  <td
                    className={cn(
                      "px-3 font-medium text-ink-primary",
                      draftDensity === "compact" ? "py-1.5" : "py-2.5"
                    )}
                  >
                    Pengadaan Pipa Gorong-Gorong
                  </td>
                  <td
                    className={cn(
                      "px-3",
                      draftDensity === "compact" ? "py-1.5" : "py-2.5"
                    )}
                  >
                    <StatusPill status="APPROVED" size="sm" />
                  </td>
                  <td
                    className={cn(
                      "px-3 text-right font-mono tabular-nums text-ink-primary font-semibold",
                      draftDensity === "compact" ? "py-1.5" : "py-2.5"
                    )}
                  >
                    100%
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Footer Dirty-State */}
      <div className="px-5 py-3.5 bg-sidebar border-t border-line-subtle flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs">
          {hasUnsaved ? (
            <>
              <span
                className="h-2 w-2 rounded-full bg-status-warning-dot shrink-0"
                aria-hidden="true"
              />
              <span className="text-status-warning-text font-medium">
                Perubahan tampilan belum diterapkan
              </span>
            </>
          ) : (
            <>
              <CheckCircle2
                className="w-3.5 h-3.5 text-status-success-text shrink-0"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <span className="text-ink-secondary">
                Sesuai pengaturan tampilan aktif
              </span>
            </>
          )}
        </div>

        <div className="flex items-center justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleReset}
            disabled={!hasUnsaved}
            className="h-11 sm:h-9 text-xs"
          >
            Batalkan
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={handleSave}
            disabled={!hasUnsaved}
            className="h-11 sm:h-9 text-xs font-medium"
          >
            Terapkan Tampilan
          </Button>
        </div>
      </div>
    </div>
  );
}
