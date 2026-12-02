"use client";

import React, { useState } from "react";
import { Sun, Moon, Laptop, SlidersHorizontal } from "lucide-react";
import { useTheme } from "next-themes";
import { Button } from "@/components/ui/button";
import { useAppState } from "@/context/app-state-context";
import { toast } from "sonner";

export function AppearanceScheduleTab() {
  const { theme, setTheme } = useTheme();
  const { tableDensity, setTableDensity } = useAppState();
  const [mounted, setMounted] = useState(false);
  const [draftTheme, setDraftTheme] = useState<string>("system");
  const [draftDensity, setDraftDensity] = useState<"comfortable" | "compact">(tableDensity);

  React.useEffect(() => {
    setMounted(true);
  }, []);

  React.useEffect(() => {
    if (mounted && theme) {
      setDraftTheme(theme);
    }
  }, [mounted, theme]);

  React.useEffect(() => {
    setDraftDensity(tableDensity);
  }, [tableDensity]);

  const activeTheme = mounted ? draftTheme : "system";
  const hasUnsaved =
    (mounted && Boolean(theme) && draftTheme !== theme) || draftDensity !== tableDensity;

  const handleSave = () => {
    if (mounted) {
      setTheme(draftTheme);
    }
    setTableDensity(draftDensity);
    toast.success("Preferensi tampilan antarmuka berhasil disimpan.");
  };

  const handleReset = () => {
    if (mounted && theme) {
      setDraftTheme(theme);
    }
    setDraftDensity(tableDensity);
    toast.info("Perubahan tampilan dibatalkan.");
  };

  return (
    <div className="rounded-lg border border-line bg-surface text-ink-primary overflow-hidden">
      <div className="p-5 border-b border-line-subtle bg-sidebar">
        <h2 className="text-base font-semibold tracking-tight text-ink-primary">
          Tampilan &amp; Antarmuka
        </h2>
        <p className="text-xs text-ink-secondary mt-0.5">
          Atur mode tema visual dan kepadatan baris tabel operasional sesuai kebutuhan kerja Anda.
        </p>
      </div>

      <div className="divide-y divide-line-subtle text-xs">
        <div className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="md:w-1/3">
            <span className="font-medium text-ink-primary block text-xs">Mode Tema Visual</span>
            <span className="text-[11px] text-ink-muted">
              Pilih mode terang untuk kondisi lapangan, mode gelap untuk kantor, atau ikuti pengaturan perangkat.
            </span>
          </div>
          <div
            role="group"
            aria-label="Mode tema visual"
            className="md:w-2/3 flex items-center gap-1.5 bg-sidebar p-1 rounded-lg max-w-sm border border-line"
          >
            <Button
              type="button"
              size="sm"
              aria-pressed={activeTheme === "light"}
              variant={activeTheme === "light" ? "default" : "ghost"}
              onClick={() => setDraftTheme("light")}
              className="flex-1 h-9 text-xs gap-1.5 shadow-none"
            >
              <Sun className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
              Terang
            </Button>
            <Button
              type="button"
              size="sm"
              aria-pressed={activeTheme === "dark"}
              variant={activeTheme === "dark" ? "default" : "ghost"}
              onClick={() => setDraftTheme("dark")}
              className="flex-1 h-9 text-xs gap-1.5 shadow-none"
            >
              <Moon className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
              Gelap
            </Button>
            <Button
              type="button"
              size="sm"
              aria-pressed={activeTheme === "system"}
              variant={activeTheme === "system" ? "default" : "ghost"}
              onClick={() => setDraftTheme("system")}
              className="flex-1 h-9 text-xs gap-1.5 shadow-none"
            >
              <Laptop className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
              Sistem
            </Button>
          </div>
        </div>

        <div className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="md:w-1/3">
            <span className="font-medium text-ink-primary block text-xs">Kepadatan Tabel Data</span>
            <span className="text-[11px] text-ink-muted">
              Mode padat menampilkan lebih banyak baris proyek dan transaksi pengadaan dalam satu layar.
            </span>
          </div>
          <div
            role="group"
            aria-label="Kepadatan tabel data"
            className="md:w-2/3 flex items-center gap-1.5 bg-sidebar p-1 rounded-lg max-w-sm border border-line"
          >
            <Button
              type="button"
              size="sm"
              aria-pressed={draftDensity === "comfortable"}
              variant={draftDensity === "comfortable" ? "default" : "ghost"}
              onClick={() => setDraftDensity("comfortable")}
              className="flex-1 h-9 text-xs gap-1.5 shadow-none"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
              Nyaman
            </Button>
            <Button
              type="button"
              size="sm"
              aria-pressed={draftDensity === "compact"}
              variant={draftDensity === "compact" ? "default" : "ghost"}
              onClick={() => setDraftDensity("compact")}
              className="flex-1 h-9 text-xs gap-1.5 shadow-none"
            >
              Padat
            </Button>
          </div>
        </div>
      </div>

      <div className="p-4 bg-sidebar border-t border-line-subtle flex items-center justify-end gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={handleReset}
          disabled={!hasUnsaved}
          className="h-9 text-xs"
        >
          Batal
        </Button>
        <Button
          type="button"
          size="sm"
          onClick={handleSave}
          disabled={!hasUnsaved}
          className="h-9 text-xs font-medium"
        >
          Simpan Perubahan
        </Button>
      </div>
    </div>
  );
}
