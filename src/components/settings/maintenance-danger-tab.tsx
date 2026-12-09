"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  Database,
  Download,
  Layers,
  Loader2,
  RotateCcw,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { StatusPill } from "@/components/shared/status-pill";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useAppState } from "@/context/app-state-context";
import { useOnboarding } from "@/context/onboarding-context";
import { exportFullBackupSnapshotAction } from "@/server/actions/state-slices";
import { toast } from "sonner";

export function MaintenanceDangerTab() {
  const {
    projects,
    afces,
    prs,
    pos,
    grs,
    vendorEvaluations,
    goodsHandovers,
    uspks,
    technicalEvaluations,
    spkContracts,
    dailyProgress,
    weeklyProgress,
    comments,
    attachments,
    auditLogs,
    notifications,
    regions,
    companies,
    locations,
    blocks,
    materials,
    suppliers,
    users,
    approvalMatrix,
    projectCategories,
    projectTypes,
    procurementTypes,
    userProfile,
    canManageSystem,
    seedDemoProjects,
    clearDemoData,
    resetToEmptyProduction,
  } = useAppState();
  const { resetAllUsersOnboarding } = useOnboarding();

  const [isSeedDemoOpen, setIsSeedDemoOpen] = useState(false);
  const [isClearDemoOpen, setIsClearDemoOpen] = useState(false);
  const [isResetEmptyOpen, setIsResetEmptyOpen] = useState(false);
  const [isResetOnboardingAllOpen, setIsResetOnboardingAllOpen] =
    useState(false);
  const [showWelcomeOnResetAll, setShowWelcomeOnResetAll] = useState(false);
  const [loadingAction, setLoadingAction] = useState<string | null>(null);
  const [confirmKeyword, setConfirmKeyword] = useState("");
  const [isExportingBackup, setIsExportingBackup] = useState(false);

  const handleExportJson = async () => {
    if (isExportingBackup) return;
    setIsExportingBackup(true);
    try {
      let dataPayload: Record<string, unknown>;
      if (canManageSystem) {
        const res = await exportFullBackupSnapshotAction();
        if (!res.success) {
          toast.error(
            res.error || "Gagal mengekspor data cadangan dari server."
          );
          return;
        }
        dataPayload = res.snapshot;
      } else {
        dataPayload = {
          projects,
          afces,
          prs,
          pos,
          grs,
          vendorEvaluations,
          goodsHandovers,
          uspks,
          technicalEvaluations,
          spkContracts,
          dailyProgress,
          weeklyProgress,
          comments,
          attachments,
          auditLogs,
          notifications,
          regions,
          companies,
          locations,
          blocks,
          materials,
          suppliers,
          users,
          approvalMatrix,
          projectCategories,
          projectTypes,
          procurementTypes,
          userProfile,
        };
      }

      const backupData = {
        exportedAt: new Date().toISOString(),
        version: "2.0",
        appName: "WM-Toolkit Project Management Perkebunan",
        data: dataPayload,
      };

      const blob = new Blob([JSON.stringify(backupData, null, 2)], {
        type: "application/json;charset=utf-8",
      });
      const url = URL.createObjectURL(blob);
      const downloadAnchor = document.createElement("a");
      downloadAnchor.href = url;
      downloadAnchor.download = `wm_toolkit_backup_${new Date()
        .toISOString()
        .slice(0, 10)}.json`;
      document.body.appendChild(downloadAnchor);
      downloadAnchor.click();
      downloadAnchor.remove();
      URL.revokeObjectURL(url);

      toast.success("Cadangan data JSON berhasil diekspor dan diunduh.");
    } catch {
      toast.error("Gagal mengekspor data cadangan.");
    } finally {
      setIsExportingBackup(false);
    }
  };

  const handleSeedDemoProjects = async () => {
    setLoadingAction("seedDemo");
    try {
      const ok = await seedDemoProjects();
      if (ok) {
        setIsSeedDemoOpen(false);
      }
    } finally {
      setLoadingAction(null);
    }
  };

  const handleClearDemo = async () => {
    setLoadingAction("clearDemo");
    try {
      const ok = await clearDemoData();
      if (ok) {
        setIsClearDemoOpen(false);
      }
    } finally {
      setLoadingAction(null);
    }
  };

  const handleResetEmptyProduction = async () => {
    if (confirmKeyword !== "PRODUKSI") {
      toast.error('Ketik kata "PRODUKSI" untuk mengonfirmasi reset total.');
      return;
    }
    setLoadingAction("resetEmpty");
    try {
      const ok = await resetToEmptyProduction(confirmKeyword);
      if (ok) {
        setIsResetEmptyOpen(false);
        setConfirmKeyword("");
      }
    } finally {
      setLoadingAction(null);
    }
  };

  const handleResetOnboardingAll = async () => {
    setLoadingAction("resetOnboardingAll");
    try {
      const res = await resetAllUsersOnboarding({
        showWelcomeModal: showWelcomeOnResetAll,
      });
      if (res.success) {
        setIsResetOnboardingAllOpen(false);
        setShowWelcomeOnResetAll(false);
        toast.success(
          `Progres Panduan PIC ${res.affectedUsers ?? 0} akun pengguna berhasil diatur ulang ke 0/7.`
        );
      } else {
        toast.error(res.error || "Gagal mereset panduan seluruh user.");
      }
    } finally {
      setLoadingAction(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Zona 1: Ringkasan Basis Data & Ekspor Arsip (Aman) */}
      <section
        aria-labelledby="maintenance-backup-heading"
        className="rounded-lg border border-line bg-surface text-ink-primary overflow-hidden"
      >
        <div className="p-5 border-b border-line-subtle bg-sidebar flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2
              id="maintenance-backup-heading"
              className="text-sm font-semibold tracking-tight text-ink-primary"
            >
              Ringkasan Data &amp; Ekspor Cadangan
            </h2>
            <p className="text-xs text-ink-secondary mt-0.5">
              Pantau volume entitas aktif pada PostgreSQL dan unduh arsip JSON kapan saja sebelum pemeliharaan.
            </p>
          </div>
          <StatusPill tone="success" label="Aman / Baca Saja" size="sm" />
        </div>

        <div className="divide-y divide-line-subtle text-xs">
          <div className="p-5 space-y-3">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3 rounded-lg border border-line bg-canvas">
                <span className="text-[11px] text-ink-muted block">
                  Proyek Aktif
                </span>
                <span className="text-base font-bold font-mono tabular-nums text-ink-primary mt-0.5 block">
                  {projects.length}
                </span>
              </div>
              <div className="p-3 rounded-lg border border-line bg-canvas">
                <span className="text-[11px] text-ink-muted block">
                  Dokumen AFCE
                </span>
                <span className="text-base font-bold font-mono tabular-nums text-ink-primary mt-0.5 block">
                  {afces.length}
                </span>
              </div>
              <div className="p-3 rounded-lg border border-line bg-canvas">
                <span className="text-[11px] text-ink-muted block">
                  PO &amp; SPK
                </span>
                <span className="text-base font-bold font-mono tabular-nums text-ink-primary mt-0.5 block">
                  {pos.length + spkContracts.length}
                </span>
              </div>
              <div className="p-3 rounded-lg border border-line bg-canvas">
                <span className="text-[11px] text-ink-muted block">
                  Log Progres
                </span>
                <span className="text-base font-bold font-mono tabular-nums text-ink-primary mt-0.5 block">
                  {dailyProgress.length + weeklyProgress.length}
                </span>
              </div>
            </div>

            <p className="text-[11px] text-ink-muted font-mono tabular-nums">
              Master Data aktif: {companies.length} PT - {locations.length} Kebun - {users.length} Pengguna terdaftar
            </p>
          </div>

          <div className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="md:w-2/3">
              <span className="font-medium text-ink-primary block text-xs">
                Ekspor Arsip Lengkap (JSON)
              </span>
              <span className="text-[11px] text-ink-muted">
                Unduh seluruh struktur proyek, matriks persetujuan, pengadaan barang/jasa, progres, diskusi, dan master data dalam berkas JSON.
              </span>
            </div>
            <div className="md:w-1/3 flex md:justify-end">
              <Button
                type="button"
                variant="outline"
                size="sm"
                isLoading={isExportingBackup}
                disabled={isExportingBackup}
                onClick={() => void handleExportJson()}
                className="h-11 sm:h-9 text-xs gap-1.5"
              >
                {!isExportingBackup && (
                  <Download
                    className="w-3.5 h-3.5 text-ink-muted"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                )}
                <span>
                  {isExportingBackup ? "Menyiapkan JSON..." : "Unduh Berkas JSON"}
                </span>
              </Button>
            </div>
          </div>
        </div>
      </section>

      {/* Zona 2: Utilitas Lingkungan & Panduan (Terkendali / Netral) */}
      <section
        aria-labelledby="maintenance-utilities-heading"
        className="rounded-lg border border-line bg-surface text-ink-primary overflow-hidden"
      >
        <div className="p-5 border-b border-line-subtle bg-sidebar flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2
              id="maintenance-utilities-heading"
              className="text-sm font-semibold tracking-tight text-ink-primary"
            >
              Utilitas Lingkungan &amp; Panduan PIC
            </h2>
            <p className="text-xs text-ink-secondary mt-0.5">
              Pengaturan ulang status onboarding pengguna serta penyediaan portofolio demo terstruktur.
            </p>
          </div>
          {!canManageSystem && (
            <StatusPill tone="warning" label="Khusus Admin" size="sm" />
          )}
        </div>

        <div className="divide-y divide-line-subtle text-xs">
          <div className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="md:w-2/3 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium text-ink-primary text-xs inline-flex items-center gap-1.5">
                  <RotateCcw
                    className="w-3.5 h-3.5 text-brand-subtle-text"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <span>Atur Ulang Progres Panduan PIC Semua User (0/7)</span>
                </span>
                <StatusPill tone="neutral" label="Non-destruktif" size="sm" />
              </div>
              <p className="text-[11px] text-ink-muted">
                Mengembalikan status checklist Panduan PIC milik seluruh pengguna di database ke 0/7 dan menampilkan panel checklist Dashboard kembali tanpa menghapus data proyek.
              </p>
            </div>
            <div className="md:w-1/3 flex md:justify-end">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!canManageSystem || !!loadingAction}
                onClick={() => {
                  setShowWelcomeOnResetAll(false);
                  setIsResetOnboardingAllOpen(true);
                }}
                className="h-11 sm:h-9 text-xs gap-1.5"
              >
                {loadingAction === "resetOnboardingAll" ? (
                  <Loader2
                    className="w-3.5 h-3.5 animate-spin"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                ) : (
                  <RotateCcw
                    className="w-3.5 h-3.5"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                )}
                <span>Reset Panduan (0/7)</span>
              </Button>
            </div>
          </div>

          <div className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="md:w-2/3 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium text-ink-primary text-xs inline-flex items-center gap-1.5">
                  <Layers
                    className="w-3.5 h-3.5 text-brand-subtle-text"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <span>Muat Data Demo (8 Proyek)</span>
                </span>
                <StatusPill tone="warning" label="Ganti Transaksi" size="sm" />
              </div>
              <p className="text-[11px] text-ink-muted">
                Mengisi 8 proyek contoh perkebunan (2 selesai, 2 berjalan normal, 2 waspada, 1 kritis, dan 1 menunggu approval AFCE). Transaksi proyek lama akan diganti bersih tanpa menghapus Master Data, akun pengguna, dan audit log.
              </p>
            </div>
            <div className="md:w-1/3 flex md:justify-end">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!canManageSystem || !!loadingAction}
                onClick={() => setIsSeedDemoOpen(true)}
                className="h-11 sm:h-9 text-xs gap-1.5 text-brand-subtle-text border-brand-border bg-brand-subtle hover:bg-surface-hover"
              >
                {loadingAction === "seedDemo" ? (
                  <Loader2
                    className="w-3.5 h-3.5 animate-spin"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                ) : (
                  <Layers
                    className="w-3.5 h-3.5"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                )}
                <span>Muat 8 Proyek Demo</span>
              </Button>
            </div>
          </div>
        </div>
      </section>

      {/* Zona 3: Zona Berbahaya (Hanya Aksi Hapus Permanen) */}
      <section
        aria-labelledby="maintenance-danger-heading"
        className="rounded-lg border border-status-danger-border bg-surface text-ink-primary overflow-hidden"
      >
        <div className="p-5 border-b border-status-danger-border bg-status-danger-bg/40 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2
              id="maintenance-danger-heading"
              className="text-sm font-semibold tracking-tight text-ink-primary flex items-center gap-2"
            >
              <Database
                className="w-4 h-4 text-status-danger-text"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <span>Zona Berbahaya (Penghapusan Transaksi)</span>
            </h2>
            <p className="text-xs text-ink-secondary mt-0.5">
              Tindakan di bawah menghapus seluruh data transaksi proyek secara permanen. Master data, akun pengguna, dan jejak audit log tetap dipertahankan.
            </p>
          </div>
          <StatusPill tone="danger" label="Permanen" size="sm" />
        </div>

        <div className="divide-y divide-line-subtle text-xs">
          <div className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="md:w-2/3 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium text-ink-primary text-xs inline-flex items-center gap-1.5">
                  <Trash2
                    className="w-3.5 h-3.5 text-status-warning-text"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <span>Kosongkan Data Transaksi Proyek</span>
                </span>
                <StatusPill tone="warning" label="Hapus Transaksi" size="sm" />
              </div>
              <p className="text-[11px] text-ink-muted">
                Menghapus seluruh transaksi proyek (proyek, AFCE, PR, PO, GR, BAST, USPK, SPK, progres, diskusi, lampiran) tanpa menghapus Master Data, akun pengguna, dan catatan audit log historis.
              </p>
            </div>
            <div className="md:w-1/3 flex md:justify-end">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!canManageSystem || !!loadingAction}
                onClick={() => setIsClearDemoOpen(true)}
                className="h-11 sm:h-9 text-xs gap-1.5 text-status-warning-text border-status-warning-border bg-status-warning-bg hover:bg-surface-hover"
              >
                {loadingAction === "clearDemo" ? (
                  <Loader2
                    className="w-3.5 h-3.5 animate-spin"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                ) : (
                  <Trash2
                    className="w-3.5 h-3.5"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                )}
                <span>Kosongkan Transaksi</span>
              </Button>
            </div>
          </div>

          <div className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="md:w-2/3 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium text-status-danger-text text-xs inline-flex items-center gap-1.5">
                  <ShieldAlert
                    className="w-3.5 h-3.5"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <span>Reset ke Basis Data Kosong Produksi</span>
                </span>
                <StatusPill tone="danger" label="Konfirmasi Ganda" size="sm" />
              </div>
              <p className="text-[11px] text-ink-muted">
                Mengosongkan seluruh transaksi proyek dan notifikasi terkait agar siap untuk lingkungan operasional baru. Master Data, akun pengguna, dan rekaman audit log tetap dipertahankan sebagai jejak permanen.
              </p>
            </div>
            <div className="md:w-1/3 flex md:justify-end">
              <Button
                type="button"
                variant="destructive"
                size="sm"
                disabled={!canManageSystem || !!loadingAction}
                onClick={() => {
                  setConfirmKeyword("");
                  setIsResetEmptyOpen(true);
                }}
                className="h-11 sm:h-9 text-xs gap-1.5"
              >
                {loadingAction === "resetEmpty" ? (
                  <Loader2
                    className="w-3.5 h-3.5 animate-spin"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                ) : (
                  <AlertTriangle
                    className="w-3.5 h-3.5"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                )}
                <span>Reset untuk Produksi</span>
              </Button>
            </div>
          </div>
        </div>
      </section>

      {/* Dialogs */}
      <Dialog open={isSeedDemoOpen} onOpenChange={setIsSeedDemoOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-sm font-semibold flex items-center gap-2 text-ink-primary">
              <Layers
                className="w-4 h-4 text-brand-subtle-text"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              Konfirmasi Muat Data Demo (8 Proyek)
            </DialogTitle>
            <DialogDescription className="text-xs text-ink-secondary pt-2">
              {projects.length > 0 ? (
                <>
                  Saat ini terdapat{" "}
                  <span className="font-mono font-semibold tabular-nums text-ink-primary">
                    {projects.length}
                  </span>{" "}
                  proyek aktif beserta transaksi terkait. Seluruh transaksi proyek lama akan diganti bersih dengan 8 proyek demo tanpa menghapus Master Data, akun pengguna, dan audit log historis.
                </>
              ) : (
                "Sistem akan menyinkronkan Master Data standar dan mengisi 8 proyek contoh lengkap untuk keperluan presentasi demo."
              )}
            </DialogDescription>
          </DialogHeader>

          <div className="rounded-lg border border-line bg-sidebar p-3 space-y-1.5 text-[11px] text-ink-secondary">
            <div className="font-semibold text-ink-primary">
              Komposisi Portofolio Demo:
            </div>
            <ul className="space-y-1 list-disc pl-4">
              <li>
                <span className="font-mono tabular-nums font-semibold text-ink-primary">
                  2
                </span>{" "}
                proyek Selesai (EWS Normal, jalur Barang dan Gabungan hingga BAST/PHO/FHO)
              </li>
              <li>
                <span className="font-mono tabular-nums font-semibold text-ink-primary">
                  2
                </span>{" "}
                proyek Berjalan Normal (jalur Gabungan dan Jasa dengan progres on-track)
              </li>
              <li>
                <span className="font-mono tabular-nums font-semibold text-ink-primary">
                  2
                </span>{" "}
                proyek Berjalan EWS Warning (revisi jadwal + tenggat H+2)
              </li>
              <li>
                <span className="font-mono tabular-nums font-semibold text-ink-primary">
                  1
                </span>{" "}
                proyek Berjalan EWS Critical (overdue dengan PR/PO terlambat)
              </li>
              <li>
                <span className="font-mono tabular-nums font-semibold text-ink-primary">
                  1
                </span>{" "}
                proyek Direncanakan (AFCE Menunggu Approval Level 2 untuk demo otorisasi)
              </li>
            </ul>
          </div>

          <DialogFooter className="gap-2 sm:gap-0 pt-2">
            <DialogClose asChild>
              <Button type="button" variant="outline" size="sm" className="h-11 sm:h-9 text-xs">
                Batal
              </Button>
            </DialogClose>
            <Button
              type="button"
              size="sm"
              disabled={loadingAction === "seedDemo"}
              onClick={handleSeedDemoProjects}
              className="h-11 sm:h-9 text-xs gap-1.5"
            >
              {loadingAction === "seedDemo" && (
                <Loader2
                  className="w-3.5 h-3.5 animate-spin"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
              )}
              <span>Ya, Muat 8 Proyek Demo</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={isClearDemoOpen} onOpenChange={setIsClearDemoOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-sm font-semibold flex items-center gap-2 text-status-warning-text">
              <Trash2 className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
              Konfirmasi Pengosongan Transaksi Proyek
            </DialogTitle>
            <DialogDescription className="text-xs text-ink-secondary pt-2">
              Apakah Anda yakin ingin mengosongkan seluruh data transaksi proyek? Proyek, AFCE, PR, PO, GR, USPK, SPK, dan progres fisik akan dihapus permanen. Master data, akun pengguna, dan audit log historis tetap dipertahankan.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-0 pt-2">
            <DialogClose asChild>
              <Button type="button" variant="outline" size="sm" className="h-11 sm:h-9 text-xs">
                Batal
              </Button>
            </DialogClose>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              disabled={loadingAction === "clearDemo"}
              onClick={handleClearDemo}
              className="h-11 sm:h-9 text-xs gap-1.5"
            >
              {loadingAction === "clearDemo" && (
                <Loader2
                  className="w-3.5 h-3.5 animate-spin"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
              )}
              <span>Ya, Kosongkan Transaksi</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={isResetEmptyOpen} onOpenChange={setIsResetEmptyOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-sm font-semibold flex items-center gap-2 text-status-danger-text">
              <AlertTriangle
                className="w-4 h-4"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              Konfirmasi Reset Basis Data Produksi
            </DialogTitle>
            <DialogDescription className="text-xs text-ink-secondary pt-2">
              Tindakan ini akan mengosongkan seluruh proyek, AFCE, PR, PO, GR, USPK, SPK, progres fisik, komentar, dan lampiran (rekaman audit log tetap dipertahankan sebagai jejak permanen). Tindakan ini <strong>tidak dapat dibatalkan</strong>.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-2 py-2">
            <label
              htmlFor="reset-confirm-keyword"
              className="text-[11px] text-ink-secondary block"
            >
              Untuk mengonfirmasi tindakan ini, ketik{" "}
              <strong className="text-ink-primary font-mono">PRODUKSI</strong> di bawah ini:
            </label>
            <Input
              id="reset-confirm-keyword"
              type="text"
              placeholder="Ketik PRODUKSI"
              value={confirmKeyword}
              onChange={(e) => setConfirmKeyword(e.target.value)}
              className="h-11 sm:h-9 text-xs font-mono"
            />
          </div>

          <DialogFooter className="gap-2 sm:gap-0 pt-2">
            <DialogClose asChild>
              <Button type="button" variant="outline" size="sm" className="h-11 sm:h-9 text-xs">
                Batal
              </Button>
            </DialogClose>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              disabled={
                confirmKeyword !== "PRODUKSI" || loadingAction === "resetEmpty"
              }
              onClick={handleResetEmptyProduction}
              className="h-11 sm:h-9 text-xs gap-1.5"
            >
              {loadingAction === "resetEmpty" && (
                <Loader2
                  className="w-3.5 h-3.5 animate-spin"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
              )}
              <span>Reset ke Database Produksi</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={isResetOnboardingAllOpen}
        onOpenChange={setIsResetOnboardingAllOpen}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-sm font-semibold flex items-center gap-2 text-ink-primary">
              <RotateCcw
                className="w-4 h-4 text-brand-subtle-text"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              Konfirmasi Reset Panduan PIC Semua User (0/7)
            </DialogTitle>
            <DialogDescription className="text-xs text-ink-secondary pt-2">
              Seluruh akun pengguna di database akan diatur ulang progres Panduan PIC-nya menjadi 0/7 dan panel checklist di Dashboard ditampilkan kembali. Data proyek dan transaksi tidak berubah.
            </DialogDescription>
          </DialogHeader>

          <div className="flex items-start justify-between gap-3 rounded-lg border border-line bg-sidebar p-3">
            <div className="space-y-0.5">
              <label
                htmlFor="settings-reset-all-welcome"
                className="text-xs font-medium text-ink-primary cursor-pointer"
              >
                Tampilkan ulang dialog sambutan awal untuk semua user
              </label>
              <p className="text-[11px] text-ink-secondary">
                Jika aktif, modal Selamat Datang akan tampil kembali saat user membuka aplikasi berikutnya.
              </p>
            </div>
            <Switch
              id="settings-reset-all-welcome"
              checked={showWelcomeOnResetAll}
              onCheckedChange={setShowWelcomeOnResetAll}
            />
          </div>

          <DialogFooter className="gap-2 sm:gap-0 pt-2">
            <DialogClose asChild>
              <Button type="button" variant="outline" size="sm" className="h-11 sm:h-9 text-xs">
                Batal
              </Button>
            </DialogClose>
            <Button
              type="button"
              size="sm"
              disabled={loadingAction === "resetOnboardingAll"}
              onClick={handleResetOnboardingAll}
              className="h-11 sm:h-9 text-xs gap-1.5"
            >
              {loadingAction === "resetOnboardingAll" && (
                <Loader2
                  className="w-3.5 h-3.5 animate-spin"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
              )}
              <span>Ya, Reset Panduan (0/7)</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
