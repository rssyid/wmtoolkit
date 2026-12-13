"use client";

import React, { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  Bell,
  Database,
  Palette,
  ShieldCheck,
  User,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { StatusPill } from "@/components/shared/status-pill";
import { ProfileTab } from "@/components/settings/profile-tab";
import { SecurityAccessTab } from "@/components/settings/security-access-tab";
import { AppearanceScheduleTab } from "@/components/settings/appearance-schedule-tab";
import { NotificationsTab } from "@/components/settings/notifications-tab";
import { MaintenanceDangerTab } from "@/components/settings/maintenance-danger-tab";
import { useUserUiState } from "@/context/domains/user-ui-context";
import { useNotificationsState } from "@/context/domains/notifications-context";
import { useMasterDataState } from "@/context/domains/master-data-context";
import { useProjectsWorkflowState } from "@/context/domains/projects-workflow-context";
import {
  getIncompleteProfileTarget,
  resolveSettingsTab,
  type SettingsTabId,
} from "@/lib/settings-utils";
import { cn, type StatusTone } from "@/lib/utils";
import type { NotificationType, SystemRole } from "@/types";

interface SettingsNavItem {
  id: SettingsTabId;
  label: string;
  mobileLabel: string;
  group: "Akun" | "Preferensi" | "Administrasi";
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  adminOnly?: boolean;
}

const SETTINGS_NAV_ITEMS: SettingsNavItem[] = [
  {
    id: "profile",
    label: "Profil pengguna",
    mobileLabel: "Profil",
    group: "Akun",
    icon: User,
  },
  {
    id: "security",
    label: "Keamanan dan akses",
    mobileLabel: "Keamanan",
    group: "Akun",
    icon: ShieldCheck,
  },
  {
    id: "appearance",
    label: "Tampilan dan antarmuka",
    mobileLabel: "Tampilan",
    group: "Preferensi",
    icon: Palette,
  },
  {
    id: "notifications",
    label: "Notifikasi dan peringatan",
    mobileLabel: "Notifikasi",
    group: "Preferensi",
    icon: Bell,
  },
  {
    id: "maintenance",
    label: "Pemeliharaan sistem",
    mobileLabel: "Pemeliharaan",
    group: "Administrasi",
    icon: Database,
    adminOnly: true,
  },
];

const TRACKED_NOTIFICATION_TYPES: NotificationType[] = [
  "LATE_PROJECT",
  "PENDING_APPROVAL",
  "NEW_TASK",
  "DEADLINE_REMINDER",
];

const ROLE_PILL_TONE: Record<SystemRole, StatusTone> = {
  ADMIN: "success",
  PIC: "info",
  APPROVER: "warning",
  VIEWER: "neutral",
};

function getInitials(name: string) {
  return (name || "U")
    .split(" ")
    .map((part) => part[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

function SettingsSkeleton() {
  return (
    <div
      role="status"
      aria-label="Memuat pengaturan"
      className="max-w-6xl mx-auto space-y-5"
    >
      <div className="space-y-1.5">
        <div className="h-6 w-36 rounded bg-surface-active animate-pulse" />
        <div className="h-4 w-80 max-w-full rounded bg-surface-active animate-pulse" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[232px_minmax(0,1fr)] gap-6 items-start">
        <div className="hidden lg:block rounded-lg border border-line bg-surface p-3.5 space-y-3">
          <div className="h-12 rounded-md bg-surface-active animate-pulse" />
          <div className="h-9 rounded-md bg-surface-active animate-pulse" />
          <div className="h-9 rounded-md bg-surface-active animate-pulse" />
          <div className="h-9 rounded-md bg-surface-active animate-pulse" />
          <div className="h-9 rounded-md bg-surface-active animate-pulse" />
        </div>

        <div className="rounded-lg border border-line bg-surface p-5 space-y-4 max-w-3xl">
          <div className="h-5 w-48 rounded bg-surface-active animate-pulse" />
          <div className="h-16 w-full rounded bg-surface-active animate-pulse" />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="h-10 rounded bg-surface-active animate-pulse" />
            <div className="h-10 rounded bg-surface-active animate-pulse" />
          </div>
          <div className="h-24 w-full rounded bg-surface-active animate-pulse" />
        </div>
      </div>
      <span className="sr-only">Memuat halaman pengaturan akun...</span>
    </div>
  );
}

function SettingsPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const {
    activeRole,
    canManageSystem,
    userProfile,
    isLoading,
    loadError,
  } = useUserUiState();
  const { notificationSettings, refreshNotificationsSlice } = useNotificationsState();
  const { refreshMasterDataSlice } = useMasterDataState();
  const { refreshProjectsSlice } = useProjectsWorkflowState();

  const handleRetryLoad = async () => {
    await Promise.all([
      refreshMasterDataSlice({ broadcast: false }),
      refreshProjectsSlice({ broadcast: false }),
      refreshNotificationsSlice({ broadcast: false }),
    ]);
  };

  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [isDesktopViewport, setIsDesktopViewport] = useState(true);
  const desktopTabRefs = useRef<Partial<Record<SettingsTabId, HTMLButtonElement | null>>>({});
  const mobileTabRefs = useRef<Partial<Record<SettingsTabId, HTMLButtonElement | null>>>({});

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return;
    }
    const mediaQuery = window.matchMedia("(min-width: 1024px)");
    setIsDesktopViewport(mediaQuery.matches);

    const handleChange = (event: MediaQueryListEvent) => {
      setIsDesktopViewport(event.matches);
    };

    mediaQuery.addEventListener("change", handleChange);
    return () => {
      mediaQuery.removeEventListener("change", handleChange);
    };
  }, []);

  const rawTab = searchParams.get("tab");
  const activeTab = resolveSettingsTab(rawTab, canManageSystem);

  useEffect(() => {
    if (!isLoading && rawTab === "maintenance" && !canManageSystem) {
      router.replace("/settings?tab=profile", { scroll: false });
    }
  }, [isLoading, rawTab, canManageSystem, router]);

  const visibleItems = useMemo(
    () =>
      SETTINGS_NAV_ITEMS.filter(
        (item) => !item.adminOnly || canManageSystem
      ),
    [canManageSystem]
  );

  const groupedItems = useMemo(() => {
    const groups: Array<{
      name: SettingsNavItem["group"];
      items: SettingsNavItem[];
    }> = [
      { name: "Akun", items: [] },
      { name: "Preferensi", items: [] },
      { name: "Administrasi", items: [] },
    ];
    for (const item of visibleItems) {
      const target = groups.find((g) => g.name === item.group);
      if (target) target.items.push(item);
    }
    return groups.filter((g) => g.items.length > 0);
  }, [visibleItems]);

  const incompleteProfile = useMemo(
    () =>
      !isLoading && !loadError
        ? getIncompleteProfileTarget(userProfile)
        : { isIncomplete: false, missingFields: [], firstTargetId: null },
    [isLoading, loadError, userProfile]
  );

  const activeNotifCount = useMemo(
    () =>
      TRACKED_NOTIFICATION_TYPES.filter((type) => {
        const found = notificationSettings.find(
          (s) => s.notificationType === type
        );
        return found ? found.isEnabled : true;
      }).length,
    [notificationSettings]
  );

  const selectTab = (nextTab: SettingsTabId) => {
    if (nextTab === activeTab && rawTab === nextTab) return;
    router.replace(`/settings?tab=${nextTab}`, { scroll: false });
  };

  const handleTabKeyDown = (
    e: React.KeyboardEvent<HTMLButtonElement>,
    currentIndex: number,
    orientation: "vertical" | "horizontal"
  ) => {
    const prevKey = orientation === "vertical" ? "ArrowUp" : "ArrowLeft";
    const nextKey = orientation === "vertical" ? "ArrowDown" : "ArrowRight";

    let targetIndex: number | null = null;
    if (e.key === nextKey) {
      targetIndex = (currentIndex + 1) % visibleItems.length;
    } else if (e.key === prevKey) {
      targetIndex =
        (currentIndex - 1 + visibleItems.length) % visibleItems.length;
    } else if (e.key === "Home") {
      targetIndex = 0;
    } else if (e.key === "End") {
      targetIndex = visibleItems.length - 1;
    }

    if (targetIndex === null) return;
    e.preventDefault();
    const targetItem = visibleItems[targetIndex];
    if (!targetItem) return;
    selectTab(targetItem.id);
    const refMap =
      orientation === "vertical" ? desktopTabRefs.current : mobileTabRefs.current;
    refMap[targetItem.id]?.focus();
  };

  const handleFocusIncompleteField = () => {
    const targetFieldId = incompleteProfile.firstTargetId || "profile-jabatan";
    if (activeTab !== "profile") {
      selectTab("profile");
    }
    window.setTimeout(() => {
      document.getElementById(targetFieldId)?.focus();
    }, 60);
  };

  return (
    <div className="max-w-6xl mx-auto space-y-5">
      {/* Header Halaman */}
      <div>
        <h1 className="text-[18px] font-semibold leading-6 tracking-tight text-ink-primary">
          Pengaturan
        </h1>
        <p className="text-xs text-ink-secondary mt-0.5">
          Atur profil akun, keamanan akses, tampilan antarmuka, notifikasi, dan pemeliharaan basis data.
        </p>
      </div>

      {/* Navigasi Mobile & Tablet (< lg) */}
      <div className="lg:hidden rounded-lg border border-line bg-surface px-1.5 overflow-x-auto">
        <div
          role="tablist"
          aria-label="Menu pengaturan"
          aria-orientation="horizontal"
          className="flex items-center gap-1 min-w-max"
        >
          {visibleItems.map((item, idx) => {
            const Icon = item.icon;
            const selected = activeTab === item.id;
            return (
              <button
                key={item.id}
                ref={(el) => {
                  mobileTabRefs.current[item.id] = el;
                }}
                id={`settings-mobile-tab-${item.id}`}
                type="button"
                role="tab"
                aria-selected={selected}
                aria-controls={`settings-panel-${item.id}`}
                tabIndex={selected ? 0 : -1}
                onClick={() => selectTab(item.id)}
                onKeyDown={(e) => handleTabKeyDown(e, idx, "horizontal")}
                className={cn(
                  "relative inline-flex items-center gap-1.5 min-h-[44px] px-3 text-xs whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] focus-visible:ring-inset",
                  selected
                    ? "font-semibold text-ink-primary after:absolute after:inset-x-2 after:bottom-0 after:h-[2px] after:bg-brand"
                    : "font-medium text-ink-secondary hover:text-ink-primary"
                )}
              >
                <Icon
                  className={cn(
                    "w-3.5 h-3.5 shrink-0",
                    selected ? "text-brand-subtle-text" : "text-ink-muted"
                  )}
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <span>{item.mobileLabel}</span>
                {item.id === "profile" && incompleteProfile.isIncomplete && (
                  <span
                    className="h-1.5 w-1.5 rounded-full bg-status-warning-dot shrink-0"
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Split Layout Desktop (Rail Vertikal Kiri + Konten Kanan) */}
      <div className="grid grid-cols-1 lg:grid-cols-[232px_minmax(0,1fr)] gap-6 items-start">
        {/* Rail Kiri Desktop */}
        <aside
          aria-label="Navigasi submenu pengaturan"
          className="hidden lg:flex flex-col gap-4 sticky top-0"
        >
          {/* Ringkasan Akun Aktif */}
          <div className="rounded-lg border border-line bg-surface p-3.5 space-y-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <Avatar className="h-9 w-9 border border-brand-border shrink-0">
                {userProfile.avatarUrl ? (
                  <AvatarImage
                    src={userProfile.avatarUrl}
                    alt={userProfile.fullName || "Avatar"}
                    className="object-cover"
                  />
                ) : null}
                <AvatarFallback className="bg-brand text-ink-on-accent font-semibold text-xs">
                  {getInitials(userProfile.fullName)}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-ink-primary truncate">
                  {userProfile.fullName || "Pengguna"}
                </p>
                <p className="text-[11px] font-mono text-ink-muted truncate">
                  @{userProfile.username || "akun"}
                </p>
              </div>
            </div>
            <div className="flex items-center justify-between gap-2 pt-2 border-t border-line-subtle">
              <span className="text-[11px] text-ink-muted">Peran</span>
              <StatusPill
                tone={ROLE_PILL_TONE[activeRole] ?? "neutral"}
                label={activeRole}
                size="sm"
                className="font-mono"
              />
            </div>
          </div>

          {/* Daftar Submenu Vertikal */}
          <div
            role="tablist"
            aria-label="Submenu pengaturan"
            aria-orientation="vertical"
            className="rounded-lg border border-line bg-surface p-2 space-y-3"
          >
            {groupedItems.map((group) => (
              <div key={group.name} className="space-y-1">
                <div className="px-2.5 pt-1 text-[11px] font-semibold uppercase tracking-[0.04em] text-ink-muted">
                  {group.name}
                </div>
                <div className="space-y-0.5">
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    const selected = activeTab === item.id;
                    const itemIndex = visibleItems.findIndex(
                      (v) => v.id === item.id
                    );

                    return (
                      <button
                        key={item.id}
                        ref={(el) => {
                          desktopTabRefs.current[item.id] = el;
                        }}
                        id={`settings-tab-${item.id}`}
                        type="button"
                        role="tab"
                        aria-selected={selected}
                        aria-controls={`settings-panel-${item.id}`}
                        tabIndex={selected ? 0 : -1}
                        onClick={() => selectTab(item.id)}
                        onKeyDown={(e) =>
                          handleTabKeyDown(e, itemIndex, "vertical")
                        }
                        className={cn(
                          "w-full flex items-center justify-between gap-2 rounded-md border px-2.5 py-2 text-xs text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
                          selected
                            ? "border-brand-border bg-brand-subtle text-brand-subtle-text font-semibold"
                            : "border-transparent text-ink-secondary hover:bg-surface-hover hover:text-ink-primary font-medium"
                        )}
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <Icon
                            className={cn(
                              "w-4 h-4 shrink-0",
                              selected
                                ? "text-brand-subtle-text"
                                : "text-ink-muted"
                            )}
                            strokeWidth={1.75}
                            aria-hidden="true"
                          />
                          <span className="truncate">{item.label}</span>
                        </span>

                        {item.id === "profile" &&
                          incompleteProfile.isIncomplete && (
                            <span
                              className="h-2 w-2 rounded-full bg-status-warning-dot shrink-0"
                              title="Profil operasional belum lengkap"
                            >
                              <span className="sr-only">
                                Profil operasional belum lengkap
                              </span>
                            </span>
                          )}

                        {item.id === "notifications" && (
                          <span className="text-[11px] font-mono tabular-nums text-ink-muted shrink-0">
                            {activeNotifCount}/{TRACKED_NOTIFICATION_TYPES.length}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </aside>

        {/* Area Konten Kanan */}
        <div className="min-w-0 max-w-3xl space-y-4">
          {loadError && (
            <div
              role="alert"
              className="rounded-lg border border-status-danger-border bg-status-danger-bg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-status-danger-text"
            >
              <div className="flex items-center gap-2">
                <AlertCircle
                  className="w-4 h-4 shrink-0"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <span>Gagal memuat data pengaturan: {loadError}</span>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => void handleRetryLoad()}
                className="h-11 sm:h-8 text-xs shrink-0"
              >
                Coba lagi
              </Button>
            </div>
          )}

          {isLoading ? (
            <div
              role="status"
              aria-label="Memuat pengaturan"
              className="rounded-lg border border-line bg-surface p-5 space-y-4"
            >
              <div className="h-5 w-48 rounded bg-surface-active animate-pulse" />
              <div className="h-16 w-full rounded bg-surface-active animate-pulse" />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="h-10 rounded bg-surface-active animate-pulse" />
                <div className="h-10 rounded bg-surface-active animate-pulse" />
              </div>
              <span className="sr-only">Memuat pengaturan akun...</span>
            </div>
          ) : (
            <>
              {!bannerDismissed && incompleteProfile.isIncomplete && (
                <div className="rounded-lg border border-status-warning-border bg-status-warning-bg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div className="p-2 rounded-md bg-surface border border-status-warning-border text-status-warning-text shrink-0">
                      <AlertCircle
                        className="w-4 h-4"
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
                    </div>
                    <div>
                      <h2 className="text-xs font-semibold text-ink-primary">
                        Lengkapi profil operasional Anda
                      </h2>
                      <p className="text-[11px] text-status-warning-text mt-0.5 leading-relaxed">
                        Kolom berikut masih kosong:{" "}
                        <span className="font-semibold">
                          {incompleteProfile.missingFields.join(", ")}
                        </span>
                        . Data ini dipakai sebagai identitas resmi pada dokumen AFCE.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setBannerDismissed(true)}
                      className="h-11 sm:h-8 text-xs text-status-warning-text hover:bg-surface-hover"
                    >
                      Tutup
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      onClick={handleFocusIncompleteField}
                      className="h-11 sm:h-8 text-xs font-medium"
                    >
                      Lengkapi profil
                    </Button>
                  </div>
                </div>
              )}

              <div
                role="tabpanel"
                id={`settings-panel-${activeTab}`}
                aria-labelledby={
                  isDesktopViewport
                    ? `settings-tab-${activeTab}`
                    : `settings-mobile-tab-${activeTab}`
                }
                tabIndex={0}
                className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] rounded-lg"
              >
                {activeTab === "profile" && <ProfileTab />}
                {activeTab === "security" && <SecurityAccessTab />}
                {activeTab === "appearance" && <AppearanceScheduleTab />}
                {activeTab === "notifications" && <NotificationsTab />}
                {activeTab === "maintenance" && canManageSystem && (
                  <MaintenanceDangerTab />
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default function SettingsPage() {
  return (
    <Suspense fallback={<SettingsSkeleton />}>
      <SettingsPageContent />
    </Suspense>
  );
}
