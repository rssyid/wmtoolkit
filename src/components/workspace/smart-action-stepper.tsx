"use client";

import React from "react";
import Link from "next/link";
import {
  ShieldCheck,
  Send,
  ShoppingCart,
  Briefcase,
  TrendingUp,
  CheckCircle2,
  AlertCircle,
  Clock,
  ArrowRight,
  ClipboardCheck,
  FileCheck2,
  Layers,
  PackageCheck,
  Check,
  ArrowRightCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import {
  Project,
  AFCEDocument,
  PurchaseRequisition,
  PurchaseOrder,
  USPKItem,
  TechnicalEvaluation,
  SPKContract,
  VendorEvaluation,
} from "@/types";

interface SmartActionStepperProps {
  project: Project;
  afce?: AFCEDocument;
  prs: PurchaseRequisition[];
  pos: PurchaseOrder[];
  vendorEvaluations: VendorEvaluation[];
  uspks: USPKItem[];
  technicalEvaluations: TechnicalEvaluation[];
  spkContracts: SPKContract[];
  onSubmitDraftAfce?: () => void;
  onOpenAfceAction?: () => void;
  onOpenAfceEdit?: () => void;
  onOpenCreateAfce?: () => void;
  onOpenCloseProject?: () => void;
  onOpenPrDialog?: () => void;
  onOpenVendorEvalDialog?: (pr: PurchaseRequisition) => void;
  onOpenPoDialog?: (preselectedPrId?: string) => void;
  onOpenUspkDialog?: () => void;
  onOpenTechEvalDialog?: (uspk: USPKItem) => void;
  onOpenSpkDialog?: (uspkId?: string) => void;
  onOpenProgressDialog?: () => void;
  canApproveAfce?: boolean;
  canEditProjects?: boolean;
  isViewerOnly?: boolean;
}

export function SmartActionStepper({
  project,
  afce,
  prs,
  pos,
  vendorEvaluations,
  uspks,
  technicalEvaluations,
  spkContracts,
  onSubmitDraftAfce,
  onOpenAfceAction,
  onOpenAfceEdit,
  onOpenCreateAfce,
  onOpenCloseProject,
  onOpenPrDialog,
  onOpenVendorEvalDialog,
  onOpenPoDialog,
  onOpenUspkDialog,
  onOpenTechEvalDialog,
  onOpenSpkDialog,
  onOpenProgressDialog,
  canApproveAfce = true,
  canEditProjects = true,
  isViewerOnly = false,
}: SmartActionStepperProps) {
  // 1. Analyze Lifecycle Stages
  const isAfceApproved = project.afceStatus === "Approved";
  const hasPrOrUspk = prs.length > 0 || uspks.length > 0;
  const hasPoOrSpk = pos.length > 0 || spkContracts.length > 0;
  const isPhysicalProgressStarted = project.progress > 0;
  const isCompleted = project.status === "Completed";

  // Lifecycle steps
  const steps = [
    {
      id: "init",
      title: "Inisiasi proyek",
      desc: "Data teknis dan anggaran",
      status: "done",
    },
    {
      id: "afce",
      title: "Persetujuan AFCE",
      desc: isAfceApproved
        ? "Disetujui SAP"
        : project.afceStatus === "Pending Approval"
        ? `Menunggu (${afce?.currentApproverRole || "penyetuju"})`
        : project.afceStatus === "Draft"
        ? "Draf pengajuan"
        : project.afceStatus,
      status: isAfceApproved
        ? "done"
        : project.afceStatus === "Pending Approval" || project.afceStatus === "Draft"
        ? "current"
        : "warning",
    },
    {
      id: "procurement",
      title: "Pengadaan dan kontrak",
      desc: hasPoOrSpk
        ? `${pos.length} PO / ${spkContracts.length} SPK`
        : hasPrOrUspk
        ? "Proses evaluasi"
        : isAfceApproved
        ? "Siap dimulai"
        : "Menunggu AFCE",
      status: hasPoOrSpk
        ? "done"
        : hasPrOrUspk
        ? "current"
        : isAfceApproved
        ? "ready"
        : "waiting",
    },
    {
      id: "execution",
      title: "Pelaksanaan lapangan",
      desc: isCompleted
        ? "Fisik 100% selesai"
        : isPhysicalProgressStarted
        ? `Progres: ${project.progress}%`
        : hasPoOrSpk
        ? "Siap dilaksanakan"
        : "Menunggu kontrak",
      status: isCompleted
        ? "done"
        : isPhysicalProgressStarted
        ? "current"
        : hasPoOrSpk
        ? "ready"
        : "waiting",
    },
    {
      id: "closing",
      title: "Serah terima (BAST)",
      desc: isCompleted ? "Proyek selesai" : "Evaluasi akhir",
      status: isCompleted ? "done" : "waiting",
    },
  ];

  // 2. Determine Next Action Recommendation
  let recommendation: {
    badge: string;
    badgeVariant: "default" | "secondary" | "destructive" | "outline";
    title: string;
    description: string;
    primaryActionLabel?: string;
    onPrimaryAction?: () => void;
    secondaryActionLabel?: string;
    onSecondaryAction?: () => void;
    icon: React.ReactNode;
  } | null = null;

  if (project.afceStatus === "Draft") {
    recommendation = {
      badge: "Langkah 1: Pengajuan AFCE",
      badgeVariant: "default",
      title: "Dokumen AFCE masih berstatus draf",
      description:
        "Ajukan dokumen AFCE ke alur persetujuan berjenjang sesuai batas nilai anggaran SAP.",
      primaryActionLabel: canEditProjects ? "Ajukan AFCE" : undefined,
      onPrimaryAction: canEditProjects ? (onSubmitDraftAfce || onOpenAfceAction) : undefined,
      icon: <Send className="w-5 h-5 text-status-info-text" strokeWidth={1.75} aria-hidden="true" />,
    };
  } else if (project.afceStatus === "Pending Approval") {
    recommendation = {
      badge: "Menunggu persetujuan",
      badgeVariant: "default",
      title: `Menunggu persetujuan ${afce?.currentApproverRole || "penyetuju SAP"}`,
      description:
        "Catat hasil persetujuan dan nomor referensi SAP setelah dokumen ditandatangani pejabat berwenang.",
      primaryActionLabel: canApproveAfce
        ? `Catat persetujuan SAP (${afce?.currentApproverRole || "penyetuju"})`
        : undefined,
      onPrimaryAction: canApproveAfce ? onOpenAfceAction : undefined,
      icon: <ShieldCheck className="w-5 h-5 text-status-warning-text" strokeWidth={1.75} aria-hidden="true" />,
    };
  } else if (project.afceStatus === "Need Revision") {
    recommendation = {
      badge: "Perlu revisi",
      badgeVariant: "destructive",
      title: "Dokumen AFCE perlu diperbaiki",
      description:
        "Pejabat penyetuju meminta perbaikan data teknis atau anggaran sebelum AFCE diajukan ulang.",
      primaryActionLabel: canEditProjects ? "Perbaiki data AFCE" : undefined,
      onPrimaryAction: canEditProjects ? (onOpenAfceEdit || onOpenAfceAction) : undefined,
      icon: <AlertCircle className="w-5 h-5 text-status-danger-text" strokeWidth={1.75} aria-hidden="true" />,
    };
  } else if (project.afceStatus === "Rejected" || !afce) {
    recommendation = {
      badge: project.afceStatus === "Rejected" ? "AFCE ditolak" : "Belum ada AFCE aktif",
      badgeVariant: "destructive",
      title:
        project.afceStatus === "Rejected"
          ? "Dokumen AFCE sebelumnya ditolak"
          : "Dokumen AFCE aktif belum tersedia",
      description:
        "Pengadaan barang atau jasa dan pencatatan progres fisik belum bisa dibuka. Buat pengajuan AFCE baru terlebih dahulu.",
      primaryActionLabel: canEditProjects && onOpenCreateAfce ? "Buat dokumen AFCE baru" : undefined,
      onPrimaryAction: canEditProjects ? onOpenCreateAfce : undefined,
      icon: <AlertCircle className="w-5 h-5 text-status-danger-text" strokeWidth={1.75} aria-hidden="true" />,
    };
  } else if (isAfceApproved && prs.length === 0 && uspks.length === 0) {
    recommendation = {
      badge: "Langkah 2: Mulai pengadaan",
      badgeVariant: "default",
      title: "AFCE disetujui, anggaran siap digunakan",
      description:
        "Mulai alur pengadaan sesuai kebutuhan proyek: pengadaan barang (PR) atau pekerjaan jasa (USPK).",
      primaryActionLabel: canEditProjects ? "Buat PR (jalur barang)" : undefined,
      onPrimaryAction: canEditProjects ? onOpenPrDialog : undefined,
      secondaryActionLabel: canEditProjects ? "Buat USPK (jalur jasa)" : undefined,
      onSecondaryAction: canEditProjects ? onOpenUspkDialog : undefined,
      icon: <ShoppingCart className="w-5 h-5 text-brand-subtle-text" strokeWidth={1.75} aria-hidden="true" />,
    };
  } else {
    // Check pending vendor evaluation on PR
    const prNeedingEval = prs.find(
      (pr) => !vendorEvaluations.some((ve) => ve.prId === pr.id)
    );
    // Check recommended eval without PO
    const recommendedEvalWithoutPo = vendorEvaluations.find(
      (ve) =>
        ve.result === "RECOMMENDED" &&
        !pos.some((po) => po.relatedPrId === ve.prId)
    );
    // Check pending tech eval on USPK
    const uspkNeedingEval = uspks.find(
      (u) => !technicalEvaluations.some((te) => te.uspkId === u.id)
    );
    // Check recommended tech eval without SPK
    const recommendedTechEvalWithoutSpk = technicalEvaluations.find(
      (te) =>
        te.result === "RECOMMENDED" &&
        !spkContracts.some((s) => s.uspkId === te.uspkId)
    );

    if (prNeedingEval) {
      recommendation = {
        badge: "Perlu evaluasi vendor",
        badgeVariant: "default",
        title: `PR ${prNeedingEval.prNumber} menunggu evaluasi vendor`,
        description:
          "Catat hasil evaluasi harga dan spesifikasi vendor sebelum menerbitkan PO.",
        primaryActionLabel: canEditProjects ? "Catat evaluasi vendor" : undefined,
        onPrimaryAction: canEditProjects && onOpenVendorEvalDialog
          ? () => onOpenVendorEvalDialog(prNeedingEval)
          : undefined,
        icon: <ClipboardCheck className="w-5 h-5 text-status-info-text" strokeWidth={1.75} aria-hidden="true" />,
      };
    } else if (recommendedEvalWithoutPo) {
      recommendation = {
        badge: "Siap terbitkan PO",
        badgeVariant: "default",
        title: `Evaluasi selesai untuk ${recommendedEvalWithoutPo.supplierName}`,
        description:
          "Vendor sudah direkomendasikan. Terbitkan PO untuk pengadaan material.",
        primaryActionLabel: canEditProjects ? "Terbitkan PO" : undefined,
        onPrimaryAction: canEditProjects
          ? () => {
              if (onOpenPoDialog) onOpenPoDialog(recommendedEvalWithoutPo.prId);
            }
          : undefined,
        icon: <ShoppingCart className="w-5 h-5 text-brand-subtle-text" strokeWidth={1.75} aria-hidden="true" />,
      };
    } else if (uspkNeedingEval) {
      recommendation = {
        badge: "Perlu evaluasi teknis",
        badgeVariant: "default",
        title: `USPK ${uspkNeedingEval.uspkNumber} menunggu evaluasi teknis`,
        description:
          "Catat hasil evaluasi teknis, metode kerja, dan kapasitas kontraktor.",
        primaryActionLabel: canEditProjects ? "Catat evaluasi teknis" : undefined,
        onPrimaryAction: canEditProjects && onOpenTechEvalDialog
          ? () => onOpenTechEvalDialog(uspkNeedingEval)
          : undefined,
        icon: <ClipboardCheck className="w-5 h-5 text-status-info-text" strokeWidth={1.75} aria-hidden="true" />,
      };
    } else if (recommendedTechEvalWithoutSpk) {
      recommendation = {
        badge: "Siap terbitkan SPK",
        badgeVariant: "default",
        title: "Evaluasi teknis selesai, kontraktor siap kontrak SPK",
        description:
          "Terbitkan SPK agar kontraktor bisa memulai pekerjaan di lapangan.",
        primaryActionLabel: canEditProjects ? "Terbitkan SPK" : undefined,
        onPrimaryAction: canEditProjects
          ? () => {
              if (onOpenSpkDialog) onOpenSpkDialog(recommendedTechEvalWithoutSpk.uspkId);
            }
          : undefined,
        icon: <FileCheck2 className="w-5 h-5 text-brand-subtle-text" strokeWidth={1.75} aria-hidden="true" />,
      };
    } else if (project.progress >= 100 && project.status !== "Completed") {
      recommendation = {
        badge: "Siap penutupan proyek",
        badgeVariant: "default",
        title: "Capaian pekerjaan fisik sudah 100%",
        description:
          "Periksa kelengkapan BAST barang, penutupan SPK atau PHO/FHO, dan tanggal selesai aktual sebelum menutup proyek.",
        primaryActionLabel: onOpenCloseProject ? "Periksa dan tutup proyek" : undefined,
        onPrimaryAction: onOpenCloseProject,
        icon: <PackageCheck className="w-5 h-5 text-brand-subtle-text" strokeWidth={1.75} aria-hidden="true" />,
      };
    } else if (!isCompleted) {
      recommendation = {
        badge: "Pelaksanaan berjalan",
        badgeVariant: "default",
        title: `Pekerjaan fisik sedang berjalan (progres ${project.progress}%)`,
        description:
          "Pantau realisasi Kurva-S dan catat progres fisik harian atau mingguan beserta foto lapangan.",
        primaryActionLabel: "Catat progres lapangan",
        onPrimaryAction: onOpenProgressDialog,
        icon: <TrendingUp className="w-5 h-5 text-brand-subtle-text" strokeWidth={1.75} aria-hidden="true" />,
      };
    } else {
      recommendation = {
        badge: "Proyek selesai",
        badgeVariant: "default",
        title: "Semua item pekerjaan sudah mencapai 100%",
        description:
          "Pekerjaan fisik sudah selesai. Pastikan seluruh BAST dan penutupan kontrak SPK sudah terdokumentasi.",
        primaryActionLabel: undefined,
        icon: <PackageCheck className="w-5 h-5 text-brand-subtle-text" strokeWidth={1.75} aria-hidden="true" />,
      };
    }
  }

  return (
    <div className="space-y-3">
      {/* 1. Horizontal Lifecycle Timeline Bar */}
      <Card className="p-3.5 border-line bg-surface">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-semibold text-ink-primary flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5 text-brand-subtle-text" strokeWidth={1.75} aria-hidden="true" />
            Tahapan proyek
          </span>
          <span className="text-[11px] text-ink-muted font-mono tabular-nums">
            Status saat ini: <strong className="text-ink-primary">{project.status}</strong>
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-1">
          {steps.map((st, idx) => {
            const isDone = st.status === "done";
            const isCurrent = st.status === "current";
            const isReady = st.status === "ready";
            const isWarn = st.status === "warning";

            return (
              <div
                key={st.id}
                className={cn(
                  "p-2 rounded-md border text-xs transition-colors duration-150 relative",
                  isDone
                    ? "bg-status-success-bg border-status-success-border text-status-success-text"
                    : isCurrent
                    ? "bg-status-warning-bg border-status-warning-border text-status-warning-text"
                    : isReady
                    ? "bg-status-info-bg border-status-info-border text-status-info-text"
                    : isWarn
                    ? "bg-status-danger-bg border-status-danger-border text-status-danger-text"
                    : "bg-sidebar border-line-subtle text-ink-secondary"
                )}
              >
                <div className="flex items-center gap-1.5 font-semibold text-[11px] mb-0.5">
                  <span
                    className={cn(
                      "w-4 h-4 rounded-full flex items-center justify-center text-[9px] font-bold shrink-0 tabular-nums",
                      isDone
                        ? "border border-status-success-border bg-status-success-bg text-status-success-text"
                        : isCurrent
                        ? "border border-status-warning-border bg-status-warning-bg text-status-warning-text"
                        : isReady
                        ? "border border-status-info-border bg-status-info-bg text-status-info-text"
                        : isWarn
                        ? "border border-status-danger-border bg-status-danger-bg text-status-danger-text"
                        : "bg-surface-active text-ink-primary"
                    )}
                  >
                    {isDone ? <Check className="w-2.5 h-2.5 stroke-[3]" aria-hidden="true" /> : idx + 1}
                  </span>
                  <span className="truncate">{st.title}</span>
                </div>
                <p className="text-[10px] text-ink-secondary line-clamp-1 pl-5">
                  {st.desc}
                </p>
              </div>
            );
          })}
        </div>
      </Card>

      {recommendation && (
        <div className="rounded-lg border border-brand-border bg-brand-subtle p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-md bg-surface border border-brand-border shrink-0 mt-0.5">
              {recommendation.icon}
            </div>
            <div className="space-y-0.5">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded bg-brand text-ink-on-accent">
                  {recommendation.badge}
                </span>
                <span className="text-xs font-bold text-ink-primary">
                  {recommendation.title}
                </span>
              </div>
              <p className="text-xs text-ink-secondary max-w-2xl leading-relaxed">
                {recommendation.description}
              </p>
            </div>
          </div>

          {!isViewerOnly && (recommendation.primaryActionLabel || recommendation.secondaryActionLabel) && (
            <div className="flex items-center gap-2 shrink-0 pl-11 md:pl-0">
              {recommendation.secondaryActionLabel && recommendation.onSecondaryAction && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={recommendation.onSecondaryAction}
                  className="h-9 text-xs gap-1.5"
                >
                  {recommendation.secondaryActionLabel}
                </Button>
              )}
              {recommendation.primaryActionLabel && recommendation.onPrimaryAction && (
                <Button
                  size="sm"
                  onClick={recommendation.onPrimaryAction}
                  className="h-9 text-xs gap-1.5 font-semibold"
                >
                  <ArrowRightCircle className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                  {recommendation.primaryActionLabel}
                </Button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
