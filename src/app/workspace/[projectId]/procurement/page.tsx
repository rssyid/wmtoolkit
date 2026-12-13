"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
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
  AlertTriangle,
  Archive,
  RotateCcw,
  PackageCheck,
  FileCheck,
  CheckCircle2,
  Building2,
  XCircle,
  Pencil,
  Send,
  Trash2,
} from "lucide-react";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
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
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogBody,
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
import { AfceBudgetBar } from "@/components/shared/afce-budget-bar";

import { PRRecordDialog } from "@/components/procurement/pr-record-dialog";
import { POCreateDialog } from "@/components/procurement/po-create-dialog";
import { VendorEvaluationDialog } from "@/components/procurement/vendor-evaluation-dialog";
import { GoodsHandoverDialog } from "@/components/procurement/goods-handover-dialog";
import { GRReceiptDialog } from "@/components/procurement/gr-receipt-dialog";
import { USPKCreateDialog } from "@/components/services/uspk-create-dialog";
import { TechnicalEvaluationDialog } from "@/components/services/technical-evaluation-dialog";
import { SPKCreateDialog } from "@/components/services/spk-create-dialog";
import { ServiceHandoverDialog } from "@/components/services/service-handover-dialog";

import { useProjectsWorkflowState } from "@/context/domains/projects-workflow-context";
import { useUserUiState } from "@/context/domains/user-ui-context";
import { formatIDDate, calculateDaysBetween } from "@/lib/utils";
import {
  GoodsHandover,
  GoodsReceipt,
  PurchaseRequisition,
  PurchaseOrder,
  ServiceHandover,
  ServiceHandoverType,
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
    afces,
    prs,
    pos,
    grs,
    goodsHandovers,
    vendorEvaluations,
    uspks,
    technicalEvaluations,
    spkContracts,
    serviceHandovers,
    updatePr,
    updatePo,
    deleteGoodsReceipt,
    updateGoodsHandover,
    updateUspk,
    updateUspkStatus,
    updateSpk,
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
  } = useProjectsWorkflowState();
  const { canManageProject, canApproveProject } = useUserUiState();

  const project = projects.find((p) => p.id === projectId);
  const canEditProjects = canManageProject(project);
  const canApproveEvaluations = canApproveProject(project);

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
  const [serviceHandoverDialogOpen, setServiceHandoverDialogOpen] = useState(false);
  const [selectedSpkForServiceHandover, setSelectedSpkForServiceHandover] =
    useState<SPKContract | null>(null);
  const [editingServiceHandover, setEditingServiceHandover] = useState<ServiceHandover | null>(
    null
  );
  const [serviceHandoverDefaultType, setServiceHandoverDefaultType] =
    useState<ServiceHandoverType>("PHO");

  // Edit Modals & Delete GR
  const [editingPr, setEditingPr] = useState<PurchaseRequisition | null>(null);
  const [editPrNumber, setEditPrNumber] = useState("");
  const [editSapPrNumber, setEditSapPrNumber] = useState("");
  const [editPrDesc, setEditPrDesc] = useState("");
  const [editPrStatus, setEditPrStatus] = useState<PurchaseRequisition["status"]>("Draft");
  const [editPrDeadline, setEditPrDeadline] = useState("");
  const [editPrAttachment, setEditPrAttachment] = useState("");

  const [editingPo, setEditingPo] = useState<PurchaseOrder | null>(null);
  const [editPoNumber, setEditPoNumber] = useState("");
  const [editPoDate, setEditPoDate] = useState("");
  const [editPoReleaseDate, setEditPoReleaseDate] = useState("");
  const [editPoDeadline, setEditPoDeadline] = useState("");
  const [editPoStatus, setEditPoStatus] = useState<PurchaseOrder["status"]>("Released");
  const [editPoAttachment, setEditPoAttachment] = useState("");

  const [editingGoodsHandover, setEditingGoodsHandover] = useState<GoodsHandover | null>(null);
  const [editGhNumber, setEditGhNumber] = useState("");
  const [editGhDate, setEditGhDate] = useState("");
  const [editGhReceiver, setEditGhReceiver] = useState("");
  const [editGhGiver, setEditGhGiver] = useState("");
  const [editGhStatus, setEditGhStatus] = useState<"PENDING" | "COMPLETED">("COMPLETED");
  const [editGhNotes, setEditGhNotes] = useState("");
  const [editGhAttachment, setEditGhAttachment] = useState("");

  const [editingUspk, setEditingUspk] = useState<USPKItem | null>(null);
  const [editUspkNumber, setEditUspkNumber] = useState("");
  const [editUspkScope, setEditUspkScope] = useState("");
  const [editUspkValue, setEditUspkValue] = useState<number>(0);
  const [editUspkVol, setEditUspkVol] = useState<number | "">("");
  const [editUspkUnit, setEditUspkUnit] = useState("");
  const [editUspkStart, setEditUspkStart] = useState("");
  const [editUspkEnd, setEditUspkEnd] = useState("");
  const [editUspkAttachment, setEditUspkAttachment] = useState("");

  const [editingSpk, setEditingSpk] = useState<SPKContract | null>(null);
  const [editSpkNumber, setEditSpkNumber] = useState("");
  const [editSpkValue, setEditSpkValue] = useState<number>(0);
  const [editSpkVol, setEditSpkVol] = useState<number | "">("");
  const [editSpkUnit, setEditSpkUnit] = useState("");
  const [editSpkStart, setEditSpkStart] = useState("");
  const [editSpkEnd, setEditSpkEnd] = useState("");
  const [editSpkStatus, setEditSpkStatus] = useState<SPKContract["status"]>("ACTIVE");
  const [editSpkNotes, setEditSpkNotes] = useState("");
  const [editSpkAttachment, setEditSpkAttachment] = useState("");

  const [deleteGrTarget, setDeleteGrTarget] = useState<GoodsReceipt | null>(null);

  // Dialog konfirmasi status SPK & arsip
  const [spkStatusTarget, setSpkStatusTarget] = useState<{
    spk: SPKContract;
    nextStatus: "ACTIVE" | "CLOSED";
  } | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<ArchiveTarget | null>(null);
  const [isProcessingAction, setIsProcessingAction] = useState(false);
  const [busyDocActionKey, setBusyDocActionKey] = useState<string | null>(null);

  const runBusyDocAction = async (key: string, fn: () => Promise<unknown>) => {
    if (busyDocActionKey) return;
    setBusyDocActionKey(key);
    try {
      await fn();
    } finally {
      setBusyDocActionKey(null);
    }
  };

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
        : sectionParam === "service-handover"
        ? "section-service-handover"
        : "";
    if (!targetId) return;
    const timer = setTimeout(() => {
      document.getElementById(targetId)?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 100);
    return () => clearTimeout(timer);
  }, [sectionParam, activeTrack]);

  const {
    activePrs,
    archivedPrs,
    activePos,
    archivedPos,
    projectVendorEvals,
    projectGrs,
    projectHandovers,
    activeUspks,
    archivedUspks,
    projectTechEvals,
    activeSpks,
    archivedSpks,
    projectServiceHandovers,
    totalArchivedCount,
    totalPoValue,
    totalSpkValue,
  } = useMemo(() => {
    const allPrs = prs.filter((p) => p.projectId === projectId);
    const nextActivePrs = allPrs.filter((p) => !p.deletedAt);
    const nextArchivedPrs = allPrs.filter((p) => !!p.deletedAt);
    const activePrIdSet = new Set(nextActivePrs.map((pr) => pr.id));

    const allPos = pos.filter((p) => p.projectId === projectId);
    const nextActivePos = allPos.filter((p) => !p.deletedAt);
    const nextArchivedPos = allPos.filter((p) => !!p.deletedAt);
    const activePoIdSet = new Set(nextActivePos.map((po) => po.id));

    const nextVendorEvals = vendorEvaluations.filter((ve) => activePrIdSet.has(ve.prId));
    const nextGrs = grs.filter((g) => activePoIdSet.has(g.poId));
    const nextHandovers = goodsHandovers.filter(
      (gh) => activePoIdSet.has(gh.poId) || gh.projectId === projectId
    );

    const allUspks = uspks.filter((u) => u.projectId === projectId);
    const nextActiveUspks = allUspks.filter((u) => !u.deletedAt);
    const nextArchivedUspks = allUspks.filter((u) => !!u.deletedAt);
    const activeUspkIdSet = new Set(nextActiveUspks.map((u) => u.id));

    const nextTechEvals = technicalEvaluations.filter(
      (e) => e.projectId === projectId && activeUspkIdSet.has(e.uspkId)
    );

    const allSpks = spkContracts.filter((s) => s.projectId === projectId);
    const nextActiveSpks = allSpks.filter((s) => !s.deletedAt);
    const nextArchivedSpks = allSpks.filter((s) => !!s.deletedAt);
    const nextServiceHandovers = serviceHandovers.filter((h) => h.projectId === projectId);

    return {
      activePrs: nextActivePrs,
      archivedPrs: nextArchivedPrs,
      activePos: nextActivePos,
      archivedPos: nextArchivedPos,
      projectVendorEvals: nextVendorEvals,
      projectGrs: nextGrs,
      projectHandovers: nextHandovers,
      activeUspks: nextActiveUspks,
      archivedUspks: nextArchivedUspks,
      projectTechEvals: nextTechEvals,
      activeSpks: nextActiveSpks,
      archivedSpks: nextArchivedSpks,
      projectServiceHandovers: nextServiceHandovers,
      totalArchivedCount:
        nextArchivedPrs.length +
        nextArchivedPos.length +
        nextArchivedUspks.length +
        nextArchivedSpks.length,
      totalPoValue: nextActivePos.reduce((sum, p) => sum + (p.poValue || 0), 0),
      totalSpkValue: nextActiveSpks.reduce((sum, s) => sum + (s.value || 0), 0),
    };
  }, [
    prs,
    pos,
    vendorEvaluations,
    grs,
    goodsHandovers,
    uspks,
    technicalEvaluations,
    spkContracts,
    serviceHandovers,
    projectId,
  ]);

  if (!project) return null;

  const isAfceApproved = project.afceStatus === "Approved";
  const canCreateProcurement = canEditProjects && isAfceApproved;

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
        "PO hanya bisa diterbitkan untuk PR yang memiliki minimal satu evaluasi vendor direkomendasikan."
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
        "SPK hanya bisa diterbitkan setelah evaluasi teknis direkomendasikan atau USPK disetujui."
      );
      return;
    }
    setSelectedUspkForSpk(uspk);
    setSpkDialogOpen(true);
  };

  const openEditPr = (pr: PurchaseRequisition) => {
    setEditingPr(pr);
    setEditPrNumber(pr.prNumber);
    setEditSapPrNumber(pr.sapPrNumber || "");
    setEditPrDesc(pr.description);
    setEditPrStatus(pr.status);
    setEditPrDeadline(pr.poDeadlineDate || "");
    setEditPrAttachment(pr.attachmentName || "");
  };

  const handleSavePrEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPr || isProcessingAction) return;
    setIsProcessingAction(true);
    try {
      const ok = await updatePr(editingPr.id, {
        prNumber: editPrNumber.trim(),
        sapPrNumber: editSapPrNumber.trim() || null,
        description: editPrDesc.trim(),
        status: editPrStatus,
        poDeadlineDate: editPrDeadline.trim() || null,
        attachmentName: editPrAttachment.trim() || null,
      });
      if (ok) setEditingPr(null);
    } finally {
      setIsProcessingAction(false);
    }
  };

  const openEditPo = (po: PurchaseOrder) => {
    setEditingPo(po);
    setEditPoNumber(po.poNumber);
    setEditPoDate(po.poDate);
    setEditPoReleaseDate(po.releaseDate || "");
    setEditPoDeadline(po.materialDeadlineDate || "");
    setEditPoStatus(po.status);
    setEditPoAttachment(po.attachmentName || "");
  };

  const handleSavePoEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPo || isProcessingAction) return;
    setIsProcessingAction(true);
    try {
      const ok = await updatePo(editingPo.id, {
        poNumber: editPoNumber.trim(),
        poDate: editPoDate,
        releaseDate: editPoReleaseDate.trim() || null,
        materialDeadlineDate: editPoDeadline.trim() || null,
        status: editPoStatus,
        attachmentName: editPoAttachment.trim() || null,
      });
      if (ok) setEditingPo(null);
    } finally {
      setIsProcessingAction(false);
    }
  };

  const openEditGoodsHandover = (gh: GoodsHandover) => {
    setEditingGoodsHandover(gh);
    setEditGhNumber(gh.handoverNumber);
    setEditGhDate(gh.handoverDate);
    setEditGhReceiver(gh.receiverName);
    setEditGhGiver(gh.giverName);
    setEditGhStatus(gh.status);
    setEditGhNotes(gh.notes || "");
    setEditGhAttachment(gh.attachmentName || "");
  };

  const handleSaveGoodsHandoverEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingGoodsHandover || isProcessingAction) return;
    setIsProcessingAction(true);
    try {
      const ok = await updateGoodsHandover(editingGoodsHandover.id, {
        handoverNumber: editGhNumber.trim(),
        handoverDate: editGhDate,
        receiverName: editGhReceiver.trim(),
        giverName: editGhGiver.trim(),
        status: editGhStatus,
        notes: editGhNotes.trim() || undefined,
        attachmentName: editGhAttachment.trim() || undefined,
      });
      if (ok) setEditingGoodsHandover(null);
    } finally {
      setIsProcessingAction(false);
    }
  };

  const openEditUspk = (u: USPKItem) => {
    setEditingUspk(u);
    setEditUspkNumber(u.uspkNumber);
    setEditUspkScope(u.scope);
    setEditUspkValue(u.value);
    setEditUspkVol(u.targetVolume ?? "");
    setEditUspkUnit(u.unit || "M3");
    setEditUspkStart(u.startDate);
    setEditUspkEnd(u.endDate);
    setEditUspkAttachment(u.attachmentName || "");
  };

  const handleSaveUspkEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUspk || isProcessingAction) return;
    setIsProcessingAction(true);
    try {
      const ok = await updateUspk(editingUspk.id, {
        uspkNumber: editUspkNumber.trim(),
        scope: editUspkScope.trim(),
        value: Number(editUspkValue),
        targetVolume: typeof editUspkVol === "number" ? editUspkVol : undefined,
        unit: editUspkUnit.trim().toUpperCase(),
        startDate: editUspkStart,
        endDate: editUspkEnd,
        attachmentName: editUspkAttachment.trim() || undefined,
      });
      if (ok) setEditingUspk(null);
    } finally {
      setIsProcessingAction(false);
    }
  };

  const openEditSpk = (s: SPKContract) => {
    setEditingSpk(s);
    setEditSpkNumber(s.spkNumber);
    setEditSpkValue(s.value);
    setEditSpkVol(s.targetVolume ?? "");
    setEditSpkUnit(s.unit || "M3");
    setEditSpkStart(s.startDate);
    setEditSpkEnd(s.endDate);
    setEditSpkStatus(s.status);
    setEditSpkNotes(s.notes || "");
    setEditSpkAttachment(s.attachmentName || "");
  };

  const handleSaveSpkEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSpk || isProcessingAction) return;
    setIsProcessingAction(true);
    try {
      const ok = await updateSpk(editingSpk.id, {
        spkNumber: editSpkNumber.trim(),
        value: Number(editSpkValue),
        targetVolume: typeof editSpkVol === "number" ? editSpkVol : undefined,
        unit: editSpkUnit.trim().toUpperCase(),
        startDate: editSpkStart,
        endDate: editSpkEnd,
        status: editSpkStatus,
        notes: editSpkNotes.trim() || undefined,
        attachmentName: editSpkAttachment.trim() || undefined,
      });
      if (ok) setEditingSpk(null);
    } finally {
      setIsProcessingAction(false);
    }
  };

  const handleConfirmDeleteGr = async () => {
    if (!deleteGrTarget || isProcessingAction) return;
    setIsProcessingAction(true);
    try {
      const ok = await deleteGoodsReceipt(deleteGrTarget.id);
      if (ok) setDeleteGrTarget(null);
    } finally {
      setIsProcessingAction(false);
    }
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
      header: "Nomor PR dan SAP",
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
      header: "Item pekerjaan",
      accessor: (pr) => <span className="text-xs text-ink-primary">{pr.workItemName}</span>,
    },
    {
      key: "releaseDate",
      header: "Tanggal rilis",
      numeric: true,
      accessor: (pr) => (
        <div className="space-y-0.5 tabular-nums">
          <span className="text-xs font-mono text-ink-secondary block">
            {formatIDDate(pr.releaseDate)}
          </span>
          {pr.poDeadlineDate && (
            <span className="text-[11px] text-ink-muted block">
              Tenggat PO: {formatIDDate(pr.poDeadlineDate)}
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
      header: "Evaluasi rekanan",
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
                : `${prEvals.length} evaluasi (belum layak)`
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
      header: "PO terhubung",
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
        if (!canEditProjects && !canApproveEvaluations) return null;
        const linkedPos = activePos.filter((po) => po.relatedPrId === pr.id);
        const prEvals = vendorEvaluations.filter((ve) => ve.prId === pr.id);
        const recommendedEval = prEvals.find((e) => e.result === "RECOMMENDED");
        return (
          <div className="flex items-center justify-end gap-1.5">
            {canEditProjects && pr.status === "Draft" && (
              <Button
                size="sm"
                variant="outline"
                isLoading={busyDocActionKey === `release-pr-${pr.id}`}
                disabled={busyDocActionKey !== null}
                onClick={() =>
                  void runBusyDocAction(`release-pr-${pr.id}`, () =>
                    updatePr(pr.id, { status: "Released" })
                  )
                }
                className="h-8 text-xs px-2.5 gap-1"
              >
                <Send className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                Rilis PR
              </Button>
            )}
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
            {canEditProjects && (
              <>
                <Button
                  size="sm"
                  disabled={!canCreateProcurement || !recommendedEval || pr.status !== "Released"}
                  title={
                    pr.status !== "Released"
                      ? "Rilis PR dulu sebelum menerbitkan PO"
                      : !recommendedEval
                      ? "Lakukan evaluasi vendor (direkomendasikan) sebelum menerbitkan PO"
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
                  aria-label={`Ubah PR ${pr.prNumber}`}
                  onClick={() => openEditPr(pr)}
                  className="h-8 w-8 text-ink-muted hover:text-ink-primary"
                >
                  <Pencil className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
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
              </>
            )}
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
      header: "Rekanan vendor",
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
          status={ve.result === "RECOMMENDED" ? "Direkomendasikan" : "Tidak direkomendasikan"}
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
      header: "PR referensi",
      accessor: (po) => (
        <span className="font-mono tabular-nums text-xs text-ink-secondary">
          {po.relatedPrNumber}
        </span>
      ),
    },
    {
      key: "supplierName",
      header: "Rekanan penyedia",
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
              Tenggat material: {formatIDDate(po.materialDeadlineDate)}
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
            status={poHandover.status === "COMPLETED" ? "BAST selesai" : "BAST menunggu"}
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
            {po.status === "Draft" && (
              <Button
                size="sm"
                variant="outline"
                isLoading={busyDocActionKey === `release-po-${po.id}`}
                disabled={busyDocActionKey !== null}
                onClick={() =>
                  void runBusyDocAction(`release-po-${po.id}`, () =>
                    updatePo(po.id, { status: "Released" })
                  )
                }
                className="h-8 text-xs px-2.5 gap-1"
              >
                <Send className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" /> Rilis PO
              </Button>
            )}
            <Button
              size="sm"
              variant="outline"
              disabled={po.status !== "Released"}
              title={
                po.status !== "Released"
                  ? "GR hanya tersedia untuk PO yang sudah dirilis"
                  : "Catat penerimaan barang (GR)"
              }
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
              disabled={!!poHandover || po.status === "Draft" || po.status === "Cancelled"}
              title={
                poHandover
                  ? `BAST ${poHandover.handoverNumber} sudah tercatat untuk PO ini`
                  : "Catat BAST barang"
              }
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
              aria-label={`Ubah PO ${po.poNumber}`}
              onClick={() => openEditPo(po)}
              className="h-8 w-8 text-ink-muted hover:text-ink-primary"
            >
              <Pencil className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
            </Button>
            <Button
              size="icon"
              variant="ghost"
              aria-label={`Arsipkan PO ${po.poNumber}`}
              disabled={poGrs.length > 0 || !!poHandover}
              title={
                poGrs.length > 0 || !!poHandover
                  ? "PO yang sudah memiliki GR atau BAST tidak bisa diarsipkan"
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
      header: "Status item",
      accessor: (it) => <StatusPill status={it.status} size="sm" />,
    },
  ];

  const grColumns: CompactColumn<GoodsReceipt>[] = [
    {
      key: "grNumber",
      header: "No. GR dan PO",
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
      header: "Tanggal terima",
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
    ...(canEditProjects
      ? [
          {
            key: "actions",
            header: "Aksi",
            align: "right" as const,
            accessor: (gr: GoodsReceipt) => {
              const hasCompletedBast = projectHandovers.some(
                (h) => h.poId === gr.poId && h.status === "COMPLETED"
              );
              return (
                <Button
                  size="icon"
                  variant="ghost"
                  disabled={hasCompletedBast}
                  aria-label={`Hapus GR ${gr.grNumber}`}
                  title={
                    hasCompletedBast
                      ? "GR terkunci karena PO sudah memiliki BAST selesai"
                      : "Hapus catatan GR"
                  }
                  onClick={() => setDeleteGrTarget(gr)}
                  className="h-8 w-8 text-ink-muted hover:text-status-danger-text hover:bg-status-danger-bg"
                >
                  <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                </Button>
              );
            },
          } satisfies CompactColumn<GoodsReceipt>,
        ]
      : []),
  ];

  const handoverColumns: CompactColumn<GoodsHandover>[] = [
    {
      key: "handoverNumber",
      header: "No. BAST dan PO",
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
      header: "Penyerah dan penerima",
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
    ...(canEditProjects
      ? [
          {
            key: "actions",
            header: "Aksi",
            align: "right" as const,
            accessor: (gh: GoodsHandover) => (
              <div className="flex items-center justify-end gap-1">
                {gh.status === "PENDING" && (
                  <Button
                    size="xs"
                    variant="outline"
                    onClick={() => void updateGoodsHandover(gh.id, { status: "COMPLETED" })}
                    className="gap-1 text-status-success-text"
                  >
                    <CheckCircle2 className="w-3 h-3" strokeWidth={1.75} aria-hidden="true" />
                    Selesaikan BAST
                  </Button>
                )}
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label={`Ubah BAST ${gh.handoverNumber}`}
                  onClick={() => openEditGoodsHandover(gh)}
                  className="h-8 w-8 text-ink-muted hover:text-ink-primary"
                >
                  <Pencil className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                </Button>
              </div>
            ),
          } satisfies CompactColumn<GoodsHandover>,
        ]
      : []),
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
            {formatIDDate(uspk.startDate)} sampai {formatIDDate(uspk.endDate)}
          </span>
        </div>
      ),
    },
    {
      key: "vendorName",
      header: "Rekanan kontraktor",
      accessor: (uspk) => <span className="font-medium text-xs text-ink-primary">{uspk.vendorName}</span>,
    },
    {
      key: "scope",
      header: "Lingkup dan volume",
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
      header: "Nilai usulan",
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
      header: "Evaluasi teknis",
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
                : "Tidak disetujui"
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
        if (!canEditProjects && !canApproveEvaluations) return null;
        const evalRecord = projectTechEvals.find((e) => e.uspkId === uspk.id);
        const spk = activeSpks.find((s) => s.uspkId === uspk.id);
        const canReleaseSpk =
          !spk &&
          canCreateProcurement &&
          (evalRecord?.result === "RECOMMENDED" || uspk.status === "APPROVED");
        return (
          <div className="flex items-center justify-end gap-1.5">
            {canEditProjects && uspk.status === "DRAFT" && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => void updateUspkStatus(uspk.id, "SUBMITTED")}
                className="h-8 text-xs px-2.5 gap-1"
              >
                <Send className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                Ajukan USPK
              </Button>
            )}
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
            {canEditProjects && (
              <>
                {!spk && (
                  <Button
                    size="sm"
                    disabled={!canReleaseSpk}
                    title={
                      !canReleaseSpk
                        ? "Memerlukan evaluasi teknis direkomendasikan atau USPK disetujui"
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
                  aria-label={`Ubah USPK ${uspk.uspkNumber}`}
                  onClick={() => openEditUspk(uspk)}
                  className="h-8 w-8 text-ink-muted hover:text-ink-primary"
                >
                  <Pencil className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                </Button>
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
              </>
            )}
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
          status={te.result === "RECOMMENDED" ? "Direkomendasikan" : "Tidak disetujui"}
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
      header: "Kontraktor dan paket",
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
      header: "Realisasi volume",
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
      header: "Nilai kontrak",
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
      header: "Periode pelaksanaan",
      accessor: (spk) => {
        const duration = calculateDaysBetween(spk.startDate, spk.endDate);
        return (
          <div className="font-mono tabular-nums text-[11px]">
            <span className="block text-ink-primary">
              {formatIDDate(spk.startDate)} sampai {formatIDDate(spk.endDate)}
            </span>
            <span className="text-ink-muted">{duration} hari</span>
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
            {spk.status !== "DRAFT" && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  const hasPho = projectServiceHandovers.some(
                    (h) => h.spkId === spk.id && h.handoverType === "PHO"
                  );
                  setSelectedSpkForServiceHandover(spk);
                  setEditingServiceHandover(null);
                  setServiceHandoverDefaultType(hasPho ? "FHO" : "PHO");
                  setServiceHandoverDialogOpen(true);
                }}
                className="h-8 text-xs px-2.5 gap-1"
              >
                <FileCheck className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                PHO/FHO
              </Button>
            )}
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
                  <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" /> Buka kembali
                </>
              )}
            </Button>
            <Button
              size="icon"
              variant="ghost"
              aria-label={`Ubah SPK ${spk.spkNumber}`}
              onClick={() => openEditSpk(spk)}
              className="h-8 w-8 text-ink-muted hover:text-ink-primary"
            >
              <Pencil className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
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

  const serviceHandoverColumns: CompactColumn<ServiceHandover>[] = [
    {
      key: "handoverNumber",
      header: "Dokumen dan SPK",
      accessor: (sh) => {
        const spk = activeSpks.find((s) => s.id === sh.spkId);
        return (
          <div>
            <div className="flex items-center gap-1.5">
              <span className="font-mono tabular-nums font-bold text-xs text-ink-primary">
                {sh.handoverNumber}
              </span>
              <StatusPill
                status={sh.handoverType}
                tone={sh.handoverType === "FHO" ? "success" : "info"}
                size="sm"
              />
            </div>
            <div className="font-mono tabular-nums text-[11px] text-ink-muted">
              {spk?.spkNumber || sh.spkNumber || "-"}
            </div>
          </div>
        );
      },
    },
    {
      key: "handoverDate",
      header: "Tanggal dan retensi",
      numeric: true,
      accessor: (sh) => (
        <div className="font-mono tabular-nums text-xs">
          <div className="text-ink-primary">{formatIDDate(sh.handoverDate)}</div>
          {sh.retentionEndDate && (
            <div className="text-[11px] text-ink-muted">
              Retensi hingga {formatIDDate(sh.retentionEndDate)}
            </div>
          )}
        </div>
      ),
    },
    {
      key: "parties",
      header: "Penyerah dan penerima",
      accessor: (sh) => (
        <div>
          <div className="font-medium text-xs text-ink-primary">{sh.giverName}</div>
          <div className="text-[11px] text-ink-muted">Ke: {sh.receiverName}</div>
        </div>
      ),
    },
    {
      key: "status",
      header: "Status",
      accessor: (sh) => <StatusPill status={sh.status} size="sm" />,
    },
    {
      key: "attachment",
      header: "Berkas",
      accessor: (sh) =>
        sh.attachmentName ? (
          <AttachmentPreview
            filename={sh.attachmentName}
            fileUrl={
              sh.attachmentName.startsWith("/") || sh.attachmentName.startsWith("http")
                ? sh.attachmentName
                : undefined
            }
            title={`BAST Jasa ${sh.handoverType}`}
          />
        ) : (
          <span className="text-[11px] text-ink-muted">-</span>
        ),
    },
    ...(canEditProjects
      ? [
          {
            key: "actions",
            header: "Aksi",
            align: "right" as const,
            accessor: (sh: ServiceHandover) => (
              <Button
                size="icon"
                variant="ghost"
                aria-label={`Ubah BAST Jasa ${sh.handoverNumber}`}
                onClick={() => {
                  setSelectedSpkForServiceHandover(null);
                  setEditingServiceHandover(sh);
                  setServiceHandoverDefaultType(sh.handoverType);
                  setServiceHandoverDialogOpen(true);
                }}
                className="h-8 w-8 text-ink-muted hover:text-ink-primary"
              >
                <Pencil className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
              </Button>
            ),
          } satisfies CompactColumn<ServiceHandover>,
        ]
      : []),
  ];

  return (
    <div className="space-y-4">
      {!isAfceApproved && (
        <div className="rounded-lg border border-status-warning-border bg-status-warning-bg p-3.5 flex items-start gap-3 text-xs">
          <AlertTriangle className="w-4 h-4 text-status-warning-text shrink-0 mt-0.5" strokeWidth={1.75} aria-hidden="true" />
          <div>
            <p className="font-semibold text-status-warning-text">
              Dokumen AFCE belum disetujui
            </p>
            <p className="text-status-warning-text/90 mt-0.5">
              Penerbitan PR, PO, USPK, dan SPK dikunci sampai persetujuan AFCE SAP dicatat penuh.
            </p>
          </div>
        </div>
      )}

      {/* Kontrol Anggaran AFCE (PO + SPK) */}
      <AfceBudgetBar
        projectId={projectId}
        afces={afces}
        pos={pos}
        spkContracts={spkContracts}
      />

      {/* Header & Track Switcher */}
      <div className="rounded-lg border border-line bg-surface overflow-hidden">
        <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="p-1.5 rounded-md bg-brand-subtle border border-brand-border text-brand-subtle-text">
                <Layers className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
              </span>
              <h2 className="text-base font-semibold text-ink-primary">
                Pengadaan barang dan kontrak jasa
              </h2>
            </div>
            <p className="text-xs text-ink-secondary mt-0.5">
              Kelola pengadaan barang (PR, evaluasi vendor, PO, GR, BAST) dan kontrak jasa (USPK, evaluasi teknis, SPK).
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
                <Plus className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" /> Catat PR (barang)
              </Button>
              <Button
                size="sm"
                disabled={!canCreateProcurement}
                onClick={() => setUspkDialogOpen(true)}
                className="h-9 text-xs gap-1.5 font-medium"
              >
                <Plus className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" /> Buat USPK (jasa)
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
                  Jalur barang ({activePrs.length} PR / {activePos.length} PO)
                </span>
              </TabsTrigger>
              <TabsTrigger variant="view-switcher" value="jasa" className="gap-2">
                <Briefcase className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                <span>
                  Jalur jasa ({activeUspks.length} USPK / {activeSpks.length} SPK)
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
                  Tampilkan arsip terhapus ({totalArchivedCount})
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
                <span className="font-semibold text-ink-primary block">PR diterbitkan</span>
                <span className="text-[11px] text-ink-muted tabular-nums">
                  {activePrs.length} dokumen PR
                </span>
              </div>
            </div>

            <div className="p-3 rounded-lg border border-line bg-surface flex items-center gap-2.5">
              <span className="w-6 h-6 rounded-full bg-status-neutral-bg text-status-neutral-text border border-status-neutral-border flex items-center justify-center font-bold text-xs shrink-0 tabular-nums">
                2
              </span>
              <div>
                <span className="font-semibold text-ink-primary block">Evaluasi vendor</span>
                <span className="text-[11px] text-ink-muted tabular-nums">
                  {projectVendorEvals.length} catatan evaluasi
                </span>
              </div>
            </div>

            <div className="p-3 rounded-lg border border-line bg-surface flex items-center gap-2.5">
              <span className="w-6 h-6 rounded-full bg-status-warning-bg text-status-warning-text border border-status-warning-border flex items-center justify-center font-bold text-xs shrink-0 tabular-nums">
                3
              </span>
              <div>
                <span className="font-semibold text-ink-primary block">PO diterbitkan</span>
                <span className="text-[11px] text-ink-muted tabular-nums">
                  {activePos.length} dokumen PO
                </span>
              </div>
            </div>

            <div className="p-3 rounded-lg border border-line bg-surface flex items-center gap-2.5">
              <span className="w-6 h-6 rounded-full bg-status-success-bg text-status-success-text border border-status-success-border flex items-center justify-center font-bold text-xs shrink-0 tabular-nums">
                4
              </span>
              <div>
                <span className="font-semibold text-ink-primary block">GR dan BAST</span>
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
                  PO hanya bisa diterbitkan setelah PR memiliki evaluasi rekanan yang direkomendasikan.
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
                          <span>PO terhubung ke <span className="font-mono">{pr.prNumber}</span></span>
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
                                      disabled={po.status !== "Released"}
                                      title={
                                        po.status !== "Released"
                                          ? "GR hanya tersedia untuk PO berstatus Released"
                                          : "Catat penerimaan barang (GR)"
                                      }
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
                                      disabled={!!poHandover || po.status === "Draft" || po.status === "Cancelled"}
                                      title={
                                        poHandover
                                          ? `BAST ${poHandover.handoverNumber} sudah tercatat untuk PO ini`
                                          : po.status === "Draft" || po.status === "Cancelled"
                                          ? "BAST hanya bisa dicatat untuk PO yang sudah dirilis atau ditutup"
                                          : "Catat BAST barang"
                                      }
                                      onClick={() => {
                                        setSelectedPoForHandover(po);
                                        setHandoverDialogOpen(true);
                                      }}
                                      className="h-8 text-xs px-2.5 gap-1"
                                    >
                                      <BadgeCheck className="w-3.5 h-3.5 text-brand-subtle-text" strokeWidth={1.75} aria-hidden="true" />
                                      {poHandover ? "BAST tercatat" : "Catat BAST"}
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
                  Riwayat evaluasi rekanan barang ({projectVendorEvals.length})
                </CardTitle>
                <p className="text-xs text-ink-secondary mt-0.5">
                  Penilaian kualifikasi penawaran vendor sebelum PO diterbitkan.
                </p>
              </div>
              {canApproveEvaluations && isAfceApproved && activePrs.length > 0 && (() => {
                const targetPr =
                  activePrs.find(
                    (pr) => !projectVendorEvals.some((ve) => ve.prId === pr.id)
                  ) || activePrs[0];
                return (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setSelectedPrForEval(targetPr);
                      setEvalDialogOpen(true);
                    }}
                    className="h-9 text-xs gap-1.5"
                  >
                    <ClipboardCheck className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" /> Catat evaluasi vendor
                  </Button>
                );
              })()}
            </CardHeader>
            <CardContent className="p-0">
              <CompactTable
                columns={vendorEvalColumns}
                data={projectVendorEvals}
                keyExtractor={(ve) => ve.id}
                emptyState={{
                  title: "Belum ada catatan evaluasi rekanan",
                  description: "Catat hasil evaluasi vendor pada baris PR untuk memulai penerbitan PO.",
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
                  Purchase Order (PO) dan item material ({activePos.length})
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
                  <Plus className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" /> Terbitkan PO baru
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
                  description: "Evaluasi PR terlebih dahulu, lalu terbitkan PO baru untuk proyek ini.",
                }}
                renderExpandedRow={(po) => {
                  if (!expandedPoIds[po.id]) return null;
                  return (
                    <div className="p-3 pl-10 space-y-2 border-b border-line-subtle">
                      <div className="flex items-center justify-between text-xs font-semibold text-ink-primary">
                        <span>Rincian material PO <span className="font-mono">{po.poNumber}</span></span>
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
                  Riwayat Goods Receipt (GR) ({projectGrs.length})
                </CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                <CompactTable
                  columns={grColumns}
                  data={projectGrs}
                  keyExtractor={(gr) => gr.id}
                  emptyState={{
                    title: "Belum ada transaksi penerimaan gudang (GR)",
                    description: "Catat penerimaan barang (GR) melalui baris PO di atas.",
                  }}
                  className="border-0 rounded-none"
                />
              </CardContent>
            </Card>

            <Card id="section-bast" className="border-line bg-surface overflow-hidden scroll-mt-20">
              <CardHeader className="pb-3 border-b border-line-subtle flex flex-row flex-wrap items-center justify-between gap-2">
                <CardTitle className="text-sm font-semibold text-ink-primary flex items-center gap-2">
                  <FileCheck className="w-4 h-4 text-status-info-text" strokeWidth={1.75} aria-hidden="true" />
                  Berita Acara Serah Terima ({projectHandovers.length})
                </CardTitle>
                {canEditProjects && activePos.length > 0 && (() => {
                  const eligiblePoForBast = activePos.find(
                    (po) =>
                      po.status !== "Draft" &&
                      po.status !== "Cancelled" &&
                      !projectHandovers.some((h) => h.poId === po.id)
                  );
                  return (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={!eligiblePoForBast}
                      title={
                        eligiblePoForBast
                          ? `Catat BAST untuk ${eligiblePoForBast.poNumber}`
                          : "Seluruh PO aktif sudah memiliki BAST atau masih berstatus draf"
                      }
                      onClick={() => {
                        if (!eligiblePoForBast) return;
                        setSelectedPoForHandover(eligiblePoForBast);
                        setHandoverDialogOpen(true);
                      }}
                      className="h-8 text-xs gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" /> Catat BAST
                    </Button>
                  );
                })()}
              </CardHeader>
              <CardContent className="p-0">
                <CompactTable
                  columns={handoverColumns}
                  data={projectHandovers}
                  keyExtractor={(gh) => gh.id}
                  emptyState={{
                    title: "Belum ada dokumen BAST",
                    description: "Catat dokumen BAST setelah barang pesanan selesai diterima di lokasi.",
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
                  {activeUspks.length} dokumen USPK
                </span>
              </div>
            </div>

            <div className="p-3 rounded-lg border border-line bg-surface flex items-center gap-2.5">
              <span className="w-6 h-6 rounded-full bg-status-neutral-bg text-status-neutral-text border border-status-neutral-border flex items-center justify-center font-bold text-xs shrink-0 tabular-nums">
                2
              </span>
              <div>
                <span className="font-semibold text-ink-primary block">Evaluasi teknis</span>
                <span className="text-[11px] text-ink-muted tabular-nums">
                  {projectTechEvals.length} evaluasi
                </span>
              </div>
            </div>

            <div className="p-3 rounded-lg border border-line bg-surface flex items-center gap-2.5">
              <span className="w-6 h-6 rounded-full bg-status-success-bg text-status-success-text border border-status-success-border flex items-center justify-center font-bold text-xs shrink-0 tabular-nums">
                3
              </span>
              <div>
                <span className="font-semibold text-ink-primary block">Kontrak SPK rilis</span>
                <span className="text-[11px] text-ink-muted tabular-nums">
                  {activeSpks.length} dokumen SPK
                </span>
              </div>
            </div>

            <div className="p-3 rounded-lg border border-line bg-surface flex items-center gap-2.5">
              <span className="w-6 h-6 rounded-full bg-status-warning-bg text-status-warning-text border border-status-warning-border flex items-center justify-center font-bold text-xs shrink-0 tabular-nums">
                4
              </span>
              <div>
                <span className="font-semibold text-ink-primary block">Pelaksanaan lapangan</span>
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
                  Satu USPK hanya bisa terbit menjadi satu SPK setelah evaluasi teknis direkomendasikan atau USPK disetujui.
                </p>
              </div>
              {canCreateProcurement && (
                <Button
                  size="sm"
                  onClick={() => setUspkDialogOpen(true)}
                  className="h-9 text-xs gap-1"
                >
                  <Plus className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" /> Buat USPK baru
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
            <CardHeader className="pb-3 border-b border-line-subtle flex flex-row flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle className="text-sm font-semibold text-ink-primary">
                  Riwayat evaluasi teknis jasa ({projectTechEvals.length})
                </CardTitle>
                <p className="text-xs text-ink-secondary mt-0.5">
                  Penilaian kelayakan teknis kontraktor sebelum kontrak SPK diterbitkan.
                </p>
              </div>
              {canApproveEvaluations && isAfceApproved && activeUspks.length > 0 && (() => {
                const targetUspk =
                  activeUspks.find(
                    (u) => !projectTechEvals.some((te) => te.uspkId === u.id)
                  ) || activeUspks[0];
                return (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setSelectedUspkForEval(targetUspk);
                      setTechEvalDialogOpen(true);
                    }}
                    className="h-9 text-xs gap-1.5"
                  >
                    <ClipboardCheck className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" /> Catat evaluasi teknis
                  </Button>
                );
              })()}
            </CardHeader>
            <CardContent className="p-0">
              <CompactTable
                columns={techEvalColumns}
                data={projectTechEvals}
                keyExtractor={(te) => te.id}
                emptyState={{
                  title: "Belum ada catatan evaluasi teknis",
                  description: "Catat hasil evaluasi teknis pada baris USPK untuk membuka penerbitan SPK.",
                }}
                className="border-0 rounded-none"
              />
            </CardContent>
          </Card>

          {/* Tabel Kontrak SPK */}
          <Card id="section-spk" className="border-line bg-surface overflow-hidden scroll-mt-20">
            <CardHeader className="pb-3 border-b border-line-subtle flex flex-row flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle className="text-sm font-semibold text-ink-primary">
                  Surat Perintah Kerja (SPK) dan realisasi volume ({activeSpks.length})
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
                  description: "Evaluasi USPK terlebih dahulu, lalu terbitkan SPK untuk memulai pelaksanaan jasa.",
                }}
                className="border-0 rounded-none"
              />
            </CardContent>
          </Card>

          {/* Tabel Serah Terima Jasa (PHO / FHO) */}
          <Card id="section-service-handover" className="border-line bg-surface overflow-hidden scroll-mt-20">
            <CardHeader className="pb-3 border-b border-line-subtle flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <CardTitle className="text-sm font-semibold text-ink-primary">
                  Serah terima jasa (PHO dan FHO) ({projectServiceHandovers.length})
                </CardTitle>
                <p className="text-xs text-ink-secondary mt-0.5">
                  Catat serah terima pertama (PHO) dan serah terima akhir (FHO) untuk kontrak SPK jasa.
                </p>
              </div>
              {canEditProjects && activeSpks.some((s) => s.status !== "DRAFT") && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    const defaultSpk =
                      activeSpks.find((s) => s.status === "ACTIVE") ||
                      activeSpks.find((s) => s.status !== "DRAFT") ||
                      null;
                    setSelectedSpkForServiceHandover(defaultSpk);
                    setEditingServiceHandover(null);
                    setServiceHandoverDefaultType("PHO");
                    setServiceHandoverDialogOpen(true);
                  }}
                  className="h-8 text-xs gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                  Catat PHO / FHO
                </Button>
              )}
            </CardHeader>
            <CardContent className="p-0">
              <CompactTable
                columns={serviceHandoverColumns}
                data={projectServiceHandovers}
                keyExtractor={(sh) => sh.id}
                emptyState={{
                  title: "Belum ada serah terima jasa (PHO/FHO)",
                  description:
                    "Catat dokumen PHO saat pekerjaan selesai fisik dan FHO setelah masa pemeliharaan berakhir.",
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
              Arsip dokumen pengadaan terhapus ({totalArchivedCount})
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
                  isLoading={busyDocActionKey === `restore-pr-${pr.id}`}
                  disabled={busyDocActionKey !== null}
                  onClick={() =>
                    void runBusyDocAction(`restore-pr-${pr.id}`, () => restorePr(pr.id))
                  }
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
                  isLoading={busyDocActionKey === `restore-po-${po.id}`}
                  disabled={busyDocActionKey !== null}
                  onClick={() =>
                    void runBusyDocAction(`restore-po-${po.id}`, () => restorePo(po.id))
                  }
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
                  isLoading={busyDocActionKey === `restore-uspk-${u.id}`}
                  disabled={busyDocActionKey !== null}
                  onClick={() =>
                    void runBusyDocAction(`restore-uspk-${u.id}`, () => restoreUspk(u.id))
                  }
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
                  isLoading={busyDocActionKey === `restore-spk-${s.id}`}
                  disabled={busyDocActionKey !== null}
                  onClick={() =>
                    void runBusyDocAction(`restore-spk-${s.id}`, () => restoreSpk(s.id))
                  }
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
              Arsipkan dokumen pengadaan
            </DialogTitle>
            <DialogDescription className="text-xs pt-1">
              Dokumen {archiveTarget?.label} akan dipindahkan ke arsip terhapus. Anda dapat memulihkannya kapan saja.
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
              Arsipkan dokumen
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!spkStatusTarget} onOpenChange={(o) => !o && setSpkStatusTarget(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-sm font-semibold">
              {spkStatusTarget?.nextStatus === "CLOSED"
                ? "Tutup kontrak SPK"
                : "Aktifkan kembali SPK"}
            </DialogTitle>
            <DialogDescription className="text-xs pt-1">
              {spkStatusTarget?.nextStatus === "CLOSED"
                ? `Kontrak ${spkStatusTarget?.spk.spkNumber} akan ditandai selesai dan input progres baru untuk SPK ini akan dikunci.`
                : `Kontrak ${spkStatusTarget?.spk.spkNumber} akan diaktifkan kembali agar pencatatan progres bisa dilanjutkan.`}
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
              Ubah status SPK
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
      <ServiceHandoverDialog
        open={serviceHandoverDialogOpen}
        onOpenChange={(o) => {
          setServiceHandoverDialogOpen(o);
          if (!o) {
            setEditingServiceHandover(null);
            setSelectedSpkForServiceHandover(null);
          }
        }}
        project={project}
        spk={selectedSpkForServiceHandover}
        existingHandover={editingServiceHandover}
        defaultType={serviceHandoverDefaultType}
      />

      {/* Konfirmasi Hapus Goods Receipt */}
      <Dialog
        open={!!deleteGrTarget}
        onOpenChange={(o) => {
          if (!o && !isProcessingAction) setDeleteGrTarget(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-sm font-semibold">Hapus catatan GR</DialogTitle>
            <DialogDescription className="text-xs pt-1">
              Catatan penerimaan barang{" "}
              <span className="font-mono tabular-nums">{deleteGrTarget?.grNumber}</span>{" "}
              akan dihapus permanen. Sisa pesanan PO dan progres material akan dihitung ulang.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isProcessingAction}
              onClick={() => setDeleteGrTarget(null)}
              className="h-9 text-xs"
            >
              Batal
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              disabled={isProcessingAction}
              onClick={handleConfirmDeleteGr}
              className="h-9 text-xs"
            >
              Hapus GR
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog Edit PR */}
      <Dialog
        open={!!editingPr}
        onOpenChange={(o) => {
          if (!o && !isProcessingAction) setEditingPr(null);
        }}
      >
        <DialogContent scrollable className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-sm font-semibold">Ubah Purchase Requisition (PR)</DialogTitle>
            <DialogDescription className="text-xs">
              Perbarui detail PR, status, tenggat PO, dan tautan dokumen referensi SAP.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSavePrEdit} className="flex flex-col min-h-0 flex-1">
            <DialogBody className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="proc-edit-pr-number" className="font-semibold block mb-1">Nomor PR</label>
                  <Input id="proc-edit-pr-number" value={editPrNumber} onChange={(e) => setEditPrNumber(e.target.value)} className="h-9 text-xs font-mono tabular-nums" />
                </div>
                <div>
                  <label htmlFor="proc-edit-sap-pr-number" className="font-semibold block mb-1">Nomor SAP PR</label>
                  <Input id="proc-edit-sap-pr-number" value={editSapPrNumber} onChange={(e) => setEditSapPrNumber(e.target.value)} className="h-9 text-xs font-mono tabular-nums" />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="proc-edit-pr-status" className="font-semibold block mb-1">Status PR</label>
                  <Select value={editPrStatus} onValueChange={(v: PurchaseRequisition["status"]) => setEditPrStatus(v)}>
                    <SelectTrigger id="proc-edit-pr-status" className="h-9 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Draft">Draf</SelectItem>
                      <SelectItem value="Released">Dirilis</SelectItem>
                      <SelectItem value="Closed">Ditutup</SelectItem>
                      <SelectItem value="Cancelled">Dibatalkan</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <label htmlFor="proc-edit-pr-deadline" className="font-semibold block mb-1">Tenggat rilis PO</label>
                  <Input id="proc-edit-pr-deadline" type="date" value={editPrDeadline} onChange={(e) => setEditPrDeadline(e.target.value)} className="h-9 text-xs font-mono tabular-nums" />
                </div>
              </div>
              <div>
                <label htmlFor="proc-edit-pr-desc" className="font-semibold block mb-1">Uraian permintaan</label>
                <Textarea id="proc-edit-pr-desc" value={editPrDesc} onChange={(e) => setEditPrDesc(e.target.value)} rows={2} className="text-xs resize-none" />
              </div>
              <div>
                <label htmlFor="proc-edit-pr-attachment" className="font-semibold block mb-1">Lampiran PR</label>
                <Input id="proc-edit-pr-attachment" value={editPrAttachment} onChange={(e) => setEditPrAttachment(e.target.value)} className="h-9 text-xs" />
              </div>
            </DialogBody>
            <DialogFooter>
              <Button type="button" variant="outline" size="sm" disabled={isProcessingAction} onClick={() => setEditingPr(null)}>Batal</Button>
              <Button type="submit" size="sm" isLoading={isProcessingAction} disabled={isProcessingAction}>Simpan PR</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Dialog Edit PO */}
      <Dialog
        open={!!editingPo}
        onOpenChange={(o) => {
          if (!o && !isProcessingAction) setEditingPo(null);
        }}
      >
        <DialogContent scrollable className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-sm font-semibold">Ubah Purchase Order (PO)</DialogTitle>
            <DialogDescription className="text-xs">
              Perbarui nomor PO, status, tanggal rilis, dan tenggat kedatangan barang.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSavePoEdit} className="flex flex-col min-h-0 flex-1">
            <DialogBody className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="proc-edit-po-number" className="font-semibold block mb-1">Nomor PO</label>
                  <Input id="proc-edit-po-number" value={editPoNumber} onChange={(e) => setEditPoNumber(e.target.value)} className="h-9 text-xs font-mono tabular-nums" />
                </div>
                <div>
                  <label htmlFor="proc-edit-po-status" className="font-semibold block mb-1">Status PO</label>
                  <Select value={editPoStatus} onValueChange={(v: PurchaseOrder["status"]) => setEditPoStatus(v)}>
                    <SelectTrigger id="proc-edit-po-status" className="h-9 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Draft">Draf</SelectItem>
                      <SelectItem value="Released">Dirilis</SelectItem>
                      <SelectItem value="Closed">Ditutup</SelectItem>
                      <SelectItem value="Cancelled">Dibatalkan</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="proc-edit-po-date" className="font-semibold block mb-1">Tanggal PO</label>
                  <Input id="proc-edit-po-date" type="date" value={editPoDate} onChange={(e) => setEditPoDate(e.target.value)} className="h-9 text-xs font-mono tabular-nums" />
                </div>
                <div>
                  <label htmlFor="proc-edit-po-release-date" className="font-semibold block mb-1">Tanggal rilis</label>
                  <Input id="proc-edit-po-release-date" type="date" value={editPoReleaseDate} onChange={(e) => setEditPoReleaseDate(e.target.value)} className="h-9 text-xs font-mono tabular-nums" />
                </div>
                <div>
                  <label htmlFor="proc-edit-po-deadline" className="font-semibold block mb-1">Tenggat di lokasi</label>
                  <Input id="proc-edit-po-deadline" type="date" value={editPoDeadline} onChange={(e) => setEditPoDeadline(e.target.value)} className="h-9 text-xs font-mono tabular-nums" />
                </div>
              </div>
              <div>
                <label htmlFor="proc-edit-po-attachment" className="font-semibold block mb-1">Lampiran PO</label>
                <Input id="proc-edit-po-attachment" value={editPoAttachment} onChange={(e) => setEditPoAttachment(e.target.value)} className="h-9 text-xs" />
              </div>
            </DialogBody>
            <DialogFooter>
              <Button type="button" variant="outline" size="sm" disabled={isProcessingAction} onClick={() => setEditingPo(null)}>Batal</Button>
              <Button type="submit" size="sm" isLoading={isProcessingAction} disabled={isProcessingAction}>Simpan PO</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Dialog Edit BAST Barang */}
      <Dialog
        open={!!editingGoodsHandover}
        onOpenChange={(o) => {
          if (!o && !isProcessingAction) setEditingGoodsHandover(null);
        }}
      >
        <DialogContent scrollable className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-sm font-semibold">Ubah BAST barang</DialogTitle>
            <DialogDescription className="text-xs">
              Perbarui nomor BAST barang, tanggal serah terima, dan catatan penerimaan.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveGoodsHandoverEdit} className="flex flex-col min-h-0 flex-1">
            <DialogBody className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="proc-edit-gh-number" className="font-semibold block mb-1">Nomor BAST</label>
                  <Input id="proc-edit-gh-number" value={editGhNumber} onChange={(e) => setEditGhNumber(e.target.value)} className="h-9 text-xs font-mono tabular-nums" />
                </div>
                <div>
                  <label htmlFor="proc-edit-gh-date" className="font-semibold block mb-1">Tanggal BAST</label>
                  <Input id="proc-edit-gh-date" type="date" value={editGhDate} onChange={(e) => setEditGhDate(e.target.value)} className="h-9 text-xs font-mono tabular-nums" />
                </div>
                <div>
                  <label htmlFor="proc-edit-gh-status" className="font-semibold block mb-1">Status</label>
                  <Select value={editGhStatus} onValueChange={(v: "PENDING" | "COMPLETED") => setEditGhStatus(v)}>
                    <SelectTrigger id="proc-edit-gh-status" className="h-9 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="COMPLETED">Selesai</SelectItem>
                      <SelectItem value="PENDING">Menunggu</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="proc-edit-gh-receiver" className="font-semibold block mb-1">Penerima</label>
                  <Input id="proc-edit-gh-receiver" value={editGhReceiver} onChange={(e) => setEditGhReceiver(e.target.value)} className="h-9 text-xs" />
                </div>
                <div>
                  <label htmlFor="proc-edit-gh-giver" className="font-semibold block mb-1">Penyerah</label>
                  <Input id="proc-edit-gh-giver" value={editGhGiver} onChange={(e) => setEditGhGiver(e.target.value)} className="h-9 text-xs" />
                </div>
              </div>
              <div>
                <label htmlFor="proc-edit-gh-notes" className="font-semibold block mb-1">Catatan penerimaan</label>
                <Input id="proc-edit-gh-notes" value={editGhNotes} onChange={(e) => setEditGhNotes(e.target.value)} placeholder="Contoh: Barang diterima dalam kondisi baik" className="h-9 text-xs" />
              </div>
              <div>
                <label htmlFor="proc-edit-gh-attachment" className="font-semibold block mb-1">Lampiran BAST</label>
                <Input id="proc-edit-gh-attachment" value={editGhAttachment} onChange={(e) => setEditGhAttachment(e.target.value)} placeholder="Contoh: https://drive.google.com/... atau nama berkas" className="h-9 text-xs" />
              </div>
            </DialogBody>
            <DialogFooter>
              <Button type="button" variant="outline" size="sm" disabled={isProcessingAction} onClick={() => setEditingGoodsHandover(null)}>Batal</Button>
              <Button type="submit" size="sm" isLoading={isProcessingAction} disabled={isProcessingAction}>Simpan BAST</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Dialog Edit USPK */}
      <Dialog
        open={!!editingUspk}
        onOpenChange={(o) => {
          if (!o && !isProcessingAction) setEditingUspk(null);
        }}
      >
        <DialogContent scrollable className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-sm font-semibold">Ubah Usulan SPK (USPK)</DialogTitle>
            <DialogDescription className="text-xs">
              Perbarui rincian USPK, nilai penawaran jasa, dan dokumen pendukung teknis.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveUspkEdit} className="flex flex-col min-h-0 flex-1">
            <DialogBody className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="proc-edit-uspk-number" className="font-semibold block mb-1">Nomor USPK</label>
                  <Input id="proc-edit-uspk-number" value={editUspkNumber} onChange={(e) => setEditUspkNumber(e.target.value)} className="h-9 text-xs font-mono tabular-nums" />
                </div>
                <div>
                  <label htmlFor="proc-edit-uspk-value" className="font-semibold block mb-1">Nilai penawaran (Rp)</label>
                  <Input id="proc-edit-uspk-value" type="number" min="0" value={editUspkValue} onChange={(e) => setEditUspkValue(Number(e.target.value))} className="h-9 text-xs font-mono tabular-nums" />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="proc-edit-uspk-vol" className="font-semibold block mb-1">Target volume</label>
                  <Input id="proc-edit-uspk-vol" type="number" min="0.01" step="any" value={editUspkVol} onChange={(e) => setEditUspkVol(e.target.value === "" ? "" : Number(e.target.value))} className="h-9 text-xs font-mono tabular-nums" />
                </div>
                <div>
                  <label htmlFor="proc-edit-uspk-unit" className="font-semibold block mb-1">Satuan</label>
                  <Input id="proc-edit-uspk-unit" value={editUspkUnit} onChange={(e) => setEditUspkUnit(e.target.value)} className="h-9 text-xs font-mono uppercase" />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="proc-edit-uspk-start" className="font-semibold block mb-1">Tanggal mulai</label>
                  <Input id="proc-edit-uspk-start" type="date" value={editUspkStart} onChange={(e) => setEditUspkStart(e.target.value)} className="h-9 text-xs font-mono tabular-nums" />
                </div>
                <div>
                  <label htmlFor="proc-edit-uspk-end" className="font-semibold block mb-1">Tanggal selesai</label>
                  <Input id="proc-edit-uspk-end" type="date" value={editUspkEnd} onChange={(e) => setEditUspkEnd(e.target.value)} className="h-9 text-xs font-mono tabular-nums" />
                </div>
              </div>
              <div>
                <label htmlFor="proc-edit-uspk-scope" className="font-semibold block mb-1">Lingkup kerja</label>
                <Textarea id="proc-edit-uspk-scope" value={editUspkScope} onChange={(e) => setEditUspkScope(e.target.value)} rows={2} className="text-xs resize-none" />
              </div>
              <div>
                <label htmlFor="proc-edit-uspk-attachment" className="font-semibold block mb-1">Lampiran USPK</label>
                <Input id="proc-edit-uspk-attachment" value={editUspkAttachment} onChange={(e) => setEditUspkAttachment(e.target.value)} className="h-9 text-xs" />
              </div>
            </DialogBody>
            <DialogFooter>
              <Button type="button" variant="outline" size="sm" disabled={isProcessingAction} onClick={() => setEditingUspk(null)}>Batal</Button>
              <Button type="submit" size="sm" isLoading={isProcessingAction} disabled={isProcessingAction}>Simpan USPK</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Dialog Edit SPK */}
      <Dialog
        open={!!editingSpk}
        onOpenChange={(o) => {
          if (!o && !isProcessingAction) setEditingSpk(null);
        }}
      >
        <DialogContent scrollable className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-sm font-semibold">Ubah kontrak SPK</DialogTitle>
            <DialogDescription className="text-xs">
              Perbarui nomor kontrak SPK, nilai kontrak, target volume, dan jadwal pelaksanaan.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveSpkEdit} className="flex flex-col min-h-0 flex-1">
            <DialogBody className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="proc-edit-spk-number" className="font-semibold block mb-1">Nomor SPK</label>
                  <Input id="proc-edit-spk-number" value={editSpkNumber} onChange={(e) => setEditSpkNumber(e.target.value)} className="h-9 text-xs font-mono tabular-nums" />
                </div>
                <div>
                  <label htmlFor="proc-edit-spk-status" className="font-semibold block mb-1">Status SPK</label>
                  <Select value={editSpkStatus} onValueChange={(v: SPKContract["status"]) => setEditSpkStatus(v)}>
                    <SelectTrigger id="proc-edit-spk-status" className="h-9 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="DRAFT">Draf</SelectItem>
                      <SelectItem value="ACTIVE">Aktif</SelectItem>
                      <SelectItem value="CLOSED">Ditutup</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="proc-edit-spk-value" className="font-semibold block mb-1">Nilai kontrak (Rp)</label>
                  <Input id="proc-edit-spk-value" type="number" min="0" value={editSpkValue} onChange={(e) => setEditSpkValue(Number(e.target.value))} className="h-9 text-xs font-mono tabular-nums" />
                </div>
                <div>
                  <label htmlFor="proc-edit-spk-vol" className="font-semibold block mb-1">Target volume</label>
                  <Input id="proc-edit-spk-vol" type="number" min="0.01" step="any" value={editSpkVol} onChange={(e) => setEditSpkVol(e.target.value === "" ? "" : Number(e.target.value))} className="h-9 text-xs font-mono tabular-nums" />
                </div>
                <div>
                  <label htmlFor="proc-edit-spk-unit" className="font-semibold block mb-1">Satuan</label>
                  <Input id="proc-edit-spk-unit" value={editSpkUnit} onChange={(e) => setEditSpkUnit(e.target.value)} className="h-9 text-xs font-mono uppercase" />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="proc-edit-spk-start" className="font-semibold block mb-1">Tanggal mulai</label>
                  <Input id="proc-edit-spk-start" type="date" value={editSpkStart} onChange={(e) => setEditSpkStart(e.target.value)} className="h-9 text-xs font-mono tabular-nums" />
                </div>
                <div>
                  <label htmlFor="proc-edit-spk-end" className="font-semibold block mb-1">Tanggal selesai</label>
                  <Input id="proc-edit-spk-end" type="date" value={editSpkEnd} onChange={(e) => setEditSpkEnd(e.target.value)} className="h-9 text-xs font-mono tabular-nums" />
                </div>
              </div>
              <div>
                <label htmlFor="proc-edit-spk-notes" className="font-semibold block mb-1">Catatan kontrak</label>
                <Input id="proc-edit-spk-notes" value={editSpkNotes} onChange={(e) => setEditSpkNotes(e.target.value)} placeholder="Contoh: Pembayaran per termin" className="h-9 text-xs" />
              </div>
              <div>
                <label htmlFor="proc-edit-spk-attachment" className="font-semibold block mb-1">Lampiran SPK</label>
                <Input id="proc-edit-spk-attachment" value={editSpkAttachment} onChange={(e) => setEditSpkAttachment(e.target.value)} placeholder="Contoh: https://drive.google.com/... atau nama berkas" className="h-9 text-xs" />
              </div>
            </DialogBody>
            <DialogFooter>
              <Button type="button" variant="outline" size="sm" disabled={isProcessingAction} onClick={() => setEditingSpk(null)}>Batal</Button>
              <Button type="submit" size="sm" isLoading={isProcessingAction} disabled={isProcessingAction}>Simpan SPK</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default function UnifiedProcurementHub() {
  return (
    <Suspense
      fallback={
        <div className="p-6 text-xs text-ink-secondary">
          Memuat data pengadaan proyek...
        </div>
      }
    >
      <UnifiedProcurementHubContent />
    </Suspense>
  );
}
