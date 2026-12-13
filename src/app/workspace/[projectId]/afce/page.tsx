"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ShieldCheck,
  Send,
  CheckCircle2,
  AlertCircle,
  FileText,
  Clock,
  FileEdit,
  Package,
  TrendingUp,
  RefreshCw,
  Archive,
  RotateCcw,
  FilePlus2,
} from "lucide-react";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { CompactTable, type CompactColumn } from "@/components/shared/compact-table";
import { StatusPill } from "@/components/shared/status-pill";
import { CurrencyText } from "@/components/shared/currency-text";
import { AttachmentPreview } from "@/components/shared/attachment-preview";
import { EmptyState } from "@/components/shared/empty-state";
import { AFCEActionDialog } from "@/components/afce/afce-action-dialog";
import { AFCECreateDialog } from "@/components/afce/afce-create-dialog";
import { AFCEEditDialog } from "@/components/afce/afce-edit-dialog";
import { AFCEStepper } from "@/components/afce/afce-stepper";
import { useMasterDataState } from "@/context/domains/master-data-context";
import { useProjectsWorkflowState } from "@/context/domains/projects-workflow-context";
import { useUserUiState } from "@/context/domains/user-ui-context";
import {
  AFCEApprovalLevelItem,
  AFCEApprovalRecord,
  ApprovalLevel,
  APPROVAL_LEVEL_LABELS,
  ApprovalMatrixRule,
} from "@/types";
import { formatIDDate, formatIDR } from "@/lib/utils";
import { selectPrimaryAfce } from "@/lib/afce-selection";
import {
  generateMatrixLevelsFromTier,
  findMatchingApprovalTier,
  isAfceLevelsOutOfSync,
} from "@/lib/approval-matrix-utils";
import { toast } from "sonner";

export default function AFCEApprovalTab() {
  const params = useParams();
  const projectId = params?.projectId as string;
  const {
    projects,
    afces,
    submitAfceApproval,
    syncAfceWithMatrix,
    softDeleteAfce,
    restoreAfce,
  } = useProjectsWorkflowState();
  const { approvalMatrix } = useMasterDataState();
  const { canManageProject, canApproveProject } = useUserUiState();

  const project = projects.find((p) => p.id === projectId);
  const canEditProjects = canManageProject(project);
  const canApproveAfce = canApproveProject(project);
  const projectAfces = afces.filter((a) => a.projectId === projectId);
  const activeAfce = selectPrimaryAfce(projectAfces);
  const archivedAfces = projectAfces.filter((a) => !!a.deletedAt);

  const [showArchived, setShowArchived] = useState(false);
  const [actionDialogOpen, setActionDialogOpen] = useState(false);
  const [dialogAction, setDialogAction] = useState<"Approve" | "Revise" | "Reject">("Approve");
  const [selectedTargetLevel, setSelectedTargetLevel] = useState<
    AFCEApprovalLevelItem | undefined
  >(undefined);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [archiveConfirmOpen, setArchiveConfirmOpen] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isSyncingMatrix, setIsSyncingMatrix] = useState(false);
  const [restoringAfceId, setRestoringAfceId] = useState<string | null>(null);

  const handleSyncMatrix = async (afceId: string) => {
    if (isSyncingMatrix) return;
    setIsSyncingMatrix(true);
    try {
      await syncAfceWithMatrix(afceId);
    } finally {
      setIsSyncingMatrix(false);
    }
  };

  const handleRestoreAfce = async (afceId: string) => {
    if (restoringAfceId) return;
    setRestoringAfceId(afceId);
    try {
      await restoreAfce(afceId);
    } finally {
      setRestoringAfceId(null);
    }
  };

  if (!project) return null;

  if (!activeAfce) {
    return (
      <div className="space-y-4">
        <EmptyState
          icon={<ShieldCheck className="w-8 h-8 opacity-60" />}
          title="Belum ada dokumen AFCE aktif"
          description={
            archivedAfces.length > 0
              ? "Dokumen AFCE proyek ini berada di arsip terhapus. Pulihkan dokumen tersebut atau buat dokumen AFCE baru."
              : "Dokumen AFCE belum tercatat untuk proyek ini. Buat dokumen AFCE baru untuk memulai."
          }
          actionLabel={canEditProjects ? "Buat dokumen AFCE baru" : undefined}
          onAction={canEditProjects ? () => setCreateDialogOpen(true) : undefined}
        />
        <AFCECreateDialog
          open={createDialogOpen}
          onOpenChange={setCreateDialogOpen}
          project={project}
        />
        {archivedAfces.length > 0 && canEditProjects && (
          <Card className="p-4 border-status-warning-border bg-status-warning-bg space-y-2 text-xs">
            <p className="font-semibold text-status-warning-text">
              Arsip AFCE terhapus ({archivedAfces.length})
            </p>
            {archivedAfces.map((arch) => (
              <div
                key={arch.id}
                className="flex items-center justify-between p-2.5 rounded border border-line bg-surface"
              >
                <div>
                  <span className="font-mono tabular-nums font-bold text-ink-primary">{arch.afceNumber}</span>
                  <span className="text-ink-secondary ml-2 tabular-nums">
                    <CurrencyText value={arch.value} />
                  </span>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  isLoading={restoringAfceId === arch.id}
                  disabled={restoringAfceId !== null}
                  onClick={() => void handleRestoreAfce(arch.id)}
                  className="h-8 text-xs gap-1"
                >
                  <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" /> Pulihkan AFCE
                </Button>
              </div>
            ))}
          </Card>
        )}
      </div>
    );
  }

  const matchedTier = findMatchingApprovalTier(activeAfce.value, approvalMatrix);
  const fallbackLevels = matchedTier
    ? generateMatrixLevelsFromTier(matchedTier, activeAfce.id, activeAfce.status)
    : [];

  const computedMatrixLevels: AFCEApprovalLevelItem[] =
    activeAfce.approvalMatrixLevels && activeAfce.approvalMatrixLevels.length > 0
      ? activeAfce.approvalMatrixLevels
      : fallbackLevels;

  const afce = {
    ...activeAfce,
    approvalMatrixLevels: computedMatrixLevels,
  };

  const isOutOfSync = isAfceLevelsOutOfSync(afce, approvalMatrix);
  const sapEvidenceValue = afce.sapScreenshotPlaceholder?.trim();
  const isSapEvidenceUrl =
    !!sapEvidenceValue &&
    (sapEvidenceValue.startsWith("https://") || sapEvidenceValue.startsWith("/api/files/"));

  const handleRequestApproval = async (note: string, successMessage: string) => {
    setIsProcessing(true);
    try {
      const ok = await submitAfceApproval(afce.id, note);
      if (ok) {
        toast.success(successMessage);
      }
    } finally {
      setIsProcessing(false);
    }
  };

  const handleConfirmArchive = async () => {
    setIsProcessing(true);
    try {
      const ok = await softDeleteAfce(afce.id);
      if (ok) {
        setArchiveConfirmOpen(false);
      }
    } finally {
      setIsProcessing(false);
    }
  };

  const openAction = (act: "Approve" | "Revise" | "Reject", targetLevel?: AFCEApprovalLevelItem) => {
    if (!canApproveAfce) return;
    setDialogAction(act);
    setSelectedTargetLevel(targetLevel);
    setActionDialogOpen(true);
  };

  const matrixColumns: CompactColumn<ApprovalMatrixRule>[] = [
    {
      key: "tier",
      header: "Batasan nilai AFCE",
      accessor: (tier) => (
        <span className="font-medium text-xs text-ink-primary">{tier.tierName}</span>
      ),
    },
    {
      key: "levels",
      header: "Jenjang penyetuju",
      accessor: (tier) => (
        <span className="text-xs font-mono text-ink-secondary">
          {tier.levels
            .filter(Boolean)
            .map((code) => APPROVAL_LEVEL_LABELS[code as ApprovalLevel] || code)
            .join(" > ") || "-"}
        </span>
      ),
    },
    {
      key: "applicable",
      header: "Status berlaku",
      accessor: (tier) => {
        const isApplicable = matchedTier
          ? tier.id === matchedTier.id
          : afce.value >= tier.minValue && afce.value <= tier.maxValue;
        return isApplicable ? (
          <StatusPill status="Matriks berlaku" tone="success" size="sm" />
        ) : (
          <span className="text-[11px] text-ink-muted">-</span>
        );
      },
    },
  ];

  const historyColumns: CompactColumn<AFCEApprovalRecord>[] = [
    {
      key: "approver",
      header: "Pejabat dan peran",
      accessor: (rec) => (
        <div>
          <div className="font-semibold text-xs text-ink-primary">{rec.approverName}</div>
          <div className="text-[11px] text-ink-muted">
            {rec.approverJabatan || rec.approverRole}
          </div>
        </div>
      ),
    },
    {
      key: "action",
      header: "Tindakan",
      accessor: (rec) => {
        const actionLabel =
          rec.action === "Approve"
            ? "Disetujui"
            : rec.action === "Revise"
            ? "Minta revisi"
            : rec.action === "Reject"
            ? "Ditolak"
            : rec.action === "Submit"
            ? "Pengajuan"
            : rec.action;
        return (
          <StatusPill
            status={rec.action}
            label={actionLabel}
            tone={
              rec.action === "Approve"
                ? "success"
                : rec.action === "Revise"
                ? "warning"
                : rec.action === "Reject"
                ? "danger"
                : "info"
            }
            size="sm"
          />
        );
      },
    },
    {
      key: "date",
      header: "Tanggal",
      numeric: true,
      accessor: (rec) => (
        <span className="font-mono tabular-nums text-xs text-ink-secondary">
          {formatIDDate(rec.approvalDate || rec.timestamp.split(" ")[0])}
        </span>
      ),
    },
    {
      key: "note",
      header: "Catatan",
      accessor: (rec) => (
        <span className="text-xs text-ink-primary">{rec.note || "-"}</span>
      ),
    },
    {
      key: "sapDoc",
      header: "Referensi dokumen SAP",
      accessor: (rec) => (
        <span className="font-mono tabular-nums text-xs text-ink-secondary">
          {rec.sapDocNumber || afce.sapDocNumber || "-"}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      {/* Header Dokumen AFCE */}
      <Card className="p-5 bg-surface border-line">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono tabular-nums text-xs font-semibold text-ink-primary bg-sidebar border border-line-subtle px-2 py-0.5 rounded">
                {afce.afceNumber}
              </span>
              <StatusPill status={afce.status} />
              <span className="text-xs text-ink-muted">/</span>
              <span className="text-xs font-mono tabular-nums text-ink-secondary">
                SAP Ref: {afce.sapDocNumber || "-"}
              </span>
            </div>

            <p className="text-2xl font-bold tracking-tight text-ink-primary font-mono tabular-nums">
              <CurrencyText value={afce.value} />
            </p>

            <div className="flex flex-wrap items-center gap-3 text-xs text-ink-secondary pt-0.5 tabular-nums">
              <span>
                Penyetuju saat ini:{" "}
                <strong className="text-ink-primary">{afce.currentApproverRole}</strong> (Level{" "}
                {afce.currentLevel} dari {afce.requiredLevels || computedMatrixLevels.length})
              </span>
              {afce.submittedAt && (
                <span>
                  / Diajukan:{" "}
                  <strong className="font-mono tabular-nums text-ink-primary">
                    {formatIDDate(afce.submittedAt)}
                  </strong>
                </span>
              )}
              {afce.approvedAt && (
                <span className="text-status-success-text font-semibold">
                  / Disetujui:{" "}
                  <strong className="font-mono tabular-nums">{formatIDDate(afce.approvedAt)}</strong>
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {afce.status === "Rejected" && canEditProjects && (
              <Button
                size="sm"
                onClick={() => setCreateDialogOpen(true)}
                className="h-9 gap-1.5 text-xs font-semibold"
              >
                <FilePlus2 className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" /> Ajukan AFCE baru
              </Button>
            )}

            {canEditProjects && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => setEditDialogOpen(true)}
                className="h-9 gap-1.5 text-xs"
              >
                <FileEdit className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" /> Ubah dokumen AFCE
              </Button>
            )}

            {afce.status === "Draft" && canEditProjects && (
              <Button
                size="sm"
                disabled={isProcessing}
                onClick={() =>
                  void handleRequestApproval(
                    "Pengajuan persetujuan AFCE oleh tim teknis kebun.",
                    "Pengajuan persetujuan AFCE sudah dikirim."
                  )
                }
                className="h-9 gap-1.5 text-xs font-semibold"
              >
                <Send className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" /> Ajukan persetujuan AFCE
              </Button>
            )}

            {afce.status === "Need Revision" && canEditProjects && (
              <Button
                size="sm"
                disabled={isProcessing}
                onClick={() =>
                  void handleRequestApproval(
                    "Pengajuan ulang dokumen AFCE setelah perbaikan.",
                    "Dokumen AFCE sudah diajukan ulang untuk persetujuan."
                  )
                }
                className="h-9 gap-1.5 text-xs border border-status-warning-border bg-status-warning-bg text-status-warning-text hover:bg-status-warning-bg/80 font-semibold"
              >
                <Send className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" /> Ajukan ulang persetujuan
              </Button>
            )}

            {afce.status === "Pending Approval" && canApproveAfce && (
              <>
                <Button
                  size="sm"
                  onClick={() => openAction("Approve")}
                  className="h-9 gap-1 text-xs font-semibold"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" /> Setujui AFCE
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => openAction("Revise")}
                  className="h-9 gap-1 text-xs text-status-warning-text border-status-warning-border hover:bg-status-warning-bg"
                >
                  Minta revisi
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => openAction("Reject")}
                  className="h-9 gap-1 text-xs text-status-danger-text border-status-danger-border hover:bg-status-danger-bg"
                >
                  Tolak
                </Button>
              </>
            )}

            {afce.status === "Pending Approval" && !canApproveAfce && (
              <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-status-warning-bg text-status-warning-text border border-status-warning-border text-xs font-medium">
                <FileText className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                <span>
                  Menunggu persetujuan: <strong>{afce.currentApproverRole}</strong>
                </span>
              </div>
            )}

            {afce.status === "Approved" && (
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-status-success-bg text-status-success-text border border-status-success-border text-xs font-semibold">
                <CheckCircle2 className="w-4 h-4 text-status-success-dot" strokeWidth={1.75} aria-hidden="true" />
                <span>AFCE disetujui penuh</span>
              </div>
            )}

            {canEditProjects && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setArchiveConfirmOpen(true)}
                className="h-9 text-xs gap-1 text-ink-muted hover:text-status-danger-text hover:bg-status-danger-bg"
              >
                <Archive className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" /> Arsipkan
              </Button>
            )}
          </div>
        </div>
      </Card>

      {/* Banner Cabang Paralel Pasca Persetujuan */}
      {afce.status === "Approved" && (
        <Card className="border-brand-border bg-brand-subtle p-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-brand-subtle-text shrink-0" strokeWidth={1.75} aria-hidden="true" />
                <h3 className="text-sm font-bold text-ink-primary">
                  AFCE disetujui dan jalur pengadaan terbuka
                </h3>
              </div>
              <p className="text-xs text-ink-secondary">
                Anggaran sudah disetujui. Lanjutkan pencatatan pada jalur barang (PR dan PO) atau jalur jasa dan pelaksanaan fisik.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Button
                asChild
                size="sm"
                className="h-9 gap-1.5 text-xs font-semibold"
              >
                <Link href={`/workspace/${projectId}/procurement?track=barang`}>
                  <Package className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" /> Buka pengadaan barang dan jasa
                </Link>
              </Button>
              <Button
                asChild
                size="sm"
                variant="outline"
                className="h-9 gap-1.5 text-xs border-brand-border bg-surface text-brand-subtle-text hover:bg-surface-hover"
              >
                <Link href={`/workspace/${projectId}/execution?tab=progress`}>
                  <TrendingUp className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" /> Buka pelaksanaan proyek
                </Link>
              </Button>
            </div>
          </div>
        </Card>
      )}

      {/* Peringatan Matriks Out-of-Sync */}
      {isOutOfSync && canEditProjects && (
        <div className="p-3.5 rounded-lg border border-status-warning-border bg-status-warning-bg flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-status-warning-text">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span>
              Jenjang persetujuan AFCE belum sesuai dengan master data matriks SOP terbaru untuk nilai{" "}
              <strong className="tabular-nums">{formatIDR(afce.value)}</strong>.
            </span>
          </div>
          <Button
            size="sm"
            isLoading={isSyncingMatrix}
            disabled={isSyncingMatrix}
            onClick={() => void handleSyncMatrix(afce.id)}
            className="h-9 text-xs border border-status-warning-border bg-status-warning-bg text-status-warning-text hover:bg-status-warning-bg/80 font-semibold shrink-0 gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" /> Sinkronkan matriks SOP
          </Button>
        </div>
      )}

      {/* Visual Stepper Persetujuan Berjenjang */}
      <AFCEStepper
        afce={afce}
        projectCode={project.code}
        projectName={project.name}
        onOpenActionDialog={
          canApproveAfce ? (level, act) => openAction(act, level) : undefined
        }
      />

      {/* Panel Aksi Otorisasi Aktif (hanya untuk Approver / Admin) */}
      {afce.status === "Pending Approval" && canApproveAfce && (
        <Card className="border-status-warning-border bg-status-warning-bg p-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-status-warning-text" strokeWidth={1.75} aria-hidden="true" />
                <h3 className="text-sm font-bold text-ink-primary">
                  Catat hasil persetujuan SAP (Level {afce.currentLevel}:{" "}
                  {afce.currentApproverRole})
                </h3>
              </div>
              <p className="text-xs text-ink-secondary">
                Catat keputusan persetujuan setelah dokumen ditandatangani di SAP.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Button
                size="sm"
                onClick={() => openAction("Approve")}
                className="h-9 gap-1.5 text-xs font-semibold"
              >
                <CheckCircle2 className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" /> Setujui AFCE
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => openAction("Revise")}
                className="h-9 gap-1 text-xs bg-surface text-status-warning-text border-status-warning-border hover:bg-surface-hover"
              >
                Minta revisi
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => openAction("Reject")}
                className="h-9 gap-1 text-xs bg-surface text-status-danger-text border-status-danger-border hover:bg-surface-hover"
              >
                Tolak
              </Button>
            </div>
          </div>
        </Card>
      )}

      {/* Referensi Matriks SOP */}
      <Card className="border-line bg-surface overflow-hidden">
        <CardHeader className="pb-3 border-b border-line-subtle flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-brand-subtle-text" strokeWidth={1.75} aria-hidden="true" />
            <CardTitle className="text-sm font-semibold text-ink-primary">
              Matriks tingkat persetujuan SOP
            </CardTitle>
          </div>
          {canEditProjects && (
            <div className="flex items-center gap-2">
              {isOutOfSync && (
                <StatusPill status="Belum sinkron" tone="warning" size="sm" />
              )}
              <Button
                size="sm"
                variant="outline"
                isLoading={isSyncingMatrix}
                disabled={isSyncingMatrix}
                onClick={() => void handleSyncMatrix(afce.id)}
                className="h-8 text-xs gap-1.5 border-brand-border text-brand-subtle-text hover:bg-brand-subtle"
              >
                <RefreshCw className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" /> Sinkronkan matriks SOP
              </Button>
            </div>
          )}
        </CardHeader>
        <CardContent className="p-0">
          <CompactTable
            columns={matrixColumns}
            data={approvalMatrix}
            keyExtractor={(tier) => tier.id}
            getRowClassName={(tier) =>
              afce.value >= tier.minValue && afce.value <= tier.maxValue
                ? "bg-brand-subtle font-medium"
                : undefined
            }
            emptyState={{
              title: "Belum ada matriks persetujuan SOP",
              description: "Atur batas nilai persetujuan AFCE di menu Master data matriks persetujuan.",
            }}
            className="border-0 rounded-none"
          />
        </CardContent>
      </Card>

      {/* Riwayat Persetujuan & Bukti Otorisasi SAP */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2">
          <Card className="border-line bg-surface overflow-hidden">
            <CardHeader className="pb-3 border-b border-line-subtle flex flex-row items-center justify-between">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-brand-subtle-text" strokeWidth={1.75} aria-hidden="true" />
                <CardTitle className="text-sm font-semibold text-ink-primary">
                  Riwayat persetujuan AFCE
                </CardTitle>
              </div>
              <span className="text-xs text-ink-secondary font-mono tabular-nums">
                {afce.history.length} catatan
              </span>
            </CardHeader>
            <CardContent className="p-0">
              <CompactTable
                columns={historyColumns}
                data={afce.history}
                keyExtractor={(rec) => rec.id}
                emptyState={{
                  title: "Belum ada riwayat persetujuan",
                  description: "Riwayat pencatatan persetujuan untuk dokumen AFCE ini akan muncul di sini.",
                }}
                className="border-0 rounded-none"
              />
            </CardContent>
          </Card>
        </div>

        <div>
          <Card className="border-line bg-surface p-4 space-y-3">
            <h3 className="text-xs font-semibold text-ink-primary uppercase tracking-wider flex items-center justify-between">
              <span>Lampiran bukti SAP AFCE</span>
              <FileText className="w-4 h-4 text-brand-subtle-text" strokeWidth={1.75} aria-hidden="true" />
            </h3>

            {sapEvidenceValue ? (
              <div className="rounded-lg border border-line-subtle bg-sidebar p-3 space-y-2 text-xs">
                <p className="text-[11px] text-ink-secondary">
                  Bukti dokumen persetujuan SAP ERP yang tersimpan:
                </p>
                <AttachmentPreview
                  filename={sapEvidenceValue}
                  fileUrl={isSapEvidenceUrl ? sapEvidenceValue : undefined}
                  title={`Bukti Persetujuan SAP ${afce.afceNumber}`}
                  description={`Ref SAP: ${afce.sapDocNumber || "-"}`}
                  docNumber={afce.sapDocNumber || afce.afceNumber}
                />
              </div>
            ) : (
              <EmptyState
                compact
                title="Belum ada bukti persetujuan SAP"
                description="Unggah lampiran bukti melalui tombol Ubah dokumen AFCE atau saat mencatat persetujuan."
                icon={<FileText className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />}
              />
            )}

            {archivedAfces.length > 0 && canEditProjects && (
              <div className="pt-2 border-t border-line-subtle space-y-2">
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setShowArchived((s) => !s)}
                  className="w-full h-8 text-xs justify-between"
                >
                  <span>Arsip AFCE terhapus ({archivedAfces.length})</span>
                  <span>{showArchived ? "Tutup" : "Lihat"}</span>
                </Button>
                {showArchived &&
                  archivedAfces.map((arch) => (
                    <div
                      key={arch.id}
                      className="flex items-center justify-between p-2 rounded border border-line-subtle bg-sidebar text-xs"
                    >
                      <span className="font-mono tabular-nums font-semibold text-ink-primary">
                        {arch.afceNumber}
                      </span>
                      <Button
                        size="sm"
                        variant="outline"
                        isLoading={restoringAfceId === arch.id}
                        disabled={restoringAfceId !== null}
                        onClick={() => void handleRestoreAfce(arch.id)}
                        className="h-7 text-[11px] gap-1"
                      >
                        <RotateCcw className="w-3 h-3" strokeWidth={1.75} aria-hidden="true" /> Pulihkan
                      </Button>
                    </div>
                  ))}
              </div>
            )}
          </Card>
        </div>
      </div>

      {/* Dialog Konfirmasi Arsip AFCE */}
      <Dialog open={archiveConfirmOpen} onOpenChange={setArchiveConfirmOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-sm font-semibold">Arsipkan dokumen AFCE</DialogTitle>
            <DialogDescription className="text-xs pt-1">
              Dokumen <strong className="font-mono">{afce.afceNumber}</strong> akan dipindahkan ke arsip terhapus. Anda masih bisa memulihkannya kapan saja.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isProcessing}
              onClick={() => setArchiveConfirmOpen(false)}
              className="h-9 text-xs"
            >
              Batal
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              disabled={isProcessing}
              onClick={handleConfirmArchive}
              className="h-9 text-xs"
            >
              {isProcessing ? "Mengarsipkan..." : "Arsipkan AFCE"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AFCEActionDialog
        open={actionDialogOpen}
        onOpenChange={setActionDialogOpen}
        afce={afce}
        targetLevelItem={selectedTargetLevel}
        initialAction={dialogAction}
      />

      <AFCEEditDialog
        open={editDialogOpen}
        onOpenChange={setEditDialogOpen}
        afce={afce}
      />

      <AFCECreateDialog
        open={createDialogOpen}
        onOpenChange={setCreateDialogOpen}
        project={project}
      />
    </div>
  );
}
