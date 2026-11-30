"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bell,
  CheckCircle2,
  AlertTriangle,
  FileClock,
  Briefcase,
  CalendarClock,
  Menu,
  CheckCheck,
  ArrowRight,
  LogOut,
  Settings,
  BookOpen,
  PanelLeftClose,
  PanelLeftOpen,
  ChevronRight,
  MapPin,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { StatusPill } from "@/components/shared/status-pill";
import { ThemeToggle } from "@/components/shared/theme-toggle";
import { GlobalSearch } from "./global-search";
import { useAppState } from "@/context/app-state-context";
import { toast } from "sonner";
import { cn, type StatusTone } from "@/lib/utils";
import { signOut, useSession } from "next-auth/react";

interface AppTopbarProps {
  onToggleSidebar?: () => void;
  onToggleDesktopSidebar?: () => void;
  onToggleMobileMenu?: () => void;
  isSidebarCollapsed?: boolean;
  isMobileMenuOpen?: boolean;
}

interface BreadcrumbSegment {
  label: string;
  href?: string;
  isMono?: boolean;
}

const PROJECT_SUBROUTE_LABELS: Record<string, string> = {
  afce: "Otorisasi AFCE",
  procurement: "Pengadaan Barang & Jasa",
  pr: "Purchase Requisition",
  po: "Purchase Order",
  services: "Kontrak Jasa",
  uspk: "USPK",
  "technical-evaluation": "Evaluasi Teknis",
  spk: "Kontrak SPK",
  execution: "Pelaksanaan & Kurva-S",
  "survey-boq": "Survey & BOQ",
  "work-items": "Item Pekerjaan",
  schedule: "Jadwal & Revisi",
  progress: "Progres Fisik",
  comments: "Komentar",
  documents: "Dokumen",
  history: "Riwayat Audit",
};

const MASTER_DATA_LABELS: Record<string, string> = {
  locations: "Organisasi & Kebun",
  "project-categories": "Kategori Proyek",
  "project-types": "Tipe Proyek",
  "procurement-types": "Tipe Pengadaan",
  materials: "Katalog Material",
  suppliers: "Supplier Rekanan",
  users: "User & Role",
  rbac: "Hak Akses & RBAC",
  "approval-matrix": "Matriks Approval",
};

function getRoleTone(role: string): StatusTone {
  switch (role) {
    case "ADMIN":
      return "info";
    case "PIC":
      return "success";
    case "APPROVER":
      return "warning";
    default:
      return "neutral";
  }
}

function getRoleAvatarClass(role: string): string {
  switch (role) {
    case "ADMIN":
      return "bg-status-info-bg text-status-info-text";
    case "PIC":
      return "bg-brand-subtle text-brand-subtle-text";
    case "APPROVER":
      return "bg-status-warning-bg text-status-warning-text";
    default:
      return "bg-status-neutral-bg text-status-neutral-text";
  }
}

export function AppTopbar({
  onToggleSidebar,
  onToggleDesktopSidebar,
  onToggleMobileMenu,
  isSidebarCollapsed = false,
  isMobileMenuOpen = false,
}: AppTopbarProps) {
  const pathname = usePathname() || "";
  const { status: sessionStatus } = useSession();
  const {
    isLoading,
    loadError,
    projects,
    notifications,
    unreadNotificationCount,
    markNotificationAsRead,
    markAllNotificationsAsRead,
    userProfile,
    activeRole,
  } = useAppState();

  const handleMobileToggle = onToggleMobileMenu ?? onToggleSidebar;
  const handleDesktopToggle = onToggleDesktopSidebar ?? onToggleSidebar;

  const breadcrumbs = useMemo<BreadcrumbSegment[]>(() => {
    if (pathname === "/dashboard" || pathname === "/") {
      return [{ label: "Dashboard" }];
    }
    if (pathname === "/notifications") {
      return [{ label: "Notifikasi & EWS" }];
    }
    if (pathname.startsWith("/reports")) {
      return [{ label: "Laporan Portofolio" }];
    }
    if (pathname.startsWith("/guide")) {
      return [{ label: "Panduan PIC" }];
    }
    if (pathname.startsWith("/settings")) {
      return [{ label: "Pengaturan" }];
    }
    if (pathname === "/workspace") {
      return [{ label: "Portofolio Proyek" }];
    }
    if (pathname === "/workspace/new") {
      return [
        { label: "Portofolio Proyek", href: "/workspace" },
        { label: "Buat Proyek Baru" },
      ];
    }
    if (pathname.startsWith("/workspace/")) {
      const parts = pathname.split("/").filter(Boolean);
      const projectId = parts[1];
      const subRoute = parts[2];
      const project = projects.find((p) => p.id === projectId);
      const projectLabel = project ? project.code : projectId;

      if (subRoute && PROJECT_SUBROUTE_LABELS[subRoute]) {
        return [
          { label: "Portofolio Proyek", href: "/workspace" },
          {
            label: projectLabel,
            href: `/workspace/${projectId}`,
            isMono: Boolean(project),
          },
          { label: PROJECT_SUBROUTE_LABELS[subRoute] },
        ];
      }

      return [
        { label: "Portofolio Proyek", href: "/workspace" },
        { label: projectLabel, isMono: Boolean(project) },
      ];
    }
    if (pathname === "/master-data") {
      return [{ label: "Master Data" }];
    }
    if (pathname.startsWith("/master-data/")) {
      const slug = pathname.replace("/master-data/", "").split("/")[0];
      return [
        { label: "Master Data", href: "/master-data" },
        { label: MASTER_DATA_LABELS[slug] || slug },
      ];
    }
    return [{ label: "WM-Toolkit" }];
  }, [pathname, projects]);

  const handleLogout = async () => {
    try {
      toast.info("Sedang keluar dari sesi akun...");
      if (typeof window !== "undefined") {
        Object.keys(window.localStorage)
          .filter((k) => k.startsWith("wm-toolkit") || k.startsWith("wm_"))
          .forEach((k) => window.localStorage.removeItem(k));
      }
      await signOut({ callbackUrl: "/login" });
    } catch {
      window.location.href = "/login";
    }
  };

  const getInitials = (name?: string) => {
    if (!name) return "U";
    return name
      .split(" ")
      .map((part) => part[0])
      .filter(Boolean)
      .slice(0, 2)
      .join("")
      .toUpperCase();
  };

  const getNotifIcon = (type: string) => {
    switch (type) {
      case "LATE_PROJECT":
        return (
          <AlertTriangle
            className="mt-0.5 h-4 w-4 shrink-0 text-status-danger-text"
            strokeWidth={1.75}
            aria-hidden="true"
          />
        );
      case "PENDING_APPROVAL":
        return (
          <FileClock
            className="mt-0.5 h-4 w-4 shrink-0 text-status-warning-text"
            strokeWidth={1.75}
            aria-hidden="true"
          />
        );
      case "NEW_TASK":
        return (
          <Briefcase
            className="mt-0.5 h-4 w-4 shrink-0 text-status-info-text"
            strokeWidth={1.75}
            aria-hidden="true"
          />
        );
      case "DEADLINE_REMINDER":
        return (
          <CalendarClock
            className="mt-0.5 h-4 w-4 shrink-0 text-brand-subtle-text"
            strokeWidth={1.75}
            aria-hidden="true"
          />
        );
      default:
        return (
          <Bell
            className="mt-0.5 h-4 w-4 shrink-0 text-ink-muted"
            strokeWidth={1.75}
            aria-hidden="true"
          />
        );
    }
  };

  const roleTone = getRoleTone(activeRole);

  return (
    <header className="sticky top-0 z-40 flex h-[var(--topbar-height)] w-full shrink-0 items-center justify-between gap-2 border-b border-line bg-surface px-3 sm:px-4 print:hidden">
      {/* Left: Sidebar toggles & context breadcrumb */}
      <div className="flex min-w-0 items-center gap-2 sm:gap-2.5">
        <Button
          variant="ghost"
          onClick={handleMobileToggle}
          aria-expanded={isMobileMenuOpen ? "true" : "false"}
          aria-label="Buka menu navigasi"
          className="h-11 min-w-[44px] shrink-0 gap-1.5 px-2 text-ink-secondary hover:text-ink-primary lg:hidden"
        >
          <Menu className="h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden="true" />
          <span className="text-xs font-medium">Menu</span>
        </Button>

        <Button
          variant="ghost"
          size="icon"
          onClick={handleDesktopToggle}
          aria-expanded={!isSidebarCollapsed}
          aria-label={
            isSidebarCollapsed ? "Perluas navigasi samping" : "Perkecil navigasi samping"
          }
          title={isSidebarCollapsed ? "Perluas sidebar" : "Perkecil sidebar"}
          className="hidden h-8 w-8 shrink-0 text-ink-secondary hover:text-ink-primary lg:inline-flex"
        >
          {isSidebarCollapsed ? (
            <PanelLeftOpen
              className="h-[18px] w-[18px]"
              strokeWidth={1.75}
              aria-hidden="true"
            />
          ) : (
            <PanelLeftClose
              className="h-[18px] w-[18px]"
              strokeWidth={1.75}
              aria-hidden="true"
            />
          )}
        </Button>

        <nav
          aria-label="Breadcrumb"
          className="flex min-w-0 items-center gap-1.5 text-[13px]"
        >
          <span className="hidden max-w-[180px] items-center gap-1 text-xs font-medium text-ink-muted md:inline-flex">
            <MapPin className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span className="truncate">
              {userProfile?.selectedLocation || "Operasional Perkebunan"}
            </span>
          </span>

          <ChevronRight
            className="hidden h-3.5 w-3.5 shrink-0 text-ink-muted md:inline-block"
            strokeWidth={1.75}
            aria-hidden="true"
          />

          {breadcrumbs.map((segment, index) => {
            const isLast = index === breadcrumbs.length - 1;
            return (
              <React.Fragment key={`${segment.label}-${index}`}>
                {index > 0 && (
                  <ChevronRight
                    className="hidden h-3.5 w-3.5 shrink-0 text-ink-muted md:inline-block"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                )}
                {isLast || !segment.href ? (
                  <span
                    aria-current={isLast ? "page" : undefined}
                    className={cn(
                      "truncate font-semibold text-ink-primary",
                      segment.isMono && "font-mono text-xs tabular-nums"
                    )}
                  >
                    {segment.label}
                  </span>
                ) : (
                  <Link
                    href={segment.href}
                    className={cn(
                      "hidden truncate font-medium text-ink-secondary transition-colors hover:text-ink-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] rounded-xs md:inline-flex",
                      segment.isMono && "font-mono text-xs tabular-nums"
                    )}
                  >
                    {segment.label}
                  </Link>
                )}
              </React.Fragment>
            );
          })}
        </nav>
      </div>

      {/* Right: Search, EWS Notifications, ThemeToggle, User Profile */}
      <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
        <GlobalSearch />

        {/* EWS Notifications Dropdown */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="relative h-9 w-9 text-ink-secondary hover:text-ink-primary sm:h-8 sm:w-8"
              aria-label={
                unreadNotificationCount > 0
                  ? `Notifikasi EWS (${unreadNotificationCount} belum dibaca)`
                  : "Notifikasi EWS"
              }
            >
              <Bell className="h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden="true" />
              {unreadNotificationCount > 0 && (
                <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-xs border border-status-danger-border bg-status-danger-bg px-1 text-[10px] font-semibold leading-none text-status-danger-text tabular-nums">
                  {unreadNotificationCount}
                </span>
              )}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="end"
            className="w-[340px] max-w-[calc(100vw-1rem)] p-0"
          >
            <DropdownMenuLabel className="flex items-center justify-between gap-2 px-3 py-2.5 text-xs font-semibold text-ink-primary">
              <div className="flex items-center gap-1.5">
                <span>Pemberitahuan &amp; EWS</span>
                {unreadNotificationCount > 0 && (
                  <StatusPill
                    tone="danger"
                    label={`${unreadNotificationCount} Baru`}
                    size="sm"
                    showDot={false}
                    className="tabular-nums"
                  />
                )}
              </div>
              {unreadNotificationCount > 0 && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    markAllNotificationsAsRead();
                  }}
                  className="inline-flex items-center gap-1 rounded-xs px-1 py-0.5 text-[11px] font-medium text-brand hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                >
                  <CheckCheck className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                  <span>Tandai dibaca</span>
                </button>
              )}
            </DropdownMenuLabel>

            <DropdownMenuSeparator className="m-0" />

            <div className="max-h-72 overflow-y-auto p-1.5 space-y-1">
              {isLoading && notifications.length === 0 ? (
                <div className="space-y-2 p-2" aria-live="polite">
                  <p className="text-xs font-medium text-ink-muted">
                    Memuat notifikasi EWS...
                  </p>
                  <div className="h-10 w-full rounded-md bg-surface-active animate-pulse" />
                  <div className="h-10 w-full rounded-md bg-surface-active animate-pulse" />
                </div>
              ) : loadError ? (
                <div className="rounded-md border border-status-danger-border bg-status-danger-bg p-3 text-xs text-status-danger-text">
                  Gagal memuat notifikasi: {loadError}
                </div>
              ) : notifications.length === 0 ? (
                <div className="py-6 text-center text-xs text-ink-secondary space-y-1.5">
                  <CheckCircle2
                    className="mx-auto h-7 w-7 text-status-success-text"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <p className="font-medium text-ink-primary">Tidak ada peringatan aktif</p>
                  <p className="text-[11px] text-ink-muted">
                    Semua persetujuan dan jadwal proyek berjalan sesuai rencana.
                  </p>
                </div>
              ) : (
                notifications.slice(0, 5).map((n) => (
                  <Link
                    key={n.id}
                    href={n.linkUrl || "/notifications"}
                    onClick={() => {
                      if (!n.isRead) markNotificationAsRead(n.id);
                    }}
                    className={cn(
                      "flex items-start gap-2.5 rounded-md p-2 text-xs transition-colors hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
                      !n.isRead && "bg-brand-subtle/40"
                    )}
                  >
                    {getNotifIcon(n.type)}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1.5">
                        <p
                          className={cn(
                            "truncate text-xs leading-tight",
                            !n.isRead
                              ? "font-semibold text-ink-primary"
                              : "font-medium text-ink-secondary"
                          )}
                        >
                          {n.title}
                        </p>
                        {!n.isRead && (
                          <span
                            className="h-1.5 w-1.5 shrink-0 rounded-full bg-brand"
                            aria-label="Belum dibaca"
                          />
                        )}
                      </div>
                      <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-ink-secondary">
                        {n.message}
                      </p>
                      {n.projectCode && (
                        <span className="mt-1 inline-block font-mono text-[11px] font-medium text-ink-muted tabular-nums">
                          {n.projectCode}
                        </span>
                      )}
                    </div>
                  </Link>
                ))
              )}
            </div>

            <DropdownMenuSeparator className="m-0" />
            <div className="p-1.5">
              <Button
                asChild
                variant="ghost"
                size="sm"
                className="w-full justify-center text-brand hover:bg-brand-subtle hover:text-brand-subtle-text"
              >
                <Link href="/notifications" className="inline-flex items-center gap-1.5">
                  <span className="tabular-nums">
                    Lihat Semua Notifikasi ({notifications.length})
                  </span>
                  <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                </Link>
              </Button>
            </div>
          </DropdownMenuContent>
        </DropdownMenu>

        {/* ThemeToggle (Light / Dark Mode) */}
        <ThemeToggle variant="icon" size="md" />

        {/* Active User Profile Menu */}
        {sessionStatus === "loading" ? (
          <div
            className="flex shrink-0 items-center gap-2 border-l border-line-subtle pl-2"
            aria-label="Memuat profil sesi"
          >
            <span className="sr-only">Memuat profil sesi...</span>
            <span className="h-7 w-7 shrink-0 rounded-full bg-surface-active animate-pulse" />
            <div className="hidden flex-col gap-1 lg:flex">
              <span className="h-3 w-24 rounded-xs bg-surface-active animate-pulse" />
              <span className="h-2.5 w-16 rounded-xs bg-surface-active animate-pulse" />
            </div>
          </div>
        ) : (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label="Menu profil pengguna"
                title="Profil Pengguna & Sesi Aktif"
                className="flex items-center gap-2 rounded-md border-l border-line-subtle py-1 pl-2 pr-1 text-left transition-colors hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] select-none"
              >
                <Avatar className="h-7 w-7 shrink-0 border border-line">
                  {userProfile?.avatarUrl && (
                    <AvatarImage
                      src={userProfile.avatarUrl}
                      alt={userProfile?.fullName || "Avatar pengguna"}
                      className="object-cover"
                    />
                  )}
                  <AvatarFallback
                    className={cn(
                      "text-[11px] font-semibold",
                      getRoleAvatarClass(activeRole)
                    )}
                  >
                    {getInitials(userProfile?.fullName)}
                  </AvatarFallback>
                </Avatar>

                <div className="hidden flex-col lg:flex">
                  <div className="flex items-center gap-1.5">
                    <span className="max-w-[130px] truncate text-xs font-semibold leading-tight text-ink-primary">
                      {userProfile?.fullName || "Pengguna Sesi"}
                    </span>
                    <StatusPill
                      tone={roleTone}
                      label={activeRole}
                      size="sm"
                      showDot={false}
                      className="h-4 px-1 text-[10px] font-semibold"
                    />
                  </div>
                  <span className="max-w-[150px] truncate text-[11px] leading-tight text-ink-muted">
                    {userProfile?.role || "Operasional Lapangan"}
                  </span>
                </div>
              </button>
            </DropdownMenuTrigger>

            <DropdownMenuContent align="end" className="w-64 p-1">
              <DropdownMenuLabel className="px-2.5 py-2 font-normal text-ink-primary">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-ink-primary">
                    Sesi Terautentikasi
                  </span>
                  <StatusPill
                    tone={roleTone}
                    label={activeRole}
                    size="sm"
                    showDot={false}
                  />
                </div>
                <p className="mt-1.5 truncate text-xs font-medium text-ink-primary">
                  {userProfile?.fullName || "Pengguna Sesi"}
                </p>
                {userProfile?.email && (
                  <p className="truncate text-[11px] text-ink-secondary">
                    {userProfile.email}
                  </p>
                )}
                {userProfile?.selectedLocation && (
                  <p className="mt-1 truncate text-[11px] font-medium text-brand-subtle-text">
                    Unit: {userProfile.selectedLocation}
                  </p>
                )}
              </DropdownMenuLabel>

              <DropdownMenuSeparator />

              <DropdownMenuItem asChild>
                <Link href="/guide" className="flex items-center gap-2 text-xs">
                  <BookOpen
                    className="h-3.5 w-3.5 text-ink-muted"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <span>Panduan PIC</span>
                </Link>
              </DropdownMenuItem>

              <DropdownMenuItem asChild>
                <Link href="/settings" className="flex items-center gap-2 text-xs">
                  <Settings
                    className="h-3.5 w-3.5 text-ink-muted"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <span>Pengaturan Akun &amp; Profil</span>
                </Link>
              </DropdownMenuItem>

              <DropdownMenuSeparator />

              <DropdownMenuItem
                onClick={handleLogout}
                className="flex items-center gap-2 text-xs font-medium text-status-danger-text focus:bg-status-danger-bg focus:text-status-danger-text"
              >
                <LogOut className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                <span>Keluar dari Sistem</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
    </header>
  );
}
