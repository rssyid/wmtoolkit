"use client";

import React, { useState } from "react";
import {
  User,
  Palette,
  Bell,
  Database,
  AlertCircle,
  Settings as SettingsIcon,
} from "lucide-react";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { ProfileTab } from "@/components/settings/profile-tab";
import { AppearanceScheduleTab } from "@/components/settings/appearance-schedule-tab";
import { NotificationsTab } from "@/components/settings/notifications-tab";
import { MaintenanceDangerTab } from "@/components/settings/maintenance-danger-tab";
import { useAppState } from "@/context/app-state-context";

export default function SettingsPage() {
  const { canManageSystem, userProfile, isLoading, loadError, refreshFromDatabase } = useAppState();
  const [activeTab, setActiveTab] = useState("profile");
  const [bannerDismissed, setBannerDismissed] = useState(false);

  const isProfileIncomplete =
    !isLoading &&
    !loadError &&
    (!userProfile.role?.trim() ||
      !userProfile.selectedLocation?.trim() ||
      !userProfile.bio?.trim());

  React.useEffect(() => {
    if (activeTab === "maintenance" && !canManageSystem) {
      setActiveTab("profile");
    }
  }, [activeTab, canManageSystem]);

  return (
    <div className="max-w-6xl mx-auto space-y-5">
      <div>
        <div className="flex items-center gap-2 text-xs font-semibold text-brand-subtle-text uppercase tracking-wider">
          <SettingsIcon className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
          <span>Konfigurasi &bull; WM-Toolkit</span>
        </div>
        <h1 className="text-[18px] font-semibold leading-6 tracking-tight text-ink-primary mt-0.5">
          Pengaturan Sistem &amp; Akun
        </h1>
        <p className="text-xs text-ink-secondary mt-0.5">
          Kelola profil pengguna, tampilan antarmuka, preferensi notifikasi, serta ekspor dan pemeliharaan basis data.
        </p>
      </div>

      <Tabs
        value={activeTab}
        onValueChange={setActiveTab}
        className="space-y-4"
      >
        <div className="border-b border-line-subtle bg-surface rounded-t-lg px-2">
          <TabsList variant="view-switcher" className="w-full justify-start h-11 overflow-x-auto">
            <TabsTrigger value="profile" className="gap-1.5 text-xs">
              <User className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>Profil Pengguna</span>
            </TabsTrigger>

            <TabsTrigger value="appearance" className="gap-1.5 text-xs">
              <Palette className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>Tampilan &amp; Antarmuka</span>
            </TabsTrigger>

            <TabsTrigger value="notifications" className="gap-1.5 text-xs">
              <Bell className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>Notifikasi &amp; Peringatan</span>
            </TabsTrigger>

            {canManageSystem && (
              <TabsTrigger value="maintenance" className="gap-1.5 text-xs text-status-warning-text">
                <Database className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                <span>Pemeliharaan Sistem</span>
              </TabsTrigger>
            )}
          </TabsList>
        </div>

        <div className="w-full space-y-4 min-w-0">
          {loadError && (
            <div
              role="alert"
              className="rounded-lg border border-status-danger-border bg-status-danger-bg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-status-danger-text"
            >
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                <span>Gagal memuat data pengaturan: {loadError}</span>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => void refreshFromDatabase()}
                className="h-8 text-xs shrink-0"
              >
                Coba Lagi
              </Button>
            </div>
          )}

          {isLoading ? (
            <div role="status" aria-label="Memuat pengaturan" className="rounded-lg border border-line bg-surface p-5 space-y-3">
              <div className="h-5 w-48 rounded bg-surface-active animate-pulse" />
              <div className="h-10 w-full rounded bg-surface-active animate-pulse" />
              <div className="h-10 w-full rounded bg-surface-active animate-pulse" />
              <span className="sr-only">Memuat pengaturan akun...</span>
            </div>
          ) : (
            <>
              {!bannerDismissed && isProfileIncomplete && (
            <div className="rounded-lg border border-status-warning-border bg-status-warning-bg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start sm:items-center gap-3">
                <div className="p-2 rounded-md bg-surface border border-status-warning-border text-status-warning-text shrink-0">
                  <AlertCircle className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                </div>
                <div>
                  <h2 className="text-xs font-semibold text-ink-primary">
                    Lengkapi profil operasional Anda
                  </h2>
                  <p className="text-[11px] text-status-warning-text mt-0.5">
                    Lengkapi jabatan kedinasan, unit kerja kebun, dan catatan lingkup kerja agar identitas pencatatan dokumen AFCE tetap akurat.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setBannerDismissed(true)}
                  className="h-8 text-xs text-status-warning-text hover:bg-surface-hover"
                >
                  Tutup
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    setActiveTab("profile");
                    requestAnimationFrame(() => {
                      document.getElementById("profile-full-name")?.focus();
                    });
                  }}
                  className="h-8 text-xs font-medium"
                >
                  Perbarui
                </Button>
              </div>
            </div>
          )}

          <TabsContent
            value="profile"
            className="mt-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] rounded-lg"
          >
            <ProfileTab />
          </TabsContent>

          <TabsContent
            value="appearance"
            className="mt-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] rounded-lg"
          >
            <AppearanceScheduleTab />
          </TabsContent>

          <TabsContent
            value="notifications"
            className="mt-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] rounded-lg"
          >
            <NotificationsTab />
          </TabsContent>

          {canManageSystem && (
            <TabsContent
              value="maintenance"
              className="mt-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] rounded-lg"
            >
              <MaintenanceDangerTab />
            </TabsContent>
          )}
            </>
          )}
        </div>
      </Tabs>
    </div>
  );
}
