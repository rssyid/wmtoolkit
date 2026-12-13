import { normalizeAssignedCompanyIds, resolveProjectCompanyId } from "@/lib/access-control";
import { normalizeOnboardingState } from "@/lib/onboarding-guide";
import { buildPrimaryAfceByProject } from "@/lib/afce-selection";
import { toWibDateKey } from "@/lib/wib-date";
import type {
  AFCEDocument,
  AFCEApprovalLevelItem,
  AFCEApprovalRecord,
  AppUser,
  ApprovalMatrixRule,
  AuditLog,
  BOQItem,
  Company,
  DailyProgressRecord,
  EstateBlock,
  EstateLocation,
  GoodsHandover,
  GoodsReceipt,
  MaterialCatalogItem,
  NotificationItem,
  NotificationSetting,
  POMaterialItem,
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
  ScheduleRevision,
  ServiceHandover,
  SPKContract,
  Supplier,
  TechnicalEvaluation,
  UserProfile,
  USPKItem,
  VendorEvaluation,
  WeeklyProgressRecord,
  WorkItem,
  WorkItemWeeklyEntry,
} from "@/types";

export type RawRow = Record<string, unknown>;

function str(val: unknown, fallback = ""): string {
  if (typeof val === "string") return val;
  if (val === null || val === undefined) return fallback;
  return String(val);
}

function optStr(val: unknown): string | undefined {
  if (typeof val === "string") return val || undefined;
  if (val === null || val === undefined) return undefined;
  const s = String(val);
  return s || undefined;
}

function nullStr(val: unknown): string | null {
  if (typeof val === "string") return val;
  return val === null || val === undefined ? null : String(val);
}

function num(val: unknown, fallback = 0): number {
  if (typeof val === "number") return val;
  if (val === null || val === undefined || val === "") return fallback;
  const parsed = Number(val);
  return Number.isNaN(parsed) ? fallback : parsed;
}

function optNum(val: unknown): number | undefined {
  if (val === null || val === undefined) return undefined;
  const parsed = Number(val);
  return Number.isNaN(parsed) ? undefined : parsed;
}

function bool(val: unknown, fallback = false): boolean {
  if (typeof val === "boolean") return val;
  if (val === null || val === undefined) return fallback;
  return Boolean(val);
}

function dateVal(val: unknown): string | Date | null | undefined {
  if (val instanceof Date || typeof val === "string") return val;
  return null;
}

function strArray(val: unknown): string[] {
  return Array.isArray(val) ? val.filter((item): item is string => typeof item === "string") : [];
}

function recOrNull(val: unknown): Record<string, unknown> | null {
  if (val && typeof val === "object" && !Array.isArray(val)) {
    return val as Record<string, unknown>;
  }
  return null;
}

export function toDateStr(val: string | Date | null | undefined): string {
  if (!val) return "";
  if (val instanceof Date) {
    return toWibDateKey(val) ?? val.toISOString().slice(0, 10);
  }
  const trimmed = String(val).trim();
  if (!trimmed) return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return trimmed;
  }
  const normalizedIso = toIsoUtc(trimmed.replace(" ", "T"));
  return toWibDateKey(normalizedIso) ?? trimmed.slice(0, 10);
}

export function toIsoUtc(val: string | Date | null | undefined): string {
  if (!val) return "";
  if (val instanceof Date) return val.toISOString();
  const s = String(val);
  if (s.endsWith("Z") || /[+-]\d{2}:?\d{2}$/.test(s)) return s;
  return `${s}Z`;
}

export function groupBy<T>(
  items: T[],
  getKey: (item: T) => string | null | undefined
): Map<string, T[]> {
  const map = new Map<string, T[]>();
  for (const item of items) {
    const key = getKey(item);
    if (!key) continue;
    const list = map.get(key);
    if (list) {
      list.push(item);
    } else {
      map.set(key, [item]);
    }
  }
  return map;
}

export const STATUS_MAP: Record<string, string> = {
  PLANNED: "Planned",
  IN_PROGRESS: "In Progress",
  ON_HOLD: "On Hold",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
};

export const AFCE_STATUS_MAP: Record<string, string> = {
  DRAFT: "Draft",
  PENDING_APPROVAL: "Pending Approval",
  APPROVED: "Approved",
  REJECTED: "Rejected",
  NEED_REVISION: "Need Revision",
};

export const PR_PO_STATUS_MAP: Record<string, string> = {
  DRAFT: "Draft",
  RELEASED: "Released",
  CLOSED: "Closed",
  CANCELLED: "Cancelled",
};

export function mapAttachment(att: RawRow): ProjectAttachment {
  return {
    id: str(att.id),
    projectId: str(att.projectId),
    commentId: optStr(att.commentId),
    source: str(att.source) as ProjectAttachment["source"],
    fileName: str(att.fileName),
    fileUrl: str(att.fileUrl),
    fileSize: str(att.fileSize),
    mimeType: optStr(att.mimeType),
    category: optStr(att.category) as ProjectAttachment["category"],
    docNumber: optStr(att.docNumber),
    googleDriveFileId: optStr(att.googleDriveFileId),
    uploadedBy: str(att.uploadedBy),
    uploadedAt: toIsoUtc(dateVal(att.uploadedAt)),
  };
}

export function mapComment(
  c: RawRow,
  attachmentsByComment: Map<string, RawRow[]>
): ProjectComment {
  const commentId = str(c.id);
  return {
    id: commentId,
    projectId: str(c.projectId),
    userId: str(c.userId),
    userName: str(c.userName),
    userRole: optStr(c.userRole),
    userAvatar: optStr(c.userAvatar),
    content: str(c.content),
    mentionedUserIds: strArray(c.mentionedUserIds),
    attachments: (attachmentsByComment.get(commentId) || []).map(mapAttachment),
    createdAt: toIsoUtc(dateVal(c.createdAt)),
  };
}

export function mapAuditLog(al: RawRow): AuditLog {
  return {
    id: str(al.id),
    userId: str(al.userId),
    userName: str(al.userName),
    userRole: optStr(al.userRole),
    userJabatan: optStr(al.userJabatan),
    action: str(al.action) as AuditLog["action"],
    entityType: str(al.entityType) as AuditLog["entityType"],
    entityId: str(al.entityId),
    entityTitle: optStr(al.entityTitle),
    projectId: optStr(al.projectId),
    projectName: optStr(al.projectName),
    beforeData: recOrNull(al.beforeData),
    afterData: recOrNull(al.afterData),
    ipAddress: str(al.ipAddress),
    userAgent: optStr(al.userAgent),
    createdAt: toIsoUtc(dateVal(al.createdAt)),
    notes: optStr(al.notes),
  };
}

export function mapNotification(n: RawRow): NotificationItem {
  return {
    id: str(n.id),
    userId: str(n.userId),
    type: str(n.type) as NotificationItem["type"],
    title: str(n.title),
    message: str(n.message),
    isRead: bool(n.isRead),
    createdAt: toIsoUtc(dateVal(n.createdAt)),
    linkUrl: optStr(n.linkUrl),
    projectId: optStr(n.projectId),
    projectCode: optStr(n.projectCode),
    projectName: optStr(n.projectName),
    priority: (optStr(n.priority) || "normal") as NotificationItem["priority"],
  };
}

export function mapNotificationSetting(ns: RawRow): NotificationSetting {
  return {
    id: str(ns.id),
    userId: str(ns.userId),
    notificationType: str(ns.notificationType) as NotificationSetting["notificationType"],
    isEnabled: bool(ns.isEnabled),
  };
}

export function mapActiveUserProfile(activeUserRecord: RawRow): UserProfile {
  const activeAssignedCompanyIds = normalizeAssignedCompanyIds(
    activeUserRecord.assignedCompanyIds
  );
  return {
    fullName: str(activeUserRecord.name),
    email: str(activeUserRecord.email),
    username: str(activeUserRecord.id),
    role: str(activeUserRecord.jabatan),
    systemRole: str(activeUserRecord.role) as UserProfile["systemRole"],
    timeZone: (optStr(activeUserRecord.timeZone) as "WIB" | "WITA" | "WIT") || "WIB",
    selectedLocation: str(activeUserRecord.estateName),
    assignedCompanyIds: activeAssignedCompanyIds,
    bio: str(activeUserRecord.bio),
    avatarUrl: optStr(activeUserRecord.avatarUrl),
    onboardingState: activeUserRecord.onboardingState
      ? normalizeOnboardingState(activeUserRecord.onboardingState)
      : null,
  };
}

export interface ProjectsWorkflowRawInput {
  projects: RawRow[];
  workItems: RawRow[];
  boqItems: RawRow[];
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
  progressLogs: RawRow[];
  workItemWeeklyEntries?: RawRow[];
  users: RawRow[];
  locationCompanyById: Map<string, string>;
}

export function mapProjectsAndWorkflowData(raw: ProjectsWorkflowRawInput): {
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
} {
  const userNameById = new Map<string, string>();
  for (const u of raw.users) {
    const uid = str(u.id);
    if (uid) userNameById.set(uid, str(u.name));
  }

  const workItemById = new Map<string, RawRow>();
  for (const wi of raw.workItems) {
    const wiId = str(wi.id);
    if (wiId) workItemById.set(wiId, wi);
  }

  const workItemsByProject = groupBy(raw.workItems, (w) => optStr(w.projectId));
  const boqItemsByProject = groupBy(raw.boqItems, (b) => optStr(b.projectId));
  const revisionsByProject = groupBy(raw.revisions, (r) => optStr(r.projectId));
  const afceLevelsByAfce = groupBy(raw.afceLevels, (l) => optStr(l.afceId));
  const afceRecordsByAfce = groupBy(raw.afceRecords, (ar) => optStr(ar.afceId));
  const poItemsByPo = groupBy(raw.poItems, (pi) => optStr(pi.poId));

  const projects: Project[] = raw.projects.map((p) => {
    const projectId = str(p.id);
    const pLocationId = optStr(p.locationId);
    const pLocationName = optStr(p.locationName);
    const pBlockId = optStr(p.blockId);
    const pBlockCode = optStr(p.blockCode);
    const locIds = Array.isArray(p.locationIds)
      ? strArray(p.locationIds)
      : pLocationId
      ? [pLocationId]
      : [];
    const locNames = Array.isArray(p.locationNames)
      ? strArray(p.locationNames)
      : pLocationName
      ? [pLocationName]
      : [];
    const blkIds = Array.isArray(p.blockIds)
      ? strArray(p.blockIds)
      : pBlockId
      ? [pBlockId]
      : [];
    const blkCodes = Array.isArray(p.blockCodes)
      ? strArray(p.blockCodes)
      : pBlockCode
      ? [pBlockCode]
      : [];

    const pWorkItems = workItemsByProject.get(projectId) || [];
    const pBoqItems = boqItemsByProject.get(projectId) || [];
    const pRevisions = revisionsByProject.get(projectId) || [];
    const pPicId = optStr(p.picId);
    const pCompanyId = optStr(p.companyId);

    return {
      id: projectId,
      code: str(p.projectCode),
      name: str(p.name),
      description: str(p.description),
      picId: pPicId,
      picName: pPicId ? userNameById.get(pPicId) : undefined,
      createdById: optStr(p.createdById),
      afceNumber: "",
      afceValue: 0,
      afceStatus: "Draft",
      approvalStatus: "",
      locationId: pLocationId || locIds[0] || "",
      locationName: pLocationName || locNames[0] || "",
      locationIds: locIds,
      locationNames: locNames,
      companyId:
        pCompanyId ||
        resolveProjectCompanyId(
          {
            companyId: nullStr(p.companyId),
            locationId: nullStr(p.locationId),
            locationIds: p.locationIds,
          },
          raw.locationCompanyById
        ) ||
        "",
      companyName: str(p.companyName),
      regionId: str(p.regionId),
      regionName: str(p.regionName),
      blockId: pBlockId || blkIds[0] || "",
      blockCode: pBlockCode || blkCodes[0] || "",
      blockIds: blkIds,
      blockCodes: blkCodes,
      projectCategoryId: str(p.projectCategoryId),
      projectCategoryName: str(p.projectCategoryName),
      projectType: str(p.projectType) as Project["projectType"],
      procurementType: str(p.procurementType) as Project["procurementType"],
      status: (STATUS_MAP[str(p.status)] || "Planned") as Project["status"],
      progress: num(p.progressPercent),
      baselineStartDate: toDateStr(dateVal(p.baselineStartDate)),
      baselineEndDate: toDateStr(dateVal(p.baselineEndDate)),
      targetEndDate: toDateStr(dateVal(p.targetEndDate)),
      actualStartDate: p.actualStartDate ? toDateStr(dateVal(p.actualStartDate)) : undefined,
      actualEndDate: p.actualEndDate ? toDateStr(dateVal(p.actualEndDate)) : undefined,
      durationDays: num(p.durationDays),
      scheduleVarianceDays: num(p.scheduleVarianceDays),
      ewsStatus: (optStr(p.ewsStatus) || "Normal") as Project["ewsStatus"],
      lastUpdated: toDateStr(dateVal(p.updatedAt)),
      scheduleMatrix: (p.scheduleMatrix as Project["scheduleMatrix"]) || undefined,
      unitCount: typeof p.unitCount === "number" ? p.unitCount : null,
      poDeadlineDate: p.poDeadlineDate ? toDateStr(dateVal(p.poDeadlineDate)) : null,
      materialDeadlineDate: p.materialDeadlineDate
        ? toDateStr(dateVal(p.materialDeadlineDate))
        : null,
      monthlyRiskStatus: (optStr(p.monthlyRiskStatus) || null) as Project["monthlyRiskStatus"],
      reportNotes: nullStr(p.reportNotes),
      weeklyOutlook: (optStr(p.weeklyOutlook) || null) as Project["weeklyOutlook"],
      reportUom: nullStr(p.reportUom),
      reportVolume: typeof p.reportVolume === "number" ? p.reportVolume : null,
      needsAttention: Boolean(p.needsAttention),
      weeklyIssue: nullStr(p.weeklyIssue),
      correctiveAction: nullStr(p.correctiveAction),
      deletedAt: p.deletedAt ? toIsoUtc(dateVal(p.deletedAt)) : null,
      workItems: pWorkItems.map((wi) => ({
        id: str(wi.id),
        projectId: str(wi.projectId),
        name: str(wi.name),
        type: str(wi.type) as WorkItem["type"],
        weight: num(wi.weight),
        startDate: toDateStr(dateVal(wi.startDate)),
        endDate: toDateStr(dateVal(wi.endDate)),
        procurementType: str(wi.procurementType) as WorkItem["procurementType"],
        progressMode: str(wi.progressMode) as WorkItem["progressMode"],
        progress: num(wi.progress),
        status: (STATUS_MAP[str(wi.status)] || "Planned") as Project["status"],
        phase: str(wi.phase) as WorkItem["phase"],
        notes: optStr(wi.notes),
        unitCount: typeof wi.unitCount === "number" ? wi.unitCount : null,
        unitLabel: nullStr(wi.unitLabel),
        poDeadlineDate: wi.poDeadlineDate ? toDateStr(dateVal(wi.poDeadlineDate)) : null,
        materialDeadlineDate: wi.materialDeadlineDate
          ? toDateStr(dateVal(wi.materialDeadlineDate))
          : null,
        monthlyRiskStatus: (optStr(wi.monthlyRiskStatus) || null) as Project["monthlyRiskStatus"],
        reportNotes: nullStr(wi.reportNotes),
        locationId: nullStr(wi.locationId),
        plannedVolume: optNum(wi.plannedVolume) ?? null,
        unit: nullStr(wi.unit),
      })),
      surveyAndBoq: pBoqItems.map((b) => ({
        id: str(b.id),
        itemCode: str(b.itemCode),
        name: str(b.name),
        volume: num(b.volume),
        unit: str(b.unit),
        unitPrice: Number(b.unitPrice),
        totalPrice: Number(b.totalPrice),
        weight: num(b.weight),
        status: str(b.status) as BOQItem["status"],
      })),
      revisions: pRevisions.map((rev) => ({
        id: str(rev.id),
        revisionNumber: num(rev.revisionNumber),
        previousEndDate: toDateStr(dateVal(rev.previousEndDate)),
        newEndDate: toDateStr(dateVal(rev.newEndDate)),
        extendedWeeks: num(rev.extendedWeeks),
        reason: str(rev.reason),
        revisedAt: toDateStr(dateVal(rev.revisedAt)),
        approvalDate: rev.approvalDate ? toDateStr(dateVal(rev.approvalDate)) : undefined,
        approvedBy: optStr(rev.approvedBy),
        revisedBy: str(rev.revisedBy),
        approvalStatus: str(rev.approvalStatus) as ScheduleRevision["approvalStatus"],
        attachmentName: optStr(rev.attachmentName),
      })),
    };
  });

  const projectById = new Map<string, Project>();
  for (const p of projects) {
    projectById.set(p.id, p);
  }

  const afces: AFCEDocument[] = raw.afces.map((a) => {
    const afceId = str(a.id);
    const afceNumber = str(a.afceNumber);
    const projectId = str(a.projectId);
    const project = projectById.get(projectId);
    const levels = afceLevelsByAfce.get(afceId) || [];
    const records = afceRecordsByAfce.get(afceId) || [];
    return {
      id: afceId,
      afceNumber,
      projectId,
      projectCode: project?.code || "",
      projectName: project?.name || "",
      value: Number(a.amount),
      status: (AFCE_STATUS_MAP[str(a.status)] || "Draft") as AFCEDocument["status"],
      currentLevel: num(a.currentLevel),
      requiredLevels: num(a.requiredLevels),
      currentApproverRole: optStr(a.currentApproverRole) || "Water Management",
      submittedAt: a.submittedAt ? toDateStr(dateVal(a.submittedAt)) : undefined,
      approvedAt: a.approvedAt ? toDateStr(dateVal(a.approvedAt)) : undefined,
      sapDocNumber: str(a.sapDocNumber),
      sapScreenshotPlaceholder: optStr(a.sapScreenshotUrl),
      approvalMatrixLevels: levels.map((lvl) => ({
        id: str(lvl.id),
        level: num(lvl.level),
        code: str(lvl.code),
        label: str(lvl.label),
        isRequired: bool(lvl.isRequired),
        status: str(lvl.status) as AFCEApprovalLevelItem["status"],
        approverName: optStr(lvl.approverName),
        approverJabatan: optStr(lvl.approverJabatan),
        decidedAt: lvl.decidedAt ? toDateStr(dateVal(lvl.decidedAt)) : undefined,
        note: optStr(lvl.note),
        sapDocNumber: optStr(lvl.sapDocNumber),
        sapEvidenceUrl: optStr(lvl.sapEvidenceUrl),
      })),
      history: records.map((h) => {
        const prevKey = str(h.previousStatus);
        const nextKey = str(h.newStatus);
        return {
          id: str(h.id),
          afceNumber,
          matrixLevelId: optStr(h.matrixLevelId),
          approverName: str(h.approverName),
          approverRole: str(h.approverRole),
          approverJabatan: optStr(h.approverJabatan),
          action: str(h.action) as AFCEApprovalRecord["action"],
          timestamp: toIsoUtc(dateVal(h.timestamp)),
          approvalDate: h.approvalDate ? toDateStr(dateVal(h.approvalDate)) : undefined,
          note: str(h.note),
          previousStatus: (AFCE_STATUS_MAP[prevKey] || prevKey) as AFCEDocument["status"],
          newStatus: (AFCE_STATUS_MAP[nextKey] || nextKey) as AFCEDocument["status"],
          sapDocNumber: optStr(h.sapDocNumber),
          sapEvidenceUrl: optStr(h.sapEvidenceUrl),
        };
      }),
      deletedAt: a.deletedAt ? toIsoUtc(dateVal(a.deletedAt)) : null,
    };
  });

  // Pilih AFCE utama per proyek: AFCE aktif non-Rejected terbaru lebih dulu,
  // lalu AFCE Rejected terbaru, lalu (khusus proyek terhapus) AFCE arsip terbaru.
  // Seleksi memakai baris mentah agar `createdAt` dan enum status DB ikut terbaca.
  const afceDocById = new Map<string, AFCEDocument>();
  for (const doc of afces) {
    afceDocById.set(doc.id, doc);
  }
  const afceSelectionRows = raw.afces.map((a) => ({
    id: str(a.id),
    projectId: str(a.projectId),
    afceNumber: a.afceNumber ? str(a.afceNumber) : "",
    status: a.status ? str(a.status) : null,
    deletedAt: dateVal(a.deletedAt) ?? null,
    createdAt: dateVal(a.createdAt) ?? null,
  }));
  const activeAfceByProject = buildPrimaryAfceByProject(afceSelectionRows);
  const archivedFallbackAfceByProject = buildPrimaryAfceByProject(afceSelectionRows, {
    allowArchivedFallback: true,
  });

  for (const p of projects) {
    const selectedRow =
      activeAfceByProject.get(p.id) ||
      (p.deletedAt ? archivedFallbackAfceByProject.get(p.id) : undefined);
    const projectAfce = selectedRow ? afceDocById.get(selectedRow.id) : undefined;
    if (projectAfce) {
      p.afceNumber = projectAfce.afceNumber;
      p.afceValue = projectAfce.value;
      p.afceStatus = projectAfce.status;
      p.approvalStatus =
        projectAfce.status === "Approved"
          ? "Disetujui Direksi"
          : projectAfce.status === "Rejected"
          ? "Ditolak"
          : projectAfce.status === "Need Revision"
          ? "Perlu Revisi"
          : projectAfce.status === "Draft"
          ? "Penyusunan Draf"
          : "Menunggu Persetujuan";
    }
  }

  const poCountByPr = new Map<string, number>();
  for (const po of raw.pos) {
    const prId = optStr(po.prId);
    if (prId && !po.deletedAt) {
      poCountByPr.set(prId, (poCountByPr.get(prId) || 0) + 1);
    }
  }

  const prs: PurchaseRequisition[] = raw.prs.map((pr) => {
    const prId = str(pr.id);
    const projectId = str(pr.projectId);
    const workItemId = optStr(pr.workItemId);
    const project = projectById.get(projectId);
    const workItem = workItemId ? workItemById.get(workItemId) : undefined;
    return {
      id: prId,
      prNumber: str(pr.prNumber),
      projectId,
      projectCode: project?.code || "",
      workItemId: workItemId || "",
      workItemName: workItem ? str(workItem.name) : "",
      releaseDate: pr.releaseDate ? toDateStr(dateVal(pr.releaseDate)) : "",
      poDeadlineDate: pr.poDeadlineDate ? toDateStr(dateVal(pr.poDeadlineDate)) : null,
      prType: (optStr(pr.prType) || "Material") as PurchaseRequisition["prType"],
      description: str(pr.description),
      status: (PR_PO_STATUS_MAP[str(pr.status)] || "Draft") as PurchaseRequisition["status"],
      linkedPoCount: poCountByPr.get(prId) || 0,
      sapPrNumber: str(pr.sapPrNumber),
      attachmentName: optStr(pr.attachmentName),
      deletedAt: pr.deletedAt ? toIsoUtc(dateVal(pr.deletedAt)) : null,
      createdAt: toDateStr(dateVal(pr.createdAt)),
    };
  });

  const prById = new Map<string, PurchaseRequisition>();
  for (const pr of prs) {
    prById.set(pr.id, pr);
  }

  const pos: PurchaseOrder[] = raw.pos.map((po) => {
    const poId = str(po.id);
    const projectId = str(po.projectId);
    const prId = optStr(po.prId);
    const project = projectById.get(projectId);
    const pr = prId ? prById.get(prId) : undefined;
    const items = poItemsByPo.get(poId) || [];
    return {
      id: poId,
      poNumber: str(po.poNumber),
      relatedPrId: prId || "",
      relatedPrNumber: pr?.prNumber || "",
      projectId,
      projectCode: project?.code || "",
      workItemId: str(po.workItemId),
      supplierId: str(po.supplierId),
      supplierName: str(po.supplierName),
      poDate: toDateStr(dateVal(po.poDate)),
      releaseDate: po.releaseDate ? toDateStr(dateVal(po.releaseDate)) : "",
      materialDeadlineDate: po.materialDeadlineDate
        ? toDateStr(dateVal(po.materialDeadlineDate))
        : null,
      poValue: Number(po.poValue),
      status: (PR_PO_STATUS_MAP[str(po.status)] || "Draft") as PurchaseOrder["status"],
      receiptProgressPercent: num(po.receiptProgressPercent),
      attachmentName: optStr(po.attachmentName),
      deletedAt: po.deletedAt ? toIsoUtc(dateVal(po.deletedAt)) : null,
      items: items.map((it) => ({
        id: str(it.id),
        poId: str(it.poId),
        materialName: str(it.materialName),
        sapMaterialCode: str(it.sapMaterialCode),
        volume: num(it.volume),
        unit: str(it.unit),
        unitPrice: Number(it.unitPrice),
        totalPrice: Number(it.totalPrice),
        receivedVolume: num(it.receivedVolume),
        remainingVolume: num(it.remainingVolume),
        status: str(it.status) as POMaterialItem["status"],
      })),
    };
  });

  const poById = new Map<string, PurchaseOrder>();
  for (const po of pos) {
    poById.set(po.id, po);
  }

  const grs: GoodsReceipt[] = raw.grs.map((g) => {
    const poId = str(g.poId);
    const po = poById.get(poId);
    return {
      id: str(g.id),
      grNumber: str(g.grNumber),
      poId,
      poNumber: po?.poNumber || "",
      receiptDate: toDateStr(dateVal(g.receiptDate)),
      itemId: str(g.itemId),
      materialName: str(g.materialName),
      receivedVolume: num(g.receivedVolume),
      unit: str(g.unit),
      notes: str(g.notes),
      attachmentName: optStr(g.attachmentName),
      recordedBy: str(g.recordedByName),
    };
  });

  const goodsHandovers: GoodsHandover[] = raw.goodsHandovers.map((gh) => {
    const poId = str(gh.poId);
    const po = poById.get(poId);
    return {
      id: str(gh.id),
      handoverNumber: str(gh.handoverNumber),
      poId,
      poNumber: po?.poNumber || "",
      projectId: str(gh.projectId),
      supplierId: optStr(gh.supplierId),
      supplierName: str(gh.supplierName),
      handoverDate: toDateStr(dateVal(gh.handoverDate)),
      receiverName: str(gh.receiverName),
      receiverJabatan: optStr(gh.receiverJabatan),
      giverName: str(gh.giverName),
      giverCompany: optStr(gh.giverCompany),
      notes: optStr(gh.notes),
      status: str(gh.status) as GoodsHandover["status"],
      attachmentName: optStr(gh.attachmentName),
      createdAt: toDateStr(dateVal(gh.createdAt)),
    };
  });

  const uspks: USPKItem[] = raw.uspks.map((u) => {
    const projectId = str(u.projectId);
    const workItemId = optStr(u.workItemId);
    const project = projectById.get(projectId);
    const workItem = workItemId ? workItemById.get(workItemId) : undefined;
    return {
      id: str(u.id),
      afceId: optStr(u.afceId),
      projectId,
      projectCode: project?.code || "",
      workItemId,
      workItemName: workItem ? optStr(workItem.name) : undefined,
      uspkNumber: str(u.uspkNumber),
      vendorName: str(u.vendorName),
      vendorId: optStr(u.vendorId),
      scope: str(u.scope),
      value: Number(u.value),
      targetVolume: optNum(u.targetVolume),
      unit: optStr(u.unit),
      startDate: toDateStr(dateVal(u.startDate)),
      endDate: toDateStr(dateVal(u.endDate)),
      status: str(u.status) as USPKItem["status"],
      submittedAt: u.submittedAt ? toDateStr(dateVal(u.submittedAt)) : undefined,
      decidedAt: u.decidedAt ? toDateStr(dateVal(u.decidedAt)) : undefined,
      createdBy: str(u.createdBy),
      attachmentName: optStr(u.attachmentName),
      deletedAt: u.deletedAt ? toIsoUtc(dateVal(u.deletedAt)) : null,
      createdAt: toDateStr(dateVal(u.createdAt)),
    };
  });

  const uspkById = new Map<string, USPKItem>();
  for (const u of uspks) {
    uspkById.set(u.id, u);
  }

  const spkContracts: SPKContract[] = raw.spks.map((spk) => {
    const uspkId = str(spk.uspkId);
    const projectId = str(spk.projectId);
    const workItemId = optStr(spk.workItemId);
    const uspk = uspkById.get(uspkId);
    const project = projectById.get(projectId);
    const workItem = workItemId ? workItemById.get(workItemId) : undefined;
    return {
      id: str(spk.id),
      uspkId,
      uspkNumber: uspk?.uspkNumber || "",
      projectId,
      projectCode: project?.code || "",
      workItemId,
      workItemName: workItem ? optStr(workItem.name) : undefined,
      spkNumber: str(spk.spkNumber),
      vendorName: str(spk.vendorName),
      vendorId: optStr(spk.vendorId),
      value: Number(spk.value),
      targetVolume: optNum(spk.targetVolume),
      unit: optStr(spk.unit),
      startDate: toDateStr(dateVal(spk.startDate)),
      endDate: toDateStr(dateVal(spk.endDate)),
      status: str(spk.status) as SPKContract["status"],
      releasedAt: spk.releasedAt ? toDateStr(dateVal(spk.releasedAt)) : undefined,
      attachmentName: optStr(spk.attachmentName),
      notes: optStr(spk.notes),
      createdBy: str(spk.createdBy),
      deletedAt: spk.deletedAt ? toIsoUtc(dateVal(spk.deletedAt)) : null,
      createdAt: toDateStr(dateVal(spk.createdAt)),
    };
  });

  const spkById = new Map<string, SPKContract>();
  for (const spk of spkContracts) {
    spkById.set(spk.id, spk);
  }

  const serviceHandovers: ServiceHandover[] = (raw.serviceHandovers || []).map((sh) => {
    const spkId = str(sh.spkId);
    const spk = spkById.get(spkId);
    return {
      id: str(sh.id),
      handoverNumber: str(sh.handoverNumber),
      spkId,
      spkNumber: spk?.spkNumber || "",
      projectId: str(sh.projectId),
      handoverType: str(sh.handoverType) as ServiceHandover["handoverType"],
      handoverDate: toDateStr(dateVal(sh.handoverDate)),
      retentionEndDate: sh.retentionEndDate ? toDateStr(dateVal(sh.retentionEndDate)) : undefined,
      receiverName: str(sh.receiverName),
      receiverJabatan: optStr(sh.receiverJabatan),
      giverName: str(sh.giverName),
      giverCompany: optStr(sh.giverCompany),
      status: str(sh.status) as ServiceHandover["status"],
      notes: optStr(sh.notes),
      attachmentName: optStr(sh.attachmentName),
      createdAt: toDateStr(dateVal(sh.createdAt)),
    };
  });

  const dailyProgress: DailyProgressRecord[] = [];
  const weeklyProgress: WeeklyProgressRecord[] = [];
  for (const log of raw.progressLogs) {
    const workItemId = str(log.workItemId);
    const spkId = optStr(log.spkId);
    const createdById = optStr(log.createdById);
    const wiRow = workItemById.get(workItemId);
    const wiName = wiRow ? str(wiRow.name) : "";
    const spk = spkId ? spkById.get(spkId) : undefined;
    const recorderName = createdById ? userNameById.get(createdById) : undefined;
    if (log.periodType === "DAILY") {
      dailyProgress.push({
        id: str(log.id),
        projectId: str(log.projectId),
        workItemId,
        workItemName: wiName,
        periodType: "DAILY",
        spkId,
        spkNumber: spk?.spkNumber || undefined,
        contractorName: spk?.vendorName || undefined,
        date: toDateStr(dateVal(log.logDate)),
        activity: str(log.activity),
        targetVolume: optNum(log.targetVolume),
        plannedVolume: optNum(log.plannedVolume),
        actualVolume: optNum(log.actualVolume),
        remainingVolume: optNum(log.remainingVolume),
        cumulativeVolume: optNum(log.cumulativeVolume),
        unit: optStr(log.unit),
        progressPercent: num(log.progressPercent),
        manpower: optNum(log.manpower),
        weather: (optStr(log.weather) || "Cerah") as DailyProgressRecord["weather"],
        notes: str(log.notes),
        photoName: optStr(log.photoName),
        photoUrl: optStr(log.photoUrl),
        createdBy: recorderName || undefined,
        recordedAt: toIsoUtc(dateVal(log.recordedAt)),
      });
    } else if (log.periodType === "WEEKLY") {
      weeklyProgress.push({
        id: str(log.id),
        projectId: str(log.projectId),
        workItemId,
        workItemName: wiName,
        periodType: "WEEKLY",
        spkId,
        spkNumber: spk?.spkNumber || undefined,
        contractorName: spk?.vendorName || undefined,
        period: str(log.period),
        startDate: log.startDate ? toDateStr(dateVal(log.startDate)) : "",
        endDate: log.endDate ? toDateStr(dateVal(log.endDate)) : toDateStr(dateVal(log.logDate)),
        targetVolume: optNum(log.targetVolume),
        plannedVolume: optNum(log.plannedVolume),
        actualVolume: optNum(log.actualVolume),
        remainingVolume: optNum(log.remainingVolume),
        cumulativeVolume: optNum(log.cumulativeVolume),
        unit: optStr(log.unit),
        plannedProgress: num(log.plannedProgress),
        actualProgress: num(log.actualProgress),
        variance: num(log.variance),
        achievement: num(log.achievement),
        notes: str(log.notes),
        reportName: optStr(log.reportName),
        photoUrl: optStr(log.photoUrl),
        createdBy: recorderName || undefined,
        recordedAt: toIsoUtc(dateVal(log.recordedAt)),
      });
    }
  }

  const vendorEvaluations: VendorEvaluation[] = raw.vendorEvals.map((v) => {
    const prId = str(v.prId);
    const pr = prById.get(prId);
    return {
      id: str(v.id),
      prId,
      prNumber: pr?.prNumber || "",
      projectId: optStr(v.projectId) || pr?.projectId || "",
      supplierId: str(v.supplierId),
      supplierName: str(v.supplierName),
      evaluatorId: optStr(v.evaluatorId),
      evaluatorName: str(v.evaluatorName),
      evaluatorJabatan: optStr(v.evaluatorJabatan),
      evaluationDate: toDateStr(dateVal(v.evaluationDate)),
      result: str(v.result) as VendorEvaluation["result"],
      notes: str(v.notes),
      score: optNum(v.score),
      attachmentName: optStr(v.attachmentName),
      createdAt: toDateStr(dateVal(v.createdAt)),
    };
  });

  const technicalEvaluations: TechnicalEvaluation[] = raw.techEvals.map((te) => {
    const uspkId = str(te.uspkId);
    const uspk = uspkById.get(uspkId);
    return {
      id: str(te.id),
      uspkId,
      uspkNumber: uspk?.uspkNumber || "",
      projectId: optStr(te.projectId) || uspk?.projectId || "",
      evaluatorId: optStr(te.evaluatorId),
      evaluatorName: str(te.evaluatorName),
      evaluatorJabatan: optStr(te.evaluatorJabatan),
      evaluationDate: toDateStr(dateVal(te.evaluationDate)),
      result: str(te.result) as TechnicalEvaluation["result"],
      rekomendasi: optStr(te.rekomendasi),
      notes: str(te.notes),
      score: optNum(te.score),
      attachmentName: optStr(te.attachmentName),
      createdAt: toDateStr(dateVal(te.createdAt)),
    };
  });

  const workItemWeeklyEntries: WorkItemWeeklyEntry[] = (
    raw.workItemWeeklyEntries || []
  ).map((e) => ({
    id: str(e.id),
    projectId: str(e.projectId),
    workItemId: str(e.workItemId),
    year: num(e.year),
    month: num(e.month),
    weekOrder: num(e.weekOrder),
    plannedVolume: num(e.plannedVolume),
    manualActualVolume: optNum(e.manualActualVolume) ?? null,
    notes: nullStr(e.notes),
    updatedById: optStr(e.updatedById) ?? null,
    createdAt: e.createdAt ? toIsoUtc(dateVal(e.createdAt)) : undefined,
    updatedAt: e.updatedAt ? toIsoUtc(dateVal(e.updatedAt)) : undefined,
  }));

  return {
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
  };
}

export interface MasterDataRawInput {
  regions: RawRow[];
  companies: RawRow[];
  locations: RawRow[];
  blocks: RawRow[];
  materials: RawRow[];
  suppliers: RawRow[];
  users: RawRow[];
  matrixRules: RawRow[];
  categories: RawRow[];
  projectTypes: RawRow[];
  procurementTypes: RawRow[];
  reportingCalendarSetting?: RawRow | null;
  reportingWeekDefinitions?: RawRow[];
  isAdminUser: boolean;
  activeUserId: string;
  assignedCompanySet: Set<string>;
  referencedPicIds?: Set<string>;
}

export function mapMasterDataPayload(raw: MasterDataRawInput): {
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
} {
  const regions: Region[] = raw.regions.map((r) => ({
    id: str(r.id),
    code: str(r.code),
    name: str(r.name),
    description: optStr(r.description),
    status: str(r.status) as Region["status"],
    updatedAt: toDateStr(dateVal(r.updatedAt)),
  }));

  const visibleCompanyRows = raw.isAdminUser
    ? raw.companies
    : raw.companies.filter((c) => raw.assignedCompanySet.has(str(c.id)));

  const companies: Company[] = visibleCompanyRows.map((c) => ({
    id: str(c.id),
    code: str(c.code),
    name: str(c.name),
    npwp: optStr(c.npwp),
    status: str(c.status) as Company["status"],
    updatedAt: toDateStr(dateVal(c.updatedAt)),
  }));

  const visibleLocationRows = raw.isAdminUser
    ? raw.locations
    : raw.locations.filter((l) => raw.assignedCompanySet.has(str(l.companyId)));

  const visibleLocationIds = new Set<string>(visibleLocationRows.map((l) => str(l.id)));

  const locations: EstateLocation[] = visibleLocationRows.map((l) => ({
    id: str(l.id),
    code: str(l.code),
    name: str(l.name),
    regionId: str(l.regionId),
    companyId: str(l.companyId),
    district: str(l.district),
    hectares: num(l.hectares),
    status: str(l.status) as EstateLocation["status"],
    updatedAt: toDateStr(dateVal(l.updatedAt)),
  }));

  const visibleBlockRows = raw.isAdminUser
    ? raw.blocks
    : raw.blocks.filter((b) => visibleLocationIds.has(str(b.estateId)));

  const blocks: EstateBlock[] = visibleBlockRows.map((b) => ({
    id: str(b.id),
    estateId: str(b.estateId),
    code: str(b.code),
    name: str(b.name),
    afdeling: str(b.afdeling),
    cropType: str(b.cropType) as EstateBlock["cropType"],
    plantingYear: num(b.plantingYear),
    hectares: num(b.hectares),
    status: str(b.status) as EstateBlock["status"],
    updatedAt: toDateStr(dateVal(b.updatedAt)),
  }));

  const materials: MaterialCatalogItem[] = raw.materials.map((m) => ({
    id: str(m.id),
    sapCode: str(m.sapCode),
    name: str(m.name),
    category: str(m.category) as MaterialCatalogItem["category"],
    unit: str(m.unit),
    standardPrice: Number(m.standardPrice),
    status: str(m.status) as MaterialCatalogItem["status"],
    updatedAt: toDateStr(dateVal(m.updatedAt)),
  }));

  const suppliers: Supplier[] = raw.suppliers.map((s) => ({
    id: str(s.id),
    code: str(s.code),
    name: str(s.name),
    category: str(s.category) as Supplier["category"],
    contactPerson: str(s.contactPerson),
    phone: str(s.phone),
    npwp: str(s.npwp),
    rating: num(s.rating),
    status: str(s.status) as Supplier["status"],
    updatedAt: toDateStr(dateVal(s.updatedAt)),
  }));

  const picSet = raw.referencedPicIds ?? new Set<string>();
  const users: AppUser[] = raw.users
    .filter((u) => {
      if (raw.isAdminUser) return true;
      const uid = str(u.id);
      if (uid === raw.activeUserId) return true;
      if (picSet.has(uid)) return true;
      if (!Boolean(u.isActive)) return false;
      if (str(u.role) === "ADMIN") return true;
      const userCompanies = normalizeAssignedCompanyIds(u.assignedCompanyIds);
      return userCompanies.some((cid) => raw.assignedCompanySet.has(cid));
    })
    .map((u) => {
      const uid = str(u.id);
      const rawAvatarUrl = optStr(u.avatarUrl);
      const avatarUrl =
        uid !== raw.activeUserId &&
        rawAvatarUrl &&
        rawAvatarUrl.toLowerCase().startsWith("data:") &&
        rawAvatarUrl.length > 8192
          ? undefined
          : rawAvatarUrl;
      return {
        id: uid,
        name: str(u.name),
        email: raw.isAdminUser || uid === raw.activeUserId ? str(u.email) : "",
        role: str(u.role) as AppUser["role"],
        systemRole: str(u.role) as AppUser["systemRole"],
        jabatan: optStr(u.jabatan),
        estateName: optStr(u.estateName),
        assignedCompanyIds: raw.isAdminUser
          ? normalizeAssignedCompanyIds(u.assignedCompanyIds)
          : undefined,
        bio: raw.isAdminUser || uid === raw.activeUserId ? optStr(u.bio) : undefined,
        timeZone: (optStr(u.timeZone) as "WIB" | "WITA" | "WIT") || "WIB",
        avatarUrl,
        status: u.isActive ? "Active" : "Inactive",
        updatedAt: toDateStr(dateVal(u.updatedAt)),
      };
    });

  const approvalMatrix: ApprovalMatrixRule[] = raw.matrixRules.map((m) => ({
    id: str(m.id),
    tierName: str(m.tierName),
    minValue: Number(m.minValue),
    maxValue: Number(m.maxValue),
    levels: Array.isArray(m.levels) ? (m.levels as ApprovalMatrixRule["levels"]) : [],
    active: bool(m.active),
    updatedAt: toDateStr(dateVal(m.updatedAt)),
  }));

  const projectCategories: ProjectCategoryItem[] = raw.categories.map((c) => ({
    id: str(c.id),
    code: str(c.code),
    name: str(c.name),
    description: str(c.description),
    status: str(c.status) as ProjectCategoryItem["status"],
    updatedAt: toDateStr(dateVal(c.updatedAt)),
  }));

  const projectTypes: ProjectTypeItem[] = raw.projectTypes.map((pt) => ({
    id: str(pt.id),
    code: str(pt.code),
    name: str(pt.name),
    description: str(pt.description),
    status: str(pt.status) as ProjectTypeItem["status"],
    updatedAt: toDateStr(dateVal(pt.updatedAt)),
  }));

  const procurementTypes: ProcurementTypeItem[] = raw.procurementTypes.map((pct) => ({
    id: str(pct.id),
    code: str(pct.code),
    name: str(pct.name),
    description: str(pct.description),
    status: str(pct.status) as ProcurementTypeItem["status"],
    updatedAt: toDateStr(dateVal(pct.updatedAt)),
  }));

  const rawCalSetting = raw.reportingCalendarSetting;
  const reportingCalendarSetting: ReportingCalendarSetting = rawCalSetting
    ? {
        id: str(rawCalSetting.id, "default"),
        weekStartDay: num(rawCalSetting.weekStartDay, 1),
        defaultWeekPrefix: str(rawCalSetting.defaultWeekPrefix, "W") || "W",
        updatedById: optStr(rawCalSetting.updatedById) ?? null,
        updatedAt: rawCalSetting.updatedAt ? toIsoUtc(dateVal(rawCalSetting.updatedAt)) : undefined,
      }
    : {
        id: "default",
        weekStartDay: 1,
        defaultWeekPrefix: "W",
        updatedById: null,
      };

  const reportingWeekDefinitions: ReportingWeekDefinition[] = (
    raw.reportingWeekDefinitions || []
  ).map((d) => ({
    id: str(d.id),
    year: num(d.year),
    month: num(d.month),
    weekOrder: num(d.weekOrder),
    weekName: str(d.weekName),
    startDate: toDateStr(dateVal(d.startDate)),
    endDate: toDateStr(dateVal(d.endDate)),
    updatedById: optStr(d.updatedById) ?? null,
    createdAt: d.createdAt ? toIsoUtc(dateVal(d.createdAt)) : undefined,
    updatedAt: d.updatedAt ? toIsoUtc(dateVal(d.updatedAt)) : undefined,
  }));

  return {
    regions,
    companies,
    locations,
    blocks,
    materials,
    suppliers,
    users,
    approvalMatrix,
    projectCategories,
    projectTypes,
    procurementTypes,
    reportingCalendarSetting,
    reportingWeekDefinitions,
  };
}
