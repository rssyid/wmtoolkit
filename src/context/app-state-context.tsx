"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
} from "react";
import { useSession } from "next-auth/react";
import { toast } from "sonner";
import { getInitialAppStateAction } from "@/server/actions/initial-state";
import {
  clearDemoDataAction,
  resetToEmptyProductionAction,
  seedDemoProjectsAction,
} from "@/server/actions/admin";
import type { InitialAppStateData } from "@/server/initial-state";
import {
  DEFAULT_USER_PROFILE,
  type AFCEDocument,
  type AFCEApprovalRole,
  type AppUser,
  type ApprovalMatrixRule,
  type AuditLog,
  type Company,
  type DailyProgressRecord,
  type EstateBlock,
  type EstateLocation,
  type GoodsHandover,
  type GoodsReceipt,
  type MaterialCatalogItem,
  type NotificationItem,
  type NotificationSetting,
  type NotificationType,
  type OnboardingState,
  type ProcurementTypeItem,
  type Project,
  type ProjectAttachment,
  type ProjectCategoryItem,
  type ProjectComment,
  type ProjectTypeItem,
  type PurchaseOrder,
  type PurchaseRequisition,
  type Region,
  type ReportingCalendarSetting,
  type ReportingWeekDefinition,
  type ScheduleRevision,
  type ServiceHandover,
  type SPKContract,
  type SPKStatus,
  type Supplier,
  type SystemRole,
  type TechnicalEvaluation,
  type UserProfile,
  type USPKItem,
  type USPKStatus,
  type VendorEvaluation,
  type WeeklyProgressRecord,
  type WorkItemWeeklyEntry,
} from "@/types";
import {
  MasterDataProvider,
  useMasterDataState,
} from "@/context/domains/master-data-context";
import {
  UserUiProvider,
  useUserUiState,
} from "@/context/domains/user-ui-context";
import {
  ProjectsWorkflowProvider,
  useProjectsWorkflowState,
  type BoqItemInput,
  type SaveWmSummaryRowInput,
  type SaveWeeklyOutlookRowInput,
  type SaveWeeklyMatrixRowInput,
  type WorkItemInput,
} from "@/context/domains/projects-workflow-context";
import {
  NotificationsProvider,
  useNotificationsState,
} from "@/context/domains/notifications-context";
import {
  ProjectCollaborationProvider,
  useProjectCollaborationState,
} from "@/context/domains/project-collaboration-context";
import {
  formatErrorMessage,
  type InitialAppStatePayload,
} from "@/context/domains/shared-helpers";
import {
  accumulateSyncScope,
  broadcastStateSync,
  createPendingSyncBatch,
  resolveSyncFlushPlan,
  SYNC_CHANNEL_NAME,
  SYNC_STORAGE_KEY,
  type PendingSyncBatch,
  type StateSyncMessage,
  type SyncScope,
} from "@/context/domains/sync-channel";

export {
  useMasterDataState,
  useUserUiState,
  useProjectsWorkflowState,
  useNotificationsState,
  useProjectCollaborationState,
  type WorkItemInput,
  type BoqItemInput,
  type SaveWmSummaryRowInput,
  type SaveWeeklyOutlookRowInput,
  type SaveWeeklyMatrixRowInput,
  type InitialAppStatePayload,
};

const STORAGE_KEY = "wm_toolkit_prefs_v2";

interface AppStateContextType {
  isLoading: boolean;
  loadError: string | null;
  activeUserId: string | null;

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
  comments: ProjectComment[];
  attachments: ProjectAttachment[];
  commentCountsByProject: Record<string, number>;
  attachmentCountsByProject: Record<string, number>;
  notifications: NotificationItem[];
  notificationSettings: NotificationSetting[];
  unreadNotificationCount: number;
  hasMoreNotifications: boolean;
  isLoadingMoreNotifications: boolean;
  auditLogs: AuditLog[];
  dailyProgress: DailyProgressRecord[];
  weeklyProgress: WeeklyProgressRecord[];
  workItemWeeklyEntries: WorkItemWeeklyEntry[];
  regions: Region[];
  companies: Company[];
  locations: EstateLocation[];
  blocks: EstateBlock[];
  materials: MaterialCatalogItem[];
  suppliers: Supplier[];
  users: AppUser[];
  approvalMatrix: ApprovalMatrixRule[];
  projectCategories: ProjectCategoryItem[];
  projectTypes: ProjectTypeItem[];
  procurementTypes: ProcurementTypeItem[];
  reportingCalendarSetting: ReportingCalendarSetting;
  reportingWeekDefinitions: ReportingWeekDefinition[];
  tableDensity: "comfortable" | "compact";
  setTableDensity: (density: "comfortable" | "compact") => void;

  userProfile: UserProfile;
  updateUserProfile: (profile: Partial<UserProfile>) => Promise<boolean>;
  syncOnboardingStateLocal: (next: OnboardingState | null) => void;

  activeRole: SystemRole;
  isAdmin: boolean;
  isPic: boolean;
  isApprover: boolean;
  isViewer: boolean;
  canEditProjects: boolean;
  canApproveAfce: boolean;
  canManageSystem: boolean;
  isViewerOnly: boolean;
  hasCompanyAccess: boolean;
  canManageProject: (
    project:
      | Pick<Project, "picId" | "createdById" | "companyId" | "locationId" | "locationIds">
      | null
      | undefined
  ) => boolean;
  canApproveProject: (
    project:
      | Pick<Project, "picId" | "createdById" | "companyId" | "locationId" | "locationIds">
      | null
      | undefined
  ) => boolean;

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
    poData: Omit<PurchaseOrder, "id" | "receiptProgressPercent"> & { overBudgetReason?: string }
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
  updateUspkStatus: (id: string, status: USPKStatus, decidedAt?: string) => Promise<boolean>;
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
  addDailyProgress: (record: Omit<DailyProgressRecord, "id" | "recordedAt">) => Promise<boolean>;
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

  ensureProjectCollaborationLoaded: (
    projectId: string,
    options?: { force?: boolean; broadcast?: boolean }
  ) => Promise<boolean>;
  addComment: (
    projectId: string,
    content: string,
    mentionedUserIds: string[],
    newAttachments?: ProjectAttachment[]
  ) => Promise<ProjectComment | null>;
  deleteComment: (commentId: string) => Promise<boolean>;
  addAttachment: (
    attachmentData: Omit<ProjectAttachment, "id" | "uploadedAt">
  ) => Promise<ProjectAttachment | null>;
  deleteAttachment: (attachmentId: string) => Promise<boolean>;

  markNotificationAsRead: (id: string) => Promise<void>;
  markAllNotificationsAsRead: () => Promise<void>;
  deleteNotification: (id: string) => Promise<void>;
  clearAllNotifications: () => Promise<void>;
  addNotification: (
    item: Omit<NotificationItem, "id" | "createdAt">
  ) => Promise<NotificationItem | null>;
  updateNotificationSetting: (
    type: NotificationType,
    isEnabled: boolean
  ) => Promise<void>;
  loadMoreNotifications: () => Promise<void>;
  runCronDeadlineCheck: () => Promise<{
    success: boolean;
    generatedCount: number;
    message: string;
  }>;

  addMasterDataRegion: (reg: Omit<Region, "id" | "updatedAt">) => Promise<boolean>;
  updateMasterDataRegion: (id: string, reg: Partial<Region>) => Promise<boolean>;
  deleteMasterDataRegion: (id: string) => Promise<boolean>;
  addMasterDataCompany: (cmp: Omit<Company, "id" | "updatedAt">) => Promise<boolean>;
  updateMasterDataCompany: (id: string, cmp: Partial<Company>) => Promise<boolean>;
  deleteMasterDataCompany: (id: string) => Promise<boolean>;
  addMasterDataLocation: (loc: Omit<EstateLocation, "id" | "updatedAt">) => Promise<boolean>;
  updateMasterDataLocation: (id: string, loc: Partial<EstateLocation>) => Promise<boolean>;
  deleteMasterDataLocation: (id: string) => Promise<boolean>;
  addMasterDataBlock: (blk: Omit<EstateBlock, "id" | "updatedAt">) => Promise<boolean>;
  updateMasterDataBlock: (id: string, blk: Partial<EstateBlock>) => Promise<boolean>;
  deleteMasterDataBlock: (id: string) => Promise<boolean>;
  addMasterDataMaterial: (
    mat: Omit<MaterialCatalogItem, "id" | "updatedAt">
  ) => Promise<boolean>;
  updateMasterDataMaterial: (
    id: string,
    mat: Partial<MaterialCatalogItem>
  ) => Promise<boolean>;
  deleteMasterDataMaterial: (id: string) => Promise<boolean>;
  addMasterDataSupplier: (sup: Omit<Supplier, "id" | "updatedAt">) => Promise<boolean>;
  updateMasterDataSupplier: (id: string, sup: Partial<Supplier>) => Promise<boolean>;
  deleteMasterDataSupplier: (id: string) => Promise<boolean>;
  addMasterDataUser: (user: Omit<AppUser, "id" | "updatedAt">) => Promise<boolean>;
  updateMasterDataUser: (id: string, user: Partial<AppUser>) => Promise<boolean>;
  deleteMasterDataUser: (id: string) => Promise<boolean>;
  addApprovalMatrixRule: (
    rule: Omit<ApprovalMatrixRule, "id" | "updatedAt">
  ) => Promise<boolean>;
  updateApprovalMatrixRule: (
    id: string,
    rule: Partial<ApprovalMatrixRule>
  ) => Promise<boolean>;
  deleteApprovalMatrixRule: (id: string) => Promise<boolean>;
  toggleApprovalLevel: (tierId: string, levelIndex: number) => Promise<boolean>;
  addMasterDataProjectCategory: (
    item: Omit<ProjectCategoryItem, "id" | "updatedAt">
  ) => Promise<boolean>;
  updateMasterDataProjectCategory: (
    id: string,
    item: Partial<ProjectCategoryItem>
  ) => Promise<boolean>;
  deleteMasterDataProjectCategory: (id: string) => Promise<boolean>;
  addMasterDataProjectType: (
    item: Omit<ProjectTypeItem, "id" | "updatedAt">
  ) => Promise<boolean>;
  updateMasterDataProjectType: (
    id: string,
    item: Partial<ProjectTypeItem>
  ) => Promise<boolean>;
  deleteMasterDataProjectType: (id: string) => Promise<boolean>;
  addMasterDataProcurementType: (
    item: Omit<ProcurementTypeItem, "id" | "updatedAt">
  ) => Promise<boolean>;
  updateMasterDataProcurementType: (
    id: string,
    item: Partial<ProcurementTypeItem>
  ) => Promise<boolean>;
  deleteMasterDataProcurementType: (id: string) => Promise<boolean>;
  saveReportingCalendarSetting: (payload: {
    weekStartDay: number;
    defaultWeekPrefix?: string;
  }) => Promise<boolean>;
  saveReportingWeekDefinitions: (payload: {
    year: number;
    month: number;
    weeks: Array<{
      weekOrder: number;
      weekName: string;
      startDate: string;
      endDate: string;
    }>;
  }) => Promise<boolean>;
  resetReportingWeekDefinitions: (payload: { year: number; month: number }) => Promise<boolean>;

  refreshFromDatabase: () => Promise<void>;
  seedDemoProjects: (confirmationPhrase: string) => Promise<boolean>;
  clearDemoData: () => Promise<boolean>;
  resetToEmptyProduction: (confirmationText?: string) => Promise<boolean>;
}

const AppStateContext = createContext<AppStateContextType | undefined>(undefined);

function AppStateCoordinator({
  children,
  initialState,
}: {
  children: React.ReactNode;
  initialState?: InitialAppStatePayload | null;
}) {
  const { status: sessionStatus } = useSession();
  const master = useMasterDataState();
  const userUi = useUserUiState();
  const workflow = useProjectsWorkflowState();
  const notif = useNotificationsState();
  const collab = useProjectCollaborationState();

  const hasInitialData = Boolean(initialState?.success && initialState.data);
  const hasBootstrappedRef = useRef(hasInitialData);
  const hydratedUserIdRef = useRef<string | null>(
    hasInitialData ? (initialState?.activeUserProfile?.username ?? null) : null
  );
  const inFlightFetchRef = useRef(false);
  const refreshSeqRef = useRef(0);
  const pendingRemoteRefreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingSyncBatchRef = useRef<PendingSyncBatch>(createPendingSyncBatch());
  const loadedCollabRef = useRef(collab.loadedCollaborationProjects);
  loadedCollabRef.current = collab.loadedCollaborationProjects;

  const { activeUserId, setIsLoading, setLoadError, setUserProfile } = userUi;
  const { applyMasterDataSlice, clearMasterDataSlice, refreshMasterDataSlice } = master;
  const { applyProjectsWorkflowSlice, clearProjectsWorkflowSlice, refreshProjectsSlice } = workflow;
  const { applyNotificationsSlice, clearNotificationsSlice, refreshNotificationsSlice } = notif;
  const { applyCollaborationCounts, clearCollaborationSlice, ensureProjectCollaborationLoaded } =
    collab;

  const applyDbData = useCallback(
    (d: Partial<InitialAppStateData>, activeProfile?: UserProfile) => {
      applyMasterDataSlice(d);
      applyProjectsWorkflowSlice(d);
      applyNotificationsSlice(d);
      applyCollaborationCounts({
        commentCountsByProject: d.commentCountsByProject,
        attachmentCountsByProject: d.attachmentCountsByProject,
      });
      if (activeProfile) {
        setUserProfile(activeProfile);
      }
    },
    [
      applyCollaborationCounts,
      applyMasterDataSlice,
      applyNotificationsSlice,
      applyProjectsWorkflowSlice,
      setUserProfile,
    ]
  );

  const clearAllClientState = useCallback(() => {
    clearMasterDataSlice();
    clearProjectsWorkflowSlice();
    clearNotificationsSlice();
    clearCollaborationSlice();
    setUserProfile(DEFAULT_USER_PROFILE);
  }, [
    clearCollaborationSlice,
    clearMasterDataSlice,
    clearNotificationsSlice,
    clearProjectsWorkflowSlice,
    setUserProfile,
  ]);

  const refreshFromDatabaseInternal = useCallback(
    async (options?: { broadcast?: boolean }) => {
      if (sessionStatus !== "authenticated") return;
      const seq = ++refreshSeqRef.current;
      try {
        const res = await getInitialAppStateAction();
        if (seq !== refreshSeqRef.current) return;
        if (res.success && res.data) {
          applyDbData(res.data, res.activeUserProfile);
          setLoadError(null);
          if (options?.broadcast !== false) {
            broadcastStateSync("ALL");
          }
        } else if (!res.success) {
          setLoadError(
            res.error || "Gagal memuat data aplikasi dari server. Muat ulang halaman lalu coba lagi."
          );
        }
      } catch (err) {
        if (seq !== refreshSeqRef.current) return;
        const msg = formatErrorMessage(
          err,
          "Gagal menyegarkan data dari server. Muat ulang halaman lalu coba lagi."
        );
        setLoadError(msg);
        console.warn("Gagal menyegarkan data dari database:", err);
      }
    },
    [applyDbData, sessionStatus, setLoadError]
  );

  const refreshFromDatabase = useCallback(
    () => refreshFromDatabaseInternal({ broadcast: true }),
    [refreshFromDatabaseInternal]
  );

  useEffect(() => {
    if (sessionStatus !== "authenticated" || typeof window === "undefined") {
      return;
    }

    const handleSyncScope = (scope: SyncScope, projectId?: string) => {
      accumulateSyncScope(pendingSyncBatchRef.current, scope, projectId);
      if (pendingRemoteRefreshTimerRef.current) {
        clearTimeout(pendingRemoteRefreshTimerRef.current);
      }
      pendingRemoteRefreshTimerRef.current = setTimeout(() => {
        pendingRemoteRefreshTimerRef.current = null;
        const batch = pendingSyncBatchRef.current;
        pendingSyncBatchRef.current = createPendingSyncBatch();

        const plan = resolveSyncFlushPlan(batch, loadedCollabRef.current);
        if (plan.fullRefresh) {
          void refreshFromDatabaseInternal({ broadcast: false });
        } else {
          if (plan.refreshProjects) {
            void refreshProjectsSlice({ broadcast: false });
          }
          if (plan.refreshMasterData) {
            void refreshMasterDataSlice({ broadcast: false });
          }
          if (plan.refreshNotifications) {
            void refreshNotificationsSlice({ broadcast: false });
          }
        }
        for (const pid of plan.collabProjectIdsToRefresh) {
          void ensureProjectCollaborationLoaded(pid, {
            force: true,
            broadcast: false,
          });
        }
      }, 300);
    };

    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== "undefined") {
      try {
        channel = new BroadcastChannel(SYNC_CHANNEL_NAME);
        channel.onmessage = (event: MessageEvent) => {
          const data = event.data as Partial<StateSyncMessage> | null;
          if (data && data.type === "STATE_UPDATED") {
            handleSyncScope(data.scope || "ALL", data.projectId);
          }
        };
      } catch {
        channel = null;
      }
    }

    const handleStorageSync = (event: StorageEvent) => {
      if (event.key === SYNC_STORAGE_KEY && event.newValue) {
        try {
          const parsed = JSON.parse(event.newValue) as Partial<StateSyncMessage>;
          handleSyncScope(parsed.scope || "ALL", parsed.projectId);
        } catch {
          handleSyncScope("ALL");
        }
      }
    };
    window.addEventListener("storage", handleStorageSync);

    return () => {
      window.removeEventListener("storage", handleStorageSync);
      if (pendingRemoteRefreshTimerRef.current) {
        clearTimeout(pendingRemoteRefreshTimerRef.current);
        pendingRemoteRefreshTimerRef.current = null;
      }
      pendingSyncBatchRef.current = createPendingSyncBatch();
      if (channel) {
        channel.close();
      }
    };
  }, [
    ensureProjectCollaborationLoaded,
    refreshFromDatabaseInternal,
    refreshMasterDataSlice,
    refreshNotificationsSlice,
    refreshProjectsSlice,
    sessionStatus,
  ]);

  useEffect(() => {
    if (initialState?.success && initialState.data && !hasBootstrappedRef.current) {
      applyDbData(initialState.data, initialState.activeUserProfile);
      setLoadError(null);
      hasBootstrappedRef.current = true;
      hydratedUserIdRef.current = initialState.activeUserProfile?.username ?? activeUserId;
      setIsLoading(false);
    }
  }, [activeUserId, applyDbData, initialState, setIsLoading, setLoadError]);

  useEffect(() => {
    if (sessionStatus === "loading") {
      return;
    }

    if (sessionStatus === "unauthenticated") {
      if (hasBootstrappedRef.current || hydratedUserIdRef.current !== null) {
        hasBootstrappedRef.current = false;
        hydratedUserIdRef.current = null;
        clearAllClientState();
      }
      inFlightFetchRef.current = false;
      setLoadError(null);
      setIsLoading(false);
      return;
    }

    if (
      hasBootstrappedRef.current &&
      (!activeUserId || hydratedUserIdRef.current === activeUserId)
    ) {
      setIsLoading(false);
      return;
    }

    if (inFlightFetchRef.current) {
      return;
    }

    let cancelled = false;
    inFlightFetchRef.current = true;
    if (!hasBootstrappedRef.current) {
      setIsLoading(true);
    }

    getInitialAppStateAction()
      .then((res) => {
        if (cancelled) return;
        if (res.success) {
          applyDbData(res.data, res.activeUserProfile);
          setLoadError(null);
          hasBootstrappedRef.current = true;
          hydratedUserIdRef.current = res.activeUserProfile?.username ?? activeUserId;
        } else {
          setLoadError(
            res.error || "Gagal memuat data awal dari server. Muat ulang halaman lalu coba lagi."
          );
        }
      })
      .catch((err) => {
        if (cancelled) return;
        setLoadError(
          formatErrorMessage(err, "Gagal terhubung ke server. Periksa koneksi Anda lalu coba lagi.")
        );
      })
      .finally(() => {
        inFlightFetchRef.current = false;
        if (!cancelled) {
          setIsLoading(false);
        }
      });

    return () => {
      cancelled = true;
      inFlightFetchRef.current = false;
    };
  }, [
    activeUserId,
    applyDbData,
    clearAllClientState,
    sessionStatus,
    setIsLoading,
    setLoadError,
  ]);

  const seedDemoProjects = useCallback(
    async (confirmationPhrase: string): Promise<boolean> => {
      try {
        const res = await seedDemoProjectsAction(confirmationPhrase);
        if (!res.success) {
          toast.error(res.message || "Gagal memuat data proyek demo. Coba beberapa saat lagi.");
          return false;
        }
        try {
          localStorage.removeItem(STORAGE_KEY);
          localStorage.removeItem("wm_toolkit_state_v1");
          localStorage.removeItem("wm_toolkit_state");
        } catch {
          // Abaikan error penyimpanan
        }
        await refreshFromDatabase();
        toast.success(res.message);
        return true;
      } catch (err) {
        toast.error(formatErrorMessage(err, "Gagal memuat data proyek demo. Coba beberapa saat lagi."));
        return false;
      }
    },
    [refreshFromDatabase]
  );

  const clearDemoData = useCallback(async (): Promise<boolean> => {
    try {
      const res = await clearDemoDataAction();
      if (!res.success) {
        toast.error(res.message || "Gagal membersihkan data transaksi. Coba beberapa saat lagi.");
        return false;
      }
      try {
        localStorage.removeItem(STORAGE_KEY);
        localStorage.removeItem("wm_toolkit_state_v1");
        localStorage.removeItem("wm_toolkit_state");
      } catch {
        // Abaikan error penyimpanan
      }
      await refreshFromDatabase();
      toast.success(res.message);
      return true;
    } catch (err) {
      toast.error(
        formatErrorMessage(err, "Gagal membersihkan data transaksi. Coba beberapa saat lagi.")
      );
      return false;
    }
  }, [refreshFromDatabase]);

  const resetToEmptyProduction = useCallback(
    async (confirmationText?: string): Promise<boolean> => {
      try {
        const res = await resetToEmptyProductionAction(confirmationText);
        if (!res.success) {
          toast.error(res.message || "Gagal mereset data produksi. Coba beberapa saat lagi.");
          return false;
        }
        try {
          localStorage.removeItem(STORAGE_KEY);
          localStorage.removeItem("wm_toolkit_state_v1");
          localStorage.removeItem("wm_toolkit_state");
        } catch {
          // Abaikan error penyimpanan
        }
        await refreshFromDatabase();
        toast.success(res.message);
        return true;
      } catch (err) {
        toast.error(formatErrorMessage(err, "Gagal mereset data produksi. Coba beberapa saat lagi."));
        return false;
      }
    },
    [refreshFromDatabase]
  );

  const flatComments = useMemo(
    () => Object.values(collab.commentsByProject).flat(),
    [collab.commentsByProject]
  );

  const flatAttachments = useMemo(
    () => Object.values(collab.attachmentsByProject).flat(),
    [collab.attachmentsByProject]
  );

  const contextValue = useMemo<AppStateContextType>(
    () => ({
      isLoading: userUi.isLoading,
      loadError: userUi.loadError,
      activeUserId: userUi.activeUserId,
      tableDensity: userUi.tableDensity,
      setTableDensity: userUi.setTableDensity,
      userProfile: userUi.userProfile,
      updateUserProfile: userUi.updateUserProfile,
      syncOnboardingStateLocal: userUi.syncOnboardingStateLocal,
      activeRole: userUi.activeRole,
      isAdmin: userUi.isAdmin,
      isPic: userUi.isPic,
      isApprover: userUi.isApprover,
      isViewer: userUi.isViewer,
      canEditProjects: userUi.canEditProjects,
      canApproveAfce: userUi.canApproveAfce,
      canManageSystem: userUi.canManageSystem,
      isViewerOnly: userUi.isViewerOnly,
      hasCompanyAccess: userUi.hasCompanyAccess,
      canManageProject: userUi.canManageProject,
      canApproveProject: userUi.canApproveProject,

      projects: workflow.projects,
      afces: workflow.afces,
      prs: workflow.prs,
      pos: workflow.pos,
      grs: workflow.grs,
      vendorEvaluations: workflow.vendorEvaluations,
      goodsHandovers: workflow.goodsHandovers,
      uspks: workflow.uspks,
      technicalEvaluations: workflow.technicalEvaluations,
      spkContracts: workflow.spkContracts,
      serviceHandovers: workflow.serviceHandovers,
      dailyProgress: workflow.dailyProgress,
      weeklyProgress: workflow.weeklyProgress,
      workItemWeeklyEntries: workflow.workItemWeeklyEntries,
      auditLogs: workflow.auditLogs,
      addProject: workflow.addProject,
      updateProject: workflow.updateProject,
      deleteProject: workflow.deleteProject,
      restoreProject: workflow.restoreProject,
      hardDeleteProject: workflow.hardDeleteProject,
      emptyRecycleBin: workflow.emptyRecycleBin,
      closeProject: workflow.closeProject,
      reviseProjectSchedule: workflow.reviseProjectSchedule,
      addWorkItem: workflow.addWorkItem,
      updateWorkItem: workflow.updateWorkItem,
      saveWmSummaryRow: workflow.saveWmSummaryRow,
      saveWeeklyOutlookRow: workflow.saveWeeklyOutlookRow,
      saveWeeklyMatrixRow: workflow.saveWeeklyMatrixRow,
      deleteWorkItem: workflow.deleteWorkItem,
      addBoqItem: workflow.addBoqItem,
      updateBoqItem: workflow.updateBoqItem,
      deleteBoqItem: workflow.deleteBoqItem,
      createAfce: workflow.createAfce,
      updateAfceDocument: workflow.updateAfceDocument,
      syncAfceWithMatrix: workflow.syncAfceWithMatrix,
      submitAfceApproval: workflow.submitAfceApproval,
      processAfceAction: workflow.processAfceAction,
      softDeleteAfce: workflow.softDeleteAfce,
      restoreAfce: workflow.restoreAfce,
      createPr: workflow.createPr,
      updatePr: workflow.updatePr,
      softDeletePr: workflow.softDeletePr,
      restorePr: workflow.restorePr,
      recordVendorEvaluation: workflow.recordVendorEvaluation,
      createPo: workflow.createPo,
      updatePo: workflow.updatePo,
      softDeletePo: workflow.softDeletePo,
      restorePo: workflow.restorePo,
      recordGoodsReceipt: workflow.recordGoodsReceipt,
      deleteGoodsReceipt: workflow.deleteGoodsReceipt,
      recordGoodsHandover: workflow.recordGoodsHandover,
      updateGoodsHandover: workflow.updateGoodsHandover,
      createUspk: workflow.createUspk,
      updateUspk: workflow.updateUspk,
      updateUspkStatus: workflow.updateUspkStatus,
      softDeleteUspk: workflow.softDeleteUspk,
      restoreUspk: workflow.restoreUspk,
      recordTechnicalEvaluation: workflow.recordTechnicalEvaluation,
      createSpkContract: workflow.createSpkContract,
      updateSpk: workflow.updateSpk,
      updateSpkStatus: workflow.updateSpkStatus,
      softDeleteSpk: workflow.softDeleteSpk,
      restoreSpk: workflow.restoreSpk,
      recordServiceHandover: workflow.recordServiceHandover,
      updateServiceHandover: workflow.updateServiceHandover,
      getSpkProgressSummary: workflow.getSpkProgressSummary,
      addDailyProgress: workflow.addDailyProgress,
      addWeeklyProgress: workflow.addWeeklyProgress,
      updateProgressLog: workflow.updateProgressLog,
      deleteProgressLog: workflow.deleteProgressLog,

      comments: flatComments,
      attachments: flatAttachments,
      commentCountsByProject: collab.commentCountsByProject,
      attachmentCountsByProject: collab.attachmentCountsByProject,
      ensureProjectCollaborationLoaded: collab.ensureProjectCollaborationLoaded,
      addComment: collab.addComment,
      deleteComment: collab.deleteComment,
      addAttachment: collab.addAttachment,
      deleteAttachment: collab.deleteAttachment,

      notifications: notif.notifications,
      notificationSettings: notif.notificationSettings,
      unreadNotificationCount: notif.unreadNotificationCount,
      hasMoreNotifications: notif.hasMoreNotifications,
      isLoadingMoreNotifications: notif.isLoadingMoreNotifications,
      markNotificationAsRead: notif.markNotificationAsRead,
      markAllNotificationsAsRead: notif.markAllNotificationsAsRead,
      deleteNotification: notif.deleteNotification,
      clearAllNotifications: notif.clearAllNotifications,
      addNotification: notif.addNotification,
      updateNotificationSetting: notif.updateNotificationSetting,
      loadMoreNotifications: notif.loadMoreNotifications,
      runCronDeadlineCheck: notif.runCronDeadlineCheck,

      regions: master.regions,
      companies: master.companies,
      locations: master.locations,
      blocks: master.blocks,
      materials: master.materials,
      suppliers: master.suppliers,
      users: master.users,
      approvalMatrix: master.approvalMatrix,
      projectCategories: master.projectCategories,
      projectTypes: master.projectTypes,
      procurementTypes: master.procurementTypes,
      reportingCalendarSetting: master.reportingCalendarSetting,
      reportingWeekDefinitions: master.reportingWeekDefinitions,
      addMasterDataRegion: master.addMasterDataRegion,
      updateMasterDataRegion: master.updateMasterDataRegion,
      deleteMasterDataRegion: master.deleteMasterDataRegion,
      addMasterDataCompany: master.addMasterDataCompany,
      updateMasterDataCompany: master.updateMasterDataCompany,
      deleteMasterDataCompany: master.deleteMasterDataCompany,
      addMasterDataLocation: master.addMasterDataLocation,
      updateMasterDataLocation: master.updateMasterDataLocation,
      deleteMasterDataLocation: master.deleteMasterDataLocation,
      addMasterDataBlock: master.addMasterDataBlock,
      updateMasterDataBlock: master.updateMasterDataBlock,
      deleteMasterDataBlock: master.deleteMasterDataBlock,
      addMasterDataMaterial: master.addMasterDataMaterial,
      updateMasterDataMaterial: master.updateMasterDataMaterial,
      deleteMasterDataMaterial: master.deleteMasterDataMaterial,
      addMasterDataSupplier: master.addMasterDataSupplier,
      updateMasterDataSupplier: master.updateMasterDataSupplier,
      deleteMasterDataSupplier: master.deleteMasterDataSupplier,
      addMasterDataUser: master.addMasterDataUser,
      updateMasterDataUser: master.updateMasterDataUser,
      deleteMasterDataUser: master.deleteMasterDataUser,
      addApprovalMatrixRule: master.addApprovalMatrixRule,
      updateApprovalMatrixRule: master.updateApprovalMatrixRule,
      deleteApprovalMatrixRule: master.deleteApprovalMatrixRule,
      toggleApprovalLevel: master.toggleApprovalLevel,
      addMasterDataProjectCategory: master.addMasterDataProjectCategory,
      updateMasterDataProjectCategory: master.updateMasterDataProjectCategory,
      deleteMasterDataProjectCategory: master.deleteMasterDataProjectCategory,
      addMasterDataProjectType: master.addMasterDataProjectType,
      updateMasterDataProjectType: master.updateMasterDataProjectType,
      deleteMasterDataProjectType: master.deleteMasterDataProjectType,
      addMasterDataProcurementType: master.addMasterDataProcurementType,
      updateMasterDataProcurementType: master.updateMasterDataProcurementType,
      deleteMasterDataProcurementType: master.deleteMasterDataProcurementType,
      saveReportingCalendarSetting: master.saveReportingCalendarSetting,
      saveReportingWeekDefinitions: master.saveReportingWeekDefinitions,
      resetReportingWeekDefinitions: master.resetReportingWeekDefinitions,

      refreshFromDatabase,
      seedDemoProjects,
      clearDemoData,
      resetToEmptyProduction,
    }),
    [
      clearDemoData,
      collab,
      flatAttachments,
      flatComments,
      master,
      notif,
      refreshFromDatabase,
      resetToEmptyProduction,
      seedDemoProjects,
      userUi,
      workflow,
    ]
  );

  return <AppStateContext.Provider value={contextValue}>{children}</AppStateContext.Provider>;
}

export function AppStateProvider({
  children,
  initialState,
}: {
  children: React.ReactNode;
  initialState?: InitialAppStatePayload | null;
}) {
  return (
    <MasterDataProvider initialState={initialState}>
      <UserUiProvider initialState={initialState}>
        <ProjectsWorkflowProvider initialState={initialState}>
          <NotificationsProvider initialState={initialState}>
            <ProjectCollaborationProvider initialState={initialState}>
              <AppStateCoordinator initialState={initialState}>
                {children}
              </AppStateCoordinator>
            </ProjectCollaborationProvider>
          </NotificationsProvider>
        </ProjectsWorkflowProvider>
      </UserUiProvider>
    </MasterDataProvider>
  );
}

export function useAppState() {
  const context = useContext(AppStateContext);
  if (!context) {
    throw new Error("useAppState harus digunakan di dalam AppStateProvider.");
  }
  return context;
}
