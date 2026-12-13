"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
} from "react";
import { useSession } from "next-auth/react";
import { toast } from "sonner";
import {
  createProjectAction,
  updateProjectAction,
  deleteProjectAction,
  restoreProjectAction,
  hardDeleteProjectAction,
  emptyRecycleBinAction,
  reviseScheduleAction,
  addWorkItemAction,
  updateWorkItemAction,
  deleteWorkItemAction,
  addBoqItemAction,
  updateBoqItemAction,
  deleteBoqItemAction,
  closeProjectAction,
  saveWmSummaryRowAction,
  saveWeeklyOutlookRowAction,
  saveWeeklyMatrixRowAction,
} from "@/server/actions/projects";
import {
  createAfceAction,
  processAfceApprovalAction,
  submitAfceApprovalAction,
  updateAfceAction,
  syncAfceWithMatrixAction,
  softDeleteAfceAction,
  restoreAfceAction,
} from "@/server/actions/afce";
import {
  createPrAction,
  updatePrAction,
  softDeletePrAction,
  restorePrAction,
  recordVendorEvaluationAction,
  createPoAction,
  updatePoAction,
  softDeletePoAction,
  restorePoAction,
  recordGoodsReceiptAction,
  deleteGoodsReceiptAction,
  recordGoodsHandoverAction,
  updateGoodsHandoverAction,
} from "@/server/actions/procurement";
import {
  createUspkAction,
  updateUspkAction,
  updateUspkStatusAction,
  softDeleteUspkAction,
  restoreUspkAction,
  recordTechnicalEvaluationAction,
  createSpkAction,
  updateSpkAction,
  updateSpkStatusAction,
  softDeleteSpkAction,
  restoreSpkAction,
  recordServiceHandoverAction,
  updateServiceHandoverAction,
} from "@/server/actions/services";
import {
  addDailyProgressAction,
  addWeeklyProgressAction,
  updateProgressLogAction,
  deleteProgressLogAction,
} from "@/server/actions/progress";
import { getProjectsSliceAction } from "@/server/actions/state-slices";
import type { ProjectsWorkflowSliceData } from "@/server/initial-state";
import {
  findMatchingApprovalTier,
  generateMatrixLevelsFromTier,
} from "@/lib/approval-matrix-utils";
import type {
  AFCEApprovalLevelItem,
  AFCEApprovalRole,
  AFCEDocument,
  AFCEStatus,
  AuditLog,
  BOQItem,
  DailyProgressRecord,
  GoodsHandover,
  GoodsReceipt,
  Project,
  PurchaseOrder,
  PurchaseRequisition,
  ScheduleRevision,
  ServiceHandover,
  SPKContract,
  SPKStatus,
  TechnicalEvaluation,
  USPKItem,
  USPKStatus,
  VendorEvaluation,
  WeeklyProgressRecord,
  WeeklyOutlookStatus,
  WorkItem,
  WorkItemWeeklyEntry,
} from "@/types";
import { useMasterDataState } from "@/context/domains/master-data-context";
import { useUserUiState } from "@/context/domains/user-ui-context";
import {
  computeSpkProgressSummary,
  formatErrorMessage,
  getTodayDateString,
  type InitialAppStatePayload,
} from "@/context/domains/shared-helpers";
import { broadcastStateSync } from "@/context/domains/sync-channel";

export interface WorkItemInput {
  id?: string;
  name: string;
  type: "Physical" | "Material";
  weight: number;
  startDate?: string;
  endDate?: string;
  procurementType: string;
  progressMode: "Daily" | "Weekly";
  progress?: number;
  status?: WorkItem["status"];
  phase: "Tender" | "Physical Execution" | "Supporting Materials";
  notes?: string | null;
  unitCount?: number | null;
  unitLabel?: string | null;
  poDeadlineDate?: string | null;
  materialDeadlineDate?: string | null;
  monthlyRiskStatus?: Project["monthlyRiskStatus"];
  reportNotes?: string | null;
  locationId?: string | null;
  plannedVolume?: number | null;
  unit?: string | null;
}

export interface BoqItemInput {
  id?: string;
  itemCode: string;
  name: string;
  volume: number;
  unit: string;
  unitPrice: number;
  totalPrice: number;
  weight?: number;
  status?: BOQItem["status"];
}

export interface SaveWmSummaryRowInput {
  projectId: string;
  workItemId: string;
  workItemUpdates?: Partial<WorkItemInput>;
  prId?: string | null;
  prUpdates?: {
    prNumber?: string;
    releaseDate?: string;
    poDeadlineDate?: string | null;
    status?: string;
    attachmentName?: string | null;
  };
  poId?: string | null;
  poUpdates?: {
    poNumber?: string;
    poDate?: string;
    releaseDate?: string | null;
    materialDeadlineDate?: string | null;
    poValue?: number;
    supplierName?: string;
    status?: string;
    attachmentName?: string | null;
  };
}

export interface SaveWeeklyOutlookRowInput {
  projectId: string;
  weeklyOutlook?: WeeklyOutlookStatus | null;
  reportUom?: string | null;
  reportVolume?: number | null;
  reportNotes?: string | null;
  needsAttention?: boolean;
  weeklyIssue?: string | null;
  correctiveAction?: string | null;
}

export interface SaveWeeklyMatrixRowInput {
  projectId: string;
  workItemId: string;
  year: number;
  month: number;
  workItemUpdates?: {
    locationId?: string | null;
    plannedVolume?: number | null;
    unit?: string | null;
    status?: WorkItem["status"];
    endDate?: string;
    reportNotes?: string | null;
  };
  entries: Array<{
    weekOrder: number;
    plannedVolume: number;
    manualActualVolume?: number | null;
    notes?: string | null;
  }>;
}

export interface ProjectsWorkflowContextValue {
  projects: Project[];
  afces: AFCEDocument[];
  prs: PurchaseRequisition[];
  pos: PurchaseOrder[];
  grs: GoodsReceipt[];
  vendorEvaluations: VendorEvaluation[];
  goodsHandovers: GoodsHandover[];
  uspks: USPKItem[];
  technicalEvaluations: TechnicalEvaluation[];
  spkContracts: SPKContract[];
  serviceHandovers: ServiceHandover[];
  dailyProgress: DailyProgressRecord[];
  weeklyProgress: WeeklyProgressRecord[];
  workItemWeeklyEntries: WorkItemWeeklyEntry[];
  auditLogs: AuditLog[];
  applyProjectsWorkflowSlice: (data: Partial<ProjectsWorkflowSliceData>) => void;
  clearProjectsWorkflowSlice: () => void;
  refreshProjectsSlice: (options?: { broadcast?: boolean }) => Promise<void>;
  addProject: (projectData: Partial<Project> & { sapDocNumber?: string }) => Promise<string | null>;
  updateProject: (id: string, updates: Partial<Project>) => Promise<boolean>;
  deleteProject: (projectId: string) => Promise<boolean>;
  restoreProject: (projectId: string) => Promise<boolean>;
  hardDeleteProject: (projectId: string) => Promise<boolean>;
  emptyRecycleBin: () => Promise<boolean>;
  closeProject: (
    projectId: string,
    payload: { actualEndDate: string; closingNotes?: string; forceClose?: boolean }
  ) => Promise<boolean>;
  reviseProjectSchedule: (
    projectId: string,
    revision: Omit<ScheduleRevision, "id">
  ) => Promise<boolean>;
  addWorkItem: (projectId: string, data: WorkItemInput) => Promise<boolean>;
  updateWorkItem: (
    workItemId: string,
    projectId: string,
    updates: Partial<WorkItemInput>
  ) => Promise<boolean>;
  saveWmSummaryRow: (payload: SaveWmSummaryRowInput) => Promise<boolean>;
  saveWeeklyOutlookRow: (payload: SaveWeeklyOutlookRowInput) => Promise<boolean>;
  saveWeeklyMatrixRow: (payload: SaveWeeklyMatrixRowInput) => Promise<boolean>;
  deleteWorkItem: (workItemId: string, projectId: string) => Promise<boolean>;
  addBoqItem: (projectId: string, data: BoqItemInput) => Promise<boolean>;
  updateBoqItem: (
    boqItemId: string,
    projectId: string,
    updates: Partial<BoqItemInput>
  ) => Promise<boolean>;
  deleteBoqItem: (boqItemId: string, projectId: string) => Promise<boolean>;
  createAfce: (data: {
    projectId: string;
    afceNumber: string;
    value: number;
    status?: "Draft" | "Pending Approval";
    sapDocNumber?: string;
    sapReference?: string;
    sapScreenshotPlaceholder?: string;
  }) => Promise<boolean>;
  updateAfceDocument: (afceId: string, updates: Partial<AFCEDocument>) => Promise<boolean>;
  syncAfceWithMatrix: (afceId: string) => Promise<boolean>;
  submitAfceApproval: (
    afceId: string,
    note: string,
    submissionDate?: string
  ) => Promise<boolean>;
  processAfceAction: (
    afceId: string,
    action: "Approve" | "Revise" | "Reject",
    note: string,
    approverName: string,
    approverRole: AFCEApprovalRole,
    approvalDate?: string,
    sapDocNumber?: string,
    sapEvidenceUrl?: string,
    targetLevelIndex?: number
  ) => Promise<boolean>;
  softDeleteAfce: (afceId: string) => Promise<boolean>;
  restoreAfce: (afceId: string) => Promise<boolean>;
  createPr: (prData: Omit<PurchaseRequisition, "id" | "createdAt">) => Promise<boolean>;
  updatePr: (
    prId: string,
    updates: {
      prNumber?: string;
      sapPrNumber?: string | null;
      workItemId?: string | null;
      releaseDate?: string;
      poDeadlineDate?: string | null;
      prType?: "Material" | "Service";
      description?: string;
      status?: PurchaseRequisition["status"];
      attachmentName?: string | null;
    }
  ) => Promise<boolean>;
  softDeletePr: (prId: string) => Promise<boolean>;
  restorePr: (prId: string) => Promise<boolean>;
  recordVendorEvaluation: (
    evaluationData: Omit<VendorEvaluation, "id" | "createdAt">
  ) => Promise<boolean>;
  createPo: (
    poData: Omit<PurchaseOrder, "id" | "receiptProgressPercent"> & {
      overBudgetReason?: string;
    }
  ) => Promise<boolean>;
  updatePo: (
    poId: string,
    updates: {
      poNumber?: string;
      poDate?: string;
      releaseDate?: string | null;
      materialDeadlineDate?: string | null;
      status?: PurchaseOrder["status"];
      attachmentName?: string | null;
    }
  ) => Promise<boolean>;
  softDeletePo: (poId: string) => Promise<boolean>;
  restorePo: (poId: string) => Promise<boolean>;
  recordGoodsReceipt: (grData: Omit<GoodsReceipt, "id">) => Promise<boolean>;
  deleteGoodsReceipt: (grId: string) => Promise<boolean>;
  recordGoodsHandover: (
    handoverData: Omit<GoodsHandover, "id" | "createdAt">
  ) => Promise<boolean>;
  updateGoodsHandover: (
    handoverId: string,
    updates: Partial<Omit<GoodsHandover, "id" | "poId" | "projectId" | "createdAt">>
  ) => Promise<boolean>;
  createUspk: (
    data: Omit<USPKItem, "id" | "createdAt"> & { overBudgetReason?: string }
  ) => Promise<boolean>;
  updateUspk: (
    uspkId: string,
    updates: Partial<Omit<USPKItem, "id" | "projectId" | "createdAt">>
  ) => Promise<boolean>;
  updateUspkStatus: (
    id: string,
    status: USPKStatus,
    decidedAt?: string
  ) => Promise<boolean>;
  softDeleteUspk: (uspkId: string) => Promise<boolean>;
  restoreUspk: (uspkId: string) => Promise<boolean>;
  recordTechnicalEvaluation: (
    data: Omit<TechnicalEvaluation, "id" | "createdAt">
  ) => Promise<boolean>;
  createSpkContract: (
    data: Omit<SPKContract, "id" | "createdAt"> & { overBudgetReason?: string }
  ) => Promise<boolean>;
  updateSpk: (
    spkId: string,
    updates: Partial<Omit<SPKContract, "id" | "uspkId" | "projectId" | "createdAt">>
  ) => Promise<boolean>;
  updateSpkStatus: (id: string, status: SPKStatus) => Promise<boolean>;
  softDeleteSpk: (spkId: string) => Promise<boolean>;
  restoreSpk: (spkId: string) => Promise<boolean>;
  recordServiceHandover: (
    handoverData: Omit<ServiceHandover, "id" | "createdAt" | "spkNumber">
  ) => Promise<boolean>;
  updateServiceHandover: (
    handoverId: string,
    updates: Partial<
      Omit<
        ServiceHandover,
        "id" | "spkId" | "projectId" | "createdAt" | "spkNumber" | "retentionEndDate"
      >
    > & { retentionEndDate?: string | null }
  ) => Promise<boolean>;
  getSpkProgressSummary: (spkId: string) => {
    spk?: SPKContract;
    targetVolume: number;
    realizedVolume: number;
    remainingVolume: number;
    percentComplete: number;
    unit: string;
  };
  addDailyProgress: (
    record: Omit<DailyProgressRecord, "id" | "recordedAt">
  ) => Promise<boolean>;
  addWeeklyProgress: (
    record: Omit<WeeklyProgressRecord, "id" | "recordedAt">
  ) => Promise<boolean>;
  updateProgressLog: (
    logId: string,
    updates: {
      logDate?: string;
      activity?: string;
      period?: string;
      startDate?: string;
      endDate?: string;
      actualVolume?: number;
      plannedProgress?: number;
      manpower?: number | null;
      weather?: "Cerah" | "Hujan" | "Berawan";
      notes?: string;
      photoName?: string | null;
      photoUrl?: string | null;
      reportName?: string | null;
    }
  ) => Promise<boolean>;
  deleteProgressLog: (logId: string) => Promise<boolean>;
}

const ProjectsWorkflowContext = createContext<ProjectsWorkflowContextValue | undefined>(
  undefined
);

export function ProjectsWorkflowProvider({
  children,
  initialState,
}: {
  children: React.ReactNode;
  initialState?: InitialAppStatePayload | null;
}) {
  const { status: sessionStatus } = useSession();
  const { locations, approvalMatrix } = useMasterDataState();
  const { activeUserId, userProfile, setLoadError } = useUserUiState();

  const initialData = initialState?.success ? initialState.data : undefined;
  const refreshSeqRef = useRef(0);

  const [projects, setProjects] = useState<Project[]>(() => initialData?.projects ?? []);
  const [afces, setAfces] = useState<AFCEDocument[]>(() => initialData?.afces ?? []);
  const [prs, setPrs] = useState<PurchaseRequisition[]>(() => initialData?.prs ?? []);
  const [pos, setPos] = useState<PurchaseOrder[]>(() => initialData?.pos ?? []);
  const [grs, setGrs] = useState<GoodsReceipt[]>(() => initialData?.grs ?? []);
  const [vendorEvaluations, setVendorEvaluations] = useState<VendorEvaluation[]>(
    () => initialData?.vendorEvaluations ?? []
  );
  const [goodsHandovers, setGoodsHandovers] = useState<GoodsHandover[]>(
    () => initialData?.goodsHandovers ?? []
  );
  const [uspks, setUspks] = useState<USPKItem[]>(() => initialData?.uspks ?? []);
  const [technicalEvaluations, setTechnicalEvaluations] = useState<TechnicalEvaluation[]>(
    () => initialData?.technicalEvaluations ?? []
  );
  const [spkContracts, setSpkContracts] = useState<SPKContract[]>(
    () => initialData?.spkContracts ?? []
  );
  const [serviceHandovers, setServiceHandovers] = useState<ServiceHandover[]>(
    () => initialData?.serviceHandovers ?? []
  );
  const [dailyProgress, setDailyProgress] = useState<DailyProgressRecord[]>(
    () => initialData?.dailyProgress ?? []
  );
  const [weeklyProgress, setWeeklyProgress] = useState<WeeklyProgressRecord[]>(
    () => initialData?.weeklyProgress ?? []
  );
  const [workItemWeeklyEntries, setWorkItemWeeklyEntries] = useState<WorkItemWeeklyEntry[]>(
    () => initialData?.workItemWeeklyEntries ?? []
  );
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>(() => initialData?.auditLogs ?? []);

  const applyProjectsWorkflowSlice = useCallback((d: Partial<ProjectsWorkflowSliceData>) => {
    if (Array.isArray(d.projects)) setProjects(d.projects);
    if (Array.isArray(d.afces)) setAfces(d.afces);
    if (Array.isArray(d.prs)) setPrs(d.prs);
    if (Array.isArray(d.pos)) setPos(d.pos);
    if (Array.isArray(d.grs)) setGrs(d.grs);
    if (Array.isArray(d.vendorEvaluations)) setVendorEvaluations(d.vendorEvaluations);
    if (Array.isArray(d.goodsHandovers)) setGoodsHandovers(d.goodsHandovers);
    if (Array.isArray(d.uspks)) setUspks(d.uspks);
    if (Array.isArray(d.technicalEvaluations)) setTechnicalEvaluations(d.technicalEvaluations);
    if (Array.isArray(d.spkContracts)) setSpkContracts(d.spkContracts);
    if (Array.isArray(d.serviceHandovers)) setServiceHandovers(d.serviceHandovers);
    if (Array.isArray(d.dailyProgress)) setDailyProgress(d.dailyProgress);
    if (Array.isArray(d.weeklyProgress)) setWeeklyProgress(d.weeklyProgress);
    if (Array.isArray(d.workItemWeeklyEntries)) setWorkItemWeeklyEntries(d.workItemWeeklyEntries);
    if (Array.isArray(d.auditLogs)) setAuditLogs(d.auditLogs);
  }, []);

  const clearProjectsWorkflowSlice = useCallback(() => {
    setProjects([]);
    setAfces([]);
    setPrs([]);
    setPos([]);
    setGrs([]);
    setVendorEvaluations([]);
    setGoodsHandovers([]);
    setUspks([]);
    setTechnicalEvaluations([]);
    setSpkContracts([]);
    setServiceHandovers([]);
    setDailyProgress([]);
    setWeeklyProgress([]);
    setWorkItemWeeklyEntries([]);
    setAuditLogs([]);
  }, []);

  const refreshProjectsSlice = useCallback(
    async (options?: { broadcast?: boolean }) => {
      if (sessionStatus !== "authenticated") return;
      const seq = ++refreshSeqRef.current;
      try {
        const res = await getProjectsSliceAction();
        if (seq !== refreshSeqRef.current) return;
        if (res.success && res.data) {
          applyProjectsWorkflowSlice(res.data);
          setLoadError(null);
          if (options?.broadcast !== false) {
            broadcastStateSync("PROJECTS");
          }
        } else if (!res.success) {
          setLoadError(
            res.error || "Gagal menyegarkan data proyek dari server. Muat ulang halaman lalu coba lagi."
          );
        }
      } catch (err) {
        if (seq !== refreshSeqRef.current) return;
        const msg = formatErrorMessage(
          err,
          "Gagal menyegarkan data proyek dari server. Muat ulang halaman lalu coba lagi."
        );
        setLoadError(msg);
        console.warn("Gagal menyegarkan slice proyek:", err);
      }
    },
    [applyProjectsWorkflowSlice, sessionStatus, setLoadError]
  );

  // =========================================================================
  // Proyek, WBS, BOQ & Revisi Jadwal
  // =========================================================================

  const addProject = async (
    projectData: Partial<Project> & { sapDocNumber?: string }
  ): Promise<string | null> => {
    const today = getTodayDateString();
    const defaultEnd = getTodayDateString(
      new Date(Date.now() + 60 * 24 * 60 * 60 * 1000)
    );
    const primaryLoc = locations[0];

    const payload = {
      code:
        projectData.code ||
        `PRJ-${new Date().getFullYear()}-${String(projects.length + 1).padStart(3, "0")}`,
      name: projectData.name || "Proyek Baru",
      description: projectData.description || "",
      picId: projectData.picId || activeUserId || undefined,
      status: projectData.status || "Planned",
      projectType: projectData.projectType || "Physical Work",
      procurementType: projectData.procurementType || "Tender",
      locationId: projectData.locationId || primaryLoc?.id,
      locationName: projectData.locationName || primaryLoc?.name,
      locationIds: projectData.locationIds?.length
        ? projectData.locationIds
        : projectData.locationId
        ? [projectData.locationId]
        : primaryLoc?.id
        ? [primaryLoc.id]
        : [],
      locationNames: projectData.locationNames?.length
        ? projectData.locationNames
        : projectData.locationName
        ? [projectData.locationName]
        : primaryLoc?.name
        ? [primaryLoc.name]
        : [],
      regionId: projectData.regionId,
      regionName: projectData.regionName,
      companyId: projectData.companyId,
      companyName: projectData.companyName,
      blockId: projectData.blockId,
      blockCode: projectData.blockCode,
      blockIds: projectData.blockIds,
      blockCodes: projectData.blockCodes,
      projectCategoryId: projectData.projectCategoryId,
      projectCategoryName: projectData.projectCategoryName,
      afceNumber:
        projectData.afceNumber ||
        `AFCE-${new Date().getFullYear()}-${String(projects.length + 1).padStart(3, "0")}`,
      afceValue: projectData.afceValue || 250000000,
      afceStatus: projectData.afceStatus || "Pending Approval",
      sapDocNumber: projectData.sapDocNumber || "",
      baselineStartDate: projectData.baselineStartDate || today,
      baselineEndDate: projectData.baselineEndDate || defaultEnd,
      targetEndDate: projectData.targetEndDate || projectData.baselineEndDate || defaultEnd,
      durationDays: projectData.durationDays || 60,
      progress: 0,
      ewsStatus: "Normal" as const,
      workItems: (projectData.workItems || []).map((w) => ({
        name: w.name,
        type: w.type || "Physical",
        weight: Number(w.weight) || 0,
        startDate: w.startDate || projectData.baselineStartDate || today,
        endDate: w.endDate || projectData.baselineEndDate || defaultEnd,
        procurementType: w.procurementType || projectData.procurementType || "Tender",
        progressMode: w.progressMode || "Daily",
        progress: Number(w.progress) || 0,
        status: w.status || "Planned",
        phase: w.phase || "Physical Execution",
        notes: w.notes ?? undefined,
        locationId: w.locationId ?? null,
        plannedVolume: w.plannedVolume ?? null,
        unit: w.unit ?? null,
      })),
      surveyAndBoq: (projectData.surveyAndBoq || []).map((b) => ({
        itemCode: b.itemCode || "ITEM-001",
        name: b.name,
        volume: Number(b.volume) || 0,
        unit: b.unit || "Unit",
        unitPrice: Number(b.unitPrice) || 0,
        totalPrice: Number(b.totalPrice) || 0,
        weight: Number(b.weight) || 0,
        status: b.status || "Draft",
      })),
      scheduleMatrix: projectData.scheduleMatrix,
    };

    try {
      const res = await createProjectAction(payload);
      if (!res.success || !res.project) {
        toast.error(res.error || "Gagal menyimpan proyek baru. Periksa isian Anda lalu coba lagi.");
        return null;
      }

      await refreshProjectsSlice();
      return res.project.id;
    } catch (err) {
      toast.error(
        formatErrorMessage(err, "Gagal menyimpan proyek baru. Periksa isian Anda lalu coba lagi.")
      );
      return null;
    }
  };

  const updateProject = async (id: string, updates: Partial<Project>): Promise<boolean> => {
    const previousProjects = projects;
    setProjects((prev) =>
      prev.map((p) => (p.id === id ? { ...p, ...updates, lastUpdated: getTodayDateString() } : p))
    );

    try {
      const res = await updateProjectAction(id, updates);
      if (!res.success) {
        setProjects(previousProjects);
        toast.error(res.error || "Gagal memperbarui data proyek. Periksa isian Anda lalu coba lagi.");
        return false;
      }
      await refreshProjectsSlice();
      return true;
    } catch (err) {
      setProjects(previousProjects);
      toast.error(
        formatErrorMessage(err, "Gagal memperbarui data proyek. Periksa isian Anda lalu coba lagi.")
      );
      return false;
    }
  };

  const deleteProject = async (projectId: string): Promise<boolean> => {
    const project = projects.find((p) => p.id === projectId);
    if (!project) return false;

    const previousProjects = projects;
    const nowIso = new Date().toISOString();
    setProjects((prev) =>
      prev.map((p) => (p.id === projectId ? { ...p, deletedAt: nowIso } : p))
    );

    try {
      const res = await deleteProjectAction(projectId);
      if (!res.success) {
        setProjects(previousProjects);
        toast.error(res.error || "Gagal memindahkan proyek ke Recycle Bin. Coba beberapa saat lagi.");
        return false;
      }
      await refreshProjectsSlice();
      toast.success(`Proyek ${project.code} berhasil dipindahkan ke Recycle Bin.`);
      return true;
    } catch (err) {
      setProjects(previousProjects);
      toast.error(
        formatErrorMessage(err, "Gagal memindahkan proyek ke Recycle Bin. Coba beberapa saat lagi.")
      );
      return false;
    }
  };

  const restoreProject = async (projectId: string): Promise<boolean> => {
    const project = projects.find((p) => p.id === projectId);
    if (!project) return false;

    const previousProjects = projects;
    setProjects((prev) =>
      prev.map((p) => (p.id === projectId ? { ...p, deletedAt: null } : p))
    );

    try {
      const res = await restoreProjectAction(projectId);
      if (!res.success) {
        setProjects(previousProjects);
        toast.error(res.error || "Gagal memulihkan proyek dari Recycle Bin. Coba beberapa saat lagi.");
        return false;
      }
      await refreshProjectsSlice();
      toast.success(`Proyek ${project.code} berhasil dipulihkan dari Recycle Bin.`);
      return true;
    } catch (err) {
      setProjects(previousProjects);
      toast.error(
        formatErrorMessage(err, "Gagal memulihkan proyek dari Recycle Bin. Coba beberapa saat lagi.")
      );
      return false;
    }
  };

  const hardDeleteProject = async (projectId: string): Promise<boolean> => {
    const project = projects.find((p) => p.id === projectId);
    const projectCode = project?.code || projectId;

    try {
      const res = await hardDeleteProjectAction(projectId);
      if (!res.success) {
        toast.error(res.error || "Gagal menghapus proyek permanen. Coba beberapa saat lagi.");
        return false;
      }
      await refreshProjectsSlice();
      toast.success(`Proyek ${projectCode} berhasil dihapus permanen dari sistem.`);
      return true;
    } catch (err) {
      toast.error(
        formatErrorMessage(err, "Gagal menghapus proyek permanen. Coba beberapa saat lagi.")
      );
      return false;
    }
  };

  const emptyRecycleBin = async (): Promise<boolean> => {
    try {
      const res = await emptyRecycleBinAction();
      if (!res.success) {
        toast.error(res.error || "Gagal mengosongkan Recycle Bin. Coba beberapa saat lagi.");
        return false;
      }
      await refreshProjectsSlice();
      toast.success(
        `Recycle Bin berhasil dikosongkan (${res.count || 0} proyek dihapus permanen).`
      );
      return true;
    } catch (err) {
      toast.error(formatErrorMessage(err, "Gagal mengosongkan Recycle Bin. Coba beberapa saat lagi."));
      return false;
    }
  };

  const closeProject = async (
    projectId: string,
    payload: { actualEndDate: string; closingNotes?: string; forceClose?: boolean }
  ): Promise<boolean> => {
    try {
      const res = await closeProjectAction(projectId, payload);
      if (!res.success) {
        toast.error(res.error || "Gagal menutup proyek. Periksa prasyarat penutupan lalu coba lagi.");
        return false;
      }
      await refreshProjectsSlice();
      toast.success("Proyek berhasil ditutup menjadi Selesai.");
      return true;
    } catch (err) {
      toast.error(
        formatErrorMessage(err, "Gagal menutup proyek. Periksa prasyarat penutupan lalu coba lagi.")
      );
      return false;
    }
  };

  const reviseProjectSchedule = async (
    projectId: string,
    revision: Omit<ScheduleRevision, "id">
  ): Promise<boolean> => {
    const previousProjects = projects;
    setProjects((prev) =>
      prev.map((p) => {
        if (p.id !== projectId) return p;
        const newRev: ScheduleRevision = {
          ...revision,
          id: `rev-temp-${Date.now()}`,
          revisionNumber: p.revisions.length + 1,
        };
        const variance = Math.max(
          0,
          Math.ceil(
            (new Date(revision.newEndDate).getTime() - new Date(p.baselineEndDate).getTime()) /
              (1000 * 60 * 60 * 24)
          )
        );
        return {
          ...p,
          targetEndDate: revision.newEndDate,
          scheduleVarianceDays: variance,
          ewsStatus: variance > 14 ? "Critical" : variance > 7 ? "Warning" : "Normal",
          revisions: [...p.revisions, newRev],
          lastUpdated: getTodayDateString(),
        };
      })
    );

    try {
      const res = await reviseScheduleAction(projectId, revision);
      if (!res.success) {
        setProjects(previousProjects);
        toast.error(res.error || "Gagal mencatat revisi jadwal. Periksa isian Anda lalu coba lagi.");
        return false;
      }
      await refreshProjectsSlice();
      return true;
    } catch (err) {
      setProjects(previousProjects);
      toast.error(
        formatErrorMessage(err, "Gagal mencatat revisi jadwal. Periksa isian Anda lalu coba lagi.")
      );
      return false;
    }
  };

  const addWorkItem = async (projectId: string, data: WorkItemInput): Promise<boolean> => {
    try {
      const res = await addWorkItemAction(projectId, data);
      if (!res.success) {
        toast.error(res.error || "Gagal menambahkan item pekerjaan. Periksa isian Anda lalu coba lagi.");
        return false;
      }
      await refreshProjectsSlice();
      toast.success("Item pekerjaan WBS berhasil ditambahkan.");
      return true;
    } catch (err) {
      toast.error(
        formatErrorMessage(err, "Gagal menambahkan item pekerjaan. Periksa isian Anda lalu coba lagi.")
      );
      return false;
    }
  };

  const updateWorkItem = async (
    workItemId: string,
    _projectId: string,
    updates: Partial<WorkItemInput>
  ): Promise<boolean> => {
    try {
      const res = await updateWorkItemAction(workItemId, updates);
      if (!res.success) {
        toast.error(res.error || "Gagal memperbarui item pekerjaan. Periksa isian Anda lalu coba lagi.");
        return false;
      }
      await refreshProjectsSlice();
      toast.success("Item pekerjaan WBS berhasil diperbarui.");
      return true;
    } catch (err) {
      toast.error(
        formatErrorMessage(err, "Gagal memperbarui item pekerjaan. Periksa isian Anda lalu coba lagi.")
      );
      return false;
    }
  };

  const saveWmSummaryRow = async (payload: SaveWmSummaryRowInput): Promise<boolean> => {
    try {
      const res = await saveWmSummaryRowAction(payload);
      if (!res.success) {
        toast.error(
          res.error || "Gagal menyimpan ringkasan item pembelian. Periksa isian Anda lalu coba lagi."
        );
        return false;
      }
      await refreshProjectsSlice();
      toast.success("Ringkasan item pembelian berhasil diperbarui.");
      return true;
    } catch (err) {
      toast.error(
        formatErrorMessage(
          err,
          "Gagal menyimpan ringkasan item pembelian. Periksa isian Anda lalu coba lagi."
        )
      );
      return false;
    }
  };

  const saveWeeklyOutlookRow = async (
    payload: SaveWeeklyOutlookRowInput
  ): Promise<boolean> => {
    try {
      const res = await saveWeeklyOutlookRowAction(payload);
      if (!res.success) {
        toast.error(
          res.error || "Gagal menyimpan pembaruan laporan mingguan. Periksa isian Anda lalu coba lagi."
        );
        return false;
      }
      await refreshProjectsSlice();
      toast.success("Data laporan mingguan proyek berhasil diperbarui.");
      return true;
    } catch (err) {
      toast.error(
        formatErrorMessage(
          err,
          "Gagal menyimpan pembaruan laporan mingguan. Periksa isian Anda lalu coba lagi."
        )
      );
      return false;
    }
  };

  const saveWeeklyMatrixRow = async (
    payload: SaveWeeklyMatrixRowInput
  ): Promise<boolean> => {
    try {
      const res = await saveWeeklyMatrixRowAction(payload);
      if (!res.success) {
        toast.error(
          res.error || "Gagal menyimpan data matriks mingguan. Periksa isian Anda lalu coba lagi."
        );
        return false;
      }
      await refreshProjectsSlice();
      toast.success("Data matriks mingguan proyek berhasil diperbarui.");
      return true;
    } catch (err) {
      toast.error(
        formatErrorMessage(
          err,
          "Gagal menyimpan data matriks mingguan. Periksa isian Anda lalu coba lagi."
        )
      );
      return false;
    }
  };

  const deleteWorkItem = async (workItemId: string, _projectId: string): Promise<boolean> => {
    try {
      const res = await deleteWorkItemAction(workItemId);
      if (!res.success) {
        toast.error(res.error || "Gagal menghapus item pekerjaan. Coba beberapa saat lagi.");
        return false;
      }
      await refreshProjectsSlice();
      toast.success("Item pekerjaan WBS berhasil dihapus.");
      return true;
    } catch (err) {
      toast.error(formatErrorMessage(err, "Gagal menghapus item pekerjaan. Coba beberapa saat lagi."));
      return false;
    }
  };

  const addBoqItem = async (projectId: string, data: BoqItemInput): Promise<boolean> => {
    try {
      const res = await addBoqItemAction(projectId, data);
      if (!res.success) {
        toast.error(res.error || "Gagal menambahkan item BOQ. Periksa isian Anda lalu coba lagi.");
        return false;
      }
      await refreshProjectsSlice();
      toast.success("Item survei dan BOQ berhasil ditambahkan.");
      return true;
    } catch (err) {
      toast.error(
        formatErrorMessage(err, "Gagal menambahkan item BOQ. Periksa isian Anda lalu coba lagi.")
      );
      return false;
    }
  };

  const updateBoqItem = async (
    boqItemId: string,
    _projectId: string,
    updates: Partial<BoqItemInput>
  ): Promise<boolean> => {
    try {
      const res = await updateBoqItemAction(boqItemId, updates);
      if (!res.success) {
        toast.error(res.error || "Gagal memperbarui item BOQ. Periksa isian Anda lalu coba lagi.");
        return false;
      }
      await refreshProjectsSlice();
      toast.success("Item survei dan BOQ berhasil diperbarui.");
      return true;
    } catch (err) {
      toast.error(
        formatErrorMessage(err, "Gagal memperbarui item BOQ. Periksa isian Anda lalu coba lagi.")
      );
      return false;
    }
  };

  const deleteBoqItem = async (boqItemId: string, _projectId: string): Promise<boolean> => {
    try {
      const res = await deleteBoqItemAction(boqItemId);
      if (!res.success) {
        toast.error(res.error || "Gagal menghapus item BOQ. Coba beberapa saat lagi.");
        return false;
      }
      await refreshProjectsSlice();
      toast.success("Item survei dan BOQ berhasil dihapus.");
      return true;
    } catch (err) {
      toast.error(formatErrorMessage(err, "Gagal menghapus item BOQ. Coba beberapa saat lagi."));
      return false;
    }
  };

  // =========================================================================
  // AFCE
  // =========================================================================

  const createAfce = async (data: {
    projectId: string;
    afceNumber: string;
    value: number;
    status?: "Draft" | "Pending Approval";
    sapDocNumber?: string;
    sapReference?: string;
    sapScreenshotPlaceholder?: string;
  }): Promise<boolean> => {
    try {
      const res = await createAfceAction(data);
      if (!res.success) {
        toast.error(res.error || "Gagal membuat dokumen AFCE baru. Periksa isian Anda lalu coba lagi.");
        return false;
      }
      await refreshProjectsSlice();
      return true;
    } catch (err) {
      toast.error(
        formatErrorMessage(err, "Gagal membuat dokumen AFCE baru. Periksa isian Anda lalu coba lagi.")
      );
      return false;
    }
  };

  const updateAfceDocument = async (
    afceId: string,
    updates: Partial<AFCEDocument>
  ): Promise<boolean> => {
    const target = afces.find((a) => a.id === afceId);
    if (!target) return false;

    const previousAfces = afces;
    const previousProjects = projects;

    let matrixUpdates: Partial<AFCEDocument> = {};
    if (updates.value !== undefined && updates.value !== target.value) {
      const hasApprovedLevels =
        (target.approvalMatrixLevels || []).some((l) => l.status === "Approved") ||
        target.history.some((h) => h.action === "Approve");

      if (!hasApprovedLevels) {
        const matchedTier = findMatchingApprovalTier(updates.value, approvalMatrix);
        if (matchedTier) {
          const newLevels = generateMatrixLevelsFromTier(
            matchedTier,
            target.id,
            target.status === "Draft" ? "Draft" : "Pending Approval"
          );
          matrixUpdates = {
            approvalMatrixLevels: newLevels,
            requiredLevels: newLevels.length,
            currentLevel: target.status === "Draft" ? 0 : 1,
            currentApproverRole: newLevels[0]?.label || "Water Management",
          };
        }
      }
    }

    setAfces((prev) =>
      prev.map((a) => (a.id === afceId ? { ...a, ...updates, ...matrixUpdates } : a))
    );

    if (
      updates.value !== undefined ||
      updates.afceNumber !== undefined ||
      updates.status !== undefined ||
      matrixUpdates.approvalMatrixLevels !== undefined
    ) {
      setProjects((prev) =>
        prev.map((p) => {
          if (p.id !== target.projectId) return p;
          return {
            ...p,
            ...(updates.value !== undefined ? { afceValue: updates.value } : {}),
            ...(updates.afceNumber !== undefined ? { afceNumber: updates.afceNumber } : {}),
            ...(updates.status !== undefined ? { afceStatus: updates.status } : {}),
            ...(matrixUpdates.currentApproverRole
              ? {
                  approvalStatus:
                    target.status === "Draft"
                      ? "Penyusunan draf AFCE"
                      : `Menunggu persetujuan level 1: ${matrixUpdates.currentApproverRole}`,
                }
              : {}),
            lastUpdated: getTodayDateString(),
          };
        })
      );
    }

    try {
      const res = await updateAfceAction(afceId, {
        ...updates,
        ...(matrixUpdates.approvalMatrixLevels
          ? { approvalMatrixLevels: matrixUpdates.approvalMatrixLevels }
          : {}),
      });
      if (!res.success) {
        setAfces(previousAfces);
        setProjects(previousProjects);
        toast.error(res.error || "Gagal memperbarui dokumen AFCE. Periksa isian Anda lalu coba lagi.");
        return false;
      }
      await refreshProjectsSlice();
      return true;
    } catch (err) {
      setAfces(previousAfces);
      setProjects(previousProjects);
      toast.error(
        formatErrorMessage(err, "Gagal memperbarui dokumen AFCE. Periksa isian Anda lalu coba lagi.")
      );
      return false;
    }
  };

  const syncAfceWithMatrix = async (afceId: string): Promise<boolean> => {
    const target = afces.find((a) => a.id === afceId);
    if (!target) return false;

    try {
      const res = await syncAfceWithMatrixAction(target.id);
      if (!res.success) {
        toast.error(res.error || "Gagal menyinkronkan matriks AFCE. Coba beberapa saat lagi.");
        return false;
      }
      await refreshProjectsSlice();
      toast.success(
        `Matriks dokumen ${target.afceNumber} berhasil disinkronkan dengan SOP terbaru.`
      );
      return true;
    } catch (err) {
      toast.error(formatErrorMessage(err, "Gagal menyinkronkan matriks AFCE. Coba beberapa saat lagi."));
      return false;
    }
  };

  const submitAfceApproval = async (
    afceId: string,
    note: string,
    submissionDate?: string
  ): Promise<boolean> => {
    const target = afces.find((a) => a.id === afceId);
    if (!target) return false;

    const subDate = submissionDate || getTodayDateString();
    const previousAfces = afces;
    const previousProjects = projects;

    let matrixLevels: AFCEApprovalLevelItem[] = [];
    if (target.approvalMatrixLevels && target.approvalMatrixLevels.length > 0) {
      matrixLevels = target.approvalMatrixLevels.map((lvl) =>
        lvl.status === "Need Revision" || lvl.status === "Rejected"
          ? { ...lvl, status: "Pending" as const }
          : { ...lvl }
      );
      if (!matrixLevels.some((l) => l.status === "Pending")) {
        const firstWaitIdx = matrixLevels.findIndex((l) => l.status === "Waiting");
        if (firstWaitIdx !== -1) {
          matrixLevels[firstWaitIdx].status = "Pending";
        } else if (
          matrixLevels.length > 0 &&
          !matrixLevels.some((l) => l.status === "Approved")
        ) {
          matrixLevels[0].status = "Pending";
        }
      }
    } else {
      const matchedTier = findMatchingApprovalTier(target.value, approvalMatrix);
      matrixLevels = matchedTier
        ? generateMatrixLevelsFromTier(matchedTier, target.id, "Pending Approval")
        : [
            {
              id: `aml-${target.id}-1`,
              level: 1,
              code: "WM",
              label: "Water Management",
              isRequired: true,
              status: "Pending",
              approverJabatan: "Water Management",
            },
          ];
    }

    const pendingIdx = matrixLevels.findIndex((l) => l.status === "Pending");
    const activeIdx = pendingIdx !== -1 ? pendingIdx : 0;
    const targetLevel = matrixLevels[activeIdx];
    const targetRole = targetLevel?.label || "Water Management";
    const submitterName = userProfile.fullName || "PIC Proyek";

    const historyRecord = {
      id: `rec-temp-${Date.now()}`,
      afceNumber: target.afceNumber,
      matrixLevelId: targetLevel?.id,
      approverName: submitterName,
      approverRole: targetRole,
      approverJabatan: targetRole,
      action: "Submit" as const,
      approvalDate: subDate,
      timestamp: `${subDate} ${new Date().toLocaleTimeString("id-ID", {
        hour: "2-digit",
        minute: "2-digit",
      })}`,
      note,
      previousStatus: target.status,
      newStatus: "Pending Approval" as AFCEStatus,
      sapDocNumber: target.sapDocNumber,
    };

    setAfces((prev) =>
      prev.map((a) =>
        a.id === afceId
          ? {
              ...a,
              submittedAt: a.submittedAt || subDate,
              status: "Pending Approval",
              currentLevel: activeIdx + 1,
              requiredLevels: matrixLevels.length,
              currentApproverRole: targetRole,
              approvalMatrixLevels: matrixLevels,
              history: [...a.history, historyRecord],
            }
          : a
      )
    );

    setProjects((prev) =>
      prev.map((p) =>
        p.id === target.projectId
          ? {
              ...p,
              afceStatus: "Pending Approval",
              approvalStatus: `Menunggu persetujuan level ${activeIdx + 1}: ${targetRole}`,
              lastUpdated: subDate,
            }
          : p
      )
    );

    try {
      const res = await submitAfceApprovalAction(afceId, note, subDate);
      if (!res.success) {
        setAfces(previousAfces);
        setProjects(previousProjects);
        toast.error(res.error || "Gagal mengajukan dokumen AFCE. Coba beberapa saat lagi.");
        return false;
      }
      await refreshProjectsSlice();
      return true;
    } catch (err) {
      setAfces(previousAfces);
      setProjects(previousProjects);
      toast.error(formatErrorMessage(err, "Gagal mengajukan dokumen AFCE. Coba beberapa saat lagi."));
      return false;
    }
  };

  const processAfceAction = async (
    afceId: string,
    action: "Approve" | "Revise" | "Reject",
    note: string,
    approverName: string,
    approverRole: AFCEApprovalRole,
    approvalDate?: string,
    sapDocNumber?: string,
    sapEvidenceUrl?: string,
    targetLevelIndex?: number
  ): Promise<boolean> => {
    const target = afces.find((a) => a.id === afceId);
    if (!target) return false;

    const actDate = approvalDate || getTodayDateString();
    const previousAfces = afces;
    const previousProjects = projects;

    let nextStatus: AFCEStatus = target.status;
    let nextLevel = target.currentLevel;
    let nextRole = target.currentApproverRole;

    const currentLevels: AFCEApprovalLevelItem[] =
      target.approvalMatrixLevels && target.approvalMatrixLevels.length > 0
        ? target.approvalMatrixLevels.map((lvl) => ({ ...lvl }))
        : [
            {
              id: `aml-${target.id}-1`,
              level: 1,
              code: "WM",
              label: approverRole,
              isRequired: true,
              status: "Pending" as const,
              approverJabatan: approverRole,
            },
          ];

    const currentIdx =
      targetLevelIndex !== undefined &&
      targetLevelIndex >= 0 &&
      targetLevelIndex < currentLevels.length
        ? targetLevelIndex
        : Math.max(0, Math.min(target.currentLevel - 1, currentLevels.length - 1));

    if (action === "Approve") {
      if (currentLevels[currentIdx]) {
        currentLevels[currentIdx] = {
          ...currentLevels[currentIdx],
          status: "Approved",
          approverName,
          approverJabatan: approverRole,
          decidedAt: actDate,
          note,
          sapDocNumber: sapDocNumber || target.sapDocNumber,
          sapEvidenceUrl: sapEvidenceUrl || currentLevels[currentIdx].sapEvidenceUrl,
        };
      }
      const remainingUnapproved = currentLevels.findIndex(
        (l) => l.isRequired !== false && l.status !== "Approved"
      );
      const allApproved = remainingUnapproved === -1;
      if (allApproved) {
        nextStatus = "Approved";
        nextLevel = currentLevels.length;
        nextRole = currentLevels[currentLevels.length - 1]?.label || approverRole;
      } else {
        nextLevel = currentLevels[remainingUnapproved].level || remainingUnapproved + 1;
        nextStatus = "Pending Approval";
        currentLevels[remainingUnapproved] = {
          ...currentLevels[remainingUnapproved],
          status: "Pending",
        };
        nextRole = currentLevels[remainingUnapproved].label;
      }
    } else if (action === "Revise") {
      nextStatus = "Need Revision";
      if (currentLevels[currentIdx]) {
        currentLevels[currentIdx] = {
          ...currentLevels[currentIdx],
          status: "Need Revision",
          approverName,
          approverJabatan: approverRole,
          decidedAt: actDate,
          note,
        };
      }
    } else {
      nextStatus = "Rejected";
      if (currentLevels[currentIdx]) {
        currentLevels[currentIdx] = {
          ...currentLevels[currentIdx],
          status: "Rejected",
          approverName,
          approverJabatan: approverRole,
          decidedAt: actDate,
          note,
        };
      }
    }

    const historyRecord = {
      id: `rec-temp-${Date.now()}`,
      afceNumber: target.afceNumber,
      matrixLevelId: currentLevels[currentIdx]?.id,
      approverName,
      approverRole,
      approverJabatan: approverRole,
      action,
      approvalDate: actDate,
      timestamp: `${actDate} ${new Date().toLocaleTimeString("id-ID", {
        hour: "2-digit",
        minute: "2-digit",
      })}`,
      note,
      previousStatus: target.status,
      newStatus: nextStatus,
      sapDocNumber: sapDocNumber || target.sapDocNumber,
      sapEvidenceUrl,
    };

    setAfces((prev) =>
      prev.map((a) =>
        a.id === afceId
          ? {
              ...a,
              status: nextStatus,
              currentLevel: nextLevel,
              currentApproverRole: nextRole,
              approvedAt: nextStatus === "Approved" ? actDate : a.approvedAt,
              sapDocNumber: sapDocNumber || a.sapDocNumber,
              approvalMatrixLevels: currentLevels,
              history: [...a.history, historyRecord],
            }
          : a
      )
    );

    setProjects((prev) =>
      prev.map((p) =>
        p.id === target.projectId
          ? {
              ...p,
              afceStatus: nextStatus,
              approvalStatus:
                nextStatus === "Approved"
                  ? `Disetujui oleh ${approverRole}`
                  : nextStatus === "Need Revision"
                  ? `Perlu revisi (${approverRole})`
                  : nextStatus === "Rejected"
                  ? `Ditolak oleh ${approverRole}`
                  : `Menunggu persetujuan level ${nextLevel}: ${nextRole}`,
              lastUpdated: actDate,
            }
          : p
      )
    );

    try {
      const res = await processAfceApprovalAction({
        afceId,
        action,
        note,
        approverName,
        approverRole,
        approverJabatan: approverRole || "Approver",
        approvalDate: actDate,
        sapDocNumber,
        sapEvidenceUrl,
        targetLevelIndex,
      });
      if (!res.success) {
        setAfces(previousAfces);
        setProjects(previousProjects);
        toast.error(res.error || "Gagal memproses persetujuan AFCE. Periksa isian Anda lalu coba lagi.");
        return false;
      }
      await refreshProjectsSlice();
      return true;
    } catch (err) {
      setAfces(previousAfces);
      setProjects(previousProjects);
      toast.error(
        formatErrorMessage(err, "Gagal memproses persetujuan AFCE. Periksa isian Anda lalu coba lagi.")
      );
      return false;
    }
  };

  const softDeleteAfce = async (afceId: string): Promise<boolean> => {
    try {
      const res = await softDeleteAfceAction(afceId);
      if (!res.success) {
        toast.error(res.error || "Gagal mengarsipkan dokumen AFCE. Coba beberapa saat lagi.");
        return false;
      }
      await refreshProjectsSlice();
      toast.success("Dokumen AFCE berhasil diarsipkan.");
      return true;
    } catch (err) {
      toast.error(formatErrorMessage(err, "Gagal mengarsipkan dokumen AFCE. Coba beberapa saat lagi."));
      return false;
    }
  };

  const restoreAfce = async (afceId: string): Promise<boolean> => {
    try {
      const res = await restoreAfceAction(afceId);
      if (!res.success) {
        toast.error(res.error || "Gagal memulihkan dokumen AFCE. Coba beberapa saat lagi.");
        return false;
      }
      await refreshProjectsSlice();
      toast.success("Dokumen AFCE berhasil dipulihkan.");
      return true;
    } catch (err) {
      toast.error(formatErrorMessage(err, "Gagal memulihkan dokumen AFCE. Coba beberapa saat lagi."));
      return false;
    }
  };

  // =========================================================================
  // Pengadaan Barang
  // =========================================================================

  const createPr = async (
    prData: Omit<PurchaseRequisition, "id" | "createdAt">
  ): Promise<boolean> => {
    try {
      const res = await createPrAction(prData);
      if (!res.success) {
        toast.error(
          res.error || "Gagal mencatat Purchase Requisition. Periksa isian Anda lalu coba lagi."
        );
        return false;
      }
      await refreshProjectsSlice();
      return true;
    } catch (err) {
      toast.error(
        formatErrorMessage(
          err,
          "Gagal mencatat Purchase Requisition. Periksa isian Anda lalu coba lagi."
        )
      );
      return false;
    }
  };

  const updatePr = async (
    prId: string,
    updates: {
      prNumber?: string;
      sapPrNumber?: string | null;
      workItemId?: string | null;
      releaseDate?: string;
      poDeadlineDate?: string | null;
      prType?: "Material" | "Service";
      description?: string;
      status?: PurchaseRequisition["status"];
      attachmentName?: string | null;
    }
  ): Promise<boolean> => {
    try {
      const res = await updatePrAction(prId, updates);
      if (!res.success) {
        toast.error(
          res.error || "Gagal memperbarui Purchase Requisition. Periksa isian Anda lalu coba lagi."
        );
        return false;
      }
      await refreshProjectsSlice();
      toast.success("Purchase Requisition berhasil diperbarui.");
      return true;
    } catch (err) {
      toast.error(
        formatErrorMessage(
          err,
          "Gagal memperbarui Purchase Requisition. Periksa isian Anda lalu coba lagi."
        )
      );
      return false;
    }
  };

  const softDeletePr = async (prId: string): Promise<boolean> => {
    try {
      const res = await softDeletePrAction(prId);
      if (!res.success) {
        toast.error(res.error || "Gagal mengarsipkan Purchase Requisition. Coba beberapa saat lagi.");
        return false;
      }
      await refreshProjectsSlice();
      toast.success("Purchase Requisition berhasil diarsipkan.");
      return true;
    } catch (err) {
      toast.error(
        formatErrorMessage(err, "Gagal mengarsipkan Purchase Requisition. Coba beberapa saat lagi.")
      );
      return false;
    }
  };

  const restorePr = async (prId: string): Promise<boolean> => {
    try {
      const res = await restorePrAction(prId);
      if (!res.success) {
        toast.error(res.error || "Gagal memulihkan Purchase Requisition. Coba beberapa saat lagi.");
        return false;
      }
      await refreshProjectsSlice();
      toast.success("Purchase Requisition berhasil dipulihkan.");
      return true;
    } catch (err) {
      toast.error(
        formatErrorMessage(err, "Gagal memulihkan Purchase Requisition. Coba beberapa saat lagi.")
      );
      return false;
    }
  };

  const recordVendorEvaluation = async (
    evaluationData: Omit<VendorEvaluation, "id" | "createdAt">
  ): Promise<boolean> => {
    try {
      const res = await recordVendorEvaluationAction(evaluationData);
      if (!res.success) {
        toast.error(res.error || "Gagal mencatat evaluasi rekanan. Periksa isian Anda lalu coba lagi.");
        return false;
      }
      await refreshProjectsSlice();
      return true;
    } catch (err) {
      toast.error(
        formatErrorMessage(err, "Gagal mencatat evaluasi rekanan. Periksa isian Anda lalu coba lagi.")
      );
      return false;
    }
  };

  const createPo = async (
    poData: Omit<PurchaseOrder, "id" | "receiptProgressPercent"> & {
      overBudgetReason?: string;
    }
  ): Promise<boolean> => {
    try {
      const res = await createPoAction(poData);
      if (!res.success) {
        toast.error(res.error || "Gagal menerbitkan Purchase Order. Periksa isian Anda lalu coba lagi.");
        return false;
      }
      await refreshProjectsSlice();
      return true;
    } catch (err) {
      toast.error(
        formatErrorMessage(err, "Gagal menerbitkan Purchase Order. Periksa isian Anda lalu coba lagi.")
      );
      return false;
    }
  };

  const updatePo = async (
    poId: string,
    updates: {
      poNumber?: string;
      poDate?: string;
      releaseDate?: string | null;
      materialDeadlineDate?: string | null;
      status?: PurchaseOrder["status"];
      attachmentName?: string | null;
    }
  ): Promise<boolean> => {
    try {
      const res = await updatePoAction(poId, updates);
      if (!res.success) {
        toast.error(res.error || "Gagal memperbarui Purchase Order. Periksa isian Anda lalu coba lagi.");
        return false;
      }
      await refreshProjectsSlice();
      toast.success("Purchase Order berhasil diperbarui.");
      return true;
    } catch (err) {
      toast.error(
        formatErrorMessage(err, "Gagal memperbarui Purchase Order. Periksa isian Anda lalu coba lagi.")
      );
      return false;
    }
  };

  const softDeletePo = async (poId: string): Promise<boolean> => {
    try {
      const res = await softDeletePoAction(poId);
      if (!res.success) {
        toast.error(res.error || "Gagal mengarsipkan Purchase Order. Coba beberapa saat lagi.");
        return false;
      }
      await refreshProjectsSlice();
      toast.success("Purchase Order berhasil diarsipkan.");
      return true;
    } catch (err) {
      toast.error(
        formatErrorMessage(err, "Gagal mengarsipkan Purchase Order. Coba beberapa saat lagi.")
      );
      return false;
    }
  };

  const restorePo = async (poId: string): Promise<boolean> => {
    try {
      const res = await restorePoAction(poId);
      if (!res.success) {
        toast.error(res.error || "Gagal memulihkan Purchase Order. Coba beberapa saat lagi.");
        return false;
      }
      await refreshProjectsSlice();
      toast.success("Purchase Order berhasil dipulihkan.");
      return true;
    } catch (err) {
      toast.error(
        formatErrorMessage(err, "Gagal memulihkan Purchase Order. Coba beberapa saat lagi.")
      );
      return false;
    }
  };

  const recordGoodsReceipt = async (grData: Omit<GoodsReceipt, "id">): Promise<boolean> => {
    try {
      const res = await recordGoodsReceiptAction(grData);
      if (!res.success) {
        toast.error(res.error || "Gagal mencatat penerimaan barang. Periksa isian Anda lalu coba lagi.");
        return false;
      }
      await refreshProjectsSlice();
      return true;
    } catch (err) {
      toast.error(
        formatErrorMessage(err, "Gagal mencatat penerimaan barang. Periksa isian Anda lalu coba lagi.")
      );
      return false;
    }
  };

  const deleteGoodsReceipt = async (grId: string): Promise<boolean> => {
    try {
      const res = await deleteGoodsReceiptAction(grId);
      if (!res.success) {
        toast.error(res.error || "Gagal menghapus catatan penerimaan barang. Coba beberapa saat lagi.");
        return false;
      }
      await refreshProjectsSlice();
      toast.success("Catatan penerimaan barang (GR) berhasil dihapus.");
      return true;
    } catch (err) {
      toast.error(
        formatErrorMessage(err, "Gagal menghapus catatan penerimaan barang. Coba beberapa saat lagi.")
      );
      return false;
    }
  };

  const recordGoodsHandover = async (
    handoverData: Omit<GoodsHandover, "id" | "createdAt">
  ): Promise<boolean> => {
    try {
      const res = await recordGoodsHandoverAction(handoverData);
      if (!res.success) {
        toast.error(res.error || "Gagal mencatat serah terima barang. Periksa isian Anda lalu coba lagi.");
        return false;
      }
      await refreshProjectsSlice();
      return true;
    } catch (err) {
      toast.error(
        formatErrorMessage(err, "Gagal mencatat serah terima barang. Periksa isian Anda lalu coba lagi.")
      );
      return false;
    }
  };

  const updateGoodsHandover = async (
    handoverId: string,
    updates: Partial<Omit<GoodsHandover, "id" | "poId" | "projectId" | "createdAt">>
  ): Promise<boolean> => {
    try {
      const res = await updateGoodsHandoverAction(handoverId, updates);
      if (!res.success) {
        toast.error(res.error || "Gagal memperbarui BAST Barang. Periksa isian Anda lalu coba lagi.");
        return false;
      }
      await refreshProjectsSlice();
      toast.success("Dokumen BAST Barang berhasil diperbarui.");
      return true;
    } catch (err) {
      toast.error(
        formatErrorMessage(err, "Gagal memperbarui BAST Barang. Periksa isian Anda lalu coba lagi.")
      );
      return false;
    }
  };

  // =========================================================================
  // Pengadaan Jasa
  // =========================================================================

  const createUspk = async (
    data: Omit<USPKItem, "id" | "createdAt"> & { overBudgetReason?: string }
  ): Promise<boolean> => {
    try {
      const res = await createUspkAction(data);
      if (!res.success) {
        toast.error(res.error || "Gagal mencatat Usulan SPK. Periksa isian Anda lalu coba lagi.");
        return false;
      }
      await refreshProjectsSlice();
      return true;
    } catch (err) {
      toast.error(
        formatErrorMessage(err, "Gagal mencatat Usulan SPK. Periksa isian Anda lalu coba lagi.")
      );
      return false;
    }
  };

  const updateUspk = async (
    uspkId: string,
    updates: Partial<Omit<USPKItem, "id" | "projectId" | "createdAt">>
  ): Promise<boolean> => {
    try {
      const res = await updateUspkAction(uspkId, updates);
      if (!res.success) {
        toast.error(res.error || "Gagal memperbarui Usulan SPK. Periksa isian Anda lalu coba lagi.");
        return false;
      }
      await refreshProjectsSlice();
      toast.success("Dokumen USPK berhasil diperbarui.");
      return true;
    } catch (err) {
      toast.error(
        formatErrorMessage(err, "Gagal memperbarui Usulan SPK. Periksa isian Anda lalu coba lagi.")
      );
      return false;
    }
  };

  const updateUspkStatus = async (
    id: string,
    status: USPKStatus,
    decidedAt?: string
  ): Promise<boolean> => {
    const previousUspks = uspks;
    setUspks((prev) =>
      prev.map((u) =>
        u.id === id
          ? {
              ...u,
              status,
              decidedAt:
                decidedAt ||
                (status === "APPROVED" || status === "REJECTED"
                  ? getTodayDateString()
                  : u.decidedAt),
            }
          : u
      )
    );

    try {
      const res = await updateUspkStatusAction(id, status, decidedAt);
      if (!res.success) {
        setUspks(previousUspks);
        toast.error(res.error || "Gagal memperbarui status USPK. Coba beberapa saat lagi.");
        return false;
      }
      await refreshProjectsSlice();
      return true;
    } catch (err) {
      setUspks(previousUspks);
      toast.error(formatErrorMessage(err, "Gagal memperbarui status USPK. Coba beberapa saat lagi."));
      return false;
    }
  };

  const softDeleteUspk = async (uspkId: string): Promise<boolean> => {
    try {
      const res = await softDeleteUspkAction(uspkId);
      if (!res.success) {
        toast.error(res.error || "Gagal mengarsipkan USPK. Coba beberapa saat lagi.");
        return false;
      }
      await refreshProjectsSlice();
      toast.success("Usulan SPK berhasil diarsipkan.");
      return true;
    } catch (err) {
      toast.error(formatErrorMessage(err, "Gagal mengarsipkan USPK. Coba beberapa saat lagi."));
      return false;
    }
  };

  const restoreUspk = async (uspkId: string): Promise<boolean> => {
    try {
      const res = await restoreUspkAction(uspkId);
      if (!res.success) {
        toast.error(res.error || "Gagal memulihkan USPK. Coba beberapa saat lagi.");
        return false;
      }
      await refreshProjectsSlice();
      toast.success("Usulan SPK berhasil dipulihkan.");
      return true;
    } catch (err) {
      toast.error(formatErrorMessage(err, "Gagal memulihkan USPK. Coba beberapa saat lagi."));
      return false;
    }
  };

  const recordTechnicalEvaluation = async (
    data: Omit<TechnicalEvaluation, "id" | "createdAt">
  ): Promise<boolean> => {
    try {
      const res = await recordTechnicalEvaluationAction(data);
      if (!res.success) {
        toast.error(res.error || "Gagal mencatat evaluasi teknis. Periksa isian Anda lalu coba lagi.");
        return false;
      }
      await refreshProjectsSlice();
      return true;
    } catch (err) {
      toast.error(
        formatErrorMessage(err, "Gagal mencatat evaluasi teknis. Periksa isian Anda lalu coba lagi.")
      );
      return false;
    }
  };

  const createSpkContract = async (
    data: Omit<SPKContract, "id" | "createdAt"> & { overBudgetReason?: string }
  ): Promise<boolean> => {
    try {
      const res = await createSpkAction(data);
      if (!res.success) {
        toast.error(res.error || "Gagal menerbitkan kontrak SPK. Periksa isian Anda lalu coba lagi.");
        return false;
      }
      await refreshProjectsSlice();
      return true;
    } catch (err) {
      toast.error(
        formatErrorMessage(err, "Gagal menerbitkan kontrak SPK. Periksa isian Anda lalu coba lagi.")
      );
      return false;
    }
  };

  const updateSpk = async (
    spkId: string,
    updates: Partial<Omit<SPKContract, "id" | "uspkId" | "projectId" | "createdAt">>
  ): Promise<boolean> => {
    try {
      const res = await updateSpkAction(spkId, updates);
      if (!res.success) {
        toast.error(res.error || "Gagal memperbarui kontrak SPK. Periksa isian Anda lalu coba lagi.");
        return false;
      }
      await refreshProjectsSlice();
      toast.success("Dokumen SPK berhasil diperbarui.");
      return true;
    } catch (err) {
      toast.error(
        formatErrorMessage(err, "Gagal memperbarui kontrak SPK. Periksa isian Anda lalu coba lagi.")
      );
      return false;
    }
  };

  const updateSpkStatus = async (id: string, status: SPKStatus): Promise<boolean> => {
    const previousSpks = spkContracts;
    setSpkContracts((prev) => prev.map((s) => (s.id === id ? { ...s, status } : s)));

    try {
      const res = await updateSpkStatusAction(id, status);
      if (!res.success) {
        setSpkContracts(previousSpks);
        toast.error(res.error || "Gagal memperbarui status SPK. Coba beberapa saat lagi.");
        return false;
      }
      await refreshProjectsSlice();
      return true;
    } catch (err) {
      setSpkContracts(previousSpks);
      toast.error(formatErrorMessage(err, "Gagal memperbarui status SPK. Coba beberapa saat lagi."));
      return false;
    }
  };

  const softDeleteSpk = async (spkId: string): Promise<boolean> => {
    try {
      const res = await softDeleteSpkAction(spkId);
      if (!res.success) {
        toast.error(res.error || "Gagal mengarsipkan SPK. Coba beberapa saat lagi.");
        return false;
      }
      await refreshProjectsSlice();
      toast.success("Surat Perintah Kerja berhasil diarsipkan.");
      return true;
    } catch (err) {
      toast.error(formatErrorMessage(err, "Gagal mengarsipkan SPK. Coba beberapa saat lagi."));
      return false;
    }
  };

  const restoreSpk = async (spkId: string): Promise<boolean> => {
    try {
      const res = await restoreSpkAction(spkId);
      if (!res.success) {
        toast.error(res.error || "Gagal memulihkan SPK. Coba beberapa saat lagi.");
        return false;
      }
      await refreshProjectsSlice();
      toast.success("Surat Perintah Kerja berhasil dipulihkan.");
      return true;
    } catch (err) {
      toast.error(formatErrorMessage(err, "Gagal memulihkan SPK. Coba beberapa saat lagi."));
      return false;
    }
  };

  const recordServiceHandover = async (
    handoverData: Omit<ServiceHandover, "id" | "createdAt" | "spkNumber">
  ): Promise<boolean> => {
    try {
      const res = await recordServiceHandoverAction(handoverData);
      if (!res.success) {
        toast.error(
          res.error || "Gagal mencatat serah terima jasa (PHO atau FHO). Periksa isian Anda lalu coba lagi."
        );
        return false;
      }
      await refreshProjectsSlice();
      return true;
    } catch (err) {
      toast.error(
        formatErrorMessage(
          err,
          "Gagal mencatat serah terima jasa (PHO atau FHO). Periksa isian Anda lalu coba lagi."
        )
      );
      return false;
    }
  };

  const updateServiceHandover = async (
    handoverId: string,
    updates: Partial<
      Omit<
        ServiceHandover,
        "id" | "spkId" | "projectId" | "createdAt" | "spkNumber" | "retentionEndDate"
      >
    > & { retentionEndDate?: string | null }
  ): Promise<boolean> => {
    try {
      const res = await updateServiceHandoverAction(handoverId, updates);
      if (!res.success) {
        toast.error(
          res.error || "Gagal memperbarui serah terima jasa (PHO atau FHO). Periksa isian Anda lalu coba lagi."
        );
        return false;
      }
      await refreshProjectsSlice();
      toast.success("Dokumen BAST Jasa (PHO atau FHO) berhasil diperbarui.");
      return true;
    } catch (err) {
      toast.error(
        formatErrorMessage(
          err,
          "Gagal memperbarui serah terima jasa (PHO atau FHO). Periksa isian Anda lalu coba lagi."
        )
      );
      return false;
    }
  };

  // =========================================================================
  // Progres Fisik
  // =========================================================================

  const getSpkProgressSummary = (spkId: string) =>
    computeSpkProgressSummary({
      spkId,
      spkContracts,
      projects,
      dailyProgress,
      weeklyProgress,
    });

  const addDailyProgress = async (
    record: Omit<DailyProgressRecord, "id" | "recordedAt">
  ): Promise<boolean> => {
    try {
      const res = await addDailyProgressAction(record);
      if (!res.success) {
        toast.error(res.error || "Gagal mencatat log progres harian. Periksa isian Anda lalu coba lagi.");
        return false;
      }
      await refreshProjectsSlice();
      return true;
    } catch (err) {
      toast.error(
        formatErrorMessage(err, "Gagal mencatat log progres harian. Periksa isian Anda lalu coba lagi.")
      );
      return false;
    }
  };

  const addWeeklyProgress = async (
    record: Omit<WeeklyProgressRecord, "id" | "recordedAt">
  ): Promise<boolean> => {
    try {
      const res = await addWeeklyProgressAction(record);
      if (!res.success) {
        toast.error(
          res.error || "Gagal mencatat evaluasi Kurva-S mingguan. Periksa isian Anda lalu coba lagi."
        );
        return false;
      }
      await refreshProjectsSlice();
      return true;
    } catch (err) {
      toast.error(
        formatErrorMessage(
          err,
          "Gagal mencatat evaluasi Kurva-S mingguan. Periksa isian Anda lalu coba lagi."
        )
      );
      return false;
    }
  };

  const updateProgressLog = async (
    logId: string,
    updates: {
      logDate?: string;
      activity?: string;
      period?: string;
      startDate?: string;
      endDate?: string;
      actualVolume?: number;
      plannedProgress?: number;
      manpower?: number | null;
      weather?: "Cerah" | "Hujan" | "Berawan";
      notes?: string;
      photoName?: string | null;
      photoUrl?: string | null;
      reportName?: string | null;
    }
  ): Promise<boolean> => {
    try {
      const res = await updateProgressLogAction(logId, updates);
      if (!res.success) {
        toast.error(res.error || "Gagal memperbarui log progres. Periksa isian Anda lalu coba lagi.");
        return false;
      }
      await refreshProjectsSlice();
      toast.success("Log progres berhasil diperbarui.");
      return true;
    } catch (err) {
      toast.error(
        formatErrorMessage(err, "Gagal memperbarui log progres. Periksa isian Anda lalu coba lagi.")
      );
      return false;
    }
  };

  const deleteProgressLog = async (logId: string): Promise<boolean> => {
    try {
      const res = await deleteProgressLogAction(logId);
      if (!res.success) {
        toast.error(res.error || "Gagal menghapus log progres. Coba beberapa saat lagi.");
        return false;
      }
      await refreshProjectsSlice();
      toast.success("Log progres berhasil dihapus.");
      return true;
    } catch (err) {
      toast.error(formatErrorMessage(err, "Gagal menghapus log progres. Coba beberapa saat lagi."));
      return false;
    }
  };

  const actionsRef = useRef({
    applyProjectsWorkflowSlice,
    clearProjectsWorkflowSlice,
    refreshProjectsSlice,
    addProject,
    updateProject,
    deleteProject,
    restoreProject,
    hardDeleteProject,
    emptyRecycleBin,
    closeProject,
    reviseProjectSchedule,
    addWorkItem,
    updateWorkItem,
    saveWmSummaryRow,
    saveWeeklyOutlookRow,
    saveWeeklyMatrixRow,
    deleteWorkItem,
    addBoqItem,
    updateBoqItem,
    deleteBoqItem,
    createAfce,
    updateAfceDocument,
    syncAfceWithMatrix,
    submitAfceApproval,
    processAfceAction,
    softDeleteAfce,
    restoreAfce,
    createPr,
    updatePr,
    softDeletePr,
    restorePr,
    recordVendorEvaluation,
    createPo,
    updatePo,
    softDeletePo,
    restorePo,
    recordGoodsReceipt,
    deleteGoodsReceipt,
    recordGoodsHandover,
    updateGoodsHandover,
    createUspk,
    updateUspk,
    updateUspkStatus,
    softDeleteUspk,
    restoreUspk,
    recordTechnicalEvaluation,
    createSpkContract,
    updateSpk,
    updateSpkStatus,
    softDeleteSpk,
    restoreSpk,
    recordServiceHandover,
    updateServiceHandover,
    getSpkProgressSummary,
    addDailyProgress,
    addWeeklyProgress,
    updateProgressLog,
    deleteProgressLog,
  });
  actionsRef.current = {
    applyProjectsWorkflowSlice,
    clearProjectsWorkflowSlice,
    refreshProjectsSlice,
    addProject,
    updateProject,
    deleteProject,
    restoreProject,
    hardDeleteProject,
    emptyRecycleBin,
    closeProject,
    reviseProjectSchedule,
    addWorkItem,
    updateWorkItem,
    saveWmSummaryRow,
    saveWeeklyOutlookRow,
    saveWeeklyMatrixRow,
    deleteWorkItem,
    addBoqItem,
    updateBoqItem,
    deleteBoqItem,
    createAfce,
    updateAfceDocument,
    syncAfceWithMatrix,
    submitAfceApproval,
    processAfceAction,
    softDeleteAfce,
    restoreAfce,
    createPr,
    updatePr,
    softDeletePr,
    restorePr,
    recordVendorEvaluation,
    createPo,
    updatePo,
    softDeletePo,
    restorePo,
    recordGoodsReceipt,
    deleteGoodsReceipt,
    recordGoodsHandover,
    updateGoodsHandover,
    createUspk,
    updateUspk,
    updateUspkStatus,
    softDeleteUspk,
    restoreUspk,
    recordTechnicalEvaluation,
    createSpkContract,
    updateSpk,
    updateSpkStatus,
    softDeleteSpk,
    restoreSpk,
    recordServiceHandover,
    updateServiceHandover,
    getSpkProgressSummary,
    addDailyProgress,
    addWeeklyProgress,
    updateProgressLog,
    deleteProgressLog,
  };

  const stableActions = useMemo(
    () => ({
      applyProjectsWorkflowSlice: ((...a: Parameters<typeof applyProjectsWorkflowSlice>) =>
        actionsRef.current.applyProjectsWorkflowSlice(...a)) as typeof applyProjectsWorkflowSlice,
      clearProjectsWorkflowSlice: (() =>
        actionsRef.current.clearProjectsWorkflowSlice()) as typeof clearProjectsWorkflowSlice,
      refreshProjectsSlice: ((...a: Parameters<typeof refreshProjectsSlice>) =>
        actionsRef.current.refreshProjectsSlice(...a)) as typeof refreshProjectsSlice,
      addProject: ((...a: Parameters<typeof addProject>) =>
        actionsRef.current.addProject(...a)) as typeof addProject,
      updateProject: ((...a: Parameters<typeof updateProject>) =>
        actionsRef.current.updateProject(...a)) as typeof updateProject,
      deleteProject: ((...a: Parameters<typeof deleteProject>) =>
        actionsRef.current.deleteProject(...a)) as typeof deleteProject,
      restoreProject: ((...a: Parameters<typeof restoreProject>) =>
        actionsRef.current.restoreProject(...a)) as typeof restoreProject,
      hardDeleteProject: ((...a: Parameters<typeof hardDeleteProject>) =>
        actionsRef.current.hardDeleteProject(...a)) as typeof hardDeleteProject,
      emptyRecycleBin: (() => actionsRef.current.emptyRecycleBin()) as typeof emptyRecycleBin,
      closeProject: ((...a: Parameters<typeof closeProject>) =>
        actionsRef.current.closeProject(...a)) as typeof closeProject,
      reviseProjectSchedule: ((...a: Parameters<typeof reviseProjectSchedule>) =>
        actionsRef.current.reviseProjectSchedule(...a)) as typeof reviseProjectSchedule,
      addWorkItem: ((...a: Parameters<typeof addWorkItem>) =>
        actionsRef.current.addWorkItem(...a)) as typeof addWorkItem,
      updateWorkItem: ((...a: Parameters<typeof updateWorkItem>) =>
        actionsRef.current.updateWorkItem(...a)) as typeof updateWorkItem,
      saveWmSummaryRow: ((...a: Parameters<typeof saveWmSummaryRow>) =>
        actionsRef.current.saveWmSummaryRow(...a)) as typeof saveWmSummaryRow,
      saveWeeklyOutlookRow: ((...a: Parameters<typeof saveWeeklyOutlookRow>) =>
        actionsRef.current.saveWeeklyOutlookRow(...a)) as typeof saveWeeklyOutlookRow,
      saveWeeklyMatrixRow: ((...a: Parameters<typeof saveWeeklyMatrixRow>) =>
        actionsRef.current.saveWeeklyMatrixRow(...a)) as typeof saveWeeklyMatrixRow,
      deleteWorkItem: ((...a: Parameters<typeof deleteWorkItem>) =>
        actionsRef.current.deleteWorkItem(...a)) as typeof deleteWorkItem,
      addBoqItem: ((...a: Parameters<typeof addBoqItem>) =>
        actionsRef.current.addBoqItem(...a)) as typeof addBoqItem,
      updateBoqItem: ((...a: Parameters<typeof updateBoqItem>) =>
        actionsRef.current.updateBoqItem(...a)) as typeof updateBoqItem,
      deleteBoqItem: ((...a: Parameters<typeof deleteBoqItem>) =>
        actionsRef.current.deleteBoqItem(...a)) as typeof deleteBoqItem,
      createAfce: ((...a: Parameters<typeof createAfce>) =>
        actionsRef.current.createAfce(...a)) as typeof createAfce,
      updateAfceDocument: ((...a: Parameters<typeof updateAfceDocument>) =>
        actionsRef.current.updateAfceDocument(...a)) as typeof updateAfceDocument,
      syncAfceWithMatrix: ((...a: Parameters<typeof syncAfceWithMatrix>) =>
        actionsRef.current.syncAfceWithMatrix(...a)) as typeof syncAfceWithMatrix,
      submitAfceApproval: ((...a: Parameters<typeof submitAfceApproval>) =>
        actionsRef.current.submitAfceApproval(...a)) as typeof submitAfceApproval,
      processAfceAction: ((...a: Parameters<typeof processAfceAction>) =>
        actionsRef.current.processAfceAction(...a)) as typeof processAfceAction,
      softDeleteAfce: ((...a: Parameters<typeof softDeleteAfce>) =>
        actionsRef.current.softDeleteAfce(...a)) as typeof softDeleteAfce,
      restoreAfce: ((...a: Parameters<typeof restoreAfce>) =>
        actionsRef.current.restoreAfce(...a)) as typeof restoreAfce,
      createPr: ((...a: Parameters<typeof createPr>) =>
        actionsRef.current.createPr(...a)) as typeof createPr,
      updatePr: ((...a: Parameters<typeof updatePr>) =>
        actionsRef.current.updatePr(...a)) as typeof updatePr,
      softDeletePr: ((...a: Parameters<typeof softDeletePr>) =>
        actionsRef.current.softDeletePr(...a)) as typeof softDeletePr,
      restorePr: ((...a: Parameters<typeof restorePr>) =>
        actionsRef.current.restorePr(...a)) as typeof restorePr,
      recordVendorEvaluation: ((...a: Parameters<typeof recordVendorEvaluation>) =>
        actionsRef.current.recordVendorEvaluation(...a)) as typeof recordVendorEvaluation,
      createPo: ((...a: Parameters<typeof createPo>) =>
        actionsRef.current.createPo(...a)) as typeof createPo,
      updatePo: ((...a: Parameters<typeof updatePo>) =>
        actionsRef.current.updatePo(...a)) as typeof updatePo,
      softDeletePo: ((...a: Parameters<typeof softDeletePo>) =>
        actionsRef.current.softDeletePo(...a)) as typeof softDeletePo,
      restorePo: ((...a: Parameters<typeof restorePo>) =>
        actionsRef.current.restorePo(...a)) as typeof restorePo,
      recordGoodsReceipt: ((...a: Parameters<typeof recordGoodsReceipt>) =>
        actionsRef.current.recordGoodsReceipt(...a)) as typeof recordGoodsReceipt,
      deleteGoodsReceipt: ((...a: Parameters<typeof deleteGoodsReceipt>) =>
        actionsRef.current.deleteGoodsReceipt(...a)) as typeof deleteGoodsReceipt,
      recordGoodsHandover: ((...a: Parameters<typeof recordGoodsHandover>) =>
        actionsRef.current.recordGoodsHandover(...a)) as typeof recordGoodsHandover,
      updateGoodsHandover: ((...a: Parameters<typeof updateGoodsHandover>) =>
        actionsRef.current.updateGoodsHandover(...a)) as typeof updateGoodsHandover,
      createUspk: ((...a: Parameters<typeof createUspk>) =>
        actionsRef.current.createUspk(...a)) as typeof createUspk,
      updateUspk: ((...a: Parameters<typeof updateUspk>) =>
        actionsRef.current.updateUspk(...a)) as typeof updateUspk,
      updateUspkStatus: ((...a: Parameters<typeof updateUspkStatus>) =>
        actionsRef.current.updateUspkStatus(...a)) as typeof updateUspkStatus,
      softDeleteUspk: ((...a: Parameters<typeof softDeleteUspk>) =>
        actionsRef.current.softDeleteUspk(...a)) as typeof softDeleteUspk,
      restoreUspk: ((...a: Parameters<typeof restoreUspk>) =>
        actionsRef.current.restoreUspk(...a)) as typeof restoreUspk,
      recordTechnicalEvaluation: ((...a: Parameters<typeof recordTechnicalEvaluation>) =>
        actionsRef.current.recordTechnicalEvaluation(...a)) as typeof recordTechnicalEvaluation,
      createSpkContract: ((...a: Parameters<typeof createSpkContract>) =>
        actionsRef.current.createSpkContract(...a)) as typeof createSpkContract,
      updateSpk: ((...a: Parameters<typeof updateSpk>) =>
        actionsRef.current.updateSpk(...a)) as typeof updateSpk,
      updateSpkStatus: ((...a: Parameters<typeof updateSpkStatus>) =>
        actionsRef.current.updateSpkStatus(...a)) as typeof updateSpkStatus,
      softDeleteSpk: ((...a: Parameters<typeof softDeleteSpk>) =>
        actionsRef.current.softDeleteSpk(...a)) as typeof softDeleteSpk,
      restoreSpk: ((...a: Parameters<typeof restoreSpk>) =>
        actionsRef.current.restoreSpk(...a)) as typeof restoreSpk,
      recordServiceHandover: ((...a: Parameters<typeof recordServiceHandover>) =>
        actionsRef.current.recordServiceHandover(...a)) as typeof recordServiceHandover,
      updateServiceHandover: ((...a: Parameters<typeof updateServiceHandover>) =>
        actionsRef.current.updateServiceHandover(...a)) as typeof updateServiceHandover,
      getSpkProgressSummary: ((...a: Parameters<typeof getSpkProgressSummary>) =>
        actionsRef.current.getSpkProgressSummary(...a)) as typeof getSpkProgressSummary,
      addDailyProgress: ((...a: Parameters<typeof addDailyProgress>) =>
        actionsRef.current.addDailyProgress(...a)) as typeof addDailyProgress,
      addWeeklyProgress: ((...a: Parameters<typeof addWeeklyProgress>) =>
        actionsRef.current.addWeeklyProgress(...a)) as typeof addWeeklyProgress,
      updateProgressLog: ((...a: Parameters<typeof updateProgressLog>) =>
        actionsRef.current.updateProgressLog(...a)) as typeof updateProgressLog,
      deleteProgressLog: ((...a: Parameters<typeof deleteProgressLog>) =>
        actionsRef.current.deleteProgressLog(...a)) as typeof deleteProgressLog,
    }),
    []
  );

  const value = useMemo<ProjectsWorkflowContextValue>(
    () => ({
      projects,
      afces,
      prs,
      pos,
      grs,
      vendorEvaluations,
      goodsHandovers,
      uspks,
      technicalEvaluations,
      spkContracts,
      serviceHandovers,
      dailyProgress,
      weeklyProgress,
      workItemWeeklyEntries,
      auditLogs,
      ...stableActions,
    }),
    [
      projects,
      afces,
      prs,
      pos,
      grs,
      vendorEvaluations,
      goodsHandovers,
      uspks,
      technicalEvaluations,
      spkContracts,
      serviceHandovers,
      dailyProgress,
      weeklyProgress,
      workItemWeeklyEntries,
      auditLogs,
      stableActions,
    ]
  );

  return (
    <ProjectsWorkflowContext.Provider value={value}>
      {children}
    </ProjectsWorkflowContext.Provider>
  );
}

export function useProjectsWorkflowState(): ProjectsWorkflowContextValue {
  const ctx = useContext(ProjectsWorkflowContext);
  if (!ctx) {
    throw new Error("useProjectsWorkflowState harus digunakan di dalam AppStateProvider.");
  }
  return ctx;
}
