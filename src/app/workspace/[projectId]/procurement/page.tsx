"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import {
  ShoppingCart,
  Briefcase,
  Plus,
  Truck,
  Layers,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  FileCheck2,
  BadgeCheck,
  Check,
  AlertTriangle,
  Archive,
  RotateCcw,
  PackageCheck,
  FileCheck,
  CheckCircle2,
  Building2,
  XCircle,
} from "lucide-react";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Switch } from "@/components/ui/switch";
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

import { PRRecordDialog } from "@/components/procurement/pr-record-dialog";
import { POCreateDialog } from "@/components/procurement/po-create-dialog";
import { VendorEvaluationDialog } from "@/components/procurement/vendor-evaluation-dialog";
import { GoodsHandoverDialog } from "@/components/procurement/goods-handover-dialog";
import { GRReceiptDialog } from "@/components/procurement/gr-receipt-dialog";
import { USPKCreateDialog } from "@/components/services/uspk-create-dialog";
import { TechnicalEvaluationDialog } from "@/components/services/technical-evaluation-dialog";
import { SPKCreateDialog } from "@/components/services/spk-create-dialog";

import { useAppState } from "@/context/app-state-context";
import { formatIDDate, formatIDR, calculateDaysBetween, cn } from "@/lib/utils";
import {
  GoodsHandover,
  GoodsReceipt,
  PurchaseRequisition,
  PurchaseOrder,
  TechnicalEvaluation,
  USPKItem,
  SPKContract,
  VendorEvaluation,
} from "@/types";
import { toast } from "sonner";

type ArchiveTarget =
  | { kind: "pr"; id: string; label: string }
  | { kind: "po"; id: string; label: string }
  | { kind: "uspk"; id: string; label: string }
  | { kind: "spk"; id: string; label: string };

function UnifiedProcurementHubContent() {
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const projectId = params?.projectId as string;

  const trackParam = searchParams?.get("track") === "jasa" ? "jasa" : "barang";
  const sectionParam = searchParams?.get("section") || "";

  const {
    projects,
    prs,
    pos,
    grs,
    goodsHandovers,
    vendorEvaluations,
    uspks,
    technicalEvaluations,
    spkContracts,
    updateSpkStatus,
    softDeletePr,
    restorePr,
    softDeletePo,
    restorePo,
    softDeleteUspk,
    restoreUspk,
    softDeleteSpk,
    restoreSpk,
    getSpkProgressSummary,
    canEditProjects,
  } = useAppState();

  const project = projects.find((p) => p.id === projectId);

  const [activeTrack, setActiveTrack] = useState<string>(trackParam);
  const [showArchived, setShowArchived] = useState(false);

  // Dialog jalur barang
  const [prDialogOpen, setPrDialogOpen] = useState(false);
  const [poDialogOpen, setPoDialogOpen] = useState(false);
  const [evalDialogOpen, setEvalDialogOpen] = useState(false);
  const [grDialogOpen, setGrDialogOpen] = useState(false);
  const [handoverDialogOpen, setHandoverDialogOpen] = useState(false);

  const [selectedPrForPo, setSelectedPrForPo] = useState<string | undefined>(undefined);
  const [selectedPrForEval, setSelectedPrForEval] = useState<PurchaseRequisition | null>(null);
  const [selectedPoForGr, setSelectedPoForGr] = useState<PurchaseOrder | null>(null);
  const [selectedPoForHandover, setSelectedPoForHandover] = useState<PurchaseOrder | null>(null);

  // Dialog jalur jasa
  const [uspkDialogOpen, setUspkDialogOpen] = useState(false);
  const [techEvalDialogOpen, setTechEvalDialogOpen] = useState(false);
  const [spkDialogOpen, setSpkDialogOpen] = useState(false);
  const [selectedUspkForEval, setSelectedUspkForEval] = useState<USPKItem | null>(null);
  const [selectedUspkForSpk, setSelectedUspkForSpk] = useState<USPKItem | null>(null);

  // Dialog konfirmasi status SPK & arsip
  const [spkStatusTarget, setSpkStatusTarget] = useState<{
    spk: SPKContract;
    nextStatus: "ACTIVE" | "CLOSED";
  } | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<ArchiveTarget | null>(null);
  const [isProcessingAction, setIsProcessingAction] = useState(false);

  // Expand state
  const [expandedPrIds, setExpandedPrIds] = useState<Record<string, boolean>>({});
  const [expandedPoIds, setExpandedPoIds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    setActiveTrack(trackParam);
  }, [trackParam]);

  useEffect(() => {
    if (!sectionParam) return;
    const targetId =
      sectionParam === "po"
        ? "section-po"
        : sectionParam === "gr"
        ? "section-gr"
        : sectionParam === "bast"
        ? "section-bast"
        : sectionParam === "eval"
        ? "section-tech-eval"
        : sectionParam === "spk"
        ? "section-spk"
        : "";
    if (!targetId) return;
    const timer = setTimeout(() => {
      document.getElementById(targetId)?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 100);
    return () => clearTimeout(timer);
  }, [sectionParam, activeTrack]);

  if (!project) return null;

  const isAfceApproved = project.afceStatus === "Approved";
  const canCreateProcurement = canEditProjects && isAfceApproved;

  const allProjectPrs = prs.filter((p) => p.projectId === projectId);
  const activePrs = allProjectPrs.filter((p) => !p.deletedAt);
  const archivedPrs = allProjectPrs.filter((p) => !!p.deletedAt);

  const allProjectPos = pos.filter((p) => p.projectId === projectId);
  const activePos = allProjectPos.filter((p) => !p.deletedAt);
  const archivedPos = allProjectPos.filter((p) => !!p.deletedAt);

  const projectVendorEvals = vendorEvaluations.filter((ve) =>
    activePrs.some((pr) => pr.id === ve.prId)
  );
  const projectGrs = grs.filter((g) => activePos.some((po) => po.id === g.poId));
  const projectHandovers = goodsHandovers.filter(
    (gh) => activePos.some((po) => po.id === gh.poId) || gh.projectId === projectId
  );

  const allProjectUspks = uspks.filter((u) => u.projectId === projectId);
  const activeUspks = allProjectUspks.filter((u) => !u.deletedAt);
  const archivedUspks = allProjectUspks.filter((u) => !!u.deletedAt);

  const projectTechEvals = technicalEvaluations.filter(
    (e) => e.projectId === projectId && activeUspks.some((u) => u.id === e.uspkId)
  );

  const allProjectSpks = spkContracts.filter((s) => s.projectId === projectId);
  const activeSpks = allProjectSpks.filter((s) => !s.deletedAt);
  const archivedSpks = allProjectSpks.filter((s) => !!s.deletedAt);

  const totalArchivedCount =
    archivedPrs.length + archivedPos.length + archivedUspks.length + archivedSpks.length;

  const totalPoValue = activePos.reduce((sum, p) => sum + (p.poValue || 0), 0);
  const totalSpkValue = activeSpks.reduce((sum, s) => sum + (s.value || 0), 0);

  const handleTrackChange = (nextTrack: string) => {
    setActiveTrack(nextTrack);
    router.replace(`/workspace/${projectId}/procurement?track=${nextTrack}`, {
      scroll: false,
    });
  };

  const handleConfirmArchive = async () => {
    if (!archiveTarget) return;
    setIsProcessingAction(true);
    try {
      let ok = false;
      if (archiveTarget.kind === "pr") ok = await softDeletePr(archiveTarget.id);
      if (archiveTarget.kind === "po") ok = await softDeletePo(archiveTarget.id);
      if (archiveTarget.kind === "uspk") ok = await softDeleteUspk(archiveTarget.id);
      if (archiveTarget.kind === "spk") ok = await softDeleteSpk(archiveTarget.id);
      if (ok) {
        setArchiveTarget(null);
      }
    } finally {
      setIsProcessingAction(false);
    }
  };

  const handleConfirmSpkStatus = async () => {
    if (!spkStatusTarget) return;
    setIsProcessingAction(true);
    try {
      const ok = await updateSpkStatus(spkStatusTarget.spk.id, spkStatusTarget.nextStatus);
      if (ok) {
        toast.success(
          spkStatusTarget.nextStatus === "CLOSED"
            ? `Kontrak ${spkStatusTarget.spk.spkNumber} berhasil ditutup.`
            : `Kontrak ${spkStatusTarget.spk.spkNumber} diaktifkan kembali.`
        );
        setSpkStatusTarget(null);
      }
    } finally {
      setIsProcessingAction(false);
    }
  };

  const handleCreatePoFromPr = (prId: string) => {
    const hasRecommended = vendorEvaluations.some(
      (ve) => ve.prId === prId && ve.result === "RECOMMENDED"
    );
    if (!hasRecommended) {
      toast.error(
        "PO hanya dapat diterbitkan untuk PR yang memiliki minimal satu Evaluasi Rekanan berstatus Direkomendasikan."
      );
      return;
    }
    setSelectedPrForPo(prId);
    setPoDialogOpen(true);
  };

  const handleCreateSpkFromUspk = (uspk: USPKItem) => {
    const hasRecommendedEval = technicalEvaluations.some(
      (te) => te.uspkId === uspk.id && te.result === "RECOMMENDED"
    );
    const hasActiveSpk = activeSpks.some((s) => s.uspkId === uspk.id);
    if (hasActiveSpk) {
      toast.error("USPK ini sudah memiliki kontrak SPK aktif (relasi 1:1).");
      return;
    }
    if (!hasRecommendedEval && uspk.status !== "APPROVED") {
      toast.error(
        "SPK hanya dapat diterbitkan setelah Evaluasi Teknis menyatakan Direkomendasikan atau USPK Disetujui."
      );
      return;
    }
    setSelectedUspkForSpk(uspk);
    setSpkDialogOpen(true);
  };

  const prColumns: CompactColumn<PurchaseRequisition>[] = [
    {
      key: "expand",
      header: "",
      width: "40px",
      accessor: (pr) => {
        const isExpanded = !!expandedPrIds[pr.id];
        return (
          <Button
            type="button"
            size="icon"
            variant="ghost"
            aria-label={
              isExpanded
                ? `Tutup detail PO untuk ${pr.prNumber}`
                : `Buka detail PO untuk ${pr.prNumber}`
            }
            onClick={() =>
              setExpandedPrIds((prev) => ({ ...prev, [pr.id]: !prev[pr.id] }))
            }
            className="h-8 w-8"
          >
            {isExpanded ? (
              <ChevronDown className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
            ) : (
              <ChevronRight className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
            )}
          </Button>
        );
      },
    },
    {
      key: "prNumber",
      header: "Nomor PR & SAP",
      accessor: (pr) => (
        <div>
          <div className="font-semibold text-xs text-ink-primary font-mono tabular-nums">
            {pr.prNumber}
          </div>
          <div className="text-[11px] text-ink-muted font-mono tabular-nums">
            SAP: {pr.sapPrNumber || "-"}
          </div>
        </div>
      ),
    },
    {
      key: "workItem",
      header: "Item Pekerjaan",
      accessor: (pr) => <span className="text-xs text-ink-primary">{pr.workItemName}</span>,
    },
    {
      key: "releaseDate",
      header: "Tgl Rilis",
      numeric: true,
      accessor: (pr) => (
        <div className="space-y-0.5 tabular-nums">
          <span className="text-xs font-mono text-ink-secondary block">
            {formatIDDate(pr.releaseDate)}
          </span>
          {pr.poDeadlineDate && (
            <span className="text-[11px] text-ink-muted block">
              Deadline PO: {formatIDDate(pr.poDeadlineDate)}
            </span>
          )}
        </div>
      ),
    },
    {
      key: "status",
      header: "Status",
      accessor: (pr) => <StatusPill status={pr.status} size="sm" />,
    },
    {
      key: "eval",
      header: "Evaluasi Rekanan",
      accessor: (pr) => {
        const prEvals = vendorEvaluations.filter((ve) => ve.prId === pr.id);
        const recommendedEval = prEvals.find((e) => e.result === "RECOMMENDED");
        if (prEvals.length === 0) {
          return <span className="text-[11px] text-ink-muted">Belum dievaluasi</span>;
        }
        return (
          <StatusPill
            status={
              recommendedEval
                ? recommendedEval.supplierName
                : `${prEvals.length} Evaluasi (Belum Layak)`
            }
            tone={recommendedEval ? "success" : "danger"}
            size="sm"
            showDot={false}
          />
        );
      },
    },
    {
      key: "linkedPos",
      header: "PO Terhubung",
      accessor: (pr) => {
        const linkedPos = activePos.filter((po) => po.relatedPrId === pr.id);
        return linkedPos.length > 0 ? (
          <span className="inline-flex items-center rounded bg-sidebar border border-line-subtle px-2 py-0.5 text-[11px] font-mono tabular-nums text-ink-primary font-medium">
            {linkedPos.length} PO
          </span>
        ) : (
          <span className="text-[11px] text-ink-muted">-</span>
        );
      },
    },
    {
      key: "actions",
      header: "Aksi",
      align: "right",
      accessor: (pr) => {
        if (!canEditProjects) return null;
        const linkedPos = activePos.filter((po) => po.relatedPrId === pr.id);
        const prEvals = vendorEvaluations.filter((ve) => ve.prId === pr.id);
        const recommendedEval = prEvals.find((e) => e.result === "RECOMMENDED");
        return (
          <div className="flex items-center justify-end gap-1.5">
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setSelectedPrForEval(pr);
                setEvalDialogOpen(true);
              }}
              className="h-8 text-xs px-2.5"
            >
              <ClipboardCheck className="w-3.5 h-3.5 mr-1" strokeWidth={1.75} aria-hidden="true" />
              Evaluasi
            </Button>
            <Button
              size="sm"
              disabled={!canCreateProcurement || !recommendedEval}
              title={
                !recommendedEval
                  ? "Lakukan Evaluasi Vendor (Direkomendasikan) sebelum menerbitkan PO"
                  : "Terbitkan PO dari PR ini"
              }
              onClick={() => handleCreatePoFromPr(pr.id)}
              className="h-8 text-xs px-2.5 font-medium"
            >
              <Plus className="w-3.5 h-3.5 mr-1" strokeWidth={1.75} aria-hidden="true" />
              Buat PO
            </Button>
            <Button
              size="icon"
              variant="ghost"
              aria-label={`Arsipkan PR ${pr.prNumber}`}
              disabled={linkedPos.length > 0}
              title={
                linkedPos.length > 0
                  ? "Arsipkan PO terhubung terlebih dahulu"
                  : "Arsipkan PR"
              }
              onClick={() =>
                setArchiveTarget({
                  kind: "pr",
                  id: pr.id,
                  label: `PR ${pr.prNumber}`,
                })
              }
              className="h-8 w-8 text-ink-muted hover:text-status-danger-text hover:bg-status-danger-bg"
            >
              <Archive className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
            </Button>
          </div>
        );
      },
    },
  ];

  const vendorEvalColumns: CompactColumn<VendorEvaluation>[] = [
    {
      key: "prNumber",
      header: "Nomor PR",
      accessor: (ve) => {
        const pr = activePrs.find((p) => p.id === ve.prId);
        return (
          <span className="font-mono tabular-nums font-semibold text-xs text-ink-primary">
            {pr?.prNumber || "-"}
          </span>
        );
      },
    },
    {
      key: "supplierName",
      header: "Rekanan / Vendor",
      accessor: (ve) => <span className="font-medium text-xs text-ink-primary">{ve.supplierName}</span>,
    },
    {
      key: "evaluationDate",
      header: "Tanggal",
      numeric: true,
      accessor: (ve) => (
        <span className="font-mono tabular-nums text-xs text-ink-secondary">
          {formatIDDate(ve.evaluationDate)}
        </span>
      ),
    },
    {
      key: "evaluatorName",
      header: "Evaluator",
      accessor: (ve) => <span className="text-xs text-ink-primary">{ve.evaluatorName}</span>,
    },
    {
      key: "score",
      header: "Skor",
      numeric: true,
      accessor: (ve) => (
        <span className="font-mono tabular-nums font-bold text-xs text-ink-primary">
          {ve.score ?? "-"}/100
        </span>
      ),
    },
    {
      key: "result",
      header: "Hasil",
      accessor: (ve) => (
        <StatusPill
          status={ve.result === "RECOMMENDED" ? "Direkomendasikan" : "Tidak Direkomendasikan"}
          tone={ve.result === "RECOMMENDED" ? "success" : "danger"}
          size="sm"
        />
      ),
    },
    {
      key: "notes",
      header: "Catatan",
      accessor: (ve) => (
        <span className="max-w-xs truncate block text-xs text-ink-secondary">{ve.notes}</span>
      ),
    },
  ];

  const poColumns: CompactColumn<PurchaseOrder>[] = [
    {
      key: "expand",
      header: "",
      width: "40px",
      accessor: (po) => {
        const isExpanded = !!expandedPoIds[po.id];
        return (
          <Button
            type="button"
            size="icon"
            variant="ghost"
            aria-label={
              isExpanded
                ? `Tutup item material ${po.poNumber}`
                : `Lihat item material ${po.poNumber}`
            }
            onClick={() =>
              setExpandedPoIds((prev) => ({ ...prev, [po.id]: !prev[po.id] }))
            }
            className="h-8 w-8"
          >
            {isExpanded ? (
              <ChevronDown className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
            ) : (
              <ChevronRight className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
            )}
          </Button>
        );
      },
    },
    {
      key: "poNumber",
      header: "Nomor PO",
      accessor: (po) => (
        <span className="font-mono tabular-nums font-semibold text-xs text-ink-primary">
          {po.poNumber}
        </span>
      ),
    },
    {
      key: "relatedPrNumber",
      header: "PR Referensi",
      accessor: (po) => (
        <span className="font-mono tabular-nums text-xs text-ink-secondary">
          {po.relatedPrNumber}
        </span>
      ),
    },
    {
      key: "supplierName",
      header: "Rekanan Penyedia",
      accessor: (po) => <span className="font-medium text-xs text-ink-primary">{po.supplierName}</span>,
    },
    {
      key: "releaseDate",
      header: "Tanggal",
      numeric: true,
      accessor: (po) => (
        <div className="space-y-0.5 tabular-nums">
          <span className="font-mono text-xs text-ink-secondary block">
            {formatIDDate(po.releaseDate || po.poDate)}
          </span>
          {po.materialDeadlineDate && (
            <span className="text-[11px] text-ink-muted block">
              Deadline Material: {formatIDDate(po.materialDeadlineDate)}
            </span>
          )}
        </div>
      ),
    },
    {
      key: "poValue",
      header: "Nilai PO",
      align: "right",
      numeric: true,
      accessor: (po) => (
        <span className="font-mono font-semibold text-xs text-ink-primary">
          <CurrencyText value={po.poValue} />
        </span>
      ),
    },
    {
      key: "status",
      header: "Status",
      accessor: (po) => <StatusPill status={po.status} size="sm" />,
    },
    {
      key: "receiptProgress",
      header: "Penerimaan (GR)",
      cellClassName: "min-w-[120px]",
      accessor: (po) => (
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-mono tabular-nums font-bold text-brand-subtle-text">
              {po.receiptProgressPercent}%
            </span>
            <span className="text-ink-muted tabular-nums">{po.items.length} item</span>
          </div>
          <div className="w-full h-1.5 rounded-full bg-surface-active overflow-hidden">
            <div
              className="h-full bg-brand"
              style={{ width: `${po.receiptProgressPercent}%` }}
            />
          </div>
        </div>
      ),
    },
    {
      key: "bast",
      header: "BAST",
      accessor: (po) => {
        const poHandover = projectHandovers.find((h) => h.poId === po.id);
        return poHandover ? (
          <StatusPill
            status={poHandover.status === "COMPLETED" ? "BAST Selesai" : "BAST Pending"}
            tone={poHandover.status === "COMPLETED" ? "success" : "warning"}
            size="sm"
          />
        ) : (
          <span className="text-[11px] text-ink-muted">Belum BAST</span>
        );
      },
    },
    {
      key: "actions",
      header: "Aksi",
      align: "right",
      accessor: (po) => {
        if (!canEditProjects) return null;
        const poHandover = projectHandovers.find((h) => h.poId === po.id);
        const poGrs = projectGrs.filter((g) => g.poId === po.id);
        return (
          <div className="flex items-center justify-end gap-1.5">
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setSelectedPoForGr(po);
                setGrDialogOpen(true);
              }}
              className="h-8 text-xs px-2.5 gap-1"
            >
              <PackageCheck className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" /> + GR
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setSelectedPoForHandover(po);
                setHandoverDialogOpen(true);
              }}
              className="h-8 text-xs px-2.5 gap-1"
            >
              <FileCheck className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" /> BAST
            </Button>
            <Button
              size="icon"
              variant="ghost"
              aria-label={`Arsipkan PO ${po.poNumber}`}
              disabled={poGrs.length > 0 || !!poHandover}
              title={
                poGrs.length > 0 || !!poHandover
                  ? "PO yang sudah memiliki GR atau BAST tidak dapat diarsipkan"
                  : "Arsipkan PO"
              }
              onClick={() =>
                setArchiveTarget({
                  kind: "po",
                  id: po.id,
                  label: `PO ${po.poNumber}`,
                })
              }
              className="h-8 w-8 text-ink-muted hover:text-status-danger-text hover:bg-status-danger-bg"
            >
              <Archive className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
            </Button>
          </div>
        );
      },
    },
  ];

  const poItemColumns: CompactColumn<PurchaseOrder["items"][number]>[] = [
    {
      key: "sapCode",
      header: "Kode SAP",
      accessor: (it) => (
        <span className="font-mono tabular-nums text-[11px] text-ink-muted">
          {it.sapMaterialCode || "-"}
        </span>
      ),
    },
    {
      key: "materialName",
      header: "Material",
      accessor: (it) => <span className="font-medium text-xs text-ink-primary">{it.materialName}</span>,
    },
    {
      key: "volume",
      header: "Dipesan",
      align: "right",
      numeric: true,
      accessor: (it) => (
        <span className="font-mono tabular-nums text-xs">{it.volume.toLocaleString("id-ID")}</span>
      ),
    },
    {
      key: "unit",
      header: "Satuan",
      accessor: (it) => <span className="text-xs text-ink-secondary">{it.unit}</span>,
    },
    {
      key: "receivedVolume",
      header: "Diterima (GR)",
      align: "right",
      numeric: true,
      accessor: (it) => (
        <span className="font-mono tabular-nums font-bold text-xs text-brand-subtle-text">
          {it.receivedVolume.toLocaleString("id-ID")}
        </span>
      ),
    },
    {
      key: "remainingVolume",
      header: "Sisa",
      align: "right",
      numeric: true,
      accessor: (it) => (
        <span className="font-mono tabular-nums font-bold text-xs text-status-warning-text">
          {it.remainingVolume.toLocaleString("id-ID")}
        </span>
      ),
    },
    {
      key: "status",
      header: "Status Item",
      accessor: (it) => <StatusPill status={it.status} size="sm" />,
    },
  ];

  const grColumns: CompactColumn<GoodsReceipt>[] = [
    {
      key: "grNumber",
      header: "No. GR / PO",
      accessor: (gr) => (
        <div>
          <div className="font-mono tabular-nums font-bold text-xs text-brand-subtle-text">
            {gr.grNumber}
          </div>
          <div className="font-mono tabular-nums text-[11px] text-ink-muted">
            {gr.poNumber}
          </div>
        </div>
      ),
    },
    {
      key: "receiptDate",
      header: "Tgl Terima",
      numeric: true,
      accessor: (gr) => (
        <span className="font-mono tabular-nums text-xs text-ink-secondary">
          {formatIDDate(gr.receiptDate)}
        </span>
      ),
    },
    {
      key: "materialName",
      header: "Material",
      accessor: (gr) => <span className="font-medium text-xs text-ink-primary">{gr.materialName}</span>,
    },
    {
      key: "receivedVolume",
      header: "Masuk",
      align: "right",
      numeric: true,
      accessor: (gr) => (
        <span className="font-mono tabular-nums font-bold text-xs text-brand-subtle-text">
          +{gr.receivedVolume} {gr.unit}
        </span>
      ),
    },
    {
      key: "recordedBy",
      header: "Penerima",
      accessor: (gr) => <span className="text-xs text-ink-secondary">{gr.recordedBy}</span>,
    },
  ];

  const handoverColumns: CompactColumn<GoodsHandover>[] = [
    {
      key: "handoverNumber",
      header: "No. BAST / PO",
      accessor: (gh) => (
        <div>
          <div className="font-mono tabular-nums font-bold text-xs text-ink-primary">
            {gh.handoverNumber}
          </div>
          <div className="font-mono tabular-nums text-[11px] text-ink-muted">
            {gh.poNumber}
          </div>
        </div>
      ),
    },
    {
      key: "handoverDate",
      header: "Tanggal",
      numeric: true,
      accessor: (gh) => (
        <span className="font-mono tabular-nums text-xs text-ink-secondary">
          {formatIDDate(gh.handoverDate)}
        </span>
      ),
    },
    {
      key: "parties",
      header: "Penyerah / Penerima",
      accessor: (gh) => (
        <div>
          <div className="font-medium text-xs text-ink-primary">{gh.giverName}</div>
          <div className="text-[11px] text-ink-muted">Ke: {gh.receiverName}</div>
        </div>
      ),
    },
    {
      key: "status",
      header: "Status",
      accessor: (gh) => <StatusPill status={gh.status} size="sm" />,
    },
  ];

  const uspkColumns: CompactColumn<USPKItem>[] = [
    {
      key: "uspkNumber",
      header: "Nomor USPK",
      accessor: (uspk) => (
        <div>
          <span className="font-semibold font-mono tabular-nums text-xs text-ink-primary block">
            {uspk.uspkNumber}
          </span>
          <span className="text-[11px] text-ink-muted font-mono tabular-nums">
            {formatIDDate(uspk.startDate)} s/d {formatIDDate(uspk.endDate)}
          </span>
        </div>
      ),
    },
    {
      key: "vendorName",
      header: "Rekanan Kontraktor",
      accessor: (uspk) => <span className="font-medium text-xs text-ink-primary">{uspk.vendorName}</span>,
    },
    {
      key: "scope",
      header: "Lingkup & Volume",
      cellClassName: "max-w-xs",
      accessor: (uspk) => (
        <div>
          <span className="block truncate text-xs text-ink-primary">{uspk.scope}</span>
          <span className="text-[11px] text-ink-muted font-mono tabular-nums">
            Vol: {uspk.targetVolume ?? "-"} {uspk.unit || ""}
          </span>
        </div>
      ),
    },
    {
      key: "value",
      header: "Nilai Usulan",
      numeric: true,
      accessor: (uspk) => (
        <span className="font-mono font-semibold text-xs text-ink-primary">
          <CurrencyText value={uspk.value} />
        </span>
      ),
    },
    {
      key: "status",
      header: "Status USPK",
      accessor: (uspk) => <StatusPill status={uspk.status} size="sm" />,
    },
    {
      key: "eval",
      header: "Evaluasi Teknis",
      accessor: (uspk) => {
        const evalRecord = projectTechEvals.find((e) => e.uspkId === uspk.id);
        if (!evalRecord) {
          return <span className="text-[11px] text-ink-muted">Belum dievaluasi</span>;
        }
        return (
          <StatusPill
            status={
              evalRecord.result === "RECOMMENDED"
                ? `Direkomendasikan${evalRecord.score ? ` (${evalRecord.score})` : ""}`
                : "Tidak Disetujui"
            }
            tone={evalRecord.result === "RECOMMENDED" ? "success" : "danger"}
            size="sm"
          />
        );
      },
    },
    {
      key: "spk",
      header: "Kontrak SPK",
      accessor: (uspk) => {
        const spk = activeSpks.find((s) => s.uspkId === uspk.id);
        if (!spk) {
          return <span className="text-[11px] text-ink-muted">Belum ada SPK</span>;
        }
        return (
          <div className="space-y-0.5">
            <span className="font-mono tabular-nums font-bold text-xs text-brand-subtle-text block">
              {spk.spkNumber}
            </span>
            <StatusPill status={spk.status} size="sm" showDot={false} />
          </div>
        );
      },
    },
    {
      key: "actions",
      header: "Aksi",
      align: "right",
      accessor: (uspk) => {
        if (!canEditProjects) return null;
        const evalRecord = projectTechEvals.find((e) => e.uspkId === uspk.id);
        const spk = activeSpks.find((s) => s.uspkId === uspk.id);
        const canReleaseSpk =
          !spk &&
          canCreateProcurement &&
          (evalRecord?.result === "RECOMMENDED" || uspk.status === "APPROVED");
        return (
          <div className="flex items-center justify-end gap-1.5">
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setSelectedUspkForEval(uspk);
                setTechEvalDialogOpen(true);
              }}
              className="h-8 text-xs px-2.5"
            >
              <ClipboardCheck className="w-3.5 h-3.5 mr-1" strokeWidth={1.75} aria-hidden="true" />
              Evaluasi
            </Button>
            {!spk && (
              <Button
                size="sm"
                disabled={!canReleaseSpk}
                title={
                  !canReleaseSpk
                    ? "Memerlukan Evaluasi Teknis Direkomendasikan atau USPK Disetujui"
                    : "Rilis kontrak SPK"
                }
                onClick={() => handleCreateSpkFromUspk(uspk)}
                className="h-8 text-xs px-2.5 font-medium"
              >
                <FileCheck2 className="w-3.5 h-3.5 mr-1" strokeWidth={1.75} aria-hidden="true" />
                Rilis SPK
              </Button>
            )}
            <Button
              size="icon"
              variant="ghost"
              aria-label={`Arsipkan USPK ${uspk.uspkNumber}`}
              disabled={!!spk}
              title={spk ? "Arsipkan SPK terhubung terlebih dahulu" : "Arsipkan USPK"}
              onClick={() =>
                setArchiveTarget({
                  kind: "uspk",
                  id: uspk.id,
                  label: `USPK ${uspk.uspkNumber}`,
                })
              }
              className="h-8 w-8 text-ink-muted hover:text-status-danger-text hover:bg-status-danger-bg"
            >
              <Archive className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
            </Button>
          </div>
        );
      },
    },
  ];

  const techEvalColumns: CompactColumn<TechnicalEvaluation>[] = [
    {
      key: "uspkNumber",
      header: "Nomor USPK",
      accessor: (te) => {
        const uspk = activeUspks.find((u) => u.id === te.uspkId);
        return (
          <span className="font-mono tabular-nums font-semibold text-xs text-ink-primary">
            {uspk?.uspkNumber || "-"}
          </span>
        );
      },
    },
    {
      key: "vendorName",
      header: "Kontraktor",
      accessor: (te) => {
        const uspk = activeUspks.find((u) => u.id === te.uspkId);
        return <span className="font-medium text-xs text-ink-primary">{uspk?.vendorName || "-"}</span>;
      },
    },
    {
      key: "evaluationDate",
      header: "Tanggal",
      numeric: true,
      accessor: (te) => (
        <span className="font-mono tabular-nums text-xs text-ink-secondary">
          {formatIDDate(te.evaluationDate)}
        </span>
      ),
    },
    {
      key: "evaluatorName",
      header: "Evaluator",
      accessor: (te) => <span className="text-xs text-ink-primary">{te.evaluatorName}</span>,
    },
    {
      key: "score",
      header: "Skor",
      numeric: true,
      accessor: (te) => (
        <span className="font-mono tabular-nums font-bold text-xs text-ink-primary">
          {te.score ?? "-"}/100
        </span>
      ),
    },
    {
      key: "result",
      header: "Keputusan",
      accessor: (te) => (
        <StatusPill
          status={te.result === "RECOMMENDED" ? "Direkomendasikan" : "Tidak Disetujui"}
          tone={te.result === "RECOMMENDED" ? "success" : "danger"}
          size="sm"
        />
      ),
    },
    {
      key: "notes",
      header: "Catatan",
      accessor: (te) => (
        <span className="max-w-xs truncate block text-xs text-ink-secondary">{te.notes}</span>
      ),
    },
  ];

  const spkColumns: CompactColumn<SPKContract>[] = [
    {
      key: "spkNumber",
      header: "No. SPK",
      accessor: (spk) => (
        <span className="font-mono tabular-nums font-bold text-xs text-brand-subtle-text">
          {spk.spkNumber}
        </span>
      ),
    },
    {
      key: "uspkNumber",
      header: "No. USPK",
      accessor: (spk) => (
        <span className="font-mono tabular-nums text-xs text-ink-secondary">{spk.uspkNumber}</span>
      ),
    },
    {
      key: "vendorName",
      header: "Kontraktor & Paket",
      accessor: (spk) => (
        <div>
          <div className="font-semibold text-xs text-ink-primary flex items-center gap-1">
            <Building2 className="w-3.5 h-3.5 text-ink-muted" strokeWidth={1.75} aria-hidden="true" />
            <span>{spk.vendorName}</span>
          </div>
          {spk.workItemName && (
            <span className="text-[11px] text-ink-secondary block mt-0.5">{spk.workItemName}</span>
          )}
        </div>
      ),
    },
    {
      key: "realized",
      header: "Realisasi Volume",
      cellClassName: "min-w-[140px]",
      accessor: (spk) => {
        const summary = getSpkProgressSummary(spk.id);
        return spk.targetVolume ? (
          <div className="space-y-1">
            <div className="flex items-center justify-between font-mono tabular-nums text-[11px]">
              <span>
                {summary.realizedVolume} / {spk.targetVolume} {spk.unit}
              </span>
              <span className="font-bold text-brand-subtle-text">
                {summary.percentComplete}%
              </span>
            </div>
            <div className="w-full bg-surface-active rounded-full h-1.5 overflow-hidden">
              <div
                className="bg-brand h-1.5 rounded-full"
                style={{ width: `${summary.percentComplete}%` }}
              />
            </div>
          </div>
        ) : (
          <span className="text-ink-muted">-</span>
        );
      },
    },
    {
      key: "value",
      header: "Nilai Kontrak",
      align: "right",
      numeric: true,
      accessor: (spk) => (
        <span className="font-mono font-bold text-xs text-ink-primary">
          <CurrencyText value={spk.value} />
        </span>
      ),
    },
    {
      key: "period",
      header: "Periode Pelaksanaan",
      accessor: (spk) => {
        const duration = calculateDaysBetween(spk.startDate, spk.endDate);
        return (
          <div className="font-mono tabular-nums text-[11px]">
            <span className="block text-ink-primary">
              {formatIDDate(spk.startDate)} s/d {formatIDDate(spk.endDate)}
            </span>
            <span className="text-ink-muted">{duration} Hari</span>
          </div>
        );
      },
    },
    {
      key: "status",
      header: "Status",
      accessor: (spk) => <StatusPill status={spk.status} size="sm" />,
    },
    {
      key: "actions",
      header: "Aksi",
      align: "right",
      accessor: (spk) => {
        if (!canEditProjects) return null;
        return (
          <div className="flex items-center justify-end gap-1.5">
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                setSpkStatusTarget({
                  spk,
                  nextStatus: spk.status === "ACTIVE" ? "CLOSED" : "ACTIVE",
                })
              }
              className="h-8 text-xs px-2.5 gap-1"
            >
              {spk.status === "ACTIVE" ? (
                <>
                  <XCircle className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" /> Tutup SPK
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" /> Buka Kembali
                </>
              )}
            </Button>
            <Button
              size="icon"
              variant="ghost"
              aria-label={`Arsipkan SPK ${spk.spkNumber}`}
              onClick={() =>
                setArchiveTarget({
                  kind: "spk",
                  id: spk.id,
                  label: `SPK ${spk.spkNumber}`,
                })
              }
              className="h-8 w-8 text-ink-muted hover:text-status-danger-text hover:bg-status-danger-bg"
            >
              <Archive className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
            </Button>
          </div>
        );
      },
    },
  ];

  return (
    <div className="space-y-4">
      {!isAfceApproved && (
        <div className="rounded-lg border border-status-warning-border bg-status-warning-bg p-3.5 flex items-start gap-3 text-xs">
          <AlertTriangle className="w-4 h-4 text-status-warning-text shrink-0 mt-0.5" strokeWidth={1.75} aria-hidden="true" />
          <div>
            <p className="font-semibold text-status-warning-text">
              Dokumen AFCE belum berstatus Disetujui
            </p>
            <p className="text-status-warning-text/90 mt-0.5">
              Penerbitan PR, PO, USPK, maupun SPK baru dikunci hingga pencatatan otorisasi AFCE SAP selesai disetujui penuh.
            </p>
          </div>
        </div>
      )}

      {/* Header & Track Switcher */}
      <div className="rounded-lg border border-line bg-surface overflow-hidden">
        <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="p-1.5 rounded-md bg-brand-subtle border border-brand-border text-brand-subtle-text">
                <Layers className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
              </span>
              <h2 className="text-base font-semibold text-ink-primary">
                Hub Pengadaan Barang &amp; Kontrak Jasa
              </h2>
            </div>
            <p className="text-xs text-ink-secondary mt-0.5">
              Kelola jalur pengadaan material (PR, Evaluasi Vendor, PO, GR, BAST) dan jalur jasa kontraktor (USPK, Evaluasi Teknis, SPK).
            </p>
          </div>

          {canEditProjects && (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                disabled={!canCreateProcurement}
                onClick={() => setPrDialogOpen(true)}
                className="h-9 text-xs gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" /> Catat PR (Barang)
              </Button>
              <Button
                size="sm"
                disabled={!canCreateProcurement}
                onClick={() => setUspkDialogOpen(true)}
                className="h-9 text-xs gap-1.5 font-medium"
              >
                <Plus className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" /> Buat USPK (Jasa)
              </Button>
            </div>
          )}
        </div>

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-t border-line-subtle px-4 bg-surface">
          <Tabs
            value={activeTrack}
            onValueChange={handleTrackChange}
            className="w-full lg:w-auto"
          >
            <TabsList variant="view-switcher" className="h-11 w-full sm:w-auto justify-start">
              <TabsTrigger variant="view-switcher" value="barang" className="gap-2">
                <ShoppingCart className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                <span>
                  Jalur Barang ({activePrs.length} PR / {activePos.length} PO)
                </span>
              </TabsTrigger>
              <TabsTrigger variant="view-switcher" value="jasa" className="gap-2">
                <Briefcase className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                <span>
                  Jalur Jasa ({activeUspks.length} USPK / {activeSpks.length} SPK)
                </span>
              </TabsTrigger>
            </TabsList>
          </Tabs>

          <div className="flex flex-wrap items-center justify-between lg:justify-end gap-4 text-xs py-2 lg:py-0">
            <div className="flex items-center gap-4 font-mono tabular-nums">
              <span>
                <span className="text-ink-muted">Komitmen PO: </span>
                <strong className="text-ink-primary"><CurrencyText value={totalPoValue} /></strong>
              </span>
              <span>
                <span className="text-ink-muted">Kontrak SPK: </span>
                <strong className="text-ink-primary"><CurrencyText value={totalSpkValue} /></strong>
              </span>
            </div>

            {canEditProjects && totalArchivedCount > 0 && (
              <div className="flex items-center gap-2 border-l border-line-subtle pl-3">
                <Switch
                  id="toggle-procurement-archive"
                  checked={showArchived}
                  onCheckedChange={setShowArchived}
                />
                <label
                  htmlFor="toggle-procurement-archive"
                  className="text-xs font-medium text-ink-secondary cursor-pointer select-none tabular-nums"
                >
                  Tampilkan Arsip Terhapus ({totalArchivedCount})
                </label>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* TRACK 1: JALUR BARANG */}
      {activeTrack === "barang" && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 text-xs">
            <div className="p-3 rounded-lg border border-line bg-surface flex items-center gap-2.5">
              <span className="w-6 h-6 rounded-full bg-status-info-bg text-status-info-text border border-status-info-border flex items-center justify-center font-bold text-xs shrink-0 tabular-nums">
                1
              </span>
              <div>
                <span className="font-semibold text-ink-primary block">PR Diterbitkan</span>
                <span className="text-[11px] text-ink-muted tabular-nums">
                  {activePrs.length} Dokumen PR
                </span>
              </div>
            </div>

            <div className="p-3 rounded-lg border border-line bg-surface flex items-center gap-2.5">
              <span className="w-6 h-6 rounded-full bg-status-neutral-bg text-status-neutral-text border border-status-neutral-border flex items-center justify-center font-bold text-xs shrink-0 tabular-nums">
                2
              </span>
              <div>
                <span className="font-semibold text-ink-primary block">Evaluasi Vendor</span>
                <span className="text-[11px] text-ink-muted tabular-nums">
                  {projectVendorEvals.length} Catatan Evaluasi
                </span>
              </div>
            </div>

            <div className="p-3 rounded-lg border border-line bg-surface flex items-center gap-2.5">
              <span className="w-6 h-6 rounded-full bg-status-warning-bg text-status-warning-text border border-status-warning-border flex items-center justify-center font-bold text-xs shrink-0 tabular-nums">
                3
              </span>
              <div>
                <span className="font-semibold text-ink-primary block">PO Diterbitkan</span>
                <span className="text-[11px] text-ink-muted tabular-nums">
                  {activePos.length} Dokumen PO
                </span>
              </div>
            </div>

            <div className="p-3 rounded-lg border border-line bg-surface flex items-center gap-2.5">
              <span className="w-6 h-6 rounded-full bg-status-success-bg text-status-success-text border border-status-success-border flex items-center justify-center font-bold text-xs shrink-0 tabular-nums">
                4
              </span>
              <div>
                <span className="font-semibold text-ink-primary block">GR &amp; BAST</span>
                <span className="text-[11px] text-ink-muted tabular-nums">
                  {projectGrs.length} GR / {projectHandovers.length} BAST
                </span>
              </div>
            </div>
          </div>

          {/* Card PR & Evaluasi */}
          <Card className="border-line bg-surface overflow-hidden">
            <CardHeader className="pb-3 border-b border-line-subtle flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <CardTitle className="text-sm font-semibold text-ink-primary">
                  Daftar Purchase Requisition (PR)
                </CardTitle>
                <p className="text-xs text-ink-secondary mt-0.5">
                  PO hanya dapat diterbitkan setelah PR memiliki Evaluasi Rekanan berstatus Direkomendasikan.
                </p>
              </div>
              {canCreateProcurement && (
                <Button
                  size="sm"
                  onClick={() => setPrDialogOpen(true)}
                  className="h-9 text-xs gap-1"
                >
                  <Plus className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" /> Catat PR
                </Button>
              )}
            </CardHeader>
            <CardContent className="p-0">
              <CompactTable
                columns={prColumns}
                data={activePrs}
                keyExtractor={(pr) => pr.id}
                emptyState={{
                  title: "Belum ada Purchase Requisition (PR)",
                  description: "Catat PR material untuk memulai evaluasi rekanan dan penerbitan PO.",
                }}
                renderExpandedRow={(pr) => {
                  if (!expandedPrIds[pr.id]) return null;
                  const linkedPos = activePos.filter((po) => po.relatedPrId === pr.id);
                  return (
                    <div className="p-3 pl-10 space-y-2 border-b border-line-subtle">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-ink-primary flex items-center gap-1.5">
                          <ShoppingCart className="w-3.5 h-3.5 text-brand-subtle-text" strokeWidth={1.75} aria-hidden="true" />
                          <span>PO Terhubung ke <span className="font-mono">{pr.prNumber}</span></span>
                        </span>
                        {pr.attachmentName && (
                          <AttachmentPreview
                            filename={pr.attachmentName}
                            title={`Lampiran PR ${pr.prNumber}`}
                            docNumber={pr.prNumber}
                          />
                        )}
                      </div>
                      {linkedPos.length === 0 ? (
                        <div className="p-3 text-center border border-line-subtle rounded bg-surface text-xs text-ink-muted">
                          Belum ada PO yang terhubung dengan PR ini.
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          {linkedPos.map((po) => {
                            const poGrs = projectGrs.filter((g) => g.poId === po.id);
                            const poHandover = projectHandovers.find((h) => h.poId === po.id);
                            return (
                              <Card key={po.id} className="p-3 bg-surface border-line space-y-2 text-xs">
                                <div className="flex items-center justify-between">
                                  <div>
                                    <span className="font-mono tabular-nums font-bold text-ink-primary">
                                      {po.poNumber}
                                    </span>
                                    <span className="block text-[11px] text-ink-muted">
                                      Vendor: {po.supplierName}
                                    </span>
                                  </div>
                                  <StatusPill status={po.status} size="sm" />
                                </div>
                                <div className="flex items-center justify-between border-t border-line-subtle pt-2 text-[11px] tabular-nums">
                                  <span className="text-ink-secondary">
                                    Nilai: <strong className="text-ink-primary"><CurrencyText value={po.poValue} /></strong>
                                  </span>
                                  <span className="text-ink-secondary">
                                    Penerimaan: <strong className="text-ink-primary">{po.receiptProgressPercent}%</strong>
                                  </span>
                                </div>
                                {canEditProjects && (
                                  <div className="flex items-center justify-end gap-1.5 border-t border-line-subtle pt-2">
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      onClick={() => {
                                        setSelectedPoForGr(po);
                                        setGrDialogOpen(true);
                                      }}
                                      className="h-8 text-xs px-2.5 gap-1"
                                    >
                                      <Truck className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                                      Catat GR ({poGrs.length})
                                    </Button>
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      onClick={() => {
                                        setSelectedPoForHandover(po);
                                        setHandoverDialogOpen(true);
                                      }}
                                      className="h-8 text-xs px-2.5 gap-1"
                                    >
                                      <BadgeCheck className="w-3.5 h-3.5 text-brand-subtle-text" strokeWidth={1.75} aria-hidden="true" />
                                      {poHandover ? "BAST (Ada)" : "Input BAST"}
                                    </Button>
                                  </div>
                                )}
                              </Card>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                }}
                className="border-0 rounded-none"
              />
            </CardContent>
          </Card>

          {/* Evaluasi Rekanan */}
          <Card className="border-line bg-surface overflow-hidden">
            <CardHeader className="pb-3 border-b border-line-subtle flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <CardTitle className="text-sm font-semibold text-ink-primary">
                  Riwayat Evaluasi Rekanan Barang ({projectVendorEvals.length})
                </CardTitle>
                <p className="text-xs text-ink-secondary mt-0.5">
                  Penilaian kualifikasi penawaran vendor sebelum PO diterbitkan.
                </p>
              </div>
              {canCreateProcurement && activePrs.length > 0 && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setSelectedPrForEval(activePrs[0]);
                    setEvalDialogOpen(true);
                  }}
                  className="h-9 text-xs gap-1.5"
                >
                  <ClipboardCheck className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" /> Catat Evaluasi Vendor
                </Button>
              )}
            </CardHeader>
            <CardContent className="p-0">
              <CompactTable
                columns={vendorEvalColumns}
                data={projectVendorEvals}
                keyExtractor={(ve) => ve.id}
                emptyState={{
                  title: "Belum ada catatan evaluasi rekanan",
                  description: "Belum ada catatan evaluasi rekanan untuk PR pada proyek ini.",
                }}
                className="border-0 rounded-none"
              />
            </CardContent>
          </Card>

          {/* Tabel PO & Rincian Material */}
          <Card id="section-po" className="border-line bg-surface overflow-hidden scroll-mt-20">
            <CardHeader className="pb-3 border-b border-line-subtle flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <CardTitle className="text-sm font-semibold text-ink-primary">
                  Purchase Order (PO) &amp; Item Material ({activePos.length})
                </CardTitle>
                <p className="text-xs text-ink-secondary mt-0.5">
                  Pantau rincian material pesanan, progres penerimaan gudang (GR), dan status BAST per PO.
                </p>
              </div>
              {canCreateProcurement && (
                <Button
                  size="sm"
                  disabled={!activePrs.some((pr) =>
                    vendorEvaluations.some((ve) => ve.prId === pr.id && ve.result === "RECOMMENDED")
                  )}
                  onClick={() => {
                    const eligiblePr = activePrs.find((pr) =>
                      vendorEvaluations.some((ve) => ve.prId === pr.id && ve.result === "RECOMMENDED")
                    );
                    if (eligiblePr) handleCreatePoFromPr(eligiblePr.id);
                  }}
                  className="h-9 text-xs gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" /> Terbitkan PO Baru
                </Button>
              )}
            </CardHeader>
            <CardContent className="p-0">
              <CompactTable
                columns={poColumns}
                data={activePos}
                keyExtractor={(po) => po.id}
                emptyState={{
                  title: "Belum ada Purchase Order",
                  description: "Belum ada Purchase Order yang diterbitkan untuk proyek ini.",
                }}
                renderExpandedRow={(po) => {
                  if (!expandedPoIds[po.id]) return null;
                  return (
                    <div className="p-3 pl-10 space-y-2 border-b border-line-subtle">
                      <div className="flex items-center justify-between text-xs font-semibold text-ink-primary">
                        <span>Rincian Material PO <span className="font-mono">{po.poNumber}</span></span>
                        {po.attachmentName && (
                          <AttachmentPreview
                            filename={po.attachmentName}
                            title={`Dokumen PO ${po.poNumber}`}
                            docNumber={po.poNumber}
                          />
                        )}
                      </div>
                      <CompactTable
                        columns={poItemColumns}
                        data={po.items}
                        keyExtractor={(it) => it.id}
                      />
                    </div>
                  );
                }}
                className="border-0 rounded-none"
              />
            </CardContent>
          </Card>

          {/* Riwayat GR & BAST */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            <Card id="section-gr" className="border-line bg-surface overflow-hidden scroll-mt-20">
              <CardHeader className="pb-3 border-b border-line-subtle flex flex-row items-center justify-between">
                <CardTitle className="text-sm font-semibold text-ink-primary flex items-center gap-2">
                  <PackageCheck className="w-4 h-4 text-brand-subtle-text" strokeWidth={1.75} aria-hidden="true" />
                  Riwayat Goods Receipt ({projectGrs.length})
                </CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                <CompactTable
                  columns={grColumns}
                  data={projectGrs}
                  keyExtractor={(gr) => gr.id}
                  emptyState={{
                    title: "Belum ada transaksi penerimaan gudang (GR)",
                    description: "Catat penerimaan barang (GR) pada masing-masing PO di atas.",
                  }}
                  className="border-0 rounded-none"
                />
              </CardContent>
            </Card>

            <Card id="section-bast" className="border-line bg-surface overflow-hidden scroll-mt-20">
              <CardHeader className="pb-3 border-b border-line-subtle flex flex-row items-center justify-between gap-2">
                <CardTitle className="text-sm font-semibold text-ink-primary flex items-center gap-2">
                  <FileCheck className="w-4 h-4 text-status-info-text" strokeWidth={1.75} aria-hidden="true" />
                  Berita Acara Serah Terima ({projectHandovers.length})
                </CardTitle>
                {canEditProjects && activePos.length > 0 && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setSelectedPoForHandover(activePos[0]);
                      setHandoverDialogOpen(true);
                    }}
                    className="h-8 text-xs gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" /> Catat BAST
                  </Button>
                )}
              </CardHeader>
              <CardContent className="p-0">
                <CompactTable
                  columns={handoverColumns}
                  data={projectHandovers}
                  keyExtractor={(gh) => gh.id}
                  emptyState={{
                    title: "Belum ada dokumen BAST",
                    description: "Belum ada dokumen BAST serah terima barang pada proyek ini.",
                  }}
                  className="border-0 rounded-none"
                />
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {/* TRACK 2: JALUR JASA */}
      {activeTrack === "jasa" && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 text-xs">
            <div className="p-3 rounded-lg border border-line bg-surface flex items-center gap-2.5">
              <span className="w-6 h-6 rounded-full bg-status-info-bg text-status-info-text border border-status-info-border flex items-center justify-center font-bold text-xs shrink-0 tabular-nums">
                1
              </span>
              <div>
                <span className="font-semibold text-ink-primary block">Usulan USPK</span>
                <span className="text-[11px] text-ink-muted tabular-nums">
                  {activeUspks.length} Dokumen USPK
                </span>
              </div>
            </div>

            <div className="p-3 rounded-lg border border-line bg-surface flex items-center gap-2.5">
              <span className="w-6 h-6 rounded-full bg-status-neutral-bg text-status-neutral-text border border-status-neutral-border flex items-center justify-center font-bold text-xs shrink-0 tabular-nums">
                2
              </span>
              <div>
                <span className="font-semibold text-ink-primary block">Evaluasi Teknis</span>
                <span className="text-[11px] text-ink-muted tabular-nums">
                  {projectTechEvals.length} Evaluasi
                </span>
              </div>
            </div>

            <div className="p-3 rounded-lg border border-line bg-surface flex items-center gap-2.5">
              <span className="w-6 h-6 rounded-full bg-status-success-bg text-status-success-text border border-status-success-border flex items-center justify-center font-bold text-xs shrink-0 tabular-nums">
                3
              </span>
              <div>
                <span className="font-semibold text-ink-primary block">Kontrak SPK Rilis</span>
                <span className="text-[11px] text-ink-muted tabular-nums">
                  {activeSpks.length} Dokumen SPK
                </span>
              </div>
            </div>

            <div className="p-3 rounded-lg border border-line bg-surface flex items-center gap-2.5">
              <span className="w-6 h-6 rounded-full bg-status-warning-bg text-status-warning-text border border-status-warning-border flex items-center justify-center font-bold text-xs shrink-0 tabular-nums">
                4
              </span>
              <div>
                <span className="font-semibold text-ink-primary block">Pelaksanaan Lapangan</span>
                <span className="text-[11px] text-ink-muted tabular-nums">
                  Progres: {project.progress}%
                </span>
              </div>
            </div>
          </div>

          {/* Tabel USPK */}
          <Card className="border-line bg-surface overflow-hidden">
            <CardHeader className="pb-3 border-b border-line-subtle flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <CardTitle className="text-sm font-semibold text-ink-primary">
                  Daftar Usulan SPK (USPK)
                </CardTitle>
                <p className="text-xs text-ink-secondary mt-0.5">
                  Rilis SPK bersifat 1:1 terhadap USPK dan mensyaratkan Evaluasi Teknis Direkomendasikan atau USPK Disetujui.
                </p>
              </div>
              {canCreateProcurement && (
                <Button
                  size="sm"
                  onClick={() => setUspkDialogOpen(true)}
                  className="h-9 text-xs gap-1"
                >
                  <Plus className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" /> Buat USPK Baru
                </Button>
              )}
            </CardHeader>
            <CardContent className="p-0">
              <CompactTable
                columns={uspkColumns}
                data={activeUspks}
                keyExtractor={(uspk) => uspk.id}
                emptyState={{
                  title: "Belum ada Usulan SPK (USPK)",
                  description: "Catat usulan pengadaan jasa kontraktor untuk memulai evaluasi teknis dan kontrak SPK.",
                }}
                className="border-0 rounded-none"
              />
            </CardContent>
          </Card>

          {/* Tabel Evaluasi Teknis */}
          <Card id="section-tech-eval" className="border-line bg-surface overflow-hidden scroll-mt-20">
            <CardHeader className="pb-3 border-b border-line-subtle flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-sm font-semibold text-ink-primary">
                  Riwayat Evaluasi Teknis Jasa ({projectTechEvals.length})
                </CardTitle>
                <p className="text-xs text-ink-secondary mt-0.5">
                  Penilaian kelayakan teknis kontraktor sebelum kontrak SPK diterbitkan.
                </p>
              </div>
              {canCreateProcurement && activeUspks.length > 0 && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setSelectedUspkForEval(activeUspks[0]);
                    setTechEvalDialogOpen(true);
                  }}
                  className="h-9 text-xs gap-1.5"
                >
                  <ClipboardCheck className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" /> Catat Evaluasi Teknis
                </Button>
              )}
            </CardHeader>
            <CardContent className="p-0">
              <CompactTable
                columns={techEvalColumns}
                data={projectTechEvals}
                keyExtractor={(te) => te.id}
                emptyState={{
                  title: "Belum ada catatan evaluasi teknis",
                  description: "Belum ada catatan evaluasi teknis untuk USPK proyek ini.",
                }}
                className="border-0 rounded-none"
              />
            </CardContent>
          </Card>

          {/* Tabel Kontrak SPK */}
          <Card id="section-spk" className="border-line bg-surface overflow-hidden scroll-mt-20">
            <CardHeader className="pb-3 border-b border-line-subtle flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-sm font-semibold text-ink-primary">
                  Surat Perintah Kerja (SPK) &amp; Realisasi Volume ({activeSpks.length})
                </CardTitle>
                <p className="text-xs text-ink-secondary mt-0.5">
                  Pantau nilai kontrak, durasi pelaksanaan, realisasi volume dari log harian, serta status tutup kontrak.
                </p>
              </div>
              {canCreateProcurement && (
                <Button
                  size="sm"
                  disabled={!activeUspks.some(
                    (u) =>
                      !activeSpks.some((s) => s.uspkId === u.id) &&
                      (u.status === "APPROVED" ||
                        projectTechEvals.some(
                          (te) => te.uspkId === u.id && te.result === "RECOMMENDED"
                        ))
                  )}
                  onClick={() => {
                    const eligibleUspk = activeUspks.find(
                      (u) =>
                        !activeSpks.some((s) => s.uspkId === u.id) &&
                        (u.status === "APPROVED" ||
                          projectTechEvals.some(
                            (te) => te.uspkId === u.id && te.result === "RECOMMENDED"
                          ))
                    );
                    if (eligibleUspk) handleCreateSpkFromUspk(eligibleUspk);
                  }}
                  className="h-9 text-xs gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" /> Rilis SPK
                </Button>
              )}
            </CardHeader>
            <CardContent className="p-0">
              <CompactTable
                columns={spkColumns}
                data={activeSpks}
                keyExtractor={(spk) => spk.id}
                emptyState={{
                  title: "Belum ada kontrak SPK",
                  description: "Belum ada kontrak SPK yang diterbitkan pada proyek ini.",
                }}
                className="border-0 rounded-none"
              />
            </CardContent>
          </Card>
        </div>
      )}

      {/* Panel Arsip Terhapus (Soft Delete / Restore) */}
      {showArchived && totalArchivedCount > 0 && canEditProjects && (
        <Card className="border-status-warning-border bg-surface overflow-hidden">
          <CardHeader className="pb-3 border-b border-status-warning-border bg-status-warning-bg">
            <CardTitle className="text-sm font-semibold flex items-center gap-2 text-status-warning-text">
              <Archive className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
              Arsip Dokumen Pengadaan Terhapus ({totalArchivedCount})
            </CardTitle>
          </CardHeader>
          <CardContent className="p-4 space-y-2 text-xs">
            {archivedPrs.map((pr) => (
              <div key={pr.id} className="flex items-center justify-between p-2.5 rounded border border-line-subtle bg-sidebar">
                <div>
                  <span className="font-mono tabular-nums font-bold text-ink-primary">PR {pr.prNumber}</span>
                  <span className="text-ink-secondary ml-2">{pr.workItemName}</span>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => void restorePr(pr.id)}
                  className="h-8 text-xs gap-1"
                >
                  <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" /> Pulihkan
                </Button>
              </div>
            ))}
            {archivedPos.map((po) => (
              <div key={po.id} className="flex items-center justify-between p-2.5 rounded border border-line-subtle bg-sidebar">
                <div>
                  <span className="font-mono tabular-nums font-bold text-ink-primary">PO {po.poNumber}</span>
                  <span className="text-ink-secondary ml-2">{po.supplierName}</span>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => void restorePo(po.id)}
                  className="h-8 text-xs gap-1"
                >
                  <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" /> Pulihkan
                </Button>
              </div>
            ))}
            {archivedUspks.map((u) => (
              <div key={u.id} className="flex items-center justify-between p-2.5 rounded border border-line-subtle bg-sidebar">
                <div>
                  <span className="font-mono tabular-nums font-bold text-ink-primary">USPK {u.uspkNumber}</span>
                  <span className="text-ink-secondary ml-2">{u.vendorName}</span>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => void restoreUspk(u.id)}
                  className="h-8 text-xs gap-1"
                >
                  <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" /> Pulihkan
                </Button>
              </div>
            ))}
            {archivedSpks.map((s) => (
              <div key={s.id} className="flex items-center justify-between p-2.5 rounded border border-line-subtle bg-sidebar">
                <div>
                  <span className="font-mono tabular-nums font-bold text-ink-primary">SPK {s.spkNumber}</span>
                  <span className="text-ink-secondary ml-2">{s.vendorName}</span>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => void restoreSpk(s.id)}
                  className="h-8 text-xs gap-1"
                >
                  <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" /> Pulihkan
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Confirmation Dialogs */}
      <Dialog open={!!archiveTarget} onOpenChange={(o) => !o && setArchiveTarget(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-sm font-semibold">
              Arsipkan Dokumen Pengadaan
            </DialogTitle>
            <DialogDescription className="text-xs pt-1">
              Dokumen <strong>{archiveTarget?.label}</strong> akan dipindahkan ke arsip terhapus (soft delete) dan dapat dipulihkan kapan saja.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isProcessingAction}
              onClick={() => setArchiveTarget(null)}
              className="h-9 text-xs"
            >
              Batal
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              disabled={isProcessingAction}
              onClick={handleConfirmArchive}
              className="h-9 text-xs"
            >
              Ya, Arsipkan
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!spkStatusTarget} onOpenChange={(o) => !o && setSpkStatusTarget(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-sm font-semibold">
              {spkStatusTarget?.nextStatus === "CLOSED"
                ? "Konfirmasi Tutup Kontrak SPK"
                : "Konfirmasi Aktifkan Kembali SPK"}
            </DialogTitle>
            <DialogDescription className="text-xs pt-1">
              {spkStatusTarget?.nextStatus === "CLOSED"
                ? `Tutup kontrak ${spkStatusTarget?.spk.spkNumber} setelah seluruh pekerjaan kontraktor selesai?`
                : `Aktifkan kembali kontrak ${spkStatusTarget?.spk.spkNumber} menjadi status ACTIVE?`}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isProcessingAction}
              onClick={() => setSpkStatusTarget(null)}
              className="h-9 text-xs"
            >
              Batal
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={isProcessingAction}
              onClick={handleConfirmSpkStatus}
              className="h-9 text-xs"
            >
              Ya, Ubah Status
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Workflow Dialog Modals */}
      <PRRecordDialog open={prDialogOpen} onOpenChange={setPrDialogOpen} project={project} />
      <POCreateDialog
        open={poDialogOpen}
        onOpenChange={setPoDialogOpen}
        project={project}
        preselectedPrId={selectedPrForPo}
      />
      {selectedPrForEval && (
        <VendorEvaluationDialog
          open={evalDialogOpen}
          onOpenChange={setEvalDialogOpen}
          project={project}
          pr={selectedPrForEval}
        />
      )}
      {selectedPoForGr && (
        <GRReceiptDialog
          open={grDialogOpen}
          onOpenChange={setGrDialogOpen}
          po={selectedPoForGr}
        />
      )}
      {selectedPoForHandover && (
        <GoodsHandoverDialog
          open={handoverDialogOpen}
          onOpenChange={setHandoverDialogOpen}
          project={project}
          po={selectedPoForHandover}
        />
      )}
      <USPKCreateDialog open={uspkDialogOpen} onOpenChange={setUspkDialogOpen} project={project} />
      {selectedUspkForEval && (
        <TechnicalEvaluationDialog
          open={techEvalDialogOpen}
          onOpenChange={setTechEvalDialogOpen}
          project={project}
          uspk={selectedUspkForEval}
        />
      )}
      <SPKCreateDialog
        open={spkDialogOpen}
        onOpenChange={setSpkDialogOpen}
        project={project}
        preselectedUspk={selectedUspkForSpk}
      />
    </div>
  );
}

export default function UnifiedProcurementHub() {
  return (
    <Suspense
      fallback={
        <div className="p-6 text-xs text-ink-secondary">
          Memuat hub pengadaan proyek...
        </div>
      }
    >
      <UnifiedProcurementHubContent />
    </Suspense>
  );
}
