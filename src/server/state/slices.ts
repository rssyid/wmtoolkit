import { Prisma } from "@/generated/prisma/client";
import { db } from "@/server/db";
import { formatActionError } from "@/server/errors";
import { requireAuth, requireProjectReadAccess, requireRole } from "@/server/auth-guard";
import {
  groupBy,
  mapActiveUserProfile,
  mapAttachment,
  mapAuditLog,
  mapComment,
  mapMasterDataPayload,
  mapNotification,
  mapNotificationSetting,
  mapProjectsAndWorkflowData,
  type RawRow,
} from "@/server/state/mappers";
import {
  loadActiveUserAndScoping,
  resolveVisibleProjectIds,
  type UserScopingContext,
} from "@/server/state/scoping";
import {
  resolveAuditCategoryEntityTypes,
  toProjectCountsMap,
} from "@/server/state/pure-helpers";

export { resolveAuditCategoryEntityTypes, toProjectCountsMap };
import type {
  AFCEDocument,
  AppUser,
  ApprovalMatrixRule,
  AuditEntityType,
  AuditLog,
  AuditLogAction,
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

export interface ProjectsWorkflowSliceData {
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
  commentCountsByProject: Record<string, number>;
  attachmentCountsByProject: Record<string, number>;
  auditLogs: AuditLog[];
}

export interface MasterDataSliceData {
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
}

export interface NotificationsSliceData {
  notifications: NotificationItem[];
  notificationSettings: NotificationSetting[];
  unreadNotificationCount: number;
  totalCount: number;
  hasMoreNotifications: boolean;
}

export interface ProjectCollaborationSliceData {
  projectId: string;
  comments: ProjectComment[];
  attachments: ProjectAttachment[];
  commentCount: number;
  attachmentCount: number;
}

export interface AuditLogQueryFilters {
  projectId?: string;
  category?: "ALL" | "BARANG" | "JASA" | "AFCE" | "PROJECT" | "FISIK";
  entityType?: AuditEntityType | "ALL";
  entityTypes?: AuditEntityType[];
  action?: AuditLogAction | "ALL";
  search?: string;
  sortOrder?: "desc" | "asc";
  page?: number;
  pageSize?: number;
  includeEntityIdsInProject?: boolean;
}

export interface AuditLogPageResult {
  items: AuditLog[];
  totalCount: number;
  page: number;
  pageSize: number;
  summary: {
    totalLogs: number;
    logsToday: number;
    uniqueEntities: number;
    approvalAndReleaseCount: number;
  };
}

interface ScopedProjectQueryPayload {
  projects: RawRow[];
  workItems: RawRow[];
  revisions: RawRow[];
  afces: RawRow[];
  afceLevels: RawRow[];
  afceRecords: RawRow[];
  prs: RawRow[];
  pos: RawRow[];
  poItems: RawRow[];
  grs: RawRow[];
  vendorEvals: RawRow[];
  goodsHandovers: RawRow[];
  uspks: RawRow[];
  techEvals: RawRow[];
  spks: RawRow[];
  serviceHandovers: RawRow[];
  boqItems: RawRow[];
  progressLogs: RawRow[];
  workItemWeeklyEntries: RawRow[];
  commentCounts: Array<{ projectId: string; cnt: number }>;
  attachmentCounts: Array<{ projectId: string; cnt: number }>;
}

const EMPTY_SCOPED_PAYLOAD: ScopedProjectQueryPayload = {
  projects: [],
  workItems: [],
  revisions: [],
  afces: [],
  afceLevels: [],
  afceRecords: [],
  prs: [],
  pos: [],
  poItems: [],
  grs: [],
  vendorEvals: [],
  goodsHandovers: [],
  uspks: [],
  techEvals: [],
  spks: [],
  serviceHandovers: [],
  boqItems: [],
  progressLogs: [],
  workItemWeeklyEntries: [],
  commentCounts: [],
  attachmentCounts: [],
};

export async function queryScopedProjectPayload(
  visibleProjectIds: string[] | null,
  options?: { includeDeletedChildren?: boolean }
): Promise<ScopedProjectQueryPayload> {
  if (visibleProjectIds !== null && visibleProjectIds.length === 0) {
    return EMPTY_SCOPED_PAYLOAD;
  }

  const includeDeletedChildren = Boolean(options?.includeDeletedChildren);

  if (visibleProjectIds === null) {
    if (includeDeletedChildren) {
      const [partA, partB] = await Promise.all([
        db.$queryRaw<Array<{ payload: Omit<ScopedProjectQueryPayload, "boqItems" | "progressLogs" | "commentCounts" | "attachmentCounts"> }>>`
          SELECT json_build_object(
            'projects', coalesce((SELECT json_agg(p ORDER BY p."projectCode" ASC) FROM projects p), '[]'::json),
            'workItems', coalesce((SELECT json_agg(w) FROM work_items w), '[]'::json),
            'revisions', coalesce((SELECT json_agg(r ORDER BY r."revisionNumber" ASC) FROM schedule_revisions r), '[]'::json),
            'afces', coalesce((SELECT json_agg(a ORDER BY (CASE WHEN a."deletedAt" IS NULL AND a.status::text <> 'REJECTED' THEN 0 WHEN a."deletedAt" IS NULL THEN 1 ELSE 2 END) ASC, a."createdAt" DESC, a."afceNumber" DESC) FROM afce a), '[]'::json),
            'afceLevels', coalesce((SELECT json_agg(l ORDER BY l.level ASC) FROM afce_approval_levels l), '[]'::json),
            'afceRecords', coalesce((SELECT json_agg(ar ORDER BY ar.timestamp ASC) FROM afce_approval_records ar), '[]'::json),
            'prs', coalesce((SELECT json_agg(pr ORDER BY pr."prNumber" ASC) FROM purchase_requisitions pr), '[]'::json),
            'pos', coalesce((SELECT json_agg(po ORDER BY po."poNumber" ASC) FROM purchase_orders po), '[]'::json),
            'poItems', coalesce((SELECT json_agg(pi) FROM po_items pi), '[]'::json),
            'grs', coalesce((SELECT json_agg(gr ORDER BY gr."receiptDate" DESC) FROM goods_receipts gr), '[]'::json),
            'vendorEvals', coalesce((SELECT json_agg(ve ORDER BY ve."evaluationDate" DESC) FROM vendor_evaluations ve), '[]'::json),
            'goodsHandovers', coalesce((SELECT json_agg(gh ORDER BY gh."handoverDate" DESC) FROM goods_handovers gh), '[]'::json),
            'uspks', coalesce((SELECT json_agg(u ORDER BY u."uspkNumber" ASC) FROM uspk u), '[]'::json),
            'techEvals', coalesce((SELECT json_agg(te ORDER BY te."evaluationDate" DESC) FROM technical_evaluations te), '[]'::json),
            'spks', coalesce((SELECT json_agg(s ORDER BY s."spkNumber" ASC) FROM spk s), '[]'::json),
            'serviceHandovers', coalesce((SELECT json_agg(sh ORDER BY sh."handoverDate" DESC) FROM service_handovers sh), '[]'::json)
          ) AS payload
        `,
        db.$queryRaw<Array<{ payload: Pick<ScopedProjectQueryPayload, "boqItems" | "progressLogs" | "workItemWeeklyEntries" | "commentCounts" | "attachmentCounts"> }>>`
          SELECT json_build_object(
            'boqItems', coalesce((SELECT json_agg(b) FROM boq_items b), '[]'::json),
            'progressLogs', coalesce((SELECT json_agg(pl ORDER BY pl."logDate" DESC) FROM progress_logs pl), '[]'::json),
            'workItemWeeklyEntries', coalesce((SELECT json_agg(wwe ORDER BY wwe.year ASC, wwe.month ASC, wwe."weekOrder" ASC) FROM work_item_weekly_entries wwe), '[]'::json),
            'commentCounts', coalesce((SELECT json_agg(cc) FROM (SELECT "projectId", COUNT(*)::int AS cnt FROM comments GROUP BY "projectId") cc), '[]'::json),
            'attachmentCounts', coalesce((SELECT json_agg(ac) FROM (SELECT "projectId", COUNT(*)::int AS cnt FROM attachments GROUP BY "projectId") ac), '[]'::json)
          ) AS payload
        `,
      ]);
      return {
        ...(partA[0]?.payload || EMPTY_SCOPED_PAYLOAD),
        ...(partB[0]?.payload || {
          boqItems: [],
          progressLogs: [],
          workItemWeeklyEntries: [],
          commentCounts: [],
          attachmentCounts: [],
        }),
      };
    }

    // Kecualikan tabel anak dari proyek soft-deleted (deletedAt IS NOT NULL) pada muatan awal Admin.
    const [partA, partB] = await Promise.all([
      db.$queryRaw<Array<{ payload: Omit<ScopedProjectQueryPayload, "boqItems" | "progressLogs" | "workItemWeeklyEntries" | "commentCounts" | "attachmentCounts"> }>>`
        WITH active_projects AS (
          SELECT id FROM projects WHERE "deletedAt" IS NULL
        )
        SELECT json_build_object(
          'projects', coalesce((SELECT json_agg(p ORDER BY p."projectCode" ASC) FROM projects p), '[]'::json),
          'workItems', coalesce((SELECT json_agg(w) FROM work_items w WHERE w."projectId" IN (SELECT id FROM active_projects)), '[]'::json),
          'revisions', coalesce((SELECT json_agg(r ORDER BY r."revisionNumber" ASC) FROM schedule_revisions r WHERE r."projectId" IN (SELECT id FROM active_projects)), '[]'::json),
          'afces', coalesce((SELECT json_agg(a ORDER BY (CASE WHEN a."deletedAt" IS NULL AND a.status::text <> 'REJECTED' THEN 0 WHEN a."deletedAt" IS NULL THEN 1 ELSE 2 END) ASC, a."createdAt" DESC, a."afceNumber" DESC) FROM afce a WHERE a."projectId" IN (SELECT id FROM active_projects)), '[]'::json),
          'afceLevels', coalesce((SELECT json_agg(l ORDER BY l.level ASC) FROM afce_approval_levels l WHERE l."afceId" IN (SELECT id FROM afce WHERE "projectId" IN (SELECT id FROM active_projects))), '[]'::json),
          'afceRecords', coalesce((SELECT json_agg(ar ORDER BY ar.timestamp ASC) FROM afce_approval_records ar WHERE ar."afceId" IN (SELECT id FROM afce WHERE "projectId" IN (SELECT id FROM active_projects))), '[]'::json),
          'prs', coalesce((SELECT json_agg(pr ORDER BY pr."prNumber" ASC) FROM purchase_requisitions pr WHERE pr."projectId" IN (SELECT id FROM active_projects)), '[]'::json),
          'pos', coalesce((SELECT json_agg(po ORDER BY po."poNumber" ASC) FROM purchase_orders po WHERE po."projectId" IN (SELECT id FROM active_projects)), '[]'::json),
          'poItems', coalesce((SELECT json_agg(pi) FROM po_items pi WHERE pi."poId" IN (SELECT id FROM purchase_orders WHERE "projectId" IN (SELECT id FROM active_projects))), '[]'::json),
          'grs', coalesce((SELECT json_agg(gr ORDER BY gr."receiptDate" DESC) FROM goods_receipts gr WHERE gr."poId" IN (SELECT id FROM purchase_orders WHERE "projectId" IN (SELECT id FROM active_projects))), '[]'::json),
          'vendorEvals', coalesce((SELECT json_agg(ve ORDER BY ve."evaluationDate" DESC) FROM vendor_evaluations ve WHERE ve."prId" IN (SELECT id FROM purchase_requisitions WHERE "projectId" IN (SELECT id FROM active_projects))), '[]'::json),
          'goodsHandovers', coalesce((SELECT json_agg(gh ORDER BY gh."handoverDate" DESC) FROM goods_handovers gh WHERE gh."projectId" IN (SELECT id FROM active_projects)), '[]'::json),
          'uspks', coalesce((SELECT json_agg(u ORDER BY u."uspkNumber" ASC) FROM uspk u WHERE u."projectId" IN (SELECT id FROM active_projects)), '[]'::json),
          'techEvals', coalesce((SELECT json_agg(te ORDER BY te."evaluationDate" DESC) FROM technical_evaluations te WHERE te."uspkId" IN (SELECT id FROM uspk WHERE "projectId" IN (SELECT id FROM active_projects))), '[]'::json),
          'spks', coalesce((SELECT json_agg(s ORDER BY s."spkNumber" ASC) FROM spk s WHERE s."projectId" IN (SELECT id FROM active_projects)), '[]'::json),
          'serviceHandovers', coalesce((SELECT json_agg(sh ORDER BY sh."handoverDate" DESC) FROM service_handovers sh WHERE sh."projectId" IN (SELECT id FROM active_projects)), '[]'::json)
        ) AS payload
      `,
      db.$queryRaw<Array<{ payload: Pick<ScopedProjectQueryPayload, "boqItems" | "progressLogs" | "workItemWeeklyEntries" | "commentCounts" | "attachmentCounts"> }>>`
        WITH active_projects AS (
          SELECT id FROM projects WHERE "deletedAt" IS NULL
        )
        SELECT json_build_object(
          'boqItems', coalesce((SELECT json_agg(b) FROM boq_items b WHERE b."projectId" IN (SELECT id FROM active_projects)), '[]'::json),
          'progressLogs', coalesce((SELECT json_agg(pl ORDER BY pl."logDate" DESC) FROM progress_logs pl WHERE pl."projectId" IN (SELECT id FROM active_projects)), '[]'::json),
          'workItemWeeklyEntries', coalesce((SELECT json_agg(wwe ORDER BY wwe.year ASC, wwe.month ASC, wwe."weekOrder" ASC) FROM work_item_weekly_entries wwe WHERE wwe."projectId" IN (SELECT id FROM active_projects)), '[]'::json),
          'commentCounts', coalesce((SELECT json_agg(cc) FROM (SELECT "projectId", COUNT(*)::int AS cnt FROM comments WHERE "projectId" IN (SELECT id FROM active_projects) GROUP BY "projectId") cc), '[]'::json),
          'attachmentCounts', coalesce((SELECT json_agg(ac) FROM (SELECT "projectId", COUNT(*)::int AS cnt FROM attachments WHERE "projectId" IN (SELECT id FROM active_projects) GROUP BY "projectId") ac), '[]'::json)
        ) AS payload
      `,
    ]);
    return {
      ...(partA[0]?.payload || EMPTY_SCOPED_PAYLOAD),
      ...(partB[0]?.payload || {
        boqItems: [],
        progressLogs: [],
        workItemWeeklyEntries: [],
        commentCounts: [],
        attachmentCounts: [],
      }),
    };
  }

  const [partA, partB] = await Promise.all([
    db.$queryRaw<Array<{ payload: Omit<ScopedProjectQueryPayload, "boqItems" | "progressLogs" | "workItemWeeklyEntries" | "commentCounts" | "attachmentCounts"> }>>`
      WITH active_projects AS (
        SELECT id FROM projects
        WHERE id = ANY(${visibleProjectIds}::text[])
          AND "deletedAt" IS NULL
      )
      SELECT json_build_object(
        'projects', coalesce((SELECT json_agg(p ORDER BY p."projectCode" ASC) FROM projects p WHERE p.id = ANY(${visibleProjectIds}::text[])), '[]'::json),
        'workItems', coalesce((SELECT json_agg(w) FROM work_items w WHERE w."projectId" IN (SELECT id FROM active_projects)), '[]'::json),
        'revisions', coalesce((SELECT json_agg(r ORDER BY r."revisionNumber" ASC) FROM schedule_revisions r WHERE r."projectId" IN (SELECT id FROM active_projects)), '[]'::json),
        'afces', coalesce((SELECT json_agg(a ORDER BY (CASE WHEN a."deletedAt" IS NULL AND a.status::text <> 'REJECTED' THEN 0 WHEN a."deletedAt" IS NULL THEN 1 ELSE 2 END) ASC, a."createdAt" DESC, a."afceNumber" DESC) FROM afce a WHERE a."projectId" IN (SELECT id FROM active_projects)), '[]'::json),
        'afceLevels', coalesce((SELECT json_agg(l ORDER BY l.level ASC) FROM afce_approval_levels l WHERE l."afceId" IN (SELECT id FROM afce WHERE "projectId" IN (SELECT id FROM active_projects))), '[]'::json),
        'afceRecords', coalesce((SELECT json_agg(ar ORDER BY ar.timestamp ASC) FROM afce_approval_records ar WHERE ar."afceId" IN (SELECT id FROM afce WHERE "projectId" IN (SELECT id FROM active_projects))), '[]'::json),
        'prs', coalesce((SELECT json_agg(pr ORDER BY pr."prNumber" ASC) FROM purchase_requisitions pr WHERE pr."projectId" IN (SELECT id FROM active_projects)), '[]'::json),
        'pos', coalesce((SELECT json_agg(po ORDER BY po."poNumber" ASC) FROM purchase_orders po WHERE po."projectId" IN (SELECT id FROM active_projects)), '[]'::json),
        'poItems', coalesce((SELECT json_agg(pi) FROM po_items pi WHERE pi."poId" IN (SELECT id FROM purchase_orders WHERE "projectId" IN (SELECT id FROM active_projects))), '[]'::json),
        'grs', coalesce((SELECT json_agg(gr ORDER BY gr."receiptDate" DESC) FROM goods_receipts gr WHERE gr."poId" IN (SELECT id FROM purchase_orders WHERE "projectId" IN (SELECT id FROM active_projects))), '[]'::json),
        'vendorEvals', coalesce((SELECT json_agg(ve ORDER BY ve."evaluationDate" DESC) FROM vendor_evaluations ve WHERE ve."prId" IN (SELECT id FROM purchase_requisitions WHERE "projectId" IN (SELECT id FROM active_projects))), '[]'::json),
        'goodsHandovers', coalesce((SELECT json_agg(gh ORDER BY gh."handoverDate" DESC) FROM goods_handovers gh WHERE gh."projectId" IN (SELECT id FROM active_projects)), '[]'::json),
        'uspks', coalesce((SELECT json_agg(u ORDER BY u."uspkNumber" ASC) FROM uspk u WHERE u."projectId" IN (SELECT id FROM active_projects)), '[]'::json),
        'techEvals', coalesce((SELECT json_agg(te ORDER BY te."evaluationDate" DESC) FROM technical_evaluations te WHERE te."uspkId" IN (SELECT id FROM uspk WHERE "projectId" IN (SELECT id FROM active_projects))), '[]'::json),
        'spks', coalesce((SELECT json_agg(s ORDER BY s."spkNumber" ASC) FROM spk s WHERE s."projectId" IN (SELECT id FROM active_projects)), '[]'::json),
        'serviceHandovers', coalesce((SELECT json_agg(sh ORDER BY sh."handoverDate" DESC) FROM service_handovers sh WHERE sh."projectId" IN (SELECT id FROM active_projects)), '[]'::json)
      ) AS payload
    `,
    db.$queryRaw<Array<{ payload: Pick<ScopedProjectQueryPayload, "boqItems" | "progressLogs" | "workItemWeeklyEntries" | "commentCounts" | "attachmentCounts"> }>>`
      WITH active_projects AS (
        SELECT id FROM projects
        WHERE id = ANY(${visibleProjectIds}::text[])
          AND "deletedAt" IS NULL
      )
      SELECT json_build_object(
        'boqItems', coalesce((SELECT json_agg(b) FROM boq_items b WHERE b."projectId" IN (SELECT id FROM active_projects)), '[]'::json),
        'progressLogs', coalesce((SELECT json_agg(pl ORDER BY pl."logDate" DESC) FROM progress_logs pl WHERE pl."projectId" IN (SELECT id FROM active_projects)), '[]'::json),
        'workItemWeeklyEntries', coalesce((SELECT json_agg(wwe ORDER BY wwe.year ASC, wwe.month ASC, wwe."weekOrder" ASC) FROM work_item_weekly_entries wwe WHERE wwe."projectId" IN (SELECT id FROM active_projects)), '[]'::json),
        'commentCounts', coalesce((SELECT json_agg(cc) FROM (SELECT "projectId", COUNT(*)::int AS cnt FROM comments WHERE "projectId" IN (SELECT id FROM active_projects) GROUP BY "projectId") cc), '[]'::json),
        'attachmentCounts', coalesce((SELECT json_agg(ac) FROM (SELECT "projectId", COUNT(*)::int AS cnt FROM attachments WHERE "projectId" IN (SELECT id FROM active_projects) GROUP BY "projectId") ac), '[]'::json)
      ) AS payload
    `,
  ]);

  return {
    ...(partA[0]?.payload || EMPTY_SCOPED_PAYLOAD),
    ...(partB[0]?.payload || {
      boqItems: [],
      progressLogs: [],
      workItemWeeklyEntries: [],
      commentCounts: [],
      attachmentCounts: [],
    }),
  };
}

export async function loadProjectsAndWorkflowSlice(userId: string): Promise<
  | { success: true; data: ProjectsWorkflowSliceData }
  | { success: false; error: string }
> {
  try {
    const scoping = await loadActiveUserAndScoping(userId);
    if (!scoping) {
      return {
        success: false,
        error: "UNAUTHORIZED: Sesi Anda telah berakhir. Silakan login kembali.",
      };
    }

    const visibleProjectIds = await resolveVisibleProjectIds(scoping);
    const [scopedPayload, userRows, adminAuditRows] = await Promise.all([
      queryScopedProjectPayload(visibleProjectIds),
      db.user.findMany({ select: { id: true, name: true } }),
      scoping.isAdminUser
        ? db.auditLog.findMany({ orderBy: { createdAt: "desc" }, take: 20 })
        : Promise.resolve([]),
    ]);

    const workflow = mapProjectsAndWorkflowData({
      ...scopedPayload,
      users: userRows,
      locationCompanyById: scoping.locationCompanyById,
    });

    return {
      success: true,
      data: {
        ...workflow,
        commentCountsByProject: toProjectCountsMap(scopedPayload.commentCounts),
        attachmentCountsByProject: toProjectCountsMap(scopedPayload.attachmentCounts),
        auditLogs: scoping.isAdminUser ? adminAuditRows.map(mapAuditLog) : [],
      },
    };
  } catch (error: unknown) {
    return {
      success: false,
      error: formatActionError(error, "Gagal menyegarkan data proyek dari server."),
    };
  }
}

async function loadMasterDataWithScoping(
  scoping: UserScopingContext,
  referencedPicIds?: Set<string>
): Promise<
  | { success: true; data: MasterDataSliceData }
  | { success: false; error: string }
> {
  const resolvePicSet = async (): Promise<Set<string>> => {
    if (referencedPicIds) return referencedPicIds;
    if (scoping.isAdminUser) {
      const picRows = await db.project.findMany({
        where: { picId: { not: null } },
        select: { picId: true },
        distinct: ["picId"],
      });
      return new Set<string>(
        picRows.map((p) => p.picId).filter((id): id is string => Boolean(id))
      );
    }
    const visibleProjectIds = await resolveVisibleProjectIds(scoping);
    if (!visibleProjectIds || visibleProjectIds.length === 0) {
      return new Set<string>();
    }
    const picRows = await db.project.findMany({
      where: { id: { in: visibleProjectIds }, picId: { not: null } },
      select: { picId: true },
      distinct: ["picId"],
    });
    return new Set<string>(
      picRows.map((p) => p.picId).filter((id): id is string => Boolean(id))
    );
  };

  const [rows, picSet] = await Promise.all([
    db.$queryRaw<
      Array<{
        payload: {
          regions: RawRow[];
          companies: RawRow[];
          blocks: RawRow[];
          materials: RawRow[];
          suppliers: RawRow[];
          users: RawRow[];
          matrixRules: RawRow[];
          categories: RawRow[];
          projectTypes: RawRow[];
          procurementTypes: RawRow[];
          reportingCalendarSetting: RawRow | null;
          reportingWeekDefinitions: RawRow[];
        };
      }>
    >`
      SELECT json_build_object(
        'regions', coalesce((SELECT json_agg(rg ORDER BY rg.code ASC) FROM regions rg), '[]'::json),
        'companies', coalesce((SELECT json_agg(cp ORDER BY cp.code ASC) FROM companies cp), '[]'::json),
        'blocks', coalesce((SELECT json_agg(bk ORDER BY bk.code ASC) FROM blocks bk), '[]'::json),
        'materials', coalesce((SELECT json_agg(mt ORDER BY mt."sapCode" ASC) FROM materials mt), '[]'::json),
        'suppliers', coalesce((SELECT json_agg(sp ORDER BY sp.code ASC) FROM suppliers sp), '[]'::json),
        'users', coalesce((
          SELECT json_agg(us ORDER BY us.name ASC) FROM (
            SELECT id, name, email, role, jabatan, "estateName", "assignedCompanyIds", bio, "timeZone",
              CASE
                WHEN id = ${scoping.userId} THEN "avatarUrl"
                WHEN "avatarUrl" ILIKE 'data:%' AND char_length("avatarUrl") > 8192 THEN NULL
                ELSE "avatarUrl"
              END AS "avatarUrl",
              "isActive", "updatedAt"
            FROM users
          ) us
        ), '[]'::json),
        'matrixRules', coalesce((SELECT json_agg(mr ORDER BY mr."minValue" ASC) FROM approval_matrix_rules mr), '[]'::json),
        'categories', coalesce((SELECT json_agg(ct ORDER BY ct.code ASC) FROM project_categories ct), '[]'::json),
        'projectTypes', coalesce((SELECT json_agg(pt ORDER BY pt.code ASC) FROM project_types pt), '[]'::json),
        'procurementTypes', coalesce((SELECT json_agg(pct ORDER BY pct.code ASC) FROM procurement_types pct), '[]'::json),
        'reportingCalendarSetting', (SELECT row_to_json(rcs) FROM reporting_calendar_settings rcs WHERE rcs.id = 'default' LIMIT 1),
        'reportingWeekDefinitions', coalesce((SELECT json_agg(rwd ORDER BY rwd.year ASC, rwd.month ASC, rwd."weekOrder" ASC) FROM reporting_week_definitions rwd), '[]'::json)
      ) AS payload
    `,
    resolvePicSet(),
  ]);

  const payload = rows[0]?.payload;
  if (!payload) {
    return { success: false, error: "Data master tidak ditemukan." };
  }

  return {
    success: true,
    data: mapMasterDataPayload({
      ...payload,
      locations: scoping.locations,
      isAdminUser: scoping.isAdminUser,
      activeUserId: scoping.userId,
      assignedCompanySet: scoping.assignedCompanySet,
      referencedPicIds: picSet,
    }),
  };
}

export async function loadMasterDataSlice(
  userId: string,
  referencedPicIds?: Set<string>
): Promise<
  | { success: true; data: MasterDataSliceData }
  | { success: false; error: string }
> {
  try {
    const scoping = await loadActiveUserAndScoping(userId);
    if (!scoping) {
      return {
        success: false,
        error: "UNAUTHORIZED: Sesi Anda telah berakhir. Silakan login kembali.",
      };
    }

    return await loadMasterDataWithScoping(scoping, referencedPicIds);
  } catch (error: unknown) {
    return {
      success: false,
      error: formatActionError(error, "Gagal memuat data master dari server."),
    };
  }
}

export async function loadNotificationsSlice(
  userId: string,
  options?: { limit?: number; offset?: number }
): Promise<
  | { success: true; data: NotificationsSliceData }
  | { success: false; error: string }
> {
  try {
    if (!userId) {
      return {
        success: false,
        error: "UNAUTHORIZED: Sesi Anda sudah berakhir. Masuk kembali untuk melanjutkan.",
      };
    }

    const activeUser = await db.user.findUnique({
      where: { id: userId },
      select: { id: true, isActive: true },
    });
    if (!activeUser || !activeUser.isActive) {
      return {
        success: false,
        error: "UNAUTHORIZED: Sesi Anda sudah berakhir atau akun sedang nonaktif. Masuk kembali untuk melanjutkan.",
      };
    }

    const limit = Math.min(200, Math.max(10, options?.limit ?? 100));
    const offset = Math.max(0, options?.offset ?? 0);

    const [items, settings, unreadCount, totalCount] = await Promise.all([
      db.notification.findMany({
        where: { userId },
        orderBy: { createdAt: "desc" },
        skip: offset,
        take: limit,
      }),
      db.notificationSetting.findMany({
        where: { userId },
      }),
      db.notification.count({
        where: { userId, isRead: false },
      }),
      db.notification.count({
        where: { userId },
      }),
    ]);

    return {
      success: true,
      data: {
        notifications: items.map(mapNotification),
        notificationSettings: settings.map(mapNotificationSetting),
        unreadNotificationCount: unreadCount,
        totalCount,
        hasMoreNotifications: offset + items.length < totalCount,
      },
    };
  } catch (error: unknown) {
    return {
      success: false,
      error: formatActionError(error, "Gagal memuat notifikasi dari server."),
    };
  }
}

export async function loadProjectCollaborationSlice(
  userId: string,
  projectId: string
): Promise<
  | { success: true; data: ProjectCollaborationSliceData }
  | { success: false; error: string }
> {
  try {
    const currentUser = await requireAuth();
    if (userId && currentUser.id !== userId && currentUser.role !== "ADMIN") {
      return {
        success: false,
        error: "FORBIDDEN: Anda tidak memiliki izin untuk memuat data kolaborasi ini.",
      };
    }

    const access = await requireProjectReadAccess(currentUser, projectId);

    if (!access) {
      return {
        success: false,
        error: "Proyek tidak ditemukan.",
      };
    }

    const [commentRows, attachmentRows] = await Promise.all([
      db.projectComment.findMany({
        where: { projectId },
        orderBy: { createdAt: "desc" },
      }),
      db.projectAttachment.findMany({
        where: { projectId },
        orderBy: { uploadedAt: "desc" },
      }),
    ]);

    const attachmentsByComment = groupBy(attachmentRows, (att) => att.commentId);
    const comments = commentRows.map((c) => mapComment(c, attachmentsByComment));
    const attachments = attachmentRows.map(mapAttachment);

    return {
      success: true,
      data: {
        projectId,
        comments,
        attachments,
        commentCount: comments.length,
        attachmentCount: attachments.length,
      },
    };
  } catch (error: unknown) {
    return {
      success: false,
      error: formatActionError(error, "Gagal memuat data kolaborasi proyek."),
    };
  }
}

function buildAuditLogWhere(filters: AuditLogQueryFilters): Prisma.AuditLogWhereInput {
  const andConditions: Prisma.AuditLogWhereInput[] = [];

  if (filters.projectId) {
    if (filters.includeEntityIdsInProject) {
      andConditions.push({
        OR: [{ projectId: filters.projectId }, { entityId: filters.projectId }],
      });
    } else {
      andConditions.push({ projectId: filters.projectId });
    }
  }

  if (filters.entityTypes && filters.entityTypes.length > 0) {
    andConditions.push({ entityType: { in: filters.entityTypes } });
  } else if (filters.entityType && filters.entityType !== "ALL") {
    andConditions.push({ entityType: filters.entityType });
  } else if (filters.category && filters.category !== "ALL") {
    const types = resolveAuditCategoryEntityTypes(filters.category);
    if (types) {
      andConditions.push({ entityType: { in: types } });
    }
  }

  if (filters.action && filters.action !== "ALL") {
    andConditions.push({ action: filters.action });
  }

  const q = filters.search?.trim();
  if (q) {
    andConditions.push({
      OR: [
        { userName: { contains: q, mode: "insensitive" } },
        { entityTitle: { contains: q, mode: "insensitive" } },
        { projectName: { contains: q, mode: "insensitive" } },
        { notes: { contains: q, mode: "insensitive" } },
        { ipAddress: { contains: q, mode: "insensitive" } },
        { entityId: { contains: q, mode: "insensitive" } },
      ],
    });
  }

  return andConditions.length > 0 ? { AND: andConditions } : {};
}

function getJakartaStartOfTodayUtc(): Date {
  const now = new Date();
  const wibFormatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const dateStr = wibFormatter.format(now);
  return new Date(`${dateStr}T00:00:00+07:00`);
}

async function countDistinctAuditEntities(filters: AuditLogQueryFilters): Promise<number> {
  const conditions: Prisma.Sql[] = [];

  if (filters.projectId) {
    if (filters.includeEntityIdsInProject) {
      conditions.push(
        Prisma.sql`("projectId" = ${filters.projectId} OR "entityId" = ${filters.projectId})`
      );
    } else {
      conditions.push(Prisma.sql`"projectId" = ${filters.projectId}`);
    }
  }

  if (filters.entityTypes && filters.entityTypes.length > 0) {
    conditions.push(Prisma.sql`"entityType"::text IN (${Prisma.join(filters.entityTypes)})`);
  } else if (filters.entityType && filters.entityType !== "ALL") {
    conditions.push(Prisma.sql`"entityType"::text = ${filters.entityType}`);
  } else if (filters.category && filters.category !== "ALL") {
    const types = resolveAuditCategoryEntityTypes(filters.category);
    if (types && types.length > 0) {
      conditions.push(Prisma.sql`"entityType"::text IN (${Prisma.join(types)})`);
    }
  }

  if (filters.action && filters.action !== "ALL") {
    conditions.push(Prisma.sql`"action"::text = ${filters.action}`);
  }

  const q = filters.search?.trim();
  if (q) {
    const escaped = q.replace(/[\\%_]/g, "\\$&");
    const pattern = `%${escaped}%`;
    conditions.push(
      Prisma.sql`(
        "userName" ILIKE ${pattern} ESCAPE '\\'
        OR "entityTitle" ILIKE ${pattern} ESCAPE '\\'
        OR "projectName" ILIKE ${pattern} ESCAPE '\\'
        OR notes ILIKE ${pattern} ESCAPE '\\'
        OR "ipAddress" ILIKE ${pattern} ESCAPE '\\'
        OR "entityId" ILIKE ${pattern} ESCAPE '\\'
      )`
    );
  }

  const whereClause =
    conditions.length > 0
      ? Prisma.sql`WHERE ${Prisma.join(conditions, " AND ")}`
      : Prisma.empty;

  const rows = await db.$queryRaw<Array<{ cnt: number }>>(
    Prisma.sql`
      SELECT COUNT(DISTINCT ("entityType", "entityId"))::int AS cnt
      FROM audit_logs
      ${whereClause}
    `
  );
  return Number(rows[0]?.cnt ?? 0);
}

export async function loadAuditLogsPage(
  filters: AuditLogQueryFilters
): Promise<
  | { success: true; data: AuditLogPageResult }
  | { success: false; error: string }
> {
  try {
    await requireRole(["ADMIN"]);

    const pageSize = Math.min(100, Math.max(5, filters.pageSize ?? 20));
    const requestedPage = Math.max(1, filters.page ?? 1);
    const sortOrder = filters.sortOrder === "asc" ? "asc" : "desc";
    const where = buildAuditLogWhere(filters);
    const scopeWhere: Prisma.AuditLogWhereInput = filters.projectId
      ? filters.includeEntityIdsInProject
        ? { OR: [{ projectId: filters.projectId }, { entityId: filters.projectId }] }
        : { projectId: filters.projectId }
      : {};

    const todayStartUtc = getJakartaStartOfTodayUtc();

    const [totalCount, totalScopeLogs, logsToday, approvalAndReleaseCount, uniqueEntities] =
      await Promise.all([
        db.auditLog.count({ where }),
        db.auditLog.count({ where: scopeWhere }),
        db.auditLog.count({
          where: { ...scopeWhere, createdAt: { gte: todayStartUtc } },
        }),
        db.auditLog.count({
          where: { ...scopeWhere, action: { in: ["APPROVE", "RELEASE"] } },
        }),
        countDistinctAuditEntities(filters),
      ]);

    const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
    const safePage = Math.min(requestedPage, totalPages);

    const rows = await db.auditLog.findMany({
      where,
      orderBy: { createdAt: sortOrder },
      skip: (safePage - 1) * pageSize,
      take: pageSize,
    });

    return {
      success: true,
      data: {
        items: rows.map(mapAuditLog),
        totalCount,
        page: safePage,
        pageSize,
        summary: {
          totalLogs: totalScopeLogs,
          logsToday,
          uniqueEntities,
          approvalAndReleaseCount,
        },
      },
    };
  } catch (error: unknown) {
    return {
      success: false,
      error: formatActionError(error, "Gagal memuat riwayat audit dari server."),
    };
  }
}

export async function exportAuditLogsFiltered(
  filters: Omit<AuditLogQueryFilters, "page" | "pageSize">
): Promise<
  | { success: true; items: AuditLog[]; truncated: boolean }
  | { success: false; error: string }
> {
  try {
    await requireRole(["ADMIN"]);
    const MAX_EXPORT = 5000;
    const where = buildAuditLogWhere(filters);
    const sortOrder = filters.sortOrder === "asc" ? "asc" : "desc";

    const rows = await db.auditLog.findMany({
      where,
      orderBy: { createdAt: sortOrder },
      take: MAX_EXPORT + 1,
    });

    const truncated = rows.length > MAX_EXPORT;
    const items = rows.slice(0, MAX_EXPORT).map(mapAuditLog);
    return { success: true, items, truncated };
  } catch (error: unknown) {
    return {
      success: false,
      error: formatActionError(error, "Gagal menyiapkan ekspor log audit."),
    };
  }
}

export async function loadFullBackupSnapshotForAdmin(): Promise<
  | {
      success: true;
      snapshot: Record<string, unknown>;
    }
  | { success: false; error: string }
> {
  try {
    const admin = await requireRole(["ADMIN"]);
    const scoping = await loadActiveUserAndScoping(admin.id);
    if (!scoping) {
      return {
        success: false,
        error: "UNAUTHORIZED: Sesi Anda telah berakhir. Silakan login kembali.",
      };
    }

    const [scopedPayload, masterRes, notifItems, notifSettings, commentRows, attachmentRows, auditRows] =
      await Promise.all([
        queryScopedProjectPayload(null, { includeDeletedChildren: true }),
        loadMasterDataWithScoping(scoping, new Set<string>()),
        db.notification.findMany({
          where: { userId: admin.id },
          orderBy: { createdAt: "desc" },
          take: 200,
        }),
        db.notificationSetting.findMany({
          where: { userId: admin.id },
        }),
        db.projectComment.findMany({ orderBy: { createdAt: "desc" } }),
        db.projectAttachment.findMany({ orderBy: { uploadedAt: "desc" } }),
        db.auditLog.findMany({ orderBy: { createdAt: "desc" }, take: 2000 }),
      ]);

    // Pakai ulang daftar pengguna dari masterRes agar tidak meng-query tabel users berulang.
    const userRows = masterRes.success
      ? masterRes.data.users.map((u) => ({ id: u.id, name: u.name }))
      : [];
    const workflow = mapProjectsAndWorkflowData({
      ...scopedPayload,
      users: userRows,
      locationCompanyById: scoping.locationCompanyById,
    });

    const attachmentsByComment = groupBy(attachmentRows, (att) => att.commentId);
    const comments = commentRows.map((c) => mapComment(c, attachmentsByComment));
    const attachments = attachmentRows.map(mapAttachment);
    const auditLogs = auditRows.map(mapAuditLog);
    const userProfile: UserProfile = mapActiveUserProfile(scoping.activeUser);

    return {
      success: true,
      snapshot: {
        ...workflow,
        comments,
        attachments,
        auditLogs,
        notifications: notifItems.map(mapNotification),
        notificationSettings: notifSettings.map(mapNotificationSetting),
        ...(masterRes.success ? masterRes.data : {}),
        userProfile,
      },
    };
  } catch (error: unknown) {
    return {
      success: false,
      error: formatActionError(error, "Gagal mengekspor cadangan data penuh."),
    };
  }
}
