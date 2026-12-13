"use client";

import React, { useState, useEffect, useMemo, Suspense } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import {
  FolderGit2,
  Activity,
  AlertTriangle,
  PlusCircle,
  Building2,
  ShieldCheck,
  LayoutDashboard,
  Calendar,
  RefreshCw,
  BookOpen,
} from "lucide-react";
import { KPICard } from "@/components/dashboard/kpi-card";
import { DashboardWidgets } from "@/components/dashboard/dashboard-widgets";

const UnifiedGantt = dynamic(
  () =>
    import("@/components/dashboard/unified-gantt").then((m) => m.UnifiedGantt),
  {
    ssr: false,
    loading: () => (
      <div
        role="status"
        aria-label="Memuat linimasa Gantt"
        className="h-72 w-full rounded-lg border border-line bg-surface p-4 space-y-3"
      >
        <div className="h-5 w-56 rounded bg-surface-active animate-pulse" />
        <div className="h-48 w-full rounded bg-surface-hover animate-pulse" />
      </div>
    ),
  }
);
const AuditLogViewer = dynamic(
  () =>
    import("@/components/dashboard/audit-log-viewer").then(
      (m) => m.AuditLogViewer
    ),
  {
    ssr: false,
    loading: () => (
      <div
        role="status"
        aria-label="Memuat log audit"
        className="space-y-4"
      >
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div
              key={idx}
              className="h-20 animate-pulse rounded-lg border border-line bg-surface p-3.5 space-y-2"
            >
              <div className="h-3 w-24 rounded bg-surface-active" />
              <div className="h-5 w-16 rounded bg-surface-hover" />
            </div>
          ))}
        </div>
        <div className="rounded-lg border border-line bg-surface p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="h-8 w-64 max-w-full animate-pulse rounded-md bg-surface-active" />
            <div className="h-8 w-36 animate-pulse rounded-md bg-surface-hover" />
          </div>
          <div className="space-y-2">
            {Array.from({ length: 5 }).map((_, idx) => (
              <div
                key={idx}
                className="h-9 w-full animate-pulse rounded bg-surface-hover"
              />
            ))}
          </div>
        </div>
      </div>
    ),
  }
);
import {
  DashboardFilterBar,
  DashboardFilterState,
} from "@/components/dashboard/dashboard-filter-bar";
import { PipelineStatusBar } from "@/components/dashboard/pipeline-status-bar";
import { OnboardingChecklistBanner } from "@/components/onboarding/onboarding-checklist-banner";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { useMasterDataState } from "@/context/domains/master-data-context";
import { useProjectsWorkflowState } from "@/context/domains/projects-workflow-context";
import { useUserUiState } from "@/context/domains/user-ui-context";
import { useOnboarding } from "@/context/onboarding-context";
import { formatIDR, isProjectDelayed } from "@/lib/utils";

function formatCompactIDR(amount: number): string {
  if (isNaN(amount) || amount === 0) return "Rp0";
  const abs = Math.abs(amount);
  const sign = amount < 0 ? "-" : "";
  if (abs >= 1_000_000_000) {
    return `${sign}Rp${(abs / 1_000_000_000).toFixed(1).replace(".", ",")} miliar`;
  }
  if (abs >= 1_000_000) {
    return `${sign}Rp${(abs / 1_000_000).toFixed(0)} juta`;
  }
  return formatIDR(amount);
}

type DashboardTab = "overview" | "gantt" | "audit-log";

function resolveTabParam(param: string | null): DashboardTab {
  if (param === "gantt") return "gantt";
  if (param === "audit-log") return "audit-log";
  return "overview";
}

function DashboardContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const tabParam = searchParams?.get("tab") ?? null;

  const [activeTab, setActiveTab] = useState<DashboardTab>(() =>
    resolveTabParam(tabParam)
  );

  const [filters, setFilters] = useState<DashboardFilterState>({
    locationName: "all",
    focusFilter: "all",
  });

  const {
    isLoading,
    loadError,
    canEditProjects,
    canManageSystem,
    hasCompanyAccess,
  } = useUserUiState();
  const {
    projects,
    afces,
    prs,
    pos,
    grs,
    spkContracts,
    uspks,
    technicalEvaluations,
    auditLogs,
  } = useProjectsWorkflowState();
  const { locations } = useMasterDataState();
  const {
    hydrated: onboardingHydrated,
    completedCount: onboardingCompletedCount,
    totalSteps: onboardingTotalSteps,
    dashboardWidgetHidden,
    isAllCompleted: onboardingAllCompleted,
    setDashboardWidgetHidden,
  } = useOnboarding();
  const [showOnboardingBanner, setShowOnboardingBanner] = useState(false);

  useEffect(() => {
    const resolved = resolveTabParam(tabParam);
    setActiveTab(resolved === "audit-log" && !canManageSystem ? "overview" : resolved);
  }, [tabParam, canManageSystem]);

  const handleTabChange = (val: string) => {
    const resolved = resolveTabParam(val);
    const nextTab = resolved === "audit-log" && !canManageSystem ? "overview" : resolved;
    setActiveTab(nextTab);
    const params = new URLSearchParams(searchParams?.toString() || "");
    params.set("tab", nextTab);
    router.replace(`/dashboard?${params.toString()}`, { scroll: false });
  };

  const activeProjects = useMemo(
    () => projects.filter((p) => !p.deletedAt),
    [projects]
  );

  // Filtered projects based on Location and Focus
  const filteredProjects = useMemo(() => {
    return activeProjects.filter((p) => {
      if (filters.locationName !== "all") {
        const matchesPrimaryLoc = p.locationName === filters.locationName;
        const matchesMultiLoc =
          Array.isArray(p.locationNames) &&
          p.locationNames.includes(filters.locationName);
        if (!matchesPrimaryLoc && !matchesMultiLoc) {
          return false;
        }
      }
      if (filters.focusFilter === "critical") {
        return isProjectDelayed(p);
      }
      if (filters.focusFilter === "in_progress") {
        return p.status === "In Progress";
      }
      if (filters.focusFilter === "pending_afce") {
        return p.afceStatus === "Pending Approval";
      }
      return true;
    });
  }, [activeProjects, filters]);

  const filteredProjectIds = useMemo(
    () => new Set(filteredProjects.map((p) => p.id)),
    [filteredProjects]
  );

  const {
    totalProjects,
    runningProjects,
    completedProjects,
    totalAfceValue,
    avgProgress,
    delayedProjects,
    afceApprovedCount,
    prReleased,
    poReleased,
    materialsReceived,
    activeSpks,
    uspkCount,
    techEvalCompletedCount,
  } = useMemo(() => {
    const total = filteredProjects.length;
    const running = filteredProjects.filter((p) => p.status === "In Progress").length;
    const completed = filteredProjects.filter((p) => p.status === "Completed").length;
    const totalAfce = filteredProjects.reduce((sum, p) => sum + (p.afceValue || 0), 0);
    const avgProg =
      total > 0
        ? Math.round(
            filteredProjects.reduce((sum, p) => sum + (p.progress || 0), 0) / total
          )
        : 0;
    const delayed = filteredProjects.filter((p) => isProjectDelayed(p)).length;

    const afceApp = afces.filter(
      (a) =>
        !a.deletedAt &&
        filteredProjectIds.has(a.projectId) &&
        a.status === "Approved"
    ).length;
    const prRel = prs.filter(
      (p) =>
        !p.deletedAt &&
        filteredProjectIds.has(p.projectId) &&
        p.status === "Released"
    ).length;
    const activePoIdSet = new Set(
      pos
        .filter((po) => !po.deletedAt && filteredProjectIds.has(po.projectId))
        .map((po) => po.id)
    );
    const poRel = pos.filter(
      (p) =>
        !p.deletedAt &&
        filteredProjectIds.has(p.projectId) &&
        (p.status === "Released" || p.status === "Closed")
    ).length;
    const matRec = grs.filter((g) => activePoIdSet.has(g.poId)).length;
    const actSpks = spkContracts.filter(
      (s) =>
        !s.deletedAt &&
        filteredProjectIds.has(s.projectId) &&
        (s.status === "ACTIVE" || s.status === "CLOSED")
    ).length;
    const activeUspkIdSet = new Set(
      uspks
        .filter((u) => !u.deletedAt && filteredProjectIds.has(u.projectId))
        .map((u) => u.id)
    );
    const techEval = technicalEvaluations.filter(
      (t) =>
        filteredProjectIds.has(t.projectId) &&
        activeUspkIdSet.has(t.uspkId) &&
        t.result === "RECOMMENDED"
    ).length;

    return {
      totalProjects: total,
      runningProjects: running,
      completedProjects: completed,
      totalAfceValue: totalAfce,
      avgProgress: avgProg,
      delayedProjects: delayed,
      afceApprovedCount: afceApp,
      prReleased: prRel,
      poReleased: poRel,
      materialsReceived: matRec,
      activeSpks: actSpks,
      uspkCount: activeUspkIdSet.size,
      techEvalCompletedCount: techEval,
    };
  }, [
    filteredProjects,
    filteredProjectIds,
    afces,
    prs,
    pos,
    grs,
    spkContracts,
    uspks,
    technicalEvaluations,
  ]);

  if (isLoading && projects.length === 0) {
    return (
      <div
        role="status"
        aria-live="polite"
        aria-label="Memuat dasbor operasional"
        className="space-y-4"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="space-y-1.5">
            <div className="h-5 w-64 animate-pulse rounded-xs bg-surface-active" />
            <div className="h-3.5 w-96 max-w-full animate-pulse rounded-xs bg-surface-active" />
          </div>
          <div className="h-8 w-36 animate-pulse rounded-md bg-surface-active" />
        </div>
        <div className="h-11 w-full animate-pulse rounded-lg border border-line bg-surface" />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div
              key={idx}
              className="h-24 animate-pulse rounded-lg border border-line bg-surface"
            />
          ))}
        </div>
        <p className="text-xs text-ink-muted">
          Memuat dasbor operasional...
        </p>
      </div>
    );
  }

  if (loadError && projects.length === 0) {
    return (
      <div
        role="alert"
        className="space-y-3 rounded-lg border border-status-danger-border bg-status-danger-bg p-5 text-status-danger-text"
      >
        <div className="flex items-start gap-3">
          <AlertTriangle
            className="mt-0.5 h-5 w-5 shrink-0"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <div>
            <h1 className="text-base font-semibold">
              Gagal memuat dasbor operasional
            </h1>
            <p className="mt-1 text-xs">{loadError}</p>
          </div>
        </div>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => window.location.reload()}
          className="gap-1.5"
        >
          <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
          <span>Muat ulang halaman</span>
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Compact Operational Header */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div className="min-w-0">
          <h1 className="text-[18px] font-semibold leading-6 tracking-tight text-ink-primary">
            Dasbor operasional dan pemantauan proyek
          </h1>
          <p className="mt-0.5 truncate text-xs text-ink-secondary">
            Pantau siklus proyek kebun dari persetujuan AFCE, pengadaan barang dan jasa, progres Kurva-S, hingga audit sistem.
          </p>
        </div>

        {((onboardingHydrated && !onboardingAllCompleted) || canEditProjects) && (
          <div className="flex flex-wrap shrink-0 items-center gap-2">
            {onboardingHydrated && !onboardingAllCompleted && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                aria-expanded={showOnboardingBanner}
                onClick={() => {
                  if (!showOnboardingBanner && dashboardWidgetHidden) {
                    setDashboardWidgetHidden(false);
                  }
                  setShowOnboardingBanner((prev) => !prev);
                }}
                className="h-9 gap-1.5 text-xs tabular-nums"
              >
                <BookOpen className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                <span>
                  Panduan PIC ({onboardingCompletedCount}/{onboardingTotalSteps})
                </span>
              </Button>
            )}
            {canEditProjects && hasCompanyAccess && (
              <Button asChild size="default">
                <Link href="/workspace/new">
                  <PlusCircle className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                  <span>Tambah proyek baru</span>
                </Link>
              </Button>
            )}
          </div>
        )}
      </div>

      {!isLoading && !hasCompanyAccess && (
        <div
          role="status"
          className="rounded-lg border border-status-warning-border bg-status-warning-bg px-4 py-3 text-xs text-status-warning-text flex items-center gap-2.5"
        >
          <AlertTriangle className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          <span>
            Akun Anda belum ditugaskan ke PT mana pun. Hubungi Admin untuk mendapatkan akses data proyek.
          </span>
        </div>
      )}

      {/* Main 44px View-Switcher Tabs */}
      <Tabs value={activeTab} onValueChange={handleTabChange} className="space-y-4">
        <div className="overflow-hidden rounded-lg border border-line bg-surface">
          <TabsList variant="view-switcher" className="border-b-0">
            <TabsTrigger value="overview" className="gap-1.5">
              <LayoutDashboard
                className="h-3.5 w-3.5"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <span>Ringkasan</span>
            </TabsTrigger>

            <TabsTrigger value="gantt" className="gap-1.5">
              <Calendar
                className="h-3.5 w-3.5"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <span>Linimasa Gantt</span>
              <span className="rounded-xs border border-line-subtle bg-sidebar px-1.5 py-0 font-mono text-[11px] font-semibold text-ink-secondary tabular-nums">
                {filteredProjects.length}
              </span>
            </TabsTrigger>

            {canManageSystem && (
              <TabsTrigger value="audit-log" className="gap-1.5">
                <ShieldCheck
                  className="h-3.5 w-3.5"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <span>Log audit</span>
                <span className="rounded-xs border border-line-subtle bg-sidebar px-1.5 py-0 font-mono text-[11px] font-semibold text-ink-secondary tabular-nums">
                  {auditLogs.length}
                </span>
              </TabsTrigger>
            )}
          </TabsList>
        </div>

        {/* Tab 1: Ringkasan Operasional */}
        <TabsContent value="overview" className="mt-0 space-y-4">
          <OnboardingChecklistBanner
            open={showOnboardingBanner}
            onOpenChange={setShowOnboardingBanner}
          />

          {/* Empty Workspace Notification Banner */}
          {activeProjects.length === 0 &&
            (!onboardingHydrated ||
              dashboardWidgetHidden ||
              onboardingAllCompleted ||
              !showOnboardingBanner) && (
              <EmptyState
                compact
                title="Belum ada proyek aktif"
                description="Tambahkan proyek pertama untuk mulai mencatat dan memantau progresnya di ruang kerja ini."
                icon={<FolderGit2 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />}
                actionLabel={
                  canEditProjects && hasCompanyAccess ? "Buat proyek" : undefined
                }
                actionHref={
                  canEditProjects && hasCompanyAccess ? "/workspace/new" : undefined
                }
                actionVariant="default"
                className="border-brand-border bg-brand-subtle/40"
              />
            )}

          {/* Quick Filter Bar */}
          <DashboardFilterBar
            filters={filters}
            onFilterChange={setFilters}
            locations={locations}
            filteredCount={filteredProjects.length}
            totalCount={activeProjects.length}
          />

          {/* Compact 1-Row KPI Strip */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <KPICard
              title="Total proyek terpantau"
              value={totalProjects}
              icon={FolderGit2}
              trendText={`${runningProjects} berjalan / ${completedProjects} selesai`}
              trendType="neutral"
              href="/workspace"
              tone="brand"
            />

            <KPICard
              title="Total nilai komitmen AFCE"
              value={formatCompactIDR(totalAfceValue)}
              icon={Building2}
              trendText={`${afceApprovedCount} AFCE disetujui SAP`}
              trendType="positive"
              href="/workspace"
              tone="info"
            />

            <KPICard
              title="Peringatan EWS kritis"
              value={delayedProjects}
              icon={AlertTriangle}
              trendText="Deviasi jadwal > 7 hari"
              trendType={delayedProjects > 0 ? "negative" : "positive"}
              href="/workspace?status=delayed"
              tone="danger"
            />

            <KPICard
              title="Rata-rata progres fisik"
              value={`${avgProgress}%`}
              icon={Activity}
              trendText="Kurva-S pelaksanaan lapangan"
              trendType="positive"
              href="/workspace"
              tone="neutral"
            />
          </div>

          {/* Dual Pipeline Status Bar (Barang vs Jasa) */}
          <PipelineStatusBar
            afceApprovedCount={afceApprovedCount}
            prReleasedCount={prReleased}
            poReleasedCount={poReleased}
            grReceivedCount={materialsReceived}
            uspkCount={uspkCount}
            techEvalCompletedCount={techEvalCompletedCount}
            spkActiveCount={activeSpks}
            inProgressProjectsCount={runningProjects}
          />

          {/* Action Tables & Two-Track Operational Widgets */}
          <DashboardWidgets
            filteredProjectIds={filteredProjectIds}
            onViewAuditLog={() => handleTabChange("audit-log")}
          />
        </TabsContent>

        {/* Tab 2: Linimasa Gantt */}
        <TabsContent value="gantt" className="mt-0 space-y-4">
          <DashboardFilterBar
            filters={filters}
            onFilterChange={setFilters}
            locations={locations}
            filteredCount={filteredProjects.length}
            totalCount={activeProjects.length}
          />
          <UnifiedGantt projects={filteredProjects} />
        </TabsContent>

        {/* Tab 3: Audit Log */}
        {canManageSystem && (
          <TabsContent value="audit-log" className="mt-0 space-y-4">
            <AuditLogViewer />
          </TabsContent>
        )}
      </Tabs>
    </div>
  );
}

export default function DashboardPage() {
  return (
    <Suspense
      fallback={
        <div className="p-6 text-center text-xs text-ink-muted">
          Memuat dasbor operasional dan jejak audit...
        </div>
      }
    >
      <DashboardContent />
    </Suspense>
  );
}
