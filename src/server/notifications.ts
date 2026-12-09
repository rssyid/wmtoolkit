import type { db } from "@/server/db";

type PrismaNotificationClient = Parameters<Parameters<typeof db.$transaction>[0]>[0] | typeof db;

export interface TargetedNotificationParams {
  userIds: Array<string | null | undefined>;
  type: "LATE_PROJECT" | "PENDING_APPROVAL" | "NEW_TASK" | "DEADLINE_REMINDER" | "SYSTEM";
  title: string;
  message: string;
  priority?: "normal" | "info" | "warning" | "critical";
  linkUrl?: string;
  projectId?: string;
  projectCode?: string;
  projectName?: string;
  dedupWindowHours?: number;
}

export interface NotificationCreateRow {
  userId: string;
  type: TargetedNotificationParams["type"];
  title: string;
  message: string;
  priority: "normal" | "info" | "warning" | "critical";
  linkUrl?: string;
  projectId?: string;
  projectCode?: string;
  projectName?: string;
  isRead: boolean;
}

export interface ProjectEwsCandidate {
  id: string;
  targetEndDate: Date;
  scheduleVarianceDays: number;
  ewsStatus: string;
}

export interface GroupedProjectEwsUpdates {
  toCriticalIds: string[];
  toWarningIds: string[];
  toNormalIds: string[];
  nextStatusById: Map<string, "Critical" | "Warning" | "Normal">;
}

/**
 * Mengelompokkan perubahan `ewsStatus` proyek menjadi maksimal 3 bucket untuk batch `updateMany`.
 */
export function groupProjectEwsUpdates(
  projects: ProjectEwsCandidate[],
  todayMidnight: Date,
  threeDaysLater: Date
): GroupedProjectEwsUpdates {
  const toCriticalIds: string[] = [];
  const toWarningIds: string[] = [];
  const toNormalIds: string[] = [];
  const nextStatusById = new Map<string, "Critical" | "Warning" | "Normal">();

  for (const project of projects) {
    const isOverdue = project.targetEndDate < todayMidnight;
    const isWithinThreeDays =
      !isOverdue &&
      project.targetEndDate >= todayMidnight &&
      project.targetEndDate <= threeDaysLater;

    const nextStatus: "Critical" | "Warning" | "Normal" =
      isOverdue || project.scheduleVarianceDays > 14
        ? "Critical"
        : project.scheduleVarianceDays > 7 || isWithinThreeDays
        ? "Warning"
        : "Normal";

    nextStatusById.set(project.id, nextStatus);
    if (nextStatus !== project.ewsStatus) {
      if (nextStatus === "Critical") {
        toCriticalIds.push(project.id);
      } else if (nextStatus === "Warning") {
        toWarningIds.push(project.id);
      } else {
        toNormalIds.push(project.id);
      }
    }
  }

  return { toCriticalIds, toWarningIds, toNormalIds, nextStatusById };
}

/**
 * Menyaring kandidat notifikasi batch terhadap preferensi pengguna, pengguna aktif,
 * riwayat notifikasi terbaru dalam jendela deduplikasi, serta duplikasi di dalam batch yang sama.
 */
export function deduplicateBatchNotificationRows(params: {
  candidates: TargetedNotificationParams[];
  activeUserIds: Set<string>;
  disabledPairs: Set<string>;
  recentKeys: Set<string>;
}): NotificationCreateRow[] {
  const rows: NotificationCreateRow[] = [];
  const seenBatchKeys = new Set<string>();

  for (const cand of params.candidates) {
    const uniqueTargets = Array.from(
      new Set(
        cand.userIds.filter(
          (id): id is string => typeof id === "string" && id.trim().length > 0
        )
      )
    );

    for (const userId of uniqueTargets) {
      if (!params.activeUserIds.has(userId)) continue;
      if (cand.type !== "SYSTEM" && params.disabledPairs.has(`${userId}|${cand.type}`)) {
        continue;
      }

      const dedupKey = `${userId}|${cand.type}|${cand.projectId ?? ""}|${cand.title}`;
      if (cand.dedupWindowHours && cand.dedupWindowHours > 0) {
        if (params.recentKeys.has(dedupKey) || seenBatchKeys.has(dedupKey)) {
          continue;
        }
      } else if (seenBatchKeys.has(dedupKey)) {
        continue;
      }

      seenBatchKeys.add(dedupKey);
      rows.push({
        userId,
        type: cand.type,
        title: cand.title,
        message: cand.message,
        priority: cand.priority || "normal",
        linkUrl: cand.linkUrl,
        projectId: cand.projectId,
        projectCode: cand.projectCode,
        projectName: cand.projectName,
        isRead: false,
      });
    }
  }

  return rows;
}

/**
 * Membuat notifikasi terarah pada server untuk daftar userId tertentu sambil menghormati
 * preferensi NotificationSetting masing-masing pengguna serta opsi deduplikasi harian.
 */
export async function createTargetedNotificationsTx(
  tx: PrismaNotificationClient,
  params: TargetedNotificationParams
): Promise<number> {
  return createBatchTargetedNotificationsTx(tx, [params]);
}

/**
 * Membuat sekumpulan notifikasi secara batch (maksimal 3 query baca + 1 createMany)
 * untuk mencegah pola N+1 di cron job atau pemrosesan massal.
 */
export async function createBatchTargetedNotificationsTx(
  tx: PrismaNotificationClient,
  candidates: TargetedNotificationParams[]
): Promise<number> {
  if (candidates.length === 0) return 0;

  const allUserIdsSet = new Set<string>();
  const settingTypesSet = new Set<string>();
  const dedupTypesSet = new Set<string>();
  let maxDedupHours = 0;

  for (const cand of candidates) {
    for (const rawId of cand.userIds) {
      if (typeof rawId === "string" && rawId.trim().length > 0) {
        allUserIdsSet.add(rawId);
      }
    }
    if (cand.type !== "SYSTEM") {
      settingTypesSet.add(cand.type);
    }
    if (cand.dedupWindowHours && cand.dedupWindowHours > 0) {
      dedupTypesSet.add(cand.type);
      if (cand.dedupWindowHours > maxDedupHours) {
        maxDedupHours = cand.dedupWindowHours;
      }
    }
  }

  const uniqueUserIds = Array.from(allUserIdsSet);
  if (uniqueUserIds.length === 0) return 0;

  const cutoff =
    maxDedupHours > 0 ? new Date(Date.now() - maxDedupHours * 60 * 60 * 1000) : null;

  const [activeUsers, disabledSettings, recentMatches] = await Promise.all([
    tx.user.findMany({
      where: { id: { in: uniqueUserIds }, isActive: true },
      select: { id: true },
    }),
    settingTypesSet.size > 0
      ? tx.notificationSetting.findMany({
          where: {
            userId: { in: uniqueUserIds },
            notificationType: { in: Array.from(settingTypesSet) },
            isEnabled: false,
          },
          select: { userId: true, notificationType: true },
        })
      : Promise.resolve([]),
    cutoff && dedupTypesSet.size > 0
      ? tx.notification.findMany({
          where: {
            userId: { in: uniqueUserIds },
            type: { in: Array.from(dedupTypesSet) },
            createdAt: { gte: cutoff },
          },
          select: { userId: true, type: true, projectId: true, title: true },
        })
      : Promise.resolve([]),
  ]);

  const activeUserIds = new Set(activeUsers.map((u) => u.id));
  const disabledPairs = new Set(
    disabledSettings.map((s) => `${s.userId}|${s.notificationType}`)
  );
  const recentKeys = new Set(
    recentMatches.map((r) => `${r.userId}|${r.type}|${r.projectId ?? ""}|${r.title}`)
  );

  const rowsToCreate = deduplicateBatchNotificationRows({
    candidates,
    activeUserIds,
    disabledPairs,
    recentKeys,
  });

  if (rowsToCreate.length === 0) return 0;

  await tx.notification.createMany({
    data: rowsToCreate,
  });

  return rowsToCreate.length;
}
