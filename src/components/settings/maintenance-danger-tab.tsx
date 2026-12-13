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
import { useUserUiState } from "@/context/domains/user-ui-context";
import { useProjectsWorkflowState } from "@/context/domains/projects-workflow-context";
import { useMasterDataState } from "@/context/domains/master-data-context";
import { useNotificationsState } from "@/context/domains/notifications-context";
import { useProjectCollaborationState } from "@/context/domains/project-collaboration-context";
import { broadcastStateSync } from "@/context/domains/sync-channel";
import { useOnboarding } from "@/context/onboarding-context";
import {
  clearDemoDataAction,
  resetToEmptyProductionAction,
  seedDemoProjectsAction,
} from "@/server/actions/admin";
import { exportFullBackupSnapshotAction } from "@/server/actions/state-slices";
import { getTodayWibDateKey } from "@/lib/wib-date";
import { toast } from "sonner";

const SEED_DEMO_CONFIRMATION_PHRASE = "MUAT DATA DEMO";
const CLEAR_DEMO_CONFIRMATION_PHRASE = "HAPUS DATA DEMO";

export function MaintenanceDangerTab() {
  const { userProfile, canManageSystem, setLoadError } = useUserUiState();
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
    workItemWeeklyEntries,
    auditLogs,
    refreshProjectsSlice,
  } = useProjectsWorkflowState();
  const {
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
    reportingCalendarSetting,
    reportingWeekDefinitions,
    refreshMasterDataSlice,
  } = useMasterDataState();
  const { notifications, refreshNotificationsSlice } = useNotificationsState();
  const { commentsByProject, attachmentsByProject, clearCollaborationSlice } =
    useProjectCollaborationState();
  const { resetAllUsersOnboarding } = useOnboarding();

  const refreshAllSlices = async () => {
    await Promise.all([
      refreshMasterDataSlice({ broadcast: false }),
      refreshProjectsSlice({ broadcast: false }),
      refreshNotificationsSlice({ broadcast: false }),
    ]);
    clearCollaborationSlice();
    setLoadError(null);
    broadcastStateSync("ALL");
  };

  const [isSeedDemoOpen, setIsSeedDemoOpen] = useState(false);
  const [isClearDemoOpen, setIsClearDemoOpen] = useState(false);
  const [isResetEmptyOpen, setIsResetEmptyOpen] = useState(false);
  const [isResetOnboardingAllOpen, setIsResetOnboardingAllOpen] =
    useState(false);
  const [showWelcomeOnResetAll, setShowWelcomeOnResetAll] = useState(false);
  const [loadingAction, setLoadingAction] = useState<string | null>(null);
  const [seedDemoPhrase, setSeedDemoPhrase] = useState("");
  const [clearDemoPhrase, setClearDemoPhrase] = useState("");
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
          workItemWeeklyEntries,
          comments: Object.values(commentsByProject).flat(),
          attachments: Object.values(attachmentsByProject).flat(),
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
          reportingCalendarSetting,
          reportingWeekDefinitions,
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
      downloadAnchor.download = `wm_toolkit_backup_${getTodayWibDateKey()}.json`;
      document.body.appendChild(downloadAnchor);
      downloadAnchor.click();
      downloadAnchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);

      toast.success("Cadangan data JSON berhasil diekspor dan diunduh.");
    } catch {
      toast.error("Gagal mengekspor data cadangan.");
    } finally {
      setIsExportingBackup(false);
    }
  };

  const handleSeedDemoProjects = async () => {
    if (loadingAction !== null) return;
    if (seedDemoPhrase !== SEED_DEMO_CONFIRMATION_PHRASE) {
      toast.error(
        `Ketik frasa "${SEED_DEMO_CONFIRMATION_PHRASE}" secara tepat untuk melanjutkan.`
      );
      return;
    }
    setLoadingAction("seedDemo");
    try {
      const res = await seedDemoProjectsAction(seedDemoPhrase);
      if (!res.success) {
        toast.error(
          res.message || "Gagal memuat data proyek demo. Coba beberapa saat lagi."
        );
        return;
      }
      try {
        localStorage.removeItem("wm_toolkit_prefs_v2");
        localStorage.removeItem("wm_toolkit_state_v1");
        localStorage.removeItem("wm_toolkit_state");
      } catch {
        // Abaikan error penyimpanan lokal browser
      }
      await refreshAllSlices();
      toast.success(res.message);
      setIsSeedDemoOpen(false);
      setSeedDemoPhrase("");
    } catch {
      toast.error("Gagal memuat data proyek demo. Coba beberapa saat lagi.");
    } finally {
      setLoadingAction(null);
    }
  };

  const handleClearDemo = async () => {
    if (clearDemoPhrase !== CLEAR_DEMO_CONFIRMATION_PHRASE) {
      toast.error(
        `Ketik frasa "${CLEAR_DEMO_CONFIRMATION_PHRASE}" secara tepat untuk melanjutkan.`
      );
      return;
    }
    setLoadingAction("clearDemo");
    try {
      const res = await clearDemoDataAction(clearDemoPhrase);
      if (!res.success) {
        toast.error(
          res.message || "Gagal membersihkan data transaksi. Coba beberapa saat lagi."
        );
        return;
      }
      try {
        localStorage.removeItem("wm_toolkit_state_v2");
        localStorage.removeItem("wm_toolkit_state_v1");
        localStorage.removeItem("wm_toolkit_state");
      } catch {
        // Abaikan error penyimpanan lokal browser
      }
      await refreshAllSlices();
      toast.success(res.message);
      setIsClearDemoOpen(false);
      setClearDemoPhrase("");
    } catch {
      toast.error("Gagal membersihkan data transaksi. Coba beberapa saat lagi.");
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
      const res = await resetToEmptyProductionAction(confirmKeyword);
      if (!res.success) {
        toast.error(
          res.message || "Gagal mereset data produksi. Coba beberapa saat lagi."
        );
        return;
      }
      try {
        localStorage.removeItem("wm_toolkit_prefs_v2");
        localStorage.removeItem("wm_toolkit_state_v1");
        localStorage.removeItem("wm_toolkit_state");
      } catch {
        // Abaikan error penyimpanan lokal browser
      }
      await refreshAllSlices();
      toast.success(res.message);
      setIsResetEmptyOpen(false);
      setConfirmKeyword("");
    } catch {
      toast.error("Gagal mereset data produksi. Coba beberapa saat lagi.");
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
        toast.error(res.error || "Gagal mereset panduan seluruh pengguna.");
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
              Ringkasan data dan ekspor cadangan
            </h2>
            <p className="text-xs text-ink-secondary mt-0.5">
              Pantau volume entitas aktif pada PostgreSQL dan unduh arsip JSON kapan saja sebelum pemeliharaan.
            </p>
          </div>
          <StatusPill tone="success" label="Aman / Baca saja" size="sm" />
        </div>

        <div className="divide-y divide-line-subtle text-xs">
          <div className="p-5 space-y-3">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3 rounded-lg border border-line bg-canvas">
                <span className="text-[11px] text-ink-muted block">
                  Proyek aktif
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
                  PO dan SPK
                </span>
                <span className="text-base font-bold font-mono tabular-nums text-ink-primary mt-0.5 block">
                  {pos.length + spkContracts.length}
                </span>
              </div>
              <div className="p-3 rounded-lg border border-line bg-canvas">
                <span className="text-[11px] text-ink-muted block">
                  Log progres
                </span>
                <span className="text-base font-bold font-mono tabular-nums text-ink-primary mt-0.5 block">
                  {dailyProgress.length + weeklyProgress.length}
                </span>
              </div>
            </div>

            <p className="text-[11px] text-ink-muted font-mono tabular-nums">
              Master data aktif: {companies.length} PT - {locations.length} kebun - {users.length} pengguna terdaftar
            </p>
          </div>

          <div className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="md:w-2/3">
              <span className="font-medium text-ink-primary block text-xs">
                Ekspor arsip lengkap (JSON)
              </span>
              <span className="text-[11px] text-ink-muted">
                Unduh seluruh struktur proyek, matriks persetujuan, pengadaan barang/jasa, progres harian/mingguan, matriks progres mingguan, kalender pelaporan, diskusi, dan master data dalam berkas JSON.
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
                  {isExportingBackup ? "Menyiapkan JSON..." : "Unduh berkas JSON"}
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
              Utilitas lingkungan dan Panduan PIC
            </h2>
            <p className="text-xs text-ink-secondary mt-0.5">
              Atur ulang status panduan pengguna serta muat portofolio demo terstruktur.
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
                  <span>Atur ulang progres Panduan PIC semua pengguna (0/7)</span>
                </span>
                <StatusPill tone="neutral" label="Non-destruktif" size="sm" />
              </div>
              <p className="text-[11px] text-ink-muted">
                Mengembalikan status daftar periksa Panduan PIC semua pengguna di basis data ke 0/7 dan menampilkan kembali panel di Dasbor tanpa menghapus data proyek.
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
                <span>Reset panduan (0/7)</span>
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
                  <span>Muat data demo (8 proyek)</span>
                </span>
                <StatusPill tone="warning" label="Ganti transaksi" size="sm" />
              </div>
              <p className="text-[11px] text-ink-muted">
                Mengisi 8 proyek contoh perkebunan (2 selesai, 2 berjalan normal, 2 waspada, 1 kritis, dan 1 menunggu persetujuan AFCE). Transaksi proyek lama akan diganti tanpa menghapus Master data, akun pengguna, dan log audit.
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
                <span>Muat 8 proyek demo</span>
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
              <span>Zona berbahaya (penghapusan transaksi)</span>
            </h2>
            <p className="text-xs text-ink-secondary mt-0.5">
              Tindakan di bawah menghapus seluruh data transaksi proyek secara permanen. Master data, akun pengguna, dan jejak audit tetap tersimpan.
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
                  <span>Kosongkan data transaksi proyek</span>
                </span>
                <StatusPill tone="warning" label="Hapus transaksi" size="sm" />
              </div>
              <p className="text-[11px] text-ink-muted">
                Menghapus seluruh transaksi proyek (proyek, AFCE, PR, PO, GR, BAST, USPK, SPK, progres, diskusi, lampiran) tanpa menghapus Master data, akun pengguna, dan catatan log audit.
              </p>
            </div>
            <div className="md:w-1/3 flex md:justify-end">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!canManageSystem || !!loadingAction}
                onClick={() => {
                  setClearDemoPhrase("");
                  setIsClearDemoOpen(true);
                }}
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
                <span>Kosongkan transaksi</span>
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
                  <span>Reset ke basis data kosong produksi</span>
                </span>
                <StatusPill tone="danger" label="Konfirmasi ganda" size="sm" />
              </div>
              <p className="text-[11px] text-ink-muted">
                Mengosongkan seluruh transaksi proyek dan notifikasi untuk memulai operasional baru. Master data, akun pengguna, dan log audit tetap tersimpan.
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
                <span>Reset untuk produksi</span>
              </Button>
            </div>
          </div>
        </div>
      </section>

      {/* Dialogs */}
      <Dialog
        open={isSeedDemoOpen}
        onOpenChange={(open) => {
          if (!open && loadingAction === "seedDemo") return;
          setIsSeedDemoOpen(open);
          if (!open) setSeedDemoPhrase("");
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-sm font-semibold flex items-center gap-2 text-ink-primary">
              <Layers
                className="w-4 h-4 text-brand-subtle-text"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              Muat ulang 8 proyek demo?
            </DialogTitle>
            <DialogDescription className="text-xs text-ink-secondary pt-2">
              {projects.length > 0 ? (
                <>
                  Saat ini ada{" "}
                  <span className="font-mono font-semibold tabular-nums text-ink-primary">
                    {projects.length}
                  </span>{" "}
                  proyek aktif beserta transaksinya. Tindakan ini menghapus seluruh data transaksi proyek yang ada dan menggantinya dengan 8 proyek demo, serta menyinkronkan ulang Master data standar. Akun pengguna dan catatan audit tetap tersimpan.
                </>
              ) : (
                "Tindakan ini menyinkronkan ulang Master data standar dan mengisi 8 proyek contoh lengkap untuk demo aplikasi. Seluruh transaksi proyek lama akan diganti, sementara akun pengguna dan catatan audit tetap tersimpan."
              )}
            </DialogDescription>
          </DialogHeader>

          <div className="rounded-lg border border-line bg-sidebar p-3 space-y-1.5 text-[11px] text-ink-secondary">
            <div className="font-semibold text-ink-primary">
              Komposisi portofolio demo:
            </div>
            <ul className="space-y-1 list-disc pl-4">
              <li>
                <span className="font-mono tabular-nums font-semibold text-ink-primary">
                  2
                </span>{" "}
                proyek selesai (EWS normal, jalur barang dan gabungan hingga BAST, PHO, FHO)
              </li>
              <li>
                <span className="font-mono tabular-nums font-semibold text-ink-primary">
                  2
                </span>{" "}
                proyek berjalan normal (jalur gabungan dan jasa sesuai jadwal)
              </li>
              <li>
                <span className="font-mono tabular-nums font-semibold text-ink-primary">
                  2
                </span>{" "}
                proyek berjalan EWS waspada (revisi jadwal + tenggat H+2)
              </li>
              <li>
                <span className="font-mono tabular-nums font-semibold text-ink-primary">
                  1
                </span>{" "}
                proyek berjalan EWS kritis (melewati tenggat dengan PR/PO terlambat)
              </li>
              <li>
                <span className="font-mono tabular-nums font-semibold text-ink-primary">
                  1
                </span>{" "}
                proyek direncanakan (AFCE menunggu persetujuan tingkat 2 untuk demo otorisasi)
              </li>
            </ul>
          </div>

          <div className="space-y-2 py-1">
            <label
              htmlFor="seed-demo-confirm-phrase"
              className="text-[11px] text-ink-secondary block"
            >
              Ketik{" "}
              <span className="text-ink-primary font-mono font-semibold">
                {SEED_DEMO_CONFIRMATION_PHRASE}
              </span>{" "}
              untuk mengaktifkan tombol muat data demo:
            </label>
            <Input
              id="seed-demo-confirm-phrase"
              type="text"
              placeholder={`Ketik ${SEED_DEMO_CONFIRMATION_PHRASE}`}
              value={seedDemoPhrase}
              onChange={(e) => setSeedDemoPhrase(e.target.value)}
              className="h-11 sm:h-9 text-xs font-mono border-line-strong"
            />
          </div>

          <DialogFooter className="gap-2 sm:gap-0 pt-2">
            <DialogClose asChild>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={loadingAction === "seedDemo"}
                className="h-11 sm:h-9 text-xs"
              >
                Batal
              </Button>
            </DialogClose>
            <Button
              type="button"
              size="sm"
              disabled={
                seedDemoPhrase !== SEED_DEMO_CONFIRMATION_PHRASE ||
                loadingAction === "seedDemo"
              }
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
              <span>Muat 8 proyek demo</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={isClearDemoOpen}
        onOpenChange={(open) => {
          if (!open && loadingAction === "clearDemo") return;
          setIsClearDemoOpen(open);
          if (!open) setClearDemoPhrase("");
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-sm font-semibold flex items-center gap-2 text-status-warning-text">
              <Trash2 className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
              Hapus seluruh data transaksi proyek?
            </DialogTitle>
            <DialogDescription className="text-xs text-ink-secondary pt-2">
              Tindakan ini menghapus permanen seluruh proyek, AFCE, PR, PO, GR, BAST, USPK, SPK, progres lapangan, diskusi, lampiran, dan notifikasi. Data yang sudah terhapus tidak bisa dikembalikan. Master data, akun pengguna, dan catatan audit tetap tersimpan.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-2 py-2">
            <label
              htmlFor="clear-demo-confirm-phrase"
              className="text-[11px] text-ink-secondary block"
            >
              Ketik{" "}
              <span className="text-ink-primary font-mono font-semibold">
                {CLEAR_DEMO_CONFIRMATION_PHRASE}
              </span>{" "}
              untuk mengaktifkan tombol hapus:
            </label>
            <Input
              id="clear-demo-confirm-phrase"
              type="text"
              placeholder={`Ketik ${CLEAR_DEMO_CONFIRMATION_PHRASE}`}
              value={clearDemoPhrase}
              onChange={(e) => setClearDemoPhrase(e.target.value)}
              className="h-11 sm:h-9 text-xs font-mono border-line-strong"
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
                clearDemoPhrase !== CLEAR_DEMO_CONFIRMATION_PHRASE ||
                loadingAction === "clearDemo"
              }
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
              <span>Hapus data transaksi</span>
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
              Reset basis data ke kondisi awal produksi?
            </DialogTitle>
            <DialogDescription className="text-xs text-ink-secondary pt-2">
              Seluruh proyek, AFCE, PR, PO, GR, BAST, USPK, SPK, progres fisik, komentar, lampiran, dan notifikasi akan dihapus permanen dan tidak bisa dikembalikan. Master data, akun pengguna, dan log audit tetap tersimpan.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-2 py-2">
            <label
              htmlFor="reset-confirm-keyword"
              className="text-[11px] text-ink-secondary block"
            >
              Untuk melanjutkan, ketik{" "}
              <span className="text-ink-primary font-mono font-semibold">PRODUKSI</span> di bawah ini:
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
              <span>Reset basis data produksi</span>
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
              Reset panduan PIC semua pengguna (0/7)?
            </DialogTitle>
            <DialogDescription className="text-xs text-ink-secondary pt-2">
              Progres Panduan PIC semua akun pengguna di basis data akan diatur ulang menjadi 0/7 dan panel daftar periksa di Dasbor ditampilkan kembali. Data proyek dan transaksi tidak berubah.
            </DialogDescription>
          </DialogHeader>

          <div className="flex items-start justify-between gap-3 rounded-lg border border-line bg-sidebar p-3">
            <div className="space-y-0.5">
              <label
                htmlFor="settings-reset-all-welcome"
                className="text-xs font-medium text-ink-primary cursor-pointer"
              >
                Tampilkan ulang dialog sambutan awal untuk semua pengguna
              </label>
              <p className="text-[11px] text-ink-secondary">
                Jika aktif, jendela Selamat datang akan tampil kembali saat pengguna membuka aplikasi berikutnya.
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
              <span>Reset panduan (0/7)</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
