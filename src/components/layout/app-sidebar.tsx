"use client";

import React, { Suspense, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import {
  LayoutDashboard,
  Briefcase,
  FolderPlus,
  Database,
  Settings,
  ChevronDown,
  Layers,
  Tags,
  MapPin,
  Package,
  Truck,
  Users2,
  Shield,
  ShieldCheck,
  FolderGit2,
  Bell,
  FileBarChart2,
  BarChart3,
  TableProperties,
  CalendarRange,
  Grid2x2,
  BookOpen,
  PanelLeftClose,
  PanelLeftOpen,
  X,
  FolderOpen,
  FileText,
  ShoppingCart,
  Calendar,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useNotificationsState } from "@/context/domains/notifications-context";
import { useProjectsWorkflowState } from "@/context/domains/projects-workflow-context";
import { useUserUiState } from "@/context/domains/user-ui-context";
import { useOnboarding } from "@/context/onboarding-context";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

interface AppSidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  onNavigate?: () => void;
  isMobileDrawer?: boolean;
}

interface SidebarNavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  active: boolean;
  badge?: number;
  progressLabel?: string;
}

function SidebarNavRow({
  item,
  collapsed,
  isMobileDrawer,
  onNavigate,
}: {
  item: SidebarNavItem;
  collapsed: boolean;
  isMobileDrawer: boolean;
  onNavigate?: () => void;
}) {
  const Icon = item.icon;
  const tooltipText = item.badge && item.badge > 0
    ? `${item.label} (${item.badge} baru)`
    : item.progressLabel
    ? `${item.label} (${item.progressLabel})`
    : item.label;

  const linkNode = (
    <Link
      href={item.href}
      onClick={() => onNavigate?.()}
      aria-current={item.active ? "page" : undefined}
      aria-label={collapsed ? tooltipText : undefined}
      className={cn(
        "relative flex items-center rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
        collapsed
          ? "mx-auto h-9 w-9 justify-center px-0"
          : isMobileDrawer
          ? "min-h-[44px] gap-2.5 px-3 text-[13px]"
          : "h-8 gap-2.5 px-2.5 text-[13px]",
        item.active
          ? "bg-brand-subtle font-semibold text-brand-subtle-text before:absolute before:bottom-1.5 before:left-0 before:top-1.5 before:w-[3px] before:rounded-r-xs before:bg-brand"
          : "font-medium text-ink-secondary hover:bg-surface-hover hover:text-ink-primary active:bg-surface-active"
      )}
    >
      <span className="relative flex shrink-0 items-center justify-center">
        <Icon
          className={cn(
            "h-4 w-4 shrink-0",
            item.active ? "text-brand" : "text-current"
          )}
          strokeWidth={1.75}
          aria-hidden="true"
        />
        {collapsed && item.badge && item.badge > 0 ? (
          <span
            className="absolute -right-1 -top-1 h-2 w-2 rounded-full bg-status-danger-dot ring-2 ring-sidebar"
            aria-hidden="true"
          />
        ) : null}
      </span>

      {!collapsed && <span className="min-w-0 flex-1 truncate">{item.label}</span>}

      {!collapsed && item.badge && item.badge > 0 ? (
        <span className="inline-flex h-4 min-w-[18px] items-center justify-center rounded-xs border border-status-danger-border bg-status-danger-bg px-1 text-[11px] font-semibold leading-none text-status-danger-text tabular-nums">
          {item.badge}
        </span>
      ) : null}

      {!collapsed && item.progressLabel ? (
        <span className="inline-flex items-center rounded-xs border border-line-subtle bg-surface px-1.5 py-0.5 font-mono text-[11px] font-medium leading-none text-ink-secondary tabular-nums">
          {item.progressLabel}
        </span>
      ) : null}
    </Link>
  );

  if (!collapsed) {
    return linkNode;
  }

  return (
    <Tooltip>
      <TooltipTrigger asChild>{linkNode}</TooltipTrigger>
      <TooltipContent side="right" sideOffset={8}>
        {tooltipText}
      </TooltipContent>
    </Tooltip>
  );
}

function SidebarGroupHeading({
  label,
  collapsed,
}: {
  label: string;
  collapsed: boolean;
}) {
  if (collapsed) {
    return <div className="mx-auto my-2 h-px w-6 bg-line-subtle" aria-hidden="true" />;
  }

  return (
    <div className="px-2.5 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-[0.04em] text-ink-muted">
      {label}
    </div>
  );
}

const REPORT_SUB_ITEMS = [
  {
    label: "Portofolio dan anggaran",
    tabKey: "portfolio",
    href: "/reports?tab=portfolio",
    icon: BarChart3,
  },
  {
    label: "Ringkasan proyek WM",
    tabKey: "wm-summary",
    href: "/reports?tab=wm-summary",
    icon: TableProperties,
  },
  {
    label: "Laporan mingguan",
    tabKey: "weekly-outlook",
    href: "/reports?tab=weekly-outlook",
    icon: CalendarRange,
  },
  {
    label: "Matriks progres mingguan",
    tabKey: "weekly-matrix",
    href: "/reports?tab=weekly-matrix",
    icon: Grid2x2,
  },
] as const;

function SidebarReportsMenu({
  pathname,
  isMobileDrawer,
  onNavigate,
}: {
  pathname: string;
  isMobileDrawer: boolean;
  onNavigate?: () => void;
}) {
  const searchParams = useSearchParams();
  const isReportsActive = pathname.startsWith("/reports");
  const activeTab = isReportsActive
    ? searchParams.get("tab") || "portfolio"
    : "";
  const [reportsOpen, setReportsOpen] = useState(isReportsActive);

  React.useEffect(() => {
    if (isReportsActive) {
      setReportsOpen(true);
    }
  }, [isReportsActive]);

  return (
    <div>
      <button
        type="button"
        onClick={() => setReportsOpen((prev) => !prev)}
        aria-expanded={reportsOpen}
        className={cn(
          "relative flex w-full items-center justify-between gap-2 rounded-md px-2.5 text-[13px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
          isMobileDrawer ? "min-h-[44px]" : "h-8",
          isReportsActive
            ? "bg-brand-subtle font-semibold text-brand-subtle-text before:absolute before:bottom-1.5 before:left-0 before:top-1.5 before:w-[3px] before:rounded-r-xs before:bg-brand"
            : "font-medium text-ink-secondary hover:bg-surface-hover hover:text-ink-primary active:bg-surface-active"
        )}
      >
        <span className="flex min-w-0 items-center gap-2.5">
          <FileBarChart2
            className={cn(
              "h-4 w-4 shrink-0",
              isReportsActive ? "text-brand" : "text-current"
            )}
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <span className="truncate">Laporan</span>
        </span>
        <ChevronDown
          className={cn(
            "h-3.5 w-3.5 shrink-0 text-ink-muted transition-transform duration-150",
            reportsOpen && "rotate-180"
          )}
          strokeWidth={1.75}
          aria-hidden="true"
        />
      </button>

      {reportsOpen && (
        <div className="ml-3 mt-1 space-y-0.5 border-l border-line pl-2.5">
          {REPORT_SUB_ITEMS.map((sub) => {
            const SubIcon = sub.icon;
            const isSubActive = isReportsActive && activeTab === sub.tabKey;
            return (
              <Link
                key={sub.href}
                href={sub.href}
                onClick={() => onNavigate?.()}
                aria-current={isSubActive ? "page" : undefined}
                className={cn(
                  "flex items-center gap-2 rounded-md px-2 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
                  isMobileDrawer ? "min-h-[44px]" : "h-7",
                  isSubActive
                    ? "bg-brand-subtle font-semibold text-brand-subtle-text"
                    : "font-medium text-ink-secondary hover:bg-surface-hover hover:text-ink-primary"
                )}
              >
                <SubIcon
                  className={cn(
                    "h-3.5 w-3.5 shrink-0",
                    isSubActive ? "text-brand" : "text-current"
                  )}
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <span className="truncate">{sub.label}</span>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function AppSidebar({
  collapsed,
  onToggleCollapse,
  onNavigate,
  isMobileDrawer = false,
}: AppSidebarProps) {
  const pathname = usePathname() || "";
  const { unreadNotificationCount } = useNotificationsState();
  const { canManageSystem, canEditProjects } = useUserUiState();
  const { projects } = useProjectsWorkflowState();
  const { hydrated, completedCount, totalSteps, isAllCompleted } = useOnboarding();
  const [masterDataOpen, setMasterDataOpen] = useState(
    pathname.startsWith("/master-data")
  );

  React.useEffect(() => {
    if (pathname.startsWith("/master-data")) {
      setMasterDataOpen(true);
    }
  }, [pathname]);

  const activeProjectId = useMemo(() => {
    const match = pathname.match(/^\/workspace\/([^/]+)/);
    return match && match[1] !== "new" ? match[1] : null;
  }, [pathname]);

  const activeProject = useMemo(() => {
    if (!activeProjectId) return null;
    return projects.find((p) => p.id === activeProjectId) || null;
  }, [activeProjectId, projects]);

  const guideProgressLabel =
    hydrated && !isAllCompleted ? `${completedCount}/${totalSteps}` : undefined;

  const operationalItems: SidebarNavItem[] = [
    {
      label: "Dasbor",
      icon: LayoutDashboard,
      href: "/dashboard",
      active: pathname === "/dashboard",
    },
    {
      label: "Notifikasi dan EWS",
      icon: Bell,
      href: "/notifications",
      active: pathname === "/notifications",
      badge: unreadNotificationCount,
    },
  ];

  const reportsItem: SidebarNavItem = {
    label: "Laporan",
    icon: FileBarChart2,
    href: "/reports",
    active: pathname.startsWith("/reports"),
  };

  const portfolioItems: SidebarNavItem[] = [
    {
      label: "Semua proyek",
      icon: Briefcase,
      href: "/workspace",
      active:
        pathname === "/workspace" ||
        (collapsed &&
          pathname.startsWith("/workspace") &&
          pathname !== "/workspace/new"),
    },
    ...(canEditProjects
      ? [
          {
            label: "Buat proyek baru",
            icon: FolderPlus,
            href: "/workspace/new",
            active: pathname === "/workspace/new",
          },
        ]
      : []),
  ];

  const activeProjectHubItems = useMemo(() => {
    if (!activeProject) return [];
    const base = `/workspace/${activeProject.id}`;
    return [
      {
        label: "Ringkasan",
        href: base,
        icon: FolderOpen,
        active: pathname === base,
      },
      {
        label: "Otorisasi AFCE",
        href: `${base}/afce`,
        icon: FileText,
        active: pathname.startsWith(`${base}/afce`),
      },
      {
        label: "Pengadaan barang dan jasa",
        href: `${base}/procurement`,
        icon: ShoppingCart,
        active:
          pathname.startsWith(`${base}/procurement`) ||
          pathname.startsWith(`${base}/pr`) ||
          pathname.startsWith(`${base}/po`) ||
          pathname.startsWith(`${base}/services`) ||
          pathname.startsWith(`${base}/spk`) ||
          pathname.startsWith(`${base}/uspk`) ||
          pathname.startsWith(`${base}/technical-evaluation`),
      },
      {
        label: "Pelaksanaan dan Kurva-S",
        href: `${base}/execution`,
        icon: Calendar,
        active:
          pathname.startsWith(`${base}/execution`) ||
          pathname.startsWith(`${base}/survey-boq`) ||
          pathname.startsWith(`${base}/work-items`) ||
          pathname.startsWith(`${base}/schedule`) ||
          pathname.startsWith(`${base}/progress`),
      },
    ];
  }, [activeProject, pathname]);

  const masterDataSubItems = [
    { label: "Hub master data", href: "/master-data", icon: Database },
    { label: "Organisasi dan kebun", href: "/master-data/locations", icon: MapPin },
    { label: "Kategori proyek", href: "/master-data/project-categories", icon: Tags },
    { label: "Tipe proyek", href: "/master-data/project-types", icon: Layers },
    { label: "Tipe pengadaan", href: "/master-data/procurement-types", icon: FolderGit2 },
    { label: "Katalog material", href: "/master-data/materials", icon: Package },
    { label: "Supplier rekanan", href: "/master-data/suppliers", icon: Truck },
    { label: "Pengguna dan peran", href: "/master-data/users", icon: Users2 },
    { label: "Hak akses dan RBAC", href: "/master-data/rbac", icon: Shield },
    { label: "Matriks persetujuan", href: "/master-data/approval-matrix", icon: ShieldCheck },
    { label: "Kalender pelaporan", href: "/master-data/reporting-calendar", icon: CalendarRange },
  ];

  const systemItems: SidebarNavItem[] = [
    {
      label: "Panduan PIC",
      icon: BookOpen,
      href: "/guide",
      active: pathname.startsWith("/guide"),
      progressLabel: guideProgressLabel,
    },
    {
      label: "Pengaturan",
      icon: Settings,
      href: "/settings",
      active: pathname.startsWith("/settings"),
    },
  ];

  const isMasterDataActive = pathname.startsWith("/master-data");

  return (
    <TooltipProvider delayDuration={150}>
      <aside
        aria-label="Sidebar navigasi"
        className={cn(
          "relative flex-col border-r border-line bg-sidebar text-ink-primary transition-[width] duration-150 ease-out shrink-0 select-none h-full overscroll-none print:hidden",
          isMobileDrawer ? "flex w-full border-r-0" : "hidden lg:flex",
          !isMobileDrawer &&
            (collapsed
              ? "w-[var(--sidebar-collapsed-width)]"
              : "w-[var(--sidebar-width)]")
        )}
      >
        {/* Workspace Header (48px matching topbar) */}
        <div
          className={cn(
            "flex h-[var(--topbar-height)] shrink-0 items-center border-b border-line",
            collapsed ? "justify-center px-2" : "justify-between gap-2 px-3"
          )}
        >
          <Link
            href="/dashboard"
            onClick={() => onNavigate?.()}
            aria-label={collapsed ? "Dasbor WM-Toolkit" : undefined}
            className="flex min-w-0 items-center gap-2.5 rounded-md py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
          >
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-brand text-xs font-bold tracking-tight text-ink-on-accent">
              WM
            </div>
            {!collapsed && (
              <div className="flex min-w-0 flex-col">
                <span className="truncate text-[13px] font-semibold leading-tight tracking-tight text-ink-primary">
                  WM-Toolkit
                </span>
              </div>
            )}
          </Link>

          {isMobileDrawer && (
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label="Tutup menu navigasi"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
            >
              <X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            </button>
          )}
        </div>

        {/* Navigation Hierarchy */}
        <nav
          aria-label="Navigasi utama"
          className={cn(
            "flex-1 overflow-y-auto overflow-x-hidden overscroll-contain py-2",
            collapsed ? "px-1.5" : "px-2"
          )}
        >
          {/* 1. Operasional Utama */}
          <SidebarGroupHeading label="Operasional utama" collapsed={collapsed} />
          <div className="space-y-0.5">
            {operationalItems.map((item) => (
              <SidebarNavRow
                key={item.href}
                item={item}
                collapsed={collapsed}
                isMobileDrawer={isMobileDrawer}
                onNavigate={onNavigate}
              />
            ))}
            {collapsed ? (
              <SidebarNavRow
                item={reportsItem}
                collapsed={collapsed}
                isMobileDrawer={isMobileDrawer}
                onNavigate={onNavigate}
              />
            ) : (
              <Suspense
                fallback={
                  <SidebarNavRow
                    item={reportsItem}
                    collapsed={collapsed}
                    isMobileDrawer={isMobileDrawer}
                    onNavigate={onNavigate}
                  />
                }
              >
                <SidebarReportsMenu
                  pathname={pathname}
                  isMobileDrawer={isMobileDrawer}
                  onNavigate={onNavigate}
                />
              </Suspense>
            )}
          </div>

          {/* 2. Portofolio Proyek */}
          <SidebarGroupHeading label="Portofolio proyek" collapsed={collapsed} />
          <div className="space-y-0.5">
            {portfolioItems.map((item) => (
              <SidebarNavRow
                key={item.href}
                item={item}
                collapsed={collapsed}
                isMobileDrawer={isMobileDrawer}
                onNavigate={onNavigate}
              />
            ))}

            {/* Sub-hierarchy for active project */}
            {!collapsed && activeProject && activeProjectHubItems.length > 0 && (
              <div className="ml-3 mt-1.5 border-l border-line pl-2.5 space-y-0.5">
                <div className="px-2 py-1">
                  <div className="font-mono text-[11px] font-medium text-ink-muted tabular-nums truncate">
                    {activeProject.code}
                  </div>
                  <div className="text-xs font-medium text-ink-primary truncate">
                    {activeProject.name}
                  </div>
                </div>
                {activeProjectHubItems.map((sub) => {
                  const SubIcon = sub.icon;
                  return (
                    <Link
                      key={sub.href}
                      href={sub.href}
                      onClick={() => onNavigate?.()}
                      aria-current={sub.active ? "page" : undefined}
                      className={cn(
                        "relative flex items-center gap-2 rounded-md px-2 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
                        isMobileDrawer ? "min-h-[44px]" : "h-7",
                        sub.active
                          ? "bg-brand-subtle font-semibold text-brand-subtle-text"
                          : "font-medium text-ink-secondary hover:bg-surface-hover hover:text-ink-primary"
                      )}
                    >
                      <SubIcon
                        className={cn(
                          "h-3.5 w-3.5 shrink-0",
                          sub.active ? "text-brand" : "text-current"
                        )}
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
                      <span className="truncate">{sub.label}</span>
                    </Link>
                  );
                })}
              </div>
            )}
          </div>

          {/* 3. Tata Kelola & Master Data (Admin) */}
          {canManageSystem && (
            <>
              <SidebarGroupHeading
                label="Tata kelola dan master data"
                collapsed={collapsed}
              />
              {collapsed ? (
                <SidebarNavRow
                  item={{
                    label: "Hub master data",
                    href: "/master-data",
                    icon: Database,
                    active: isMasterDataActive,
                  }}
                  collapsed={collapsed}
                  isMobileDrawer={isMobileDrawer}
                  onNavigate={onNavigate}
                />
              ) : (
                <div>
                  <button
                    type="button"
                    onClick={() => setMasterDataOpen((prev) => !prev)}
                    aria-expanded={masterDataOpen}
                    className={cn(
                      "relative flex w-full items-center justify-between gap-2 rounded-md px-2.5 text-[13px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
                      isMobileDrawer ? "min-h-[44px]" : "h-8",
                      isMasterDataActive
                        ? "bg-brand-subtle font-semibold text-brand-subtle-text before:absolute before:bottom-1.5 before:left-0 before:top-1.5 before:w-[3px] before:rounded-r-xs before:bg-brand"
                        : "font-medium text-ink-secondary hover:bg-surface-hover hover:text-ink-primary active:bg-surface-active"
                    )}
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      <Database
                        className={cn(
                          "h-4 w-4 shrink-0",
                          isMasterDataActive ? "text-brand" : "text-current"
                        )}
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
                      <span className="truncate">Master data</span>
                    </span>
                    <ChevronDown
                      className={cn(
                        "h-3.5 w-3.5 shrink-0 text-ink-muted transition-transform duration-150",
                        masterDataOpen && "rotate-180"
                      )}
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                  </button>

                  {masterDataOpen && (
                    <div className="ml-3 mt-1 border-l border-line pl-2.5 space-y-0.5">
                      {masterDataSubItems.map((sub) => {
                        const SubIcon = sub.icon;
                        const isSubActive = pathname === sub.href;
                        return (
                          <Link
                            key={sub.href}
                            href={sub.href}
                            onClick={() => onNavigate?.()}
                            aria-current={isSubActive ? "page" : undefined}
                            className={cn(
                              "flex items-center gap-2 rounded-md px-2 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
                              isMobileDrawer ? "min-h-[44px]" : "h-7",
                              isSubActive
                                ? "bg-brand-subtle font-semibold text-brand-subtle-text"
                                : "font-medium text-ink-secondary hover:bg-surface-hover hover:text-ink-primary"
                            )}
                          >
                            <SubIcon
                              className={cn(
                                "h-3.5 w-3.5 shrink-0",
                                isSubActive ? "text-brand" : "text-current"
                              )}
                              strokeWidth={1.75}
                              aria-hidden="true"
                            />
                            <span className="truncate">{sub.label}</span>
                          </Link>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </>
          )}

          {/* 4. Sistem */}
          <SidebarGroupHeading label="Sistem" collapsed={collapsed} />
          <div className="space-y-0.5">
            {systemItems.map((item) => (
              <SidebarNavRow
                key={item.href}
                item={item}
                collapsed={collapsed}
                isMobileDrawer={isMobileDrawer}
                onNavigate={onNavigate}
              />
            ))}
          </div>
        </nav>

        {/* Desktop Collapse Toggle Footer */}
        {!isMobileDrawer && (
          <div className="shrink-0 border-t border-line p-2">
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={onToggleCollapse}
                  aria-expanded={!collapsed}
                  aria-label={collapsed ? "Perluas sidebar" : "Perkecil sidebar"}
                  className={cn(
                    "flex h-8 w-full items-center rounded-md text-xs font-medium text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink-primary active:bg-surface-active focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
                    collapsed ? "justify-center px-0" : "justify-start gap-2 px-2.5"
                  )}
                >
                  {collapsed ? (
                    <PanelLeftOpen
                      className="h-4 w-4 shrink-0"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                  ) : (
                    <>
                      <PanelLeftClose
                        className="h-4 w-4 shrink-0"
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
                      <span className="truncate">Perkecil menu</span>
                    </>
                  )}
                </button>
              </TooltipTrigger>
              {collapsed && (
                <TooltipContent side="right" sideOffset={8}>
                  Perluas menu
                </TooltipContent>
              )}
            </Tooltip>
          </div>
        )}
      </aside>
    </TooltipProvider>
  );
}
