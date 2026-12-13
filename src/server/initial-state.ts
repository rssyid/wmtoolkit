import { db } from "@/server/db";
import { formatActionError } from "@/server/errors";
import { measureServerTiming } from "@/server/perf-logger";
import {
  mapActiveUserProfile,
  mapAuditLog,
  mapMasterDataPayload,
  mapNotification,
  mapNotificationSetting,
  mapProjectsAndWorkflowData,
  type RawRow,
} from "@/server/state/mappers";
import {
  loadActiveUserAndScoping,
  resolveVisibleProjectIds,
} from "@/server/state/scoping";
import {
  queryScopedProjectPayload,
  toProjectCountsMap,
} from "@/server/state/slices";
import type {
  AFCEDocument,
  AppUser,
  ApprovalMatrixRule,
  AuditLog,
  Company,
  DailyProgressRecord,
  EstateBlock,
  EstateLocation,
  GoodsHandover,
  GoodsReceipt,
  MaterialCatalogItem,
  NotificationItem,
  NotificationSetting,
  ProcurementTypeItem,
  Project,
  ProjectAttachment,
  ProjectCategoryItem,
  ProjectComment,
  ProjectTypeItem,
  PurchaseOrder,
  PurchaseRequisition,
  Region,
  ReportingCalendarSetting,
  ReportingWeekDefinition,
  ServiceHandover,
  SPKContract,
  Supplier,
  TechnicalEvaluation,
  UserProfile,
  USPKItem,
  VendorEvaluation,
  WeeklyProgressRecord,
  WorkItemWeeklyEntry,
} from "@/types";

export {
  loadProjectsAndWorkflowSlice,
  loadMasterDataSlice,
  loadNotificationsSlice,
  loadProjectCollaborationSlice,
  loadAuditLogsPage,
  exportAuditLogsFiltered,
  loadFullBackupSnapshotForAdmin,
  type ProjectsWorkflowSliceData,
  type MasterDataSliceData,
  type NotificationsSliceData,
  type ProjectCollaborationSliceData,
  type AuditLogQueryFilters,
  type AuditLogPageResult,
} from "@/server/state/slices";

export interface InitialAppStateData {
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
  comments: ProjectComment[];
  attachments: ProjectAttachment[];
  commentCountsByProject?: Record<string, number>;
  attachmentCountsByProject?: Record<string, number>;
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
  auditLogs: AuditLog[];
  notifications: NotificationItem[];
  notificationSettings: NotificationSetting[];
  unreadNotificationCount?: number;
  hasMoreNotifications?: boolean;
}

export type InitialAppStateResult =
  | {
      success: true;
      hasDbData: true;
      activeUserProfile: UserProfile | undefined;
      data: InitialAppStateData;
    }
  | {
      success: false;
      hasDbData: false;
      error: string;
    };

interface MasterAndSystemPayload {
  users: RawRow[];
  regions: RawRow[];
  companies: RawRow[];
  blocks: RawRow[];
  materials: RawRow[];
  suppliers: RawRow[];
  matrixRules: RawRow[];
  categories: RawRow[];
  projectTypes: RawRow[];
  procurementTypes: RawRow[];
  reportingCalendarSetting: RawRow | null;
  reportingWeekDefinitions: RawRow[];
  notifications: RawRow[];
  notificationSettings: RawRow[];
  unreadNotificationCount: number;
  totalNotificationCount: number;
  auditLogs: RawRow[];
}

export async function loadInitialAppStateForUser(
  userId: string
): Promise<InitialAppStateResult> {
  try {
    if (!userId) {
      return {
        success: false,
        hasDbData: false,
        error: "UNAUTHORIZED: Sesi Anda telah berakhir. Silakan login kembali.",
      };
    }

    const scoping = await loadActiveUserAndScoping(userId);
    if (!scoping) {
      return {
        success: false,
        hasDbData: false,
        error: "UNAUTHORIZED: Sesi Anda telah berakhir. Silakan login kembali.",
      };
    }

    const visibleProjectIds = await resolveVisibleProjectIds(scoping);

    const { result: [scopedProjectsPayload, masterRows, adminAuditRows] } =
      await measureServerTiming("initial_app_state_queries", () =>
        Promise.all([
          queryScopedProjectPayload(visibleProjectIds),
          db.$queryRaw<Array<{ payload: Omit<MasterAndSystemPayload, "auditLogs"> }>>`
            SELECT json_build_object(
              'users', coalesce((
                SELECT json_agg(us ORDER BY us.name ASC) FROM (
                  SELECT id, name, email, role, jabatan, "estateName", "assignedCompanyIds", bio, "timeZone",
                    CASE
                      WHEN id = ${userId} THEN "avatarUrl"
                      WHEN "avatarUrl" ILIKE 'data:%' AND char_length("avatarUrl") > 8192 THEN NULL
                      ELSE "avatarUrl"
                    END AS "avatarUrl",
                    "isActive", "updatedAt"
                  FROM users
                ) us
              ), '[]'::json),
              'regions', coalesce((SELECT json_agg(rg ORDER BY rg.code ASC) FROM regions rg), '[]'::json),
              'companies', coalesce((SELECT json_agg(cp ORDER BY cp.code ASC) FROM companies cp), '[]'::json),
              'blocks', coalesce((SELECT json_agg(bk ORDER BY bk.code ASC) FROM blocks bk), '[]'::json),
              'materials', coalesce((SELECT json_agg(mt ORDER BY mt."sapCode" ASC) FROM materials mt), '[]'::json),
              'suppliers', coalesce((SELECT json_agg(sp ORDER BY sp.code ASC) FROM suppliers sp), '[]'::json),
              'matrixRules', coalesce((SELECT json_agg(mr ORDER BY mr."minValue" ASC) FROM approval_matrix_rules mr), '[]'::json),
              'categories', coalesce((SELECT json_agg(ct ORDER BY ct.code ASC) FROM project_categories ct), '[]'::json),
              'projectTypes', coalesce((SELECT json_agg(pt ORDER BY pt.code ASC) FROM project_types pt), '[]'::json),
              'procurementTypes', coalesce((SELECT json_agg(pct ORDER BY pct.code ASC) FROM procurement_types pct), '[]'::json),
              'reportingCalendarSetting', (SELECT row_to_json(rcs) FROM reporting_calendar_settings rcs WHERE rcs.id = 'default' LIMIT 1),
              'reportingWeekDefinitions', coalesce((SELECT json_agg(rwd ORDER BY rwd.year ASC, rwd.month ASC, rwd."weekOrder" ASC) FROM reporting_week_definitions rwd), '[]'::json),
              'notifications', coalesce((
                SELECT json_agg(nt ORDER BY nt."createdAt" DESC) FROM (
                  SELECT * FROM notifications WHERE "userId" = ${userId} ORDER BY "createdAt" DESC LIMIT 100
                ) nt
              ), '[]'::json),
              'notificationSettings', coalesce((SELECT json_agg(ns) FROM notification_settings ns WHERE ns."userId" = ${userId}), '[]'::json),
              'unreadNotificationCount', coalesce((SELECT COUNT(*)::int FROM notifications WHERE "userId" = ${userId} AND "isRead" = false), 0),
              'totalNotificationCount', coalesce((SELECT COUNT(*)::int FROM notifications WHERE "userId" = ${userId}), 0)
            ) AS payload
          `,
          scoping.isAdminUser
            ? db.auditLog.findMany({ orderBy: { createdAt: "desc" }, take: 20 })
            : Promise.resolve([]),
        ])
      );

    const meta = masterRows[0]?.payload;
    if (!meta) {
      return {
        success: false,
        hasDbData: false,
        error: "Gagal memuat data awal dari server.",
      };
    }

    const workflow = mapProjectsAndWorkflowData({
      ...scopedProjectsPayload,
      users: meta.users,
      locationCompanyById: scoping.locationCompanyById,
    });

    const referencedPicIds = new Set<string>(
      workflow.projects
        .map((p) => p.picId)
        .filter((id): id is string => Boolean(id))
    );

    const masterData = mapMasterDataPayload({
      regions: meta.regions,
      companies: meta.companies,
      locations: scoping.locations,
      blocks: meta.blocks,
      materials: meta.materials,
      suppliers: meta.suppliers,
      users: meta.users,
      matrixRules: meta.matrixRules,
      categories: meta.categories,
      projectTypes: meta.projectTypes,
      procurementTypes: meta.procurementTypes,
      reportingCalendarSetting: meta.reportingCalendarSetting,
      reportingWeekDefinitions: meta.reportingWeekDefinitions,
      isAdminUser: scoping.isAdminUser,
      activeUserId: scoping.userId,
      assignedCompanySet: scoping.assignedCompanySet,
      referencedPicIds,
    });

    const activeUserProfile = mapActiveUserProfile(scoping.activeUser);
    const auditLogs = scoping.isAdminUser ? adminAuditRows.map(mapAuditLog) : [];
    const notifications = meta.notifications.map(mapNotification);
    const notificationSettings = meta.notificationSettings.map(mapNotificationSetting);
    const unreadNotificationCount = Number(meta.unreadNotificationCount ?? 0);
    const totalNotificationCount = Number(meta.totalNotificationCount ?? notifications.length);

    return {
      success: true,
      hasDbData: true,
      activeUserProfile,
      data: {
        ...workflow,
        comments: [],
        attachments: [],
        commentCountsByProject: toProjectCountsMap(scopedProjectsPayload.commentCounts),
        attachmentCountsByProject: toProjectCountsMap(scopedProjectsPayload.attachmentCounts),
        ...masterData,
        auditLogs,
        notifications,
        notificationSettings,
        unreadNotificationCount,
        hasMoreNotifications: totalNotificationCount > notifications.length,
      },
    };
  } catch (error: unknown) {
    console.error("Gagal mengambil initial app state dari database:", error);
    return {
      success: false,
      hasDbData: false,
      error: formatActionError(error, "Gagal memuat data awal dari server."),
    };
  }
}
