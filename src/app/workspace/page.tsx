"use client";

import React, { useState, useMemo, useEffect, Suspense } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  PlusCircle,
  Search,
  RotateCcw,
  SlidersHorizontal,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  AlertTriangle,
  CheckCircle2,
  Calendar,
  Layers,
  ArrowUpRight,
  X,
  FileCheck2,
  FileText,
  Activity,
  ListTodo,
  Trash2,
  ArrowUpDown,
  List,
  LayoutGrid,
  RefreshCw,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { StatusPill } from "@/components/shared/status-pill";
import { PriorityFlag, type PriorityLevel } from "@/components/shared/priority-flag";
import { AvatarGroup, type AvatarGroupItem } from "@/components/shared/avatar-group";
import {
  CompactTable,
  TaskGroupHeader,
  TaskRow,
  type CompactColumn,
} from "@/components/shared/compact-table";
import { SlideOverDrawer } from "@/components/shared/slide-over-drawer";
import { CurrencyText } from "@/components/shared/currency-text";
import { EmptyState } from "@/components/shared/empty-state";
import { WorkspaceProgressTab } from "@/components/workspace/workspace-progress-tab";

const UnifiedGantt = dynamic(
  () =>
    import("@/components/dashboard/unified-gantt").then((m) => m.UnifiedGantt),
  {
    ssr: false,
    loading: () => (
      <div
        role="status"
        aria-label="Memuat timeline Gantt"
        className="h-72 w-full rounded-lg border border-line bg-surface p-4 space-y-3"
      >
        <div className="h-5 w-56 rounded bg-surface-active animate-pulse" />
        <div className="h-48 w-full rounded bg-surface-hover animate-pulse" />
      </div>
    ),
  }
);
import { ApprovalSheetDownloadButton } from "@/components/workspace/approval-sheet-download-button";
import { useAppState } from "@/context/app-state-context";
import { formatIDDate, formatIDR, isProjectDelayed, cn } from "@/lib/utils";
import { Project, WorkItem, AFCEDocument, ProjectStatus, AppUser } from "@/types";

type PortfolioViewMode = "list" | "board" | "timeline";
type WorkspaceSortField =
  | "code"
  | "name"
  | "pic"
  | "status"
  | "progress"
  | "targetEndDate"
  | "ews"
  | "afceValue";

const STATUS_GROUPS: { status: ProjectStatus; label: string }[] = [
  { status: "In Progress", label: "Pelaksanaan Aktif" },
  { status: "Planned", label: "Tahap Perencanaan" },
  { status: "On Hold", label: "Penangguhan Sementara" },
  { status: "Completed", label: "Selesai & Serah Terima" },
  { status: "Cancelled", label: "Proyek Dibatalkan" },
];

function resolveProjectPriority(p: Project): PriorityLevel {
  if (p.scheduleVarianceDays > 7 || p.ewsStatus === "Critical") return "urgent";
  if (p.scheduleVarianceDays > 0 || p.ewsStatus === "Warning") return "high";
  if (p.status === "In Progress") return "normal";
  return "low";
}

function resolveProjectAssignees(p: Project, users: AppUser[]): AvatarGroupItem[] {
  const matchedUser = p.picId
    ? users.find((u) => u.id === p.picId)
    : users.find((u) => u.name === p.picName);
  if (matchedUser) {
    return [
      {
        id: matchedUser.id,
        name: matchedUser.name,
        avatarUrl: matchedUser.avatarUrl,
        role: matchedUser.jabatan || matchedUser.role,
      },
    ];
  }
  if (p.picName) {
    return [{ name: p.picName, role: "PIC Proyek" }];
  }
  return [];
}

function ProjectPreviewDrawer({
  project,
  afceDoc,
  users,
  generatedBy,
  open,
  onOpenChange,
}: {
  project: Project | null;
  afceDoc?: AFCEDocument;
  users: AppUser[];
  generatedBy?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [hideCompleted, setHideCompleted] = useState(false);

  const workItems = useMemo(() => project?.workItems || [], [project]);
  const completedCount = workItems.filter(
    (w) => w.status === "Completed" || w.progress >= 100
  ).length;
  const openCount = workItems.length - completedCount;
  const totalWeight = workItems.reduce((acc, curr) => acc + (curr.weight || 0), 0);

  const filteredWorkItems = useMemo(() => {
    if (hideCompleted) {
      return workItems.filter((w) => w.status !== "Completed" && w.progress < 100);
    }
    return workItems;
  }, [workItems, hideCompleted]);

  if (!project) return null;

  const latestApproval =
    afceDoc && afceDoc.history && afceDoc.history.length > 0
      ? afceDoc.history[afceDoc.history.length - 1]
      : null;

  const isDelayed = project.scheduleVarianceDays > 7;
  const assignees = resolveProjectAssignees(project, users);

  return (
    <SlideOverDrawer
      open={open}
      onOpenChange={onOpenChange}
      size="md"
      code={project.code}
      title={project.name}
      description={`${project.locationName}${project.companyName ? ` / ${project.companyName}` : ""}${project.blockCode ? ` / Blok ${project.blockCode}` : ""}`}
      status={<StatusPill status={project.status} size="sm" />}
      footer={
        <>
          <ApprovalSheetDownloadButton
            project={project}
            afce={afceDoc}
            generatedBy={generatedBy}
            size="sm"
            compactLabel
            align="end"
            className="h-10 sm:h-7 text-xs"
          />
          <Button asChild variant="outline" size="sm">
            <Link href={`/workspace/${project.id}/execution?tab=work-items`}>
              <ListTodo className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>Kelola WI</span>
            </Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href={`/workspace/${project.id}/afce`}>
              <FileText className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>Dokumen AFCE</span>
            </Link>
          </Button>
          <Button asChild size="sm">
            <Link href={`/workspace/${project.id}`}>
              <span>Buka Proyek</span>
              <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            </Link>
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {/* Ringkasan Eksekutif Proyek */}
        <div className="grid grid-cols-2 gap-3 rounded-lg border border-line-subtle bg-sidebar p-3 text-xs">
          <div className="space-y-1">
            <span className="text-[11px] font-semibold uppercase tracking-[0.04em] text-ink-muted">
              PIC &amp; Urgensi
            </span>
            <div className="flex items-center gap-2">
              <AvatarGroup users={assignees} size="xs" />
              <PriorityFlag
                priority={resolveProjectPriority(project)}
                variant="pill"
                size="sm"
              />
            </div>
          </div>

          <div className="space-y-1">
            <span className="text-[11px] font-semibold uppercase tracking-[0.04em] text-ink-muted">
              Target &amp; Deviasi
            </span>
            <div className="font-medium text-ink-primary tabular-nums">
              {formatIDDate(project.targetEndDate)}
            </div>
            <div
              className={cn(
                "text-[11px] font-medium tabular-nums",
                isDelayed ? "text-status-danger-text" : "text-status-success-text"
              )}
            >
              {project.scheduleVarianceDays > 0
                ? `+${project.scheduleVarianceDays} hari terlambat`
                : "Sesuai jadwal"}
            </div>
          </div>

          <div className="space-y-1">
            <span className="text-[11px] font-semibold uppercase tracking-[0.04em] text-ink-muted">
              Nomor AFCE &amp; Nilai
            </span>
            <div className="font-mono font-medium text-ink-primary tabular-nums">
              {project.afceNumber}
            </div>
            <div className="font-semibold text-ink-primary">
              <CurrencyText value={project.afceValue} />
            </div>
          </div>

          <div className="space-y-1">
            <span className="text-[11px] font-semibold uppercase tracking-[0.04em] text-ink-muted">
              No. Dokumen SAP &amp; Approval
            </span>
            <div className="font-mono text-ink-primary tabular-nums">
              {project.sapDocNumber || afceDoc?.sapDocNumber || "Draft"}
            </div>
            <div className="pt-0.5">
              <StatusPill status={project.afceStatus} size="sm" showDot={false} />
            </div>
          </div>
        </div>

        {/* Catatan Persetujuan AFCE */}
        <div className="rounded-lg border border-line-subtle bg-surface p-3 text-xs">
          <div className="mb-1 flex items-center gap-1.5 font-semibold text-ink-primary">
            <FileCheck2 className="h-3.5 w-3.5 text-brand" strokeWidth={1.75} aria-hidden="true" />
            <span>Catatan Persetujuan AFCE</span>
          </div>
          {latestApproval ? (
            <p className="text-ink-secondary">
              <span className="font-medium text-ink-primary">
                {latestApproval.approverName} ({latestApproval.approverRole}):
              </span>{" "}
              &ldquo;{latestApproval.note || "Disetujui"}&rdquo;
            </p>
          ) : (
            <p className="italic text-ink-muted">
              {project.approvalStatus || "Menunggu verifikasi lapangan."}
            </p>
          )}
        </div>

        {/* Daftar Work Items (WBS) */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line-subtle pb-2">
            <div>
              <h3 className="text-xs font-semibold text-ink-primary">
                Work Items (WBS)
              </h3>
              <p className="text-[11px] text-ink-muted tabular-nums">
                {completedCount} dari {workItems.length} selesai ({openCount} open) / Bobot{" "}
                {totalWeight}%
              </p>
            </div>

            <label className="flex cursor-pointer select-none items-center gap-2 text-xs text-ink-secondary hover:text-ink-primary">
              <Switch
                checked={hideCompleted}
                onCheckedChange={setHideCompleted}
                className="scale-90"
              />
              <span>Sembunyikan selesai</span>
            </label>
          </div>

          {workItems.length === 0 ? (
            <div className="space-y-2 rounded-lg border border-dashed border-line bg-sidebar/50 p-5 text-center">
              <p className="text-xs text-ink-secondary">
                Belum ada Work Item (WBS) yang terdaftar untuk proyek ini.
              </p>
              <Button asChild size="xs" variant="outline">
                <Link href={`/workspace/${project.id}/execution?tab=work-items`}>
                  Tambah Work Item
                </Link>
              </Button>
            </div>
          ) : filteredWorkItems.length === 0 ? (
            <div className="rounded-lg border border-dashed border-line bg-sidebar/50 p-4 text-center text-xs text-ink-secondary">
              Semua Work Item telah selesai (100%). Nonaktifkan opsi sembunyikan untuk melihat seluruh daftar.
            </div>
          ) : (
            <div className="space-y-2">
              {filteredWorkItems.map((wi: WorkItem) => (
                <div
                  key={wi.id}
                  className="space-y-2 rounded-md border border-line-subtle bg-surface p-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-ink-primary" title={wi.name}>
                        {wi.name}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-ink-muted tabular-nums">
                        <span className="rounded-xs border border-line-subtle bg-sidebar px-1.5 py-0 font-mono text-[10px] font-medium text-ink-secondary">
                          Bobot {wi.weight}%
                        </span>
                        <span>{wi.type === "Physical" ? "Fisik" : "Material"}</span>
                        <span>/</span>
                        <span>{wi.procurementType}</span>
                        <span>/</span>
                        <span>{wi.progressMode === "Daily" ? "Harian" : "Mingguan"}</span>
                      </div>
                    </div>
                    <StatusPill status={wi.status} size="sm" className="shrink-0" />
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px] tabular-nums">
                      <span className="text-ink-secondary">Realisasi Progres</span>
                      <span className="font-mono font-semibold text-ink-primary">
                        {wi.progress}%
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-active">
                      <div
                        className="h-full bg-brand transition-[width] duration-150"
                        style={{ width: `${Math.min(100, Math.max(0, wi.progress))}%` }}
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between border-t border-line-subtle pt-1.5 text-[11px] text-ink-muted tabular-nums">
                    <span className="inline-flex items-center gap-1 font-mono">
                      <Calendar className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                      <span>
                        {formatIDDate(wi.startDate)} - {formatIDDate(wi.endDate)}
                      </span>
                    </span>
                    {wi.phase && <span className="truncate max-w-[120px]">{wi.phase}</span>}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </SlideOverDrawer>
  );
}

function WorkspaceContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const {
    isLoading,
    loadError,
    refreshFromDatabase,
    projects,
    afces,
    prs,
    pos,
    dailyProgress,
    weeklyProgress,
    regions,
    companies,
    locations,
    users,
    tableDensity,
    deleteProject,
    restoreProject,
    hardDeleteProject,
    emptyRecycleBin,
    canEditProjects,
    canManageSystem,
    canManageProject,
    hasCompanyAccess,
    userProfile,
  } = useAppState();

  const initialTabParam = searchParams?.get("tab");
  const initialViewParam = searchParams?.get("view");

  const [viewMode, setViewMode] = useState<"ACTIVE" | "RECYCLE_BIN" | "PROGRESS">(
    initialTabParam === "progress"
      ? "PROGRESS"
      : initialTabParam === "trash"
      ? "RECYCLE_BIN"
      : "ACTIVE"
  );
  const [portfolioView, setPortfolioView] = useState<PortfolioViewMode>(
    initialViewParam === "board"
      ? "board"
      : initialViewParam === "timeline"
      ? "timeline"
      : "list"
  );

  const [previewProjectId, setPreviewProjectId] = useState<string | null>(null);
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});

  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [projectToDelete, setProjectToDelete] = useState<Project | null>(null);
  const [hardDeleteDialogOpen, setHardDeleteDialogOpen] = useState(false);
  const [projectToHardDelete, setProjectToHardDelete] = useState<Project | null>(null);
  const [emptyRecycleDialogOpen, setEmptyRecycleDialogOpen] = useState(false);
  const [isDeletingProject, setIsDeletingProject] = useState(false);
  const [isHardDeleting, setIsHardDeleting] = useState(false);
  const [isEmptyingRecycle, setIsEmptyingRecycle] = useState(false);

  // Search & Filter state
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [workTypeFilter, setWorkTypeFilter] = useState("ALL");
  const [procurementFilter, setProcurementFilter] = useState("ALL");
  const [afceStatusFilter, setAfceStatusFilter] = useState("ALL");
  const [regionFilter, setRegionFilter] = useState("ALL");
  const [companyFilter, setCompanyFilter] = useState("ALL");
  const [locationFilter, setLocationFilter] = useState("ALL");
  const [picFilter, setPicFilter] = useState("ALL");
  const [startDateFrom, setStartDateFrom] = useState("");
  const [endDateTo, setEndDateTo] = useState("");
  const [yearFilter, setYearFilter] = useState("ALL");
  const [sortField, setSortField] = useState<WorkspaceSortField>("code");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [page, setPage] = useState(1);
  const pageSize = 15;

  const toggleGroup = (status: string) => {
    setCollapsedGroups((prev) => ({
      ...prev,
      [status]: !prev[status],
    }));
  };

  // Sync with URL search params
  useEffect(() => {
    const tabParam = searchParams?.get("tab");
    const viewParam = searchParams?.get("view");
    const statusParam = searchParams?.get("status");
    const afceParam = searchParams?.get("afceStatus");
    const locParam = searchParams?.get("location");
    const procParam = searchParams?.get("procurement");
    const picParam = searchParams?.get("pic");
    const queryParam = searchParams?.get("q");

    if (tabParam === "progress") {
      setViewMode("PROGRESS");
    } else if (tabParam === "trash") {
      setViewMode("RECYCLE_BIN");
    } else {
      setViewMode("ACTIVE");
    }

    if (viewParam === "board" || viewParam === "timeline") {
      setPortfolioView(viewParam);
    } else {
      setPortfolioView("list");
    }

    if (statusParam === "delayed") {
      setStatusFilter("DELAYED");
    } else if (statusParam) {
      setStatusFilter(statusParam);
    } else {
      setStatusFilter("ALL");
    }

    setAfceStatusFilter(afceParam || "ALL");
    setLocationFilter(locParam || "ALL");
    setProcurementFilter(procParam || "ALL");
    setPicFilter(picParam || "ALL");
    setSearch(queryParam || "");
  }, [searchParams]);

  const handleViewModeChange = (nextMode: "ACTIVE" | "RECYCLE_BIN" | "PROGRESS") => {
    setViewMode(nextMode);
    setPage(1);
    if (nextMode === "PROGRESS") {
      router.replace("/workspace?tab=progress", { scroll: false });
    } else if (nextMode === "RECYCLE_BIN") {
      router.replace("/workspace?tab=trash", { scroll: false });
    } else {
      router.replace("/workspace", { scroll: false });
    }
  };

  const handlePortfolioViewChange = (nextView: string) => {
    const resolved: PortfolioViewMode =
      nextView === "board" ? "board" : nextView === "timeline" ? "timeline" : "list";
    setPortfolioView(resolved);
    const params = new URLSearchParams();
    if (viewMode === "PROGRESS") params.set("tab", "progress");
    else if (viewMode === "RECYCLE_BIN") params.set("tab", "trash");
    if (resolved !== "list") params.set("view", resolved);
    if (statusFilter !== "ALL") {
      params.set("status", statusFilter === "DELAYED" ? "delayed" : statusFilter);
    }
    if (afceStatusFilter !== "ALL") params.set("afceStatus", afceStatusFilter);
    if (locationFilter !== "ALL") params.set("location", locationFilter);
    if (procurementFilter !== "ALL") params.set("procurement", procurementFilter);
    if (picFilter !== "ALL") params.set("pic", picFilter);
    if (search.trim()) params.set("q", search.trim());
    const qs = params.toString();
    router.replace(qs ? `/workspace?${qs}` : "/workspace", { scroll: false });
  };

  const resetFilters = () => {
    setSearch("");
    setStatusFilter("ALL");
    setWorkTypeFilter("ALL");
    setProcurementFilter("ALL");
    setAfceStatusFilter("ALL");
    setRegionFilter("ALL");
    setCompanyFilter("ALL");
    setLocationFilter("ALL");
    setPicFilter("ALL");
    setStartDateFrom("");
    setEndDateTo("");
    setYearFilter("ALL");
    setPage(1);
    router.replace("/workspace", { scroll: false });
  };

  const activeProjects = useMemo(() => projects.filter((p) => !p.deletedAt), [projects]);
  const deletedProjects = useMemo(() => projects.filter((p) => !!p.deletedAt), [projects]);

  const projectsWithPendingReleasedPr = useMemo(() => {
    const activePoPrIds = new Set(
      pos
        .filter((po) => !po.deletedAt && po.status !== "Cancelled" && po.relatedPrId)
        .map((po) => po.relatedPrId)
    );
    const projectIds = new Set<string>();
    for (const pr of prs) {
      if (!pr.deletedAt && pr.status === "Released" && !activePoPrIds.has(pr.id)) {
        projectIds.add(pr.projectId);
      }
    }
    return projectIds;
  }, [prs, pos]);
  const activeProgressCount = useMemo(() => {
    const activeIds = new Set(activeProjects.map((p) => p.id));
    return (
      dailyProgress.filter((d) => activeIds.has(d.projectId)).length +
      weeklyProgress.filter((w) => activeIds.has(w.projectId)).length
    );
  }, [activeProjects, dailyProgress, weeklyProgress]);

  const statusCounts = useMemo(() => {
    const targetPool = viewMode === "ACTIVE" ? activeProjects : deletedProjects;
    const total = targetPool.length;
    const inProgress = targetPool.filter((p) => p.status === "In Progress").length;
    const delayed = targetPool.filter((p) => isProjectDelayed(p)).length;
    const planned = targetPool.filter((p) => p.status === "Planned").length;
    const completed = targetPool.filter((p) => p.status === "Completed").length;
    return { total, inProgress, delayed, planned, completed };
  }, [viewMode, activeProjects, deletedProjects]);

  const activeAdvancedFilterCount = useMemo(() => {
    let count = 0;
    if (regionFilter !== "ALL") count++;
    if (companyFilter !== "ALL") count++;
    if (locationFilter !== "ALL") count++;
    if (picFilter !== "ALL") count++;
    if (workTypeFilter !== "ALL") count++;
    if (procurementFilter !== "ALL") count++;
    if (afceStatusFilter !== "ALL") count++;
    if (yearFilter !== "ALL") count++;
    if (startDateFrom) count++;
    if (endDateTo) count++;
    return count;
  }, [
    regionFilter,
    companyFilter,
    locationFilter,
    picFilter,
    workTypeFilter,
    procurementFilter,
    afceStatusFilter,
    yearFilter,
    startDateFrom,
    endDateTo,
  ]);

  const availableYears = useMemo(() => {
    const yearsSet = new Set<string>();
    projects.forEach((p) => {
      const yr = p.baselineStartDate?.split("-")[0];
      if (yr) yearsSet.add(yr);
    });
    if (yearsSet.size === 0) {
      yearsSet.add(String(new Date().getFullYear()));
    }
    return Array.from(yearsSet).sort();
  }, [projects]);

  const picFilterOptions = useMemo(
    () =>
      users
        .filter((u) => u.status === "Active" && (u.role === "PIC" || u.role === "ADMIN"))
        .map((u) => ({ value: u.id, label: u.name, subLabel: u.jabatan })),
    [users]
  );

  // Filtered & sorted dataset
  const filteredProjects = useMemo(() => {
    const baseProjects = viewMode === "ACTIVE" ? activeProjects : deletedProjects;
    const filtered = baseProjects.filter((p) => {
      if (search.trim()) {
        const query = search.toLowerCase();
        const matchesCode = p.code.toLowerCase().includes(query);
        const matchesName = p.name.toLowerCase().includes(query);
        const matchesAfce = p.afceNumber.toLowerCase().includes(query);
        const matchesPic = p.picName?.toLowerCase().includes(query) || false;
        const matchesLoc =
          p.locationName.toLowerCase().includes(query) ||
          (p.locationNames?.some((l) => l.toLowerCase().includes(query)) ?? false);
        const matchesComp = p.companyName?.toLowerCase().includes(query) || false;
        const matchesReg = p.regionName?.toLowerCase().includes(query) || false;
        const matchesBlock =
          p.blockCode?.toLowerCase().includes(query) ||
          (p.blockCodes?.some((b) => b.toLowerCase().includes(query)) ?? false);
        const matchesCat = p.projectCategoryName?.toLowerCase().includes(query) || false;
        if (
          !matchesCode &&
          !matchesName &&
          !matchesAfce &&
          !matchesPic &&
          !matchesLoc &&
          !matchesComp &&
          !matchesReg &&
          !matchesBlock &&
          !matchesCat
        ) {
          return false;
        }
      }

      if (statusFilter !== "ALL") {
        if (statusFilter === "DELAYED") {
          if (!isProjectDelayed(p)) return false;
        } else if (p.status !== statusFilter) {
          return false;
        }
      }

      if (workTypeFilter !== "ALL" && p.projectType !== workTypeFilter) return false;
      if (procurementFilter !== "ALL") {
        if (procurementFilter === "released_pr") {
          if (!projectsWithPendingReleasedPr.has(p.id)) return false;
        } else if (p.procurementType !== procurementFilter) {
          return false;
        }
      }
      if (afceStatusFilter !== "ALL" && p.afceStatus !== afceStatusFilter) return false;
      if (regionFilter !== "ALL" && p.regionId !== regionFilter) return false;
      if (companyFilter !== "ALL" && p.companyId !== companyFilter) return false;
      if (picFilter !== "ALL" && p.picId !== picFilter) return false;

      if (startDateFrom && p.baselineStartDate < startDateFrom) return false;
      if (endDateTo && p.targetEndDate > endDateTo) return false;

      if (locationFilter !== "ALL") {
        const matchesSingle = p.locationId === locationFilter;
        const matchesMulti =
          p.locationIds &&
          Array.isArray(p.locationIds) &&
          p.locationIds.includes(locationFilter);
        if (!matchesSingle && !matchesMulti) {
          return false;
        }
      }

      if (yearFilter !== "ALL") {
        const year = p.baselineStartDate.split("-")[0];
        if (year !== yearFilter) return false;
      }

      return true;
    });

    const factor = sortDir === "asc" ? 1 : -1;
    return [...filtered].sort((a, b) => {
      switch (sortField) {
        case "code":
          return a.code.localeCompare(b.code) * factor;
        case "name":
          return a.name.localeCompare(b.name) * factor;
        case "pic":
          return (a.picName || "").localeCompare(b.picName || "") * factor;
        case "status":
          return a.status.localeCompare(b.status) * factor;
        case "progress":
          return (a.progress - b.progress) * factor;
        case "targetEndDate":
          return a.targetEndDate.localeCompare(b.targetEndDate) * factor;
        case "ews":
          return (a.scheduleVarianceDays - b.scheduleVarianceDays) * factor;
        case "afceValue":
          return (a.afceValue - b.afceValue) * factor;
        default:
          return 0;
      }
    });
  }, [
    viewMode,
    activeProjects,
    deletedProjects,
    search,
    statusFilter,
    workTypeFilter,
    procurementFilter,
    projectsWithPendingReleasedPr,
    afceStatusFilter,
    regionFilter,
    companyFilter,
    locationFilter,
    picFilter,
    startDateFrom,
    endDateTo,
    yearFilter,
    sortField,
    sortDir,
  ]);

  // Pagination
  const totalPages = Math.max(1, Math.ceil(filteredProjects.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedProjects = filteredProjects.slice(
    (safePage - 1) * pageSize,
    safePage * pageSize
  );

  // Grouped projects for ClickUp-style List View
  const groupedPaginatedProjects = useMemo(() => {
    return STATUS_GROUPS.map((group) => {
      const items = paginatedProjects.filter((p) => p.status === group.status);
      const totalAfce = items.reduce((sum, p) => sum + (p.afceValue || 0), 0);
      return {
        ...group,
        items,
        totalAfce,
      };
    }).filter((g) => g.items.length > 0);
  }, [paginatedProjects]);

  const previewProject = useMemo(
    () => (previewProjectId ? projects.find((p) => p.id === previewProjectId) || null : null),
    [previewProjectId, projects]
  );

  const previewAfceDoc = useMemo(() => {
    if (!previewProject) return undefined;
    return afces.find(
      (a) => a.afceNumber === previewProject.afceNumber || a.projectId === previewProject.id
    );
  }, [previewProject, afces]);

  const recycleColumns: CompactColumn<Project>[] = [
    {
      key: "code",
      header: "Kode",
      accessor: (p) => (
        <span className="font-mono text-xs font-semibold text-ink-primary tabular-nums">
          {p.code}
        </span>
      ),
    },
    {
      key: "name",
      header: "Nama Proyek & Lokasi",
      accessor: (p) => (
        <div className="min-w-[200px]">
          <p className="truncate text-xs font-semibold text-ink-primary">{p.name}</p>
          <p className="text-[11px] text-ink-muted">{p.locationName}</p>
        </div>
      ),
    },
    {
      key: "status",
      header: "Status",
      accessor: (p) => <StatusPill status={p.status} size="sm" />,
    },
    {
      key: "afceValue",
      header: "Nilai AFCE",
      align: "right",
      numeric: true,
      accessor: (p) => (
        <CurrencyText value={p.afceValue} className="text-xs font-medium text-ink-primary" />
      ),
    },
    {
      key: "actions",
      header: "Aksi",
      align: "right",
      accessor: (p) => (
        <div className="flex items-center justify-end gap-1.5 whitespace-nowrap">
          {canManageProject(p) && (
            <Button
              size="xs"
              variant="outline"
              onClick={() => restoreProject(p.id)}
              className="gap-1 text-brand-subtle-text hover:bg-brand-subtle"
              title="Pulihkan proyek dari Recycle Bin"
            >
              <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>Pulihkan</span>
            </Button>
          )}
          {canManageSystem && (
            <Button
              size="xs"
              variant="ghost"
              onClick={() => {
                setProjectToHardDelete(p);
                setHardDeleteDialogOpen(true);
              }}
              className="gap-1 text-status-danger-text hover:bg-status-danger-bg hover:text-status-danger-text"
              title="Hapus proyek secara permanen dari basis data"
            >
              <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span className="hidden sm:inline">Hapus Permanen</span>
            </Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      {/* Page Header */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div className="min-w-0">
          <h1 className="text-[18px] font-semibold leading-6 tracking-tight text-ink-primary">
            Workspace Proyek
          </h1>
          <p className="mt-0.5 text-xs text-ink-secondary">
            Daftar seluruh portofolio proyek teknik sipil, pemeliharaan infrastruktur, dan pengadaan kebun.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {/* Segmented Workspace Mode Switcher */}
          <div
            role="group"
            aria-label="Mode ruang kerja"
            className="inline-flex flex-wrap items-center gap-1 rounded-md border border-line bg-sidebar p-0.5"
          >
            <button
              type="button"
              aria-pressed={viewMode === "ACTIVE"}
              onClick={() => handleViewModeChange("ACTIVE")}
              className={cn(
                "inline-flex h-7 items-center gap-1.5 rounded-sm px-2.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
                viewMode === "ACTIVE"
                  ? "border border-line-subtle bg-surface font-semibold text-ink-primary"
                  : "text-ink-secondary hover:text-ink-primary"
              )}
            >
              <span>Proyek Aktif</span>
              <span className="font-mono text-[11px] text-ink-muted tabular-nums">
                {activeProjects.length}
              </span>
            </button>

            <button
              type="button"
              aria-pressed={viewMode === "PROGRESS"}
              onClick={() => handleViewModeChange("PROGRESS")}
              className={cn(
                "inline-flex h-7 items-center gap-1.5 rounded-sm px-2.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
                viewMode === "PROGRESS"
                  ? "border border-line-subtle bg-surface font-semibold text-ink-primary"
                  : "text-ink-secondary hover:text-ink-primary"
              )}
            >
              <Activity className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>Progres Harian &amp; Mingguan</span>
              <span className="font-mono text-[11px] text-ink-muted tabular-nums">
                {activeProgressCount}
              </span>
            </button>

            <button
              type="button"
              aria-pressed={viewMode === "RECYCLE_BIN"}
              onClick={() => handleViewModeChange("RECYCLE_BIN")}
              className={cn(
                "inline-flex h-7 items-center gap-1.5 rounded-sm px-2.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
                viewMode === "RECYCLE_BIN"
                  ? "border border-status-danger-border bg-status-danger-bg font-semibold text-status-danger-text"
                  : "text-ink-secondary hover:text-ink-primary"
              )}
            >
              <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>Recycle Bin</span>
              <span className="font-mono text-[11px] tabular-nums">
                {deletedProjects.length}
              </span>
            </button>
          </div>

          {canEditProjects && hasCompanyAccess && (
            <Button asChild size="default">
              <Link href="/workspace/new">
                <PlusCircle className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                <span>Tambah Proyek</span>
              </Link>
            </Button>
          )}
        </div>
      </div>

      {!isLoading && !hasCompanyAccess && (
        <div
          role="status"
          className="rounded-lg border border-status-warning-border bg-status-warning-bg px-4 py-3 text-xs text-status-warning-text flex items-center gap-2.5"
        >
          <AlertTriangle className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          <span>
            Akun Anda belum ditugaskan ke PT / Perusahaan mana pun. Hubungi Administrator untuk mendapatkan akses daftar proyek.
          </span>
        </div>
      )}

      {viewMode === "PROGRESS" ? (
        <WorkspaceProgressTab />
      ) : (
        <>
          {/* 44px View-Switcher Bar (khusus mode ACTIVE) */}
          {viewMode === "ACTIVE" && (
            <div className="overflow-hidden rounded-lg border border-line bg-surface">
              <Tabs value={portfolioView} onValueChange={handlePortfolioViewChange}>
                <TabsList variant="view-switcher" className="border-b-0">
                  <TabsTrigger value="list" className="gap-1.5">
                    <List className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                    <span>Daftar (List)</span>
                  </TabsTrigger>
                  <TabsTrigger value="board" className="gap-1.5">
                    <LayoutGrid className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                    <span>Papan Status (Board)</span>
                  </TabsTrigger>
                  <TabsTrigger value="timeline" className="gap-1.5">
                    <Calendar className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                    <span>Linimasa (Timeline)</span>
                  </TabsTrigger>
                </TabsList>
              </Tabs>
            </div>
          )}

          {/* Recycle Bin Action Bar */}
          {viewMode === "RECYCLE_BIN" && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-status-danger-border bg-status-danger-bg px-3.5 py-2.5 text-xs text-status-danger-text">
              <span>
                Proyek di Recycle Bin dapat dipulihkan sewaktu-waktu atau dihapus permanen oleh Admin.
              </span>
              {canManageSystem && deletedProjects.length > 0 && (
                <Button
                  size="xs"
                  variant="destructive"
                  onClick={() => setEmptyRecycleDialogOpen(true)}
                  className="gap-1.5"
                >
                  <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                  <span>Kosongkan Recycle Bin</span>
                </Button>
              )}
            </div>
          )}

          {/* Filter & Search Bar */}
          <div className="space-y-2.5">
            {/* Quick Status Segmented Tabs */}
            <div role="group" aria-label="Filter status proyek" className="flex flex-wrap items-center gap-1 rounded-lg border border-line bg-sidebar p-1 w-fit max-w-full overflow-x-auto">
              <button
                type="button"
                aria-pressed={statusFilter === "ALL"}
                onClick={() => {
                  setStatusFilter("ALL");
                  setPage(1);
                }}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
                  statusFilter === "ALL"
                    ? "border border-line-subtle bg-surface font-semibold text-ink-primary"
                    : "text-ink-secondary hover:text-ink-primary"
                )}
              >
                <span>Semua</span>
                <span className="font-mono text-[11px] text-ink-muted tabular-nums">
                  {statusCounts.total}
                </span>
              </button>

              <button
                type="button"
                aria-pressed={statusFilter === "In Progress"}
                onClick={() => {
                  setStatusFilter("In Progress");
                  setPage(1);
                }}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
                  statusFilter === "In Progress"
                    ? "border border-line-subtle bg-surface font-semibold text-ink-primary"
                    : "text-ink-secondary hover:text-ink-primary"
                )}
              >
                <span className="h-1.5 w-1.5 rounded-full bg-status-info-dot" aria-hidden="true" />
                <span>In Progress</span>
                <span className="font-mono text-[11px] text-ink-muted tabular-nums">
                  {statusCounts.inProgress}
                </span>
              </button>

              <button
                type="button"
                aria-pressed={statusFilter === "DELAYED"}
                onClick={() => {
                  setStatusFilter("DELAYED");
                  setPage(1);
                }}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
                  statusFilter === "DELAYED"
                    ? "border border-status-danger-border bg-status-danger-bg font-semibold text-status-danger-text"
                    : "text-ink-secondary hover:text-ink-primary"
                )}
              >
                <span className="h-1.5 w-1.5 rounded-full bg-status-danger-dot" aria-hidden="true" />
                <span>Delayed / Kritis</span>
                <span className="font-mono text-[11px] tabular-nums">
                  {statusCounts.delayed}
                </span>
              </button>

              <button
                type="button"
                aria-pressed={statusFilter === "Planned"}
                onClick={() => {
                  setStatusFilter("Planned");
                  setPage(1);
                }}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
                  statusFilter === "Planned"
                    ? "border border-line-subtle bg-surface font-semibold text-ink-primary"
                    : "text-ink-secondary hover:text-ink-primary"
                )}
              >
                <span className="h-1.5 w-1.5 rounded-full bg-status-neutral-dot" aria-hidden="true" />
                <span>Planned</span>
                <span className="font-mono text-[11px] text-ink-muted tabular-nums">
                  {statusCounts.planned}
                </span>
              </button>

              <button
                type="button"
                aria-pressed={statusFilter === "Completed"}
                onClick={() => {
                  setStatusFilter("Completed");
                  setPage(1);
                }}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
                  statusFilter === "Completed"
                    ? "border border-line-subtle bg-surface font-semibold text-ink-primary"
                    : "text-ink-secondary hover:text-ink-primary"
                )}
              >
                <span className="h-1.5 w-1.5 rounded-full bg-status-success-dot" aria-hidden="true" />
                <span>Completed</span>
                <span className="font-mono text-[11px] text-ink-muted tabular-nums">
                  {statusCounts.completed}
                </span>
              </button>
            </div>

            {/* Toolbar: Search + Filter Lanjutan + Sort + Reset */}
            <div className="flex flex-col items-stretch justify-between gap-2.5 rounded-lg border border-line bg-surface p-2.5 sm:flex-row sm:items-center">
              <div className="relative max-w-lg flex-1">
                <Search
                  className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <Input
                  type="text"
                  aria-label="Cari proyek"
                  placeholder="Cari kode proyek, nama proyek, nomor AFCE, atau nama kebun..."
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  className="h-8 pl-8 pr-8 text-xs"
                />
                {search && (
                  <button
                    type="button"
                    aria-label="Hapus kata kunci"
                    onClick={() => setSearch("")}
                    className="absolute right-1 top-1/2 -translate-y-1/2 inline-flex h-6 w-6 items-center justify-center rounded text-ink-muted hover:text-ink-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                  >
                    <X className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {/* Filter Lanjutan Popover */}
                <Popover>
                  <PopoverTrigger asChild>
                    <Button
                      variant="outline"
                      size="sm"
                      className={cn(
                        "h-8 gap-1.5 text-xs",
                        activeAdvancedFilterCount > 0 &&
                          "border-brand-border bg-brand-subtle text-brand-subtle-text"
                      )}
                    >
                      <SlidersHorizontal className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                      <span>Filter Lanjutan</span>
                      {activeAdvancedFilterCount > 0 && (
                        <span className="rounded-xs bg-brand px-1.5 py-0 font-mono text-[10px] font-semibold text-ink-on-accent tabular-nums">
                          {activeAdvancedFilterCount}
                        </span>
                      )}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent
                    className="w-[min(calc(100vw-1.5rem),340px)] max-h-[min(75dvh,560px)] overflow-y-auto space-y-4 p-4 sm:w-[480px]"
                    align="end"
                    onInteractOutside={(e) => {
                      const target = e.target as HTMLElement;
                      if (
                        target?.closest?.(
                          '[data-radix-popper-content-wrapper], [cmdk-root], [role="listbox"], [role="combobox"]'
                        )
                      ) {
                        e.preventDefault();
                      }
                    }}
                  >
                    <div className="flex items-center justify-between border-b border-line-subtle pb-2">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-ink-primary">
                        <SlidersHorizontal
                          className="h-3.5 w-3.5 text-brand"
                          strokeWidth={1.75}
                          aria-hidden="true"
                        />
                        <span>Filter Lanjutan Proyek</span>
                      </div>
                      {activeAdvancedFilterCount > 0 && (
                        <Button
                          variant="ghost"
                          size="xs"
                          onClick={() => {
                            setRegionFilter("ALL");
                            setCompanyFilter("ALL");
                            setLocationFilter("ALL");
                            setPicFilter("ALL");
                            setWorkTypeFilter("ALL");
                            setProcurementFilter("ALL");
                            setAfceStatusFilter("ALL");
                            setYearFilter("ALL");
                            setStartDateFrom("");
                            setEndDateTo("");
                            setPage(1);
                          }}
                          className="text-[11px] text-ink-secondary hover:text-ink-primary"
                        >
                          Reset Filter
                        </Button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label htmlFor="ws-filter-region" className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.04em] text-ink-muted">
                          Wilayah
                        </label>
                        <SearchableSelect
                          id="ws-filter-region"
                          aria-label="Filter Wilayah"
                          value={regionFilter}
                          onValueChange={(val) => {
                            setRegionFilter(val);
                            setPage(1);
                          }}
                          placeholder="Semua Wilayah"
                          searchPlaceholder="Cari wilayah..."
                          triggerClassName="h-8 text-xs"
                          options={[
                            { value: "ALL", label: "Semua Wilayah" },
                            ...regions.map((r) => ({ value: r.id, label: r.name, subLabel: r.code })),
                          ]}
                        />
                      </div>

                      <div>
                        <label htmlFor="ws-filter-company" className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.04em] text-ink-muted">
                          Perusahaan (PT)
                        </label>
                        <SearchableSelect
                          id="ws-filter-company"
                          aria-label="Filter Perusahaan PT"
                          value={companyFilter}
                          onValueChange={(val) => {
                            setCompanyFilter(val);
                            setPage(1);
                          }}
                          placeholder="Semua PT"
                          searchPlaceholder="Cari PT..."
                          triggerClassName="h-8 text-xs"
                          options={[
                            { value: "ALL", label: "Semua PT" },
                            ...companies.map((c) => ({ value: c.id, label: c.code, subLabel: c.name })),
                          ]}
                        />
                      </div>

                      <div>
                        <label htmlFor="ws-filter-location" className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.04em] text-ink-muted">
                          Lokasi Kebun
                        </label>
                        <SearchableSelect
                          id="ws-filter-location"
                          aria-label="Filter Lokasi Kebun"
                          value={locationFilter}
                          onValueChange={(val) => {
                            setLocationFilter(val);
                            setPage(1);
                          }}
                          placeholder="Semua Kebun"
                          searchPlaceholder="Cari kebun..."
                          triggerClassName="h-8 text-xs"
                          options={[
                            { value: "ALL", label: "Semua Kebun" },
                            ...locations.map((loc) => ({
                              value: loc.id,
                              label: loc.name,
                              subLabel: loc.code,
                            })),
                          ]}
                        />
                      </div>

                      <div>
                        <label htmlFor="ws-filter-afce" className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.04em] text-ink-muted">
                          Status AFCE
                        </label>
                        <SearchableSelect
                          id="ws-filter-afce"
                          aria-label="Filter Status AFCE"
                          value={afceStatusFilter}
                          onValueChange={(val) => {
                            setAfceStatusFilter(val);
                            setPage(1);
                          }}
                          placeholder="Semua AFCE"
                          searchPlaceholder="Cari status AFCE..."
                          triggerClassName="h-8 text-xs"
                          options={[
                            { value: "ALL", label: "Semua AFCE" },
                            { value: "Draft", label: "Draft" },
                            { value: "Pending Approval", label: "Pending Approval" },
                            { value: "Approved", label: "Approved" },
                            { value: "Need Revision", label: "Need Revision" },
                            { value: "Rejected", label: "Rejected" },
                          ]}
                        />
                      </div>

                      <div>
                        <label htmlFor="ws-filter-type" className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.04em] text-ink-muted">
                          Tipe Proyek
                        </label>
                        <SearchableSelect
                          id="ws-filter-type"
                          aria-label="Filter Tipe Proyek"
                          value={workTypeFilter}
                          onValueChange={(val) => {
                            setWorkTypeFilter(val);
                            setPage(1);
                          }}
                          placeholder="Semua Tipe"
                          searchPlaceholder="Cari tipe..."
                          triggerClassName="h-8 text-xs"
                          options={[
                            { value: "ALL", label: "Semua Tipe" },
                            { value: "Physical Work", label: "Physical Work" },
                            { value: "Material Purchase", label: "Material Purchase" },
                            { value: "Combined", label: "Combined" },
                          ]}
                        />
                      </div>

                      <div>
                        <label htmlFor="ws-filter-procurement" className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.04em] text-ink-muted">
                          Metode Pengadaan
                        </label>
                        <SearchableSelect
                          id="ws-filter-procurement"
                          aria-label="Filter Metode Pengadaan"
                          value={procurementFilter}
                          onValueChange={(val) => {
                            setProcurementFilter(val);
                            setPage(1);
                          }}
                          placeholder="Semua Pengadaan"
                          searchPlaceholder="Cari pengadaan..."
                          triggerClassName="h-8 text-xs"
                          options={[
                            { value: "ALL", label: "Semua Pengadaan" },
                            { value: "Tender", label: "Tender" },
                            { value: "Swakelola", label: "Swakelola" },
                            { value: "Purchase", label: "Purchase Langsung" },
                            { value: "released_pr", label: "Memiliki PR Dirilis (Menunggu PO)" },
                          ]}
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="ws-filter-year"
                          className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.04em] text-ink-muted"
                        >
                          Tahun Anggaran
                        </label>
                        <SearchableSelect
                          id="ws-filter-year"
                          value={yearFilter}
                          onValueChange={(val) => {
                            setYearFilter(val);
                            setPage(1);
                          }}
                          placeholder="Semua Tahun"
                          searchPlaceholder="Cari tahun..."
                          triggerClassName="h-8 text-xs"
                          options={[
                            { value: "ALL", label: "Semua Tahun" },
                            ...availableYears.map((yr) => ({ value: yr, label: yr })),
                          ]}
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="ws-filter-pic"
                          className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.04em] text-ink-muted"
                        >
                          PIC Proyek
                        </label>
                        <SearchableSelect
                          id="ws-filter-pic"
                          value={picFilter}
                          onValueChange={(val) => {
                            setPicFilter(val);
                            setPage(1);
                          }}
                          placeholder="Semua PIC"
                          searchPlaceholder="Cari PIC..."
                          triggerClassName="h-8 text-xs"
                          options={[{ value: "ALL", label: "Semua PIC" }, ...picFilterOptions]}
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="ws-filter-start"
                          className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.04em] text-ink-muted"
                        >
                          Mulai Dari Tanggal
                        </label>
                        <Input
                          id="ws-filter-start"
                          type="date"
                          value={startDateFrom}
                          onChange={(e) => {
                            setStartDateFrom(e.target.value);
                            setPage(1);
                          }}
                          className="h-8 font-mono text-xs tabular-nums"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="ws-filter-end"
                          className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.04em] text-ink-muted"
                        >
                          Target Selesai Hingga
                        </label>
                        <Input
                          id="ws-filter-end"
                          type="date"
                          value={endDateTo}
                          onChange={(e) => {
                            setEndDateTo(e.target.value);
                            setPage(1);
                          }}
                          className="h-8 font-mono text-xs tabular-nums"
                        />
                      </div>
                    </div>
                  </PopoverContent>
                </Popover>

                {/* Sort Select & Direction */}
                <div className="flex items-center gap-1">
                  <Select
                    value={sortField}
                    onValueChange={(val) => {
                      setSortField(val as WorkspaceSortField);
                      setPage(1);
                    }}
                  >
                    <SelectTrigger aria-label="Urutkan proyek" className="h-8 w-36 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="code">Urut: Kode</SelectItem>
                      <SelectItem value="name">Urut: Nama</SelectItem>
                      <SelectItem value="pic">Urut: PIC</SelectItem>
                      <SelectItem value="status">Urut: Status</SelectItem>
                      <SelectItem value="progress">Urut: Progres</SelectItem>
                      <SelectItem value="targetEndDate">Urut: Target</SelectItem>
                      <SelectItem value="ews">Urut: Deviasi EWS</SelectItem>
                      <SelectItem value="afceValue">Urut: Nilai AFCE</SelectItem>
                    </SelectContent>
                  </Select>

                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    aria-label={sortDir === "asc" ? "Urutkan menaik" : "Urutkan menurun"}
                    title={sortDir === "asc" ? "Urutkan menaik (ASC)" : "Urutkan menurun (DESC)"}
                    onClick={() => setSortDir((d) => (d === "asc" ? "desc" : "asc"))}
                    className="h-8 w-8"
                  >
                    <ArrowUpDown className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                  </Button>
                </div>

                {/* Reset Button */}
                {(search || statusFilter !== "ALL" || activeAdvancedFilterCount > 0) && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={resetFilters}
                    className="h-8 shrink-0 gap-1 text-xs text-ink-secondary hover:text-ink-primary"
                    title="Reset seluruh filter"
                  >
                    <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                    <span className="hidden sm:inline">Reset</span>
                  </Button>
                )}
              </div>
            </div>

            {/* Active Filter Chips */}
            {activeAdvancedFilterCount > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-1 text-xs text-ink-secondary">
                <span className="mr-1 text-[11px] font-medium">Filter Aktif:</span>

                {regionFilter !== "ALL" && (
                  <span className="inline-flex items-center gap-1 rounded-xs border border-line-subtle bg-sidebar pl-2 pr-0.5 py-0.5 text-[11px]">
                    <span>
                      Wilayah: {regions.find((r) => r.id === regionFilter)?.name || regionFilter}
                    </span>
                    <button
                      type="button"
                      aria-label="Hapus filter wilayah"
                      onClick={() => setRegionFilter("ALL")}
                      className="inline-flex h-6 w-6 items-center justify-center rounded hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                    >
                      <X className="h-3 w-3 hover:text-ink-primary" strokeWidth={1.75} aria-hidden="true" />
                    </button>
                  </span>
                )}

                {companyFilter !== "ALL" && (
                  <span className="inline-flex items-center gap-1 rounded-xs border border-line-subtle bg-sidebar pl-2 pr-0.5 py-0.5 text-[11px]">
                    <span>
                      PT: {companies.find((c) => c.id === companyFilter)?.code || companyFilter}
                    </span>
                    <button
                      type="button"
                      aria-label="Hapus filter PT"
                      onClick={() => setCompanyFilter("ALL")}
                      className="inline-flex h-6 w-6 items-center justify-center rounded hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                    >
                      <X className="h-3 w-3 hover:text-ink-primary" strokeWidth={1.75} aria-hidden="true" />
                    </button>
                  </span>
                )}

                {locationFilter !== "ALL" && (
                  <span className="inline-flex items-center gap-1 rounded-xs border border-line-subtle bg-sidebar pl-2 pr-0.5 py-0.5 text-[11px]">
                    <span>
                      Kebun: {locations.find((l) => l.id === locationFilter)?.name || locationFilter}
                    </span>
                    <button
                      type="button"
                      aria-label="Hapus filter kebun"
                      onClick={() => setLocationFilter("ALL")}
                      className="inline-flex h-6 w-6 items-center justify-center rounded hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                    >
                      <X className="h-3 w-3 hover:text-ink-primary" strokeWidth={1.75} aria-hidden="true" />
                    </button>
                  </span>
                )}

                {workTypeFilter !== "ALL" && (
                  <span className="inline-flex items-center gap-1 rounded-xs border border-line-subtle bg-sidebar pl-2 pr-0.5 py-0.5 text-[11px]">
                    <span>Tipe: {workTypeFilter}</span>
                    <button
                      type="button"
                      aria-label="Hapus filter tipe"
                      onClick={() => setWorkTypeFilter("ALL")}
                      className="inline-flex h-6 w-6 items-center justify-center rounded hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                    >
                      <X className="h-3 w-3 hover:text-ink-primary" strokeWidth={1.75} aria-hidden="true" />
                    </button>
                  </span>
                )}

                {procurementFilter !== "ALL" && (
                  <span className="inline-flex items-center gap-1 rounded-xs border border-line-subtle bg-sidebar pl-2 pr-0.5 py-0.5 text-[11px]">
                    <span>
                      Pengadaan:{" "}
                      {procurementFilter === "released_pr"
                        ? "PR Dirilis (Menunggu PO)"
                        : procurementFilter}
                    </span>
                    <button
                      type="button"
                      aria-label="Hapus filter pengadaan"
                      onClick={() => setProcurementFilter("ALL")}
                      className="inline-flex h-6 w-6 items-center justify-center rounded hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                    >
                      <X className="h-3 w-3 hover:text-ink-primary" strokeWidth={1.75} aria-hidden="true" />
                    </button>
                  </span>
                )}

                {afceStatusFilter !== "ALL" && (
                  <span className="inline-flex items-center gap-1 rounded-xs border border-line-subtle bg-sidebar pl-2 pr-0.5 py-0.5 text-[11px]">
                    <span>AFCE: {afceStatusFilter}</span>
                    <button
                      type="button"
                      aria-label="Hapus filter AFCE"
                      onClick={() => setAfceStatusFilter("ALL")}
                      className="inline-flex h-6 w-6 items-center justify-center rounded hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                    >
                      <X className="h-3 w-3 hover:text-ink-primary" strokeWidth={1.75} aria-hidden="true" />
                    </button>
                  </span>
                )}

                {yearFilter !== "ALL" && (
                  <span className="inline-flex items-center gap-1 rounded-xs border border-line-subtle bg-sidebar pl-2 pr-0.5 py-0.5 text-[11px] tabular-nums">
                    <span>Tahun: {yearFilter}</span>
                    <button
                      type="button"
                      aria-label="Hapus filter tahun"
                      onClick={() => setYearFilter("ALL")}
                      className="inline-flex h-6 w-6 items-center justify-center rounded hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                    >
                      <X className="h-3 w-3 hover:text-ink-primary" strokeWidth={1.75} aria-hidden="true" />
                    </button>
                  </span>
                )}

                {picFilter !== "ALL" && (
                  <span className="inline-flex items-center gap-1 rounded-xs border border-line-subtle bg-sidebar pl-2 pr-0.5 py-0.5 text-[11px]">
                    <span>PIC: {users.find((u) => u.id === picFilter)?.name || picFilter}</span>
                    <button
                      type="button"
                      aria-label="Hapus filter PIC"
                      onClick={() => setPicFilter("ALL")}
                      className="inline-flex h-6 w-6 items-center justify-center rounded hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                    >
                      <X className="h-3 w-3 hover:text-ink-primary" strokeWidth={1.75} aria-hidden="true" />
                    </button>
                  </span>
                )}

                {startDateFrom && (
                  <span className="inline-flex items-center gap-1 rounded-xs border border-line-subtle bg-sidebar pl-2 pr-0.5 py-0.5 text-[11px] tabular-nums">
                    <span>Mulai &gt;= {startDateFrom}</span>
                    <button
                      type="button"
                      aria-label="Hapus filter tanggal mulai"
                      onClick={() => setStartDateFrom("")}
                      className="inline-flex h-6 w-6 items-center justify-center rounded hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                    >
                      <X className="h-3 w-3 hover:text-ink-primary" strokeWidth={1.75} aria-hidden="true" />
                    </button>
                  </span>
                )}

                {endDateTo && (
                  <span className="inline-flex items-center gap-1 rounded-xs border border-line-subtle bg-sidebar pl-2 pr-0.5 py-0.5 text-[11px] tabular-nums">
                    <span>Selesai &lt;= {endDateTo}</span>
                    <button
                      type="button"
                      aria-label="Hapus filter tanggal selesai"
                      onClick={() => setEndDateTo("")}
                      className="inline-flex h-6 w-6 items-center justify-center rounded hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                    >
                      <X className="h-3 w-3 hover:text-ink-primary" strokeWidth={1.75} aria-hidden="true" />
                    </button>
                  </span>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setRegionFilter("ALL");
                    setCompanyFilter("ALL");
                    setLocationFilter("ALL");
                    setPicFilter("ALL");
                    setWorkTypeFilter("ALL");
                    setProcurementFilter("ALL");
                    setAfceStatusFilter("ALL");
                    setYearFilter("ALL");
                    setStartDateFrom("");
                    setEndDateTo("");
                  }}
                  className="ml-1 text-[11px] font-medium text-brand hover:underline"
                >
                  Hapus Semua
                </button>
              </div>
            )}
          </div>

          {/* Content Area: Loading / Error / Recycle Bin / Active Portfolio Views */}
          {isLoading && projects.length === 0 ? (
            <div
              role="status"
              aria-live="polite"
              aria-label="Memuat daftar proyek workspace"
              className="overflow-hidden rounded-lg border border-line bg-surface"
            >
              <div className="border-b border-line bg-sidebar px-3 py-2 text-xs font-medium text-ink-secondary">
                Memuat portofolio proyek...
              </div>
              <div className="divide-y divide-line-subtle">
                {Array.from({ length: 5 }).map((_, idx) => (
                  <div key={idx} className="flex h-10 items-center gap-3 px-3">
                    <div className="h-3 w-20 animate-pulse rounded-xs bg-surface-active" />
                    <div className="h-3 flex-1 animate-pulse rounded-xs bg-surface-hover" />
                    <div className="h-4 w-24 animate-pulse rounded-xs bg-surface-active" />
                  </div>
                ))}
              </div>
            </div>
          ) : loadError && projects.length === 0 ? (
            <div
              role="alert"
              className="space-y-3 rounded-lg border border-status-danger-border bg-status-danger-bg p-5 text-status-danger-text"
            >
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                <div>
                  <h2 className="text-sm font-semibold">Gagal Memuat Daftar Proyek</h2>
                  <p className="mt-0.5 text-xs">{loadError}</p>
                </div>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => refreshFromDatabase()}
                className="gap-1.5"
              >
                <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                <span>Coba Lagi</span>
              </Button>
            </div>
          ) : viewMode === "RECYCLE_BIN" ? (
            <div className="overflow-hidden rounded-lg border border-line bg-surface">
              <CompactTable
                columns={recycleColumns}
                data={paginatedProjects}
                keyExtractor={(p) => p.id}
                density={tableDensity}
                className="rounded-none border-0"
                caption="Daftar proyek di Recycle Bin"
                emptyState={{
                  title: "Recycle Bin Kosong",
                  description:
                    "Tidak ada proyek yang sedang berada di dalam keranjang sampah.",
                }}
              />
            </div>
          ) : portfolioView === "timeline" ? (
            <UnifiedGantt projects={filteredProjects} />
          ) : filteredProjects.length === 0 ? (
            activeProjects.length === 0 ? (
              <div className="mx-auto flex w-full max-w-lg flex-col items-center justify-center rounded-lg border border-dashed border-line bg-surface p-8 text-center">
                <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-lg bg-brand-subtle text-brand-subtle-text">
                  <Layers className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
                </div>
                <h2 className="mb-1 text-sm font-semibold text-ink-primary">
                  Workspace Bersih - Siap Digunakan
                </h2>
                <p className="mb-4 max-w-sm text-xs leading-relaxed text-ink-secondary">
                  Workspace Anda bersih dan siap digunakan. Mulai pencatatan proyek perkebunan Anda dengan membuat proyek baru.
                </p>
                {canEditProjects && hasCompanyAccess && (
                  <Button asChild size="sm">
                    <Link href="/workspace/new">
                      <PlusCircle className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                      <span>Buat Proyek Baru</span>
                    </Link>
                  </Button>
                )}
              </div>
            ) : (
              <EmptyState
                title="Tidak ada proyek yang cocok dengan filter"
                description="Cobalah mengatur ulang filter atau gunakan kata kunci pencarian yang lebih umum."
                actionLabel="Reset Semua Filter"
                onAction={resetFilters}
              />
            )
          ) : portfolioView === "board" ? (
            /* Board View: 5 Kolom Status */
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
              {STATUS_GROUPS.map((col) => {
                const colItems = filteredProjects.filter((p) => p.status === col.status);
                return (
                  <section
                    key={col.status}
                    aria-label={`Kolom status ${col.label}`}
                    className="flex flex-col overflow-hidden rounded-lg border border-line bg-sidebar"
                  >
                    <div className="flex h-9 items-center justify-between gap-2 border-b border-line bg-surface px-3">
                      <StatusPill status={col.status} size="sm" />
                      <span className="rounded-xs bg-surface-active px-1.5 py-0.5 font-mono text-[11px] font-semibold text-ink-secondary tabular-nums">
                        {colItems.length}
                      </span>
                    </div>

                    <div className="flex-1 space-y-2 p-2">
                      {colItems.length === 0 ? (
                        <div className="rounded-md border border-dashed border-line bg-surface/60 px-3 py-6 text-center text-[11px] text-ink-muted">
                          Tidak ada proyek
                        </div>
                      ) : (
                        colItems.map((p) => {
                          const isDelayed = p.scheduleVarianceDays > 7;
                          return (
                            <div
                              key={p.id}
                              className="space-y-2 rounded-md border border-line bg-surface p-2.5 transition-colors hover:border-brand-border hover:bg-surface-hover"
                            >
                              <div className="flex items-center justify-between gap-1.5">
                                <span className="font-mono text-[11px] font-semibold text-ink-secondary tabular-nums">
                                  {p.code}
                                </span>
                                <PriorityFlag
                                  priority={resolveProjectPriority(p)}
                                  size="sm"
                                  showLabel={false}
                                />
                              </div>

                              <button
                                type="button"
                                onClick={() => setPreviewProjectId(p.id)}
                                className="line-clamp-2 text-left text-xs font-semibold leading-snug text-ink-primary hover:text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] rounded-xs"
                              >
                                {p.name}
                              </button>

                              <p className="truncate text-[11px] text-ink-muted">
                                {p.locationName}
                              </p>

                              <div className="space-y-1">
                                <div className="flex items-center justify-between text-[11px] tabular-nums">
                                  <span className="text-ink-secondary">Progres</span>
                                  <span className="font-mono font-semibold text-ink-primary">
                                    {p.progress}%
                                  </span>
                                </div>
                                <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-active">
                                  <div
                                    className="h-full bg-brand"
                                    style={{
                                      width: `${Math.min(100, Math.max(0, p.progress))}%`,
                                    }}
                                  />
                                </div>
                              </div>

                              <div className="flex items-center justify-between gap-2 border-t border-line-subtle pt-2 text-[11px]">
                                <CurrencyText
                                  value={p.afceValue}
                                  className="font-medium text-ink-primary"
                                />
                                <AvatarGroup
                                  users={resolveProjectAssignees(p, users)}
                                  size="xs"
                                />
                              </div>

                              <div className="flex items-center justify-between gap-1 pt-0.5 text-[11px] tabular-nums">
                                <span
                                  className={cn(
                                    "font-medium",
                                    isDelayed ? "text-status-danger-text" : "text-ink-muted"
                                  )}
                                >
                                  {formatIDDate(p.targetEndDate)}
                                </span>
                                <Button asChild size="xs" variant="outline">
                                  <Link href={`/workspace/${p.id}`}>Buka</Link>
                                </Button>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </section>
                );
              })}
            </div>
          ) : (
            /* List View: Header Kolom + TaskGroupHeader + TaskRow (38px) + SlideOverDrawer preview */
            <div className="overflow-hidden rounded-lg border border-line bg-surface">
              <div
                aria-hidden="true"
                className="hidden sm:flex h-8 items-center justify-between gap-3 border-b border-line bg-sidebar px-3 text-[11px] font-semibold uppercase tracking-[0.04em] text-ink-muted"
              >
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <span className="w-[104px] shrink-0 text-center">Kode</span>
                  <span className="min-w-0 flex-1">Proyek</span>
                </div>
                <div className="flex items-center justify-end gap-3 shrink-0">
                  <span className="hidden xl:block w-[116px] shrink-0">Progres</span>
                  <span className="hidden md:block w-[136px] shrink-0 text-right">Anggaran AFCE</span>
                  <span className="hidden lg:block w-[104px] shrink-0 text-right">Jadwal / EWS</span>
                  <span className="w-[68px] shrink-0">Urgensi</span>
                  <span className="w-[106px] shrink-0">Status</span>
                  <span className="w-[32px] shrink-0 text-center">PIC</span>
                  <span
                    className={cn(
                      "shrink-0 text-right",
                      canEditProjects ? "w-[96px]" : "w-[64px]"
                    )}
                  >
                    Aksi
                  </span>
                </div>
              </div>
              {groupedPaginatedProjects.map((group, groupIdx) => {
                const isCollapsed = !!collapsedGroups[group.status];
                return (
                  <div key={group.status}>
                    <TaskGroupHeader
                      status={group.status}
                      title={group.label}
                      count={group.items.length}
                      collapsed={isCollapsed}
                      onToggleCollapse={() => toggleGroup(group.status)}
                      className={groupIdx === 0 ? "border-t-0" : undefined}
                      rightSlot={
                        <CurrencyText
                          value={group.totalAfce}
                          className="text-xs font-semibold text-ink-secondary"
                        />
                      }
                    />
                    {!isCollapsed &&
                      group.items.map((p) => {
                        const isDelayed = p.scheduleVarianceDays > 7;
                        const shortCompany = p.companyName
                          ? p.companyName.includes("(")
                            ? p.companyName.split("(")[0].trim()
                            : p.companyName
                          : "";
                        const subtitleParts = [
                          p.locationName,
                          shortCompany,
                          p.blockCode ? `Blok ${p.blockCode}` : "",
                        ].filter(Boolean);

                        return (
                          <TaskRow
                            key={p.id}
                            code={p.code}
                            title={p.name}
                            subtitle={subtitleParts.join(" / ")}
                            status={p.status}
                            priority={resolveProjectPriority(p)}
                            assignees={resolveProjectAssignees(p, users)}
                            isSelected={previewProjectId === p.id}
                            onClick={() => setPreviewProjectId(p.id)}
                            className={tableDensity === "comfortable" ? "min-h-[44px]" : undefined}
                            actionsClassName={canEditProjects ? "sm:w-[96px]" : "sm:w-[64px]"}
                            meta={
                              <>
                                <div className="hidden xl:flex items-center gap-2 w-[116px] shrink-0 tabular-nums">
                                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-active">
                                    <div
                                      className="h-full bg-brand"
                                      style={{
                                        width: `${Math.min(100, Math.max(0, p.progress))}%`,
                                      }}
                                    />
                                  </div>
                                  <span className="font-mono text-[11px] font-semibold text-ink-primary w-9 text-right shrink-0">
                                    {p.progress}%
                                  </span>
                                </div>
                                <div className="hidden md:flex items-center justify-end w-[136px] shrink-0">
                                  <CurrencyText
                                    value={p.afceValue}
                                    className="text-xs font-medium text-ink-primary whitespace-nowrap"
                                  />
                                </div>
                                <div className="hidden lg:flex items-center justify-end w-[104px] shrink-0 tabular-nums">
                                  <span
                                    className={cn(
                                      "inline-flex items-center gap-1 text-[11px] whitespace-nowrap",
                                      isDelayed
                                        ? "font-semibold text-status-danger-text"
                                        : "text-ink-muted"
                                    )}
                                  >
                                    {isDelayed ? (
                                      <>
                                        <AlertTriangle
                                          className="h-3 w-3 shrink-0"
                                          strokeWidth={1.75}
                                          aria-hidden="true"
                                        />
                                        <span>+{p.scheduleVarianceDays} hr</span>
                                      </>
                                    ) : (
                                      <>
                                        <CheckCircle2
                                          className="h-3 w-3 shrink-0 text-status-success-text"
                                          strokeWidth={1.75}
                                          aria-hidden="true"
                                        />
                                        <span>{formatIDDate(p.targetEndDate)}</span>
                                      </>
                                    )}
                                  </span>
                                </div>
                              </>
                            }
                            actions={
                              <div className="flex items-center gap-1">
                                <Button asChild size="xs" variant="outline">
                                  <Link href={`/workspace/${p.id}`}>
                                    <span>Buka</span>
                                    <ExternalLink
                                      className="h-3 w-3 text-ink-muted"
                                      strokeWidth={1.75}
                                      aria-hidden="true"
                                    />
                                  </Link>
                                </Button>
                                {canManageProject(p) && (
                                  <Button
                                    size="icon-sm"
                                    variant="ghost"
                                    aria-label={`Pindahkan ${p.code} ke Recycle Bin`}
                                    onClick={() => {
                                      setProjectToDelete(p);
                                      setDeleteDialogOpen(true);
                                    }}
                                    className="text-ink-muted hover:bg-status-danger-bg hover:text-status-danger-text"
                                    title="Pindahkan ke Recycle Bin"
                                  >
                                    <Trash2
                                      className="h-3.5 w-3.5"
                                      strokeWidth={1.75}
                                      aria-hidden="true"
                                    />
                                  </Button>
                                )}
                              </div>
                            }
                          />
                        );
                      })}
                  </div>
                );
              })}
            </div>
          )}

          {/* Pagination Bar (khusus List View dan Recycle Bin) */}
          {(viewMode === "RECYCLE_BIN" || portfolioView === "list") &&
            filteredProjects.length > 0 && (
              <div className="flex flex-col items-center justify-between gap-2.5 rounded-lg border border-line bg-surface px-3.5 py-2.5 text-xs text-ink-secondary sm:flex-row">
                <div className="tabular-nums">
                  Menampilkan{" "}
                  <strong className="font-semibold text-ink-primary">
                    {(safePage - 1) * pageSize + 1}
                  </strong>{" "}
                  hingga{" "}
                  <strong className="font-semibold text-ink-primary">
                    {Math.min(safePage * pageSize, filteredProjects.length)}
                  </strong>{" "}
                  dari{" "}
                  <strong className="font-semibold text-ink-primary">
                    {filteredProjects.length}
                  </strong>{" "}
                  proyek
                </div>

                <div className="flex items-center gap-1.5">
                  <Button
                    variant="outline"
                    size="icon"
                    aria-label="Halaman sebelumnya"
                    className="h-8 w-8"
                    disabled={safePage <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    <ChevronLeft className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                  </Button>
                  <span className="px-2 font-mono text-xs font-medium text-ink-primary tabular-nums">
                    Halaman {safePage} dari {totalPages}
                  </span>
                  <Button
                    variant="outline"
                    size="icon"
                    aria-label="Halaman berikutnya"
                    className="h-8 w-8"
                    disabled={safePage >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  >
                    <ChevronRight className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                  </Button>
                </div>
              </div>
            )}
        </>
      )}

      {/* SlideOverDrawer Preview Cepat Proyek */}
      <ProjectPreviewDrawer
        project={previewProject}
        afceDoc={previewAfceDoc}
        users={users}
        generatedBy={userProfile?.fullName}
        open={Boolean(previewProject)}
        onOpenChange={(open) => {
          if (!open) setPreviewProjectId(null);
        }}
      />

      {/* Delete Confirmation Dialog */}
      {projectToDelete && (
        <Dialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
          <DialogContent className="max-w-md border-line bg-surface-elevated text-ink-primary">
            <DialogHeader>
              <div className="flex items-center gap-2 text-status-danger-text">
                <Trash2 className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
                <DialogTitle className="text-base font-semibold">
                  Pindahkan Proyek ke Recycle Bin
                </DialogTitle>
              </div>
              <DialogDescription className="pt-1 text-xs text-ink-secondary">
                Apakah Anda yakin ingin memindahkan proyek ini ke Recycle Bin?
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-1 rounded-lg border border-status-danger-border bg-status-danger-bg p-3 text-xs text-status-danger-text">
              <p className="font-semibold">
                <span className="font-mono tabular-nums">{projectToDelete.code}</span> -{" "}
                {projectToDelete.name}
              </p>
              <p className="tabular-nums">
                Lokasi: {projectToDelete.locationName} / Nilai:{" "}
                <CurrencyText value={projectToDelete.afceValue} />
              </p>
            </div>

            <p className="text-[11px] leading-relaxed text-ink-secondary">
              Proyek ini tidak akan dihapus permanen. Anda dapat memulihkannya kapan saja melalui tab{" "}
              <strong>Recycle Bin</strong> di halaman Workspace.
            </p>

            <DialogFooter className="gap-2 sm:gap-0">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isDeletingProject}
                onClick={() => setDeleteDialogOpen(false)}
              >
                Batal
              </Button>
              <Button
                type="button"
                variant="destructive"
                size="sm"
                isLoading={isDeletingProject}
                disabled={isDeletingProject}
                onClick={async () => {
                  if (isDeletingProject) return;
                  setIsDeletingProject(true);
                  try {
                    const ok = await deleteProject(projectToDelete.id);
                    if (ok) {
                      setDeleteDialogOpen(false);
                      setProjectToDelete(null);
                    }
                  } finally {
                    setIsDeletingProject(false);
                  }
                }}
              >
                Pindahkan ke Recycle Bin
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}

      {/* Hard Delete Confirmation Dialog */}
      {projectToHardDelete && (
        <Dialog open={hardDeleteDialogOpen} onOpenChange={setHardDeleteDialogOpen}>
          <DialogContent className="max-w-md border-status-danger-border bg-surface-elevated text-ink-primary">
            <DialogHeader>
              <div className="flex items-center gap-2 text-status-danger-text">
                <AlertTriangle className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
                <DialogTitle className="text-base font-semibold text-status-danger-text">
                  Hapus Proyek Secara Permanen
                </DialogTitle>
              </div>
              <DialogDescription className="pt-1 text-xs text-ink-secondary">
                Tindakan ini bersifat destruktif dan <strong>tidak dapat dibatalkan</strong>.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-1 rounded-lg border border-status-danger-border bg-status-danger-bg p-3 text-xs text-status-danger-text">
              <p className="font-semibold">
                <span className="font-mono tabular-nums">{projectToHardDelete.code}</span> -{" "}
                {projectToHardDelete.name}
              </p>
              <p className="tabular-nums">
                Lokasi: {projectToHardDelete.locationName} / Nilai AFCE:{" "}
                <CurrencyText value={projectToHardDelete.afceValue} />
              </p>
            </div>

            <div className="space-y-1.5 rounded-md border border-line-subtle bg-sidebar p-3 text-[11px] leading-relaxed text-ink-secondary">
              <p className="font-semibold text-ink-primary">
                Data yang akan dihapus permanen dari database:
              </p>
              <ul className="list-disc space-y-0.5 pl-4">
                <li>Struktur Rincian Kerja (WBS) &amp; Bobot Fisik</li>
                <li>Rencana Anggaran Biaya (BOQ) &amp; Estimasi Item</li>
                <li>Dokumen AFCE &amp; Riwayat Otorisasi Berjenjang</li>
                <li>Seluruh transaksi PR, PO, USPK, SPK, dan BAST</li>
                <li>Jurnal harian/mingguan dan seluruh berkas lampiran</li>
              </ul>
            </div>

            <DialogFooter className="gap-2 pt-2 sm:gap-0">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isHardDeleting}
                onClick={() => {
                  setHardDeleteDialogOpen(false);
                  setProjectToHardDelete(null);
                }}
              >
                Batal
              </Button>
              <Button
                type="button"
                variant="destructive"
                size="sm"
                isLoading={isHardDeleting}
                onClick={async () => {
                  setIsHardDeleting(true);
                  try {
                    await hardDeleteProject(projectToHardDelete.id);
                    setHardDeleteDialogOpen(false);
                    setProjectToHardDelete(null);
                  } finally {
                    setIsHardDeleting(false);
                  }
                }}
                className="gap-1.5"
              >
                {!isHardDeleting && (
                  <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                )}
                <span>{isHardDeleting ? "Menghapus..." : "Ya, Hapus Permanen"}</span>
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}

      {/* Empty Recycle Bin Dialog */}
      <Dialog open={emptyRecycleDialogOpen} onOpenChange={setEmptyRecycleDialogOpen}>
        <DialogContent className="max-w-md border-status-danger-border bg-surface-elevated text-ink-primary">
          <DialogHeader>
            <div className="flex items-center gap-2 text-status-danger-text">
              <AlertTriangle className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
              <DialogTitle className="text-base font-semibold text-status-danger-text">
                Kosongkan Seluruh Recycle Bin
              </DialogTitle>
            </div>
            <DialogDescription className="pt-1 text-xs text-ink-secondary tabular-nums">
              Apakah Anda yakin ingin menghapus permanen semua ({deletedProjects.length}) proyek yang ada di tempat sampah?
            </DialogDescription>
          </DialogHeader>

          <p className="text-xs leading-relaxed text-ink-secondary tabular-nums">
            Seluruh data transaksi dan berkas yang terhubung dengan{" "}
            <strong className="text-ink-primary">{deletedProjects.length} proyek</strong> ini akan
            dibersihkan selamanya dari database Neon PostgreSQL. Tindakan ini tidak dapat dibatalkan.
          </p>

          <DialogFooter className="gap-2 pt-2 sm:gap-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isEmptyingRecycle}
              onClick={() => setEmptyRecycleDialogOpen(false)}
            >
              Batal
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              isLoading={isEmptyingRecycle}
              onClick={async () => {
                setIsEmptyingRecycle(true);
                try {
                  await emptyRecycleBin();
                  setEmptyRecycleDialogOpen(false);
                } finally {
                  setIsEmptyingRecycle(false);
                }
              }}
              className="gap-1.5"
            >
              {!isEmptyingRecycle && (
                <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              )}
              <span>
                {isEmptyingRecycle ? "Mengosongkan..." : "Ya, Kosongkan Recycle Bin"}
              </span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default function WorkspacePage() {
  return (
    <Suspense
      fallback={
        <div className="p-8 text-center text-xs text-ink-muted">
          Memuat data workspace...
        </div>
      }
    >
      <WorkspaceContent />
    </Suspense>
  );
}
