"use client";

import React, { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { usePathname, useParams, useRouter } from "next/navigation";
import {
  ChevronLeft,
  Plus,
  Send,
  ShieldCheck,
  RotateCcw,
  Eye,
  Trash2,
  Edit,
  CheckCircle,
  AlertTriangle,
  TrendingUp,
  MessageSquare,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { StatusPill } from "@/components/shared/status-pill";
import { AvatarGroup } from "@/components/shared/avatar-group";
import { EmptyState } from "@/components/shared/empty-state";
import { useMasterDataState } from "@/context/domains/master-data-context";
import { useProjectCollaborationState } from "@/context/domains/project-collaboration-context";
import { useProjectsWorkflowState } from "@/context/domains/projects-workflow-context";
import { useUserUiState } from "@/context/domains/user-ui-context";
import { formatIDDate, formatIDR, calculateDaysBetween, cn } from "@/lib/utils";
import { selectPrimaryAfceForProject } from "@/lib/afce-selection";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogBody,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { AFCEActionDialog } from "@/components/afce/afce-action-dialog";
import { PRRecordDialog } from "@/components/procurement/pr-record-dialog";
import { POCreateDialog } from "@/components/procurement/po-create-dialog";
import { DailyProgressDialog } from "@/components/progress/daily-progress-dialog";
import { ApprovalSheetDownloadButton } from "@/components/workspace/approval-sheet-download-button";
import { ProjectStatus, MonthlyRiskStatus } from "@/types";
import { toast } from "sonner";

const CollaborationDrawer = dynamic(
  () =>
    import("@/components/workspace/collaboration-drawer").then(
      (m) => m.CollaborationDrawer
    ),
  {
    ssr: false,
    loading: () => (
      <div
        role="status"
        aria-live="polite"
        aria-label="Memuat panel berkas dan diskusi"
        className="fixed inset-0 z-50 flex justify-end bg-black/45"
      >
        <div className="flex h-full w-full sm:max-w-[680px] flex-col border-l border-line bg-surface-elevated shadow-drawer">
          <div className="flex min-h-[52px] items-center justify-between border-b border-line-subtle bg-surface px-4 py-3">
            <div className="space-y-1.5">
              <div className="h-4 w-40 animate-pulse rounded-xs bg-surface-active" />
              <div className="h-3 w-56 animate-pulse rounded-xs bg-surface-hover" />
            </div>
          </div>
          <div className="flex-1 space-y-3 p-4">
            <div className="h-9 w-full animate-pulse rounded-md bg-surface-hover" />
            <div className="h-28 w-full animate-pulse rounded-lg border border-line bg-surface" />
            <div className="h-24 w-full animate-pulse rounded-lg border border-line bg-surface" />
          </div>
        </div>
      </div>
    ),
  }
);

export default function ProjectDetailLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname() || "";
  const params = useParams();
  const router = useRouter();
  const projectId = params?.projectId as string;

  const {
    isLoading,
    loadError,
    canManageProject,
    canApproveProject,
    canManageSystem,
    isViewerOnly,
    userProfile,
  } = useUserUiState();

  const {
    projects,
    afces,
    prs,
    vendorEvaluations,
    submitAfceApproval,
    updateProject,
    restoreProject,
    deleteProject,
    hardDeleteProject,
    refreshProjectsSlice,
  } = useProjectsWorkflowState();

  const { locations, users, refreshMasterDataSlice } = useMasterDataState();

  const {
    commentsByProject,
    attachmentsByProject,
    commentCountsByProject,
    attachmentCountsByProject,
  } = useProjectCollaborationState();

  const project = projects.find((p) => p.id === projectId);
  const canEditProjects = canManageProject(project);
  const canApproveAfce = canApproveProject(project);
  const afce = selectPrimaryAfceForProject(afces, projectId);

  // Dialog states
  const [afceDialogOpen, setAfceDialogOpen] = useState(false);
  const [prDialogOpen, setPrDialogOpen] = useState(false);
  const [poDialogOpen, setPoDialogOpen] = useState(false);
  const [progressDialogOpen, setProgressDialogOpen] = useState(false);
  const [collabDrawerOpen, setCollabDrawerOpen] = useState(false);
  const [hasOpenedCollab, setHasOpenedCollab] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [hardDeleteDialogOpen, setHardDeleteDialogOpen] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isRestoringProject, setIsRestoringProject] = useState(false);
  const [isDeletingProject, setIsDeletingProject] = useState(false);
  const [isSubmittingAfce, setIsSubmittingAfce] = useState(false);
  const [isHardDeleting, setIsHardDeleting] = useState(false);

  // Modal Edit Proyek (F1)
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [editName, setEditName] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editPicId, setEditPicId] = useState("");
  const [editStatus, setEditStatus] = useState<ProjectStatus>("Planned");
  const [editLocationIds, setEditLocationIds] = useState<string[]>([]);
  const [editBaselineStart, setEditBaselineStart] = useState("");
  const [editBaselineEnd, setEditBaselineEnd] = useState("");
  const [editTargetEnd, setEditTargetEnd] = useState("");
  const [editUnitCount, setEditUnitCount] = useState("");
  const [editPoDeadline, setEditPoDeadline] = useState("");
  const [editMaterialDeadline, setEditMaterialDeadline] = useState("");
  const [editMonthlyRisk, setEditMonthlyRisk] = useState("__auto__");
  const [editReportNotes, setEditReportNotes] = useState("");
  const [isSavingEdit, setIsSavingEdit] = useState(false);

  // Tutup dan reset seluruh dialog serta draf edit saat berpindah proyek
  // agar formulir dari proyek lama tidak pernah menimpa data proyek baru.
  useEffect(() => {
    setAfceDialogOpen(false);
    setPrDialogOpen(false);
    setPoDialogOpen(false);
    setProgressDialogOpen(false);
    setCollabDrawerOpen(false);
    setDeleteDialogOpen(false);
    setHardDeleteDialogOpen(false);
    setEditDialogOpen(false);
    setEditName("");
    setEditDescription("");
    setEditPicId("");
    setEditStatus("Planned");
    setEditLocationIds([]);
    setEditBaselineStart("");
    setEditBaselineEnd("");
    setEditTargetEnd("");
    setEditUnitCount("");
    setEditPoDeadline("");
    setEditMaterialDeadline("");
    setEditMonthlyRisk("__auto__");
    setEditReportNotes("");
  }, [projectId]);

  const loadedCommentsCount = (commentsByProject[projectId] ?? []).length;
  const loadedAttachmentsCount = (attachmentsByProject[projectId] ?? []).length;
  const projectCommentsCount =
    commentCountsByProject[projectId] ?? loadedCommentsCount;
  const projectAttachmentsCount =
    attachmentCountsByProject[projectId] ?? loadedAttachmentsCount;

  if (isLoading) {
    return (
      <div className="space-y-4">
        <div className="rounded-lg border border-line bg-surface p-6 space-y-3">
          <div className="h-4 w-40 rounded bg-surface-active animate-pulse" />
          <div className="h-6 w-2/3 rounded bg-surface-active animate-pulse" />
          <div className="h-4 w-1/2 rounded bg-surface-hover animate-pulse" />
        </div>
        <div className="rounded-lg border border-line bg-surface p-6 h-48 animate-pulse" />
      </div>
    );
  }

  if (loadError && !project) {
    return (
      <div className="py-12">
        <div className="mx-auto max-w-md rounded-lg border border-status-danger-border bg-surface p-6 text-center space-y-3">
          <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-status-danger-bg text-status-danger-text">
            <AlertTriangle className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
          </div>
          <h2 className="text-sm font-semibold text-ink-primary">
            Gagal memuat data proyek
          </h2>
          <p className="text-xs leading-relaxed text-ink-secondary">
            {loadError}
          </p>
          <div className="flex items-center justify-center gap-2 pt-1">
            <Button
              type="button"
              size="sm"
              isLoading={isRefreshing}
              disabled={isRefreshing}
              onClick={async () => {
                if (isRefreshing) return;
                setIsRefreshing(true);
                try {
                  await Promise.all([
                    refreshProjectsSlice(),
                    refreshMasterDataSlice(),
                  ]);
                } finally {
                  setIsRefreshing(false);
                }
              }}
            >
              Muat ulang
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => router.push("/workspace")}
            >
              Kembali ke daftar proyek
            </Button>
          </div>
        </div>
      </div>
    );
  }

  if (!project) {
    return (
      <div className="py-12">
        <EmptyState
          title="Proyek tidak ditemukan"
          description={`Proyek dengan ID ${projectId} tidak ditemukan atau sudah dihapus permanen.`}
          actionLabel="Kembali ke daftar proyek"
          onAction={() => router.push("/workspace")}
        />
      </div>
    );
  }

  const isAfceApproved = project.afceStatus === "Approved";
  const hasRecommendedPr = prs.some(
    (pr) =>
      pr.projectId === project.id &&
      !pr.deletedAt &&
      vendorEvaluations.some((ve) => ve.prId === pr.id && ve.result === "RECOMMENDED")
  );

  const picCandidates = users.filter(
    (u) => u.status === "Active" && (u.role === "PIC" || u.role === "ADMIN")
  );

  const handleOpenEditProject = () => {
    setEditName(project.name);
    setEditDescription(project.description || "");
    setEditPicId(project.picId || "");
    setEditStatus(project.status);
    setEditLocationIds(
      project.locationIds && project.locationIds.length > 0
        ? project.locationIds
        : project.locationId
        ? [project.locationId]
        : []
    );
    setEditBaselineStart(project.baselineStartDate);
    setEditBaselineEnd(project.baselineEndDate);
    setEditTargetEnd(project.targetEndDate);
    setEditUnitCount(
      project.unitCount !== null && project.unitCount !== undefined
        ? String(project.unitCount)
        : ""
    );
    setEditPoDeadline(project.poDeadlineDate || "");
    setEditMaterialDeadline(project.materialDeadlineDate || "");
    setEditMonthlyRisk(project.monthlyRiskStatus || "__auto__");
    setEditReportNotes(project.reportNotes || "");
    setEditDialogOpen(true);
  };

  const handleToggleEditLocation = (locId: string) => {
    setEditLocationIds((prev) =>
      prev.includes(locId) ? prev.filter((id) => id !== locId) : [...prev, locId]
    );
  };

  const handleSaveEditProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSavingEdit) return;
    if (!editName.trim() || editName.trim().length < 5) {
      toast.error("Nama proyek minimal 5 karakter.");
      return;
    }
    if (editLocationIds.length === 0) {
      toast.error("Pilih minimal 1 lokasi kebun proyek.");
      return;
    }
    if (editBaselineStart && editBaselineEnd && editBaselineEnd < editBaselineStart) {
      toast.error("Tanggal akhir baseline tidak boleh lebih awal dari tanggal mulai.");
      return;
    }
    if (editBaselineStart && editTargetEnd && editTargetEnd < editBaselineStart) {
      toast.error("Target selesai tidak boleh lebih awal dari tanggal mulai baseline.");
      return;
    }

    let parsedUnitCount: number | null = null;
    if (editUnitCount.trim() !== "") {
      const numeric = Number(editUnitCount.trim());
      if (!Number.isInteger(numeric) || numeric < 0) {
        toast.error("Jumlah unit harus berupa bilangan bulat 0 atau lebih.");
        return;
      }
      parsedUnitCount = numeric;
    }

    const selectedLocs = locations.filter((l) => editLocationIds.includes(l.id));
    const locationNamesList = selectedLocs.map((l) => l.name);
    const primaryLoc = selectedLocs[0];
    const durationDays = calculateDaysBetween(editBaselineStart, editBaselineEnd);

    setIsSavingEdit(true);
    try {
      const ok = await updateProject(project.id, {
        name: editName.trim(),
        description: editDescription.trim(),
        picId: editPicId || undefined,
        status: editStatus,
        locationId: primaryLoc?.id || project.locationId,
        locationName: locationNamesList.join(", ") || project.locationName,
        locationIds: editLocationIds,
        locationNames: locationNamesList,
        baselineStartDate: editBaselineStart,
        baselineEndDate: editBaselineEnd,
        targetEndDate: editTargetEnd,
        durationDays: durationDays > 0 ? durationDays : project.durationDays,
        unitCount: parsedUnitCount,
        poDeadlineDate: editPoDeadline.trim() || null,
        materialDeadlineDate: editMaterialDeadline.trim() || null,
        monthlyRiskStatus:
          editMonthlyRisk === "__auto__"
            ? null
            : (editMonthlyRisk as MonthlyRiskStatus),
        reportNotes: editReportNotes.trim() || null,
      });
      if (ok) {
        toast.success("Data proyek sudah diperbarui.");
        setEditDialogOpen(false);
      }
    } finally {
      setIsSavingEdit(false);
    }
  };

  const primaryTabs = [
    {
      label: "Ringkasan",
      href: `/workspace/${projectId}`,
      exact: true,
      matchPrefixes: [`/workspace/${projectId}`],
    },
    {
      label: "Persetujuan AFCE",
      href: `/workspace/${projectId}/afce`,
      matchPrefixes: [`/workspace/${projectId}/afce`],
    },
    {
      label: "Pengadaan barang dan jasa",
      href: `/workspace/${projectId}/procurement`,
      matchPrefixes: [
        `/workspace/${projectId}/procurement`,
        `/workspace/${projectId}/pr`,
        `/workspace/${projectId}/po`,
        `/workspace/${projectId}/uspk`,
        `/workspace/${projectId}/technical-evaluation`,
        `/workspace/${projectId}/spk`,
        `/workspace/${projectId}/services`,
      ],
    },
    {
      label: "Pelaksanaan dan Kurva-S",
      href: `/workspace/${projectId}/execution`,
      matchPrefixes: [
        `/workspace/${projectId}/execution`,
        `/workspace/${projectId}/progress`,
        `/workspace/${projectId}/work-items`,
        `/workspace/${projectId}/schedule`,
        `/workspace/${projectId}/survey-boq`,
      ],
    },
    ...(canManageSystem
      ? [
          {
            label: "Riwayat audit",
            href: `/workspace/${projectId}/history`,
            matchPrefixes: [`/workspace/${projectId}/history`],
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-4">
      {/* Banner Recycle Bin Tunggal */}
      {project.deletedAt && (
        <div className="rounded-lg border border-status-danger-border bg-status-danger-bg p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2.5 text-status-danger-text">
            <Trash2 className="w-4 h-4 shrink-0 text-status-danger-dot" strokeWidth={1.75} aria-hidden="true" />
            <div>
              <span className="font-semibold">Proyek berada di dalam Recycle Bin</span>
              <span className="hidden sm:inline tabular-nums">
                {" "}
                (dihapus pada {formatIDDate(project.deletedAt.split("T")[0])}).
              </span>
            </div>
          </div>
          {canEditProjects && (
            <div className="flex items-center gap-2 shrink-0">
              <Button
                size="sm"
                variant="outline"
                isLoading={isRestoringProject}
                disabled={isRestoringProject}
                onClick={async () => {
                  if (isRestoringProject) return;
                  setIsRestoringProject(true);
                  try {
                    await restoreProject(project.id);
                  } finally {
                    setIsRestoringProject(false);
                  }
                }}
                className="h-9 text-xs gap-1.5 border-brand-border bg-surface text-brand-subtle-text hover:bg-brand-subtle font-semibold"
              >
                <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" /> Pulihkan proyek
              </Button>
              {canManageSystem && (
                <Button
                  size="sm"
                  variant="destructive"
                  onClick={() => setHardDeleteDialogOpen(true)}
                  className="h-9 text-xs gap-1.5 font-semibold"
                >
                  <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" /> Hapus permanen
                </Button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Breadcrumb Navigasi */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-secondary">
        <Link
          href="/workspace"
          className="hover:text-ink-primary inline-flex items-center gap-1 font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] rounded"
        >
          <ChevronLeft className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" /> Kembali ke daftar proyek
        </Link>
        <div className="flex flex-wrap items-center gap-1.5 font-mono tabular-nums text-[11px]">
          {project.regionName && (
            <>
              <span>{project.regionName}</span>
              <span>/</span>
            </>
          )}
          {project.companyName && (
            <>
              <span className="font-semibold text-ink-primary">
                {project.companyName.includes("(")
                  ? project.companyName.split("(")[0].trim()
                  : project.companyName}
              </span>
              <span>/</span>
            </>
          )}
          <span>
            {project.locationNames && project.locationNames.length > 0
              ? project.locationNames.join(", ")
              : project.locationName}
          </span>
          {(project.blockCodes && project.blockCodes.length > 0) || project.blockCode ? (
            <>
              <span>/</span>
              <span className="text-brand-subtle-text font-semibold">
                {project.blockCodes && project.blockCodes.length > 0
                  ? project.blockCodes.join(", ")
                  : project.blockCode}
              </span>
            </>
          ) : null}
          <span>/</span>
          <span className="text-ink-primary font-semibold">{project.code}</span>
        </div>
      </div>

      {/* Header Proyek Utama */}
      <div className="rounded-lg border border-line bg-surface overflow-hidden">
        <div className="p-4 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
            <div className="space-y-1.5 min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono tabular-nums text-xs font-semibold border border-line-subtle bg-sidebar px-2 py-0.5 rounded text-ink-primary">
                  {project.code}
                </span>
                <StatusPill status={project.status} />
                <StatusPill status={project.afceStatus} />
                {project.picName && (
                  <div className="inline-flex items-center gap-1.5 text-xs px-2 py-0.5 rounded font-medium bg-sidebar text-ink-primary border border-line-subtle">
                    <AvatarGroup
                      users={[
                        {
                          name: project.picName,
                          avatarUrl:
                            users.find(
                              (u) =>
                                (project.picId && u.id === project.picId) ||
                                u.name === project.picName
                            )?.avatarUrl || undefined,
                        },
                      ]}
                      max={1}
                      size="sm"
                    />
                    <span>PIC: {project.picName}</span>
                  </div>
                )}
                {project.projectCategoryName && (
                  <span className="text-xs px-2 py-0.5 rounded font-medium bg-status-warning-bg text-status-warning-text border border-status-warning-border">
                    {project.projectCategoryName}
                  </span>
                )}
                <span className="text-xs font-medium text-brand-subtle-text">
                  {project.projectType}
                </span>
              </div>

              <h1 className="text-[18px] font-semibold leading-6 tracking-tight text-ink-primary">
                {project.name}
              </h1>

              {project.description && (
                <p className="text-xs text-ink-secondary max-w-2xl line-clamp-2">
                  {project.description}
                </p>
              )}
            </div>

            <div className="text-left sm:text-right sm:border-l sm:border-line-subtle sm:pl-5 shrink-0">
              <span className="text-[11px] text-ink-muted block font-medium">
                Progres fisik total
              </span>
              <span className="text-2xl font-bold font-mono tabular-nums text-brand-subtle-text">
                {project.progress}%
              </span>
              <span className="text-[11px] text-ink-secondary block font-mono tabular-nums">
                Target: {formatIDDate(project.targetEndDate)}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-line-subtle">
            {isViewerOnly ? (
              <span className="text-xs px-2.5 py-1.5 rounded bg-status-info-bg text-status-info-text border border-status-info-border font-medium inline-flex items-center gap-1.5">
                <Eye className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" /> Mode pantau dan diskusi
              </span>
            ) : (
              <>
                {!canEditProjects && (
                  <span className="text-xs px-2.5 py-1.5 rounded bg-status-info-bg text-status-info-text border border-status-info-border font-medium inline-flex items-center gap-1.5">
                    <Eye className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" /> Mode pantau dan diskusi (proyek PIC lain)
                  </span>
                )}
                {canApproveAfce && project.afceStatus === "Pending Approval" && (
                  <Button
                    size="sm"
                    onClick={() => {
                      if (afce) setAfceDialogOpen(true);
                      else toast.info("Dokumen AFCE belum dikonfigurasi.");
                    }}
                    className="h-9 text-xs gap-1.5 border border-status-warning-border bg-status-warning-bg text-status-warning-text hover:bg-status-warning-bg/80 font-semibold"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" /> Catat persetujuan AFCE
                  </Button>
                )}

                {canEditProjects && project.afceStatus === "Draft" && (
                  <Button
                    size="sm"
                    variant="outline"
                    isLoading={isSubmittingAfce}
                    disabled={isSubmittingAfce}
                    onClick={async () => {
                      if (!afce) {
                        toast.info("Dokumen AFCE belum dikonfigurasi.");
                        return;
                      }
                      if (isSubmittingAfce) return;
                      setIsSubmittingAfce(true);
                      try {
                        const ok = await submitAfceApproval(
                          afce.id,
                          "Pengajuan dokumen AFCE untuk persetujuan berjenjang."
                        );
                        if (ok) {
                          toast.success("Pengajuan persetujuan AFCE sudah dikirim.");
                        }
                      } finally {
                        setIsSubmittingAfce(false);
                      }
                    }}
                    className="h-9 text-xs gap-1.5 border-status-info-border text-status-info-text hover:bg-status-info-bg"
                  >
                    <Send className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" /> Ajukan AFCE
                  </Button>
                )}

                {isAfceApproved && (
                  <span className="h-9 px-2.5 rounded-md bg-status-success-bg text-status-success-text border border-status-success-border inline-flex items-center gap-1 text-xs font-semibold">
                    <CheckCircle className="w-3.5 h-3.5 text-status-success-dot" strokeWidth={1.75} aria-hidden="true" />{" "}
                    AFCE disetujui
                  </span>
                )}

                {canEditProjects && (
                  <>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={handleOpenEditProject}
                      className="h-9 text-xs gap-1"
                    >
                      <Edit className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" /> Edit proyek
                    </Button>

                    <Button
                      size="sm"
                      variant="outline"
                      disabled={!isAfceApproved}
                      title={
                        !isAfceApproved
                          ? "Menunggu AFCE disetujui sebelum mencatat PR"
                          : "Tambah PR barang"
                      }
                      onClick={() => setPrDialogOpen(true)}
                      className="h-9 text-xs gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" /> Tambah PR
                    </Button>

                    <Button
                      size="sm"
                      variant="outline"
                      disabled={!isAfceApproved || !hasRecommendedPr}
                      title={
                        !isAfceApproved
                          ? "Menunggu AFCE disetujui"
                          : !hasRecommendedPr
                          ? "Memerlukan PR dengan evaluasi vendor direkomendasikan"
                          : "Buat PO"
                      }
                      onClick={() => setPoDialogOpen(true)}
                      className="h-9 text-xs gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" /> Buat PO
                    </Button>

                    <Button
                      size="sm"
                      disabled={!isAfceApproved}
                      title={
                        !isAfceApproved
                          ? "Menunggu AFCE disetujui sebelum mencatat progres"
                          : "Catat progres lapangan"
                      }
                      onClick={() => setProgressDialogOpen(true)}
                      className="h-9 text-xs gap-1"
                    >
                      <TrendingUp className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" /> Catat progres
                    </Button>

                    {!project.deletedAt && (
                      <Button
                        size="icon"
                        variant="ghost"
                        aria-label="Pindahkan proyek ke Recycle Bin"
                        onClick={() => setDeleteDialogOpen(true)}
                        className="h-9 w-9 text-ink-muted hover:text-status-danger-text hover:bg-status-danger-bg"
                        title="Pindahkan proyek ke Recycle Bin"
                      >
                        <Trash2 className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                      </Button>
                    )}
                  </>
                )}
              </>
            )}

            <ApprovalSheetDownloadButton
              project={project}
              afce={afce}
              generatedBy={userProfile?.fullName}
              align="end"
              className="h-11 sm:h-9 text-xs"
            />

            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setHasOpenedCollab(true);
                setCollabDrawerOpen(true);
              }}
              className="h-9 text-xs gap-1.5 border-dashed border-line hover:border-brand-border hover:bg-brand-subtle"
            >
              <MessageSquare className="w-3.5 h-3.5 text-brand-subtle-text" strokeWidth={1.75} aria-hidden="true" />
              <span className="hidden sm:inline">Berkas dan diskusi</span>
              <span className="sm:hidden">Diskusi</span>
              {projectCommentsCount + projectAttachmentsCount > 0 && (
                <span className="h-4 min-w-[16px] px-1 rounded-full bg-brand text-[10px] text-ink-on-accent font-mono tabular-nums flex items-center justify-center font-bold">
                  {projectCommentsCount + projectAttachmentsCount}
                </span>
              )}
            </Button>
          </div>
        </div>

        {/* Strip View-Switcher Bar 44px */}
        <nav
          aria-label="Navigasi modul proyek"
          className="flex h-11 items-stretch gap-1 border-t border-line-subtle bg-surface px-4 overflow-x-auto no-scrollbar"
        >
          {primaryTabs.map((tab) => {
            const isActive = tab.exact
              ? pathname === tab.href
              : tab.matchPrefixes.some((p) => pathname === p || pathname.startsWith(p + "/"));

            return (
              <Link
                key={tab.href}
                href={tab.href}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "inline-flex h-full items-center gap-1.5 border-b-2 px-3 text-xs whitespace-nowrap transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
                  isActive
                    ? "border-brand text-ink-primary font-semibold"
                    : "border-transparent text-ink-secondary font-medium hover:text-ink-primary hover:border-line"
                )}
              >
                {tab.label}
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="min-h-[400px]">{children}</div>

      {/* Modal Edit Proyek (F1) */}
      <Dialog
        open={editDialogOpen}
        onOpenChange={(nextOpen) => {
          if (!nextOpen && isSavingEdit) return;
          setEditDialogOpen(nextOpen);
        }}
      >
        <DialogContent scrollable className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="text-sm font-semibold">Edit data proyek</DialogTitle>
            <DialogDescription className="text-xs text-ink-secondary">
              Perbarui nama, deskripsi, PIC, status proyek, lokasi kebun, dan jadwal proyek{" "}
              <strong className="font-mono">{project.code}</strong>.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveEditProject} className="flex flex-col min-h-0 flex-1">
            <DialogBody className="space-y-3 text-xs">
            <div>
              <label htmlFor="edit-proj-name" className="font-semibold block mb-1">
                Nama proyek <span className="text-status-danger-text">*</span>
              </label>
              <Input
                id="edit-proj-name"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="h-9 text-xs"
              />
            </div>

            <div>
              <label htmlFor="edit-proj-desc" className="font-semibold block mb-1">
                Uraian teknis proyek
              </label>
              <Textarea
                id="edit-proj-desc"
                rows={3}
                value={editDescription}
                onChange={(e) => setEditDescription(e.target.value)}
                className="text-xs resize-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="edit-proj-pic" className="font-semibold block mb-1">
                  PIC proyek
                </label>
                <Select value={editPicId} onValueChange={setEditPicId}>
                  <SelectTrigger id="edit-proj-pic" className="h-9 text-xs">
                    <SelectValue placeholder="Pilih PIC proyek" />
                  </SelectTrigger>
                  <SelectContent>
                    {picCandidates.map((u) => (
                      <SelectItem key={u.id} value={u.id}>
                        {u.name} ({u.jabatan})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <label htmlFor="edit-proj-status" className="font-semibold block mb-1">
                  Status proyek
                </label>
                <Select
                  value={editStatus}
                  onValueChange={(v) => setEditStatus(v as ProjectStatus)}
                >
                  <SelectTrigger id="edit-proj-status" className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Planned">Direncanakan</SelectItem>
                    <SelectItem value="In Progress">Sedang berjalan</SelectItem>
                    <SelectItem value="On Hold">Ditunda</SelectItem>
                    <SelectItem value="Completed">Selesai</SelectItem>
                    <SelectItem value="Cancelled">Dibatalkan</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div>
              <span className="font-semibold block mb-1.5 text-ink-primary">
                Lokasi kebun proyek ({editLocationIds.length} dipilih)
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-36 overflow-y-auto p-2 rounded-md border border-line-subtle bg-sidebar/60">
                {locations.map((loc) => {
                  const checked = editLocationIds.includes(loc.id);
                  const checkboxId = `edit-loc-${loc.id}`;
                  return (
                    <label
                      key={loc.id}
                      htmlFor={checkboxId}
                      className="flex items-center gap-2 p-1.5 rounded hover:bg-surface-hover cursor-pointer text-xs text-ink-primary"
                    >
                      <input
                        id={checkboxId}
                        type="checkbox"
                        checked={checked}
                        onChange={() => handleToggleEditLocation(loc.id)}
                        className="rounded border-line-strong accent-[var(--accent-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                      />
                      <span className="truncate">{loc.name}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label htmlFor="edit-base-start" className="font-semibold block mb-1">
                  Mulai baseline
                </label>
                <Input
                  id="edit-base-start"
                  type="date"
                  value={editBaselineStart}
                  onChange={(e) => setEditBaselineStart(e.target.value)}
                  className="h-9 text-xs font-mono tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="edit-base-end" className="font-semibold block mb-1">
                  Selesai baseline
                </label>
                <Input
                  id="edit-base-end"
                  type="date"
                  value={editBaselineEnd}
                  onChange={(e) => setEditBaselineEnd(e.target.value)}
                  className="h-9 text-xs font-mono tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="edit-target-end" className="font-semibold block mb-1">
                  Target selesai saat ini
                </label>
                <Input
                  id="edit-target-end"
                  type="date"
                  value={editTargetEnd}
                  onChange={(e) => setEditTargetEnd(e.target.value)}
                  className="h-9 text-xs font-mono tabular-nums"
                />
              </div>
            </div>

            <div className="border-t border-line-subtle pt-3 space-y-3">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-secondary">
                Ringkasan laporan proyek WM (opsional)
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label htmlFor="edit-unit-count" className="font-semibold block mb-1">
                    Jumlah unit
                  </label>
                  <Input
                    id="edit-unit-count"
                    type="number"
                    min={0}
                    step={1}
                    value={editUnitCount}
                    onChange={(e) => setEditUnitCount(e.target.value)}
                    placeholder="Contoh: 17"
                    className="h-9 text-xs font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="edit-po-deadline" className="font-semibold block mb-1">
                    Tenggat PO
                  </label>
                  <Input
                    id="edit-po-deadline"
                    type="date"
                    value={editPoDeadline}
                    onChange={(e) => setEditPoDeadline(e.target.value)}
                    className="h-9 text-xs font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="edit-mat-deadline" className="font-semibold block mb-1">
                    Tenggat material
                  </label>
                  <Input
                    id="edit-mat-deadline"
                    type="date"
                    value={editMaterialDeadline}
                    onChange={(e) => setEditMaterialDeadline(e.target.value)}
                    className="h-9 text-xs font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="edit-monthly-risk" className="font-semibold block mb-1">
                    Status risiko bulanan
                  </label>
                  <Select value={editMonthlyRisk} onValueChange={setEditMonthlyRisk}>
                    <SelectTrigger id="edit-monthly-risk" className="h-9 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__auto__">Otomatis</SelectItem>
                      <SelectItem value="Done">Selesai</SelectItem>
                      <SelectItem value="On Track">Sesuai jadwal</SelectItem>
                      <SelectItem value="WIP">Dalam proses</SelectItem>
                      <SelectItem value="Delay">Terlambat</SelectItem>
                      <SelectItem value="Postpone">Ditunda</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div>
                <label htmlFor="edit-report-notes" className="font-semibold block mb-1">
                  Keterangan laporan
                </label>
                <Input
                  id="edit-report-notes"
                  value={editReportNotes}
                  onChange={(e) => setEditReportNotes(e.target.value)}
                  placeholder="Kosongkan agar catatan penerimaan dan progres terbaru ditarik otomatis"
                  className="h-9 text-xs"
                />
              </div>
            </div>

            </DialogBody>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isSavingEdit}
                onClick={() => setEditDialogOpen(false)}
                className="h-9 text-xs"
              >
                Batal
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={isSavingEdit}
                className="h-9 text-xs"
              >
                {isSavingEdit ? "Menyimpan perubahan..." : "Simpan perubahan"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {hasOpenedCollab && (
        <CollaborationDrawer
          open={collabDrawerOpen}
          onOpenChange={setCollabDrawerOpen}
          project={project}
        />
      )}

      {afce && afceDialogOpen && (
        <AFCEActionDialog
          open={afceDialogOpen}
          onOpenChange={setAfceDialogOpen}
          afce={afce}
        />
      )}
      {prDialogOpen && (
        <PRRecordDialog open={prDialogOpen} onOpenChange={setPrDialogOpen} project={project} />
      )}
      {poDialogOpen && (
        <POCreateDialog open={poDialogOpen} onOpenChange={setPoDialogOpen} project={project} />
      )}
      {progressDialogOpen && (
        <DailyProgressDialog
          open={progressDialogOpen}
          onOpenChange={setProgressDialogOpen}
          project={project}
        />
      )}

      <Dialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <div className="flex items-center gap-2 text-status-danger-text">
              <Trash2 className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
              <DialogTitle className="text-base font-semibold">
                Pindahkan proyek ke Recycle Bin
              </DialogTitle>
            </div>
            <DialogDescription className="text-xs pt-1">
              Proyek ini akan dipindahkan ke Recycle Bin dan disembunyikan dari daftar proyek aktif.
            </DialogDescription>
          </DialogHeader>

          <div className="p-3 rounded-lg border border-status-danger-border bg-status-danger-bg text-xs space-y-1">
            <p className="font-semibold text-ink-primary font-mono tabular-nums">
              {project.code} - {project.name}
            </p>
            <p className="text-ink-secondary tabular-nums">
              Lokasi: {project.locationName} / Nilai: {formatIDR(project.afceValue)}
            </p>
          </div>

          <p className="text-[11px] text-ink-secondary leading-relaxed">
            Proyek ini tidak langsung dihapus permanen. Anda bisa memulihkannya kapan saja melalui tab Recycle Bin.
          </p>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isDeletingProject}
              onClick={() => setDeleteDialogOpen(false)}
              className="h-9 text-xs"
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
                  const ok = await deleteProject(project.id);
                  if (ok) {
                    setDeleteDialogOpen(false);
                    router.push("/workspace");
                  }
                } finally {
                  setIsDeletingProject(false);
                }
              }}
              className="h-9 text-xs font-semibold"
            >
              Pindahkan ke Recycle Bin
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={hardDeleteDialogOpen} onOpenChange={setHardDeleteDialogOpen}>
        <DialogContent className="max-w-md border-status-danger-border">
          <DialogHeader>
            <div className="flex items-center gap-2 text-status-danger-text">
              <AlertTriangle className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
              <DialogTitle className="text-base font-semibold">
                Hapus proyek secara permanen
              </DialogTitle>
            </div>
            <DialogDescription className="text-xs pt-1">
              Proyek dan seluruh data terkaitnya akan dihapus permanen dan tidak bisa dikembalikan.
            </DialogDescription>
          </DialogHeader>

          <div className="p-3 rounded-lg border border-status-danger-border bg-status-danger-bg text-xs space-y-1">
            <p className="font-semibold text-ink-primary font-mono tabular-nums">
              {project.code} - {project.name}
            </p>
            <p className="text-ink-secondary tabular-nums">
              Lokasi: {project.locationName} / Nilai AFCE: {formatIDR(project.afceValue)}
            </p>
          </div>

          <DialogFooter className="gap-2 sm:gap-0 pt-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isHardDeleting}
              onClick={() => setHardDeleteDialogOpen(false)}
              className="h-9 text-xs"
            >
              Batal
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              disabled={isHardDeleting}
              onClick={async () => {
                setIsHardDeleting(true);
                try {
                  const success = await hardDeleteProject(project.id);
                  if (success) {
                    setHardDeleteDialogOpen(false);
                    router.push("/workspace");
                  }
                } finally {
                  setIsHardDeleting(false);
                }
              }}
              className="h-9 text-xs font-semibold gap-1.5"
            >
              <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>{isHardDeleting ? "Menghapus proyek..." : "Hapus permanen"}</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
