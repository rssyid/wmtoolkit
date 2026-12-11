import { timingSafeEqual } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import type { SessionUser } from "@/server/auth-guard";
import {
  createBatchTargetedNotificationsTx,
  groupProjectEwsUpdates,
  type TargetedNotificationParams,
} from "@/server/notifications";
import { measureServerTiming } from "@/server/perf-logger";
import { formatIDDate } from "@/lib/utils";
import {
  addCalendarDaysUtc,
  toWibCalendarUtcMidnight,
} from "@/lib/wib-date";

type DbClient = typeof import("@/server/db").db;

export interface CronCheckDeadlinesDeps {
  getDb?: () => Promise<DbClient>;
  getCurrentUser?: () => Promise<SessionUser | null>;
  cronSecret?: string;
  now?: () => Date;
}

async function defaultGetDb(): Promise<DbClient> {
  const { db } = await import("@/server/db");
  return db;
}

async function defaultGetCurrentUser(): Promise<SessionUser | null> {
  const { getCurrentUser } = await import("@/server/auth-guard");
  return getCurrentUser();
}

/**
 * Menjalankan pemeriksaan keterlambatan proyek, AFCE tertunda, deadline PR/PO,
 * sinkronisasi ewsStatus proyek, dan pengingat tenggat waktu dengan deduplikasi 24 jam
 * menggunakan batch update & batch insert untuk menghindari query N+1.
 */
export async function runDeadlineCheck(deps: CronCheckDeadlinesDeps = {}) {
  const db = await (deps.getDb ?? defaultGetDb)();
  const now = deps.now ? deps.now() : new Date();
  const todayMidnight =
    toWibCalendarUtcMidnight(now) ??
    new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const threeDaysLater = addCalendarDaysUtc(todayMidnight, 3);
  const threeDaysLaterQueryEnd = new Date(addCalendarDaysUtc(todayMidnight, 4).getTime() - 1);

  const [adminUsers, activeProjects, pendingAfces, expiringPrs, expiringPos] =
    await Promise.all([
      db.user.findMany({
        where: { role: "ADMIN", isActive: true },
        select: { id: true },
      }),
      db.project.findMany({
        where: {
          status: { in: ["PLANNED", "IN_PROGRESS"] },
          deletedAt: null,
        },
        select: {
          id: true,
          projectCode: true,
          name: true,
          targetEndDate: true,
          scheduleVarianceDays: true,
          ewsStatus: true,
          picId: true,
        },
      }),
      db.afce.findMany({
        where: {
          status: "PENDING_APPROVAL",
          deletedAt: null,
        },
        include: {
          project: {
            select: { id: true, projectCode: true, name: true, picId: true, deletedAt: true },
          },
        },
      }),
      db.purchaseRequisition.findMany({
        where: {
          deletedAt: null,
          status: { in: ["DRAFT", "RELEASED"] },
          poDeadlineDate: { lte: threeDaysLaterQueryEnd },
        },
        include: {
          project: {
            select: { id: true, projectCode: true, name: true, picId: true, deletedAt: true },
          },
          purchaseOrders: {
            where: { deletedAt: null, status: { not: "CANCELLED" } },
            select: { id: true },
          },
        },
      }),
      db.purchaseOrder.findMany({
        where: {
          deletedAt: null,
          status: { in: ["DRAFT", "RELEASED"] },
          materialDeadlineDate: { lte: threeDaysLaterQueryEnd },
        },
        include: {
          project: {
            select: { id: true, projectCode: true, name: true, picId: true, deletedAt: true },
          },
        },
      }),
    ]);

  const adminIds = adminUsers.map((a) => a.id);
  const defaultAdminId = adminIds[0];

  // 1. Batch sinkronisasi EWS Status Proyek (maksimal 3 query updateMany paralel)
  const normalizedProjects = activeProjects.map((project) => ({
    ...project,
    targetEndDate: toWibCalendarUtcMidnight(project.targetEndDate) ?? project.targetEndDate,
  }));
  const ewsGroups = groupProjectEwsUpdates(normalizedProjects, todayMidnight, threeDaysLater);
  const ewsUpdateOps: Array<Promise<unknown>> = [];
  if (ewsGroups.toCriticalIds.length > 0) {
    ewsUpdateOps.push(
      db.project.updateMany({
        where: { id: { in: ewsGroups.toCriticalIds } },
        data: { ewsStatus: "Critical" },
      })
    );
  }
  if (ewsGroups.toWarningIds.length > 0) {
    ewsUpdateOps.push(
      db.project.updateMany({
        where: { id: { in: ewsGroups.toWarningIds } },
        data: { ewsStatus: "Warning" },
      })
    );
  }
  if (ewsGroups.toNormalIds.length > 0) {
    ewsUpdateOps.push(
      db.project.updateMany({
        where: { id: { in: ewsGroups.toNormalIds } },
        data: { ewsStatus: "Normal" },
      })
    );
  }
  if (ewsUpdateOps.length > 0) {
    await Promise.all(ewsUpdateOps);
  }

  const syncedEwsCount =
    ewsGroups.toCriticalIds.length +
    ewsGroups.toWarningIds.length +
    ewsGroups.toNormalIds.length;

  const notificationCandidates: TargetedNotificationParams[] = [];

  // 1B. Kandidat notifikasi Proyek Terlambat & Deviasi Tinggi + 3. Pengingat Tenggat H-3
  let upcomingDeadlinesCount = 0;
  for (const project of normalizedProjects) {
    const isOverdue = project.targetEndDate < todayMidnight;
    const isWithinThreeDays =
      !isOverdue &&
      project.targetEndDate >= todayMidnight &&
      project.targetEndDate <= threeDaysLater;
    const nextEwsStatus = ewsGroups.nextStatusById.get(project.id) ?? "Normal";

    if (isWithinThreeDays) {
      upcomingDeadlinesCount++;
      const targetUserId = project.picId || defaultAdminId;
      if (targetUserId) {
        const daysLeft = Math.round(
          (project.targetEndDate.getTime() - todayMidnight.getTime()) / (1000 * 60 * 60 * 24)
        );
        notificationCandidates.push({
          userIds: [targetUserId],
          type: "DEADLINE_REMINDER",
          title: `Pengingat tenggat: ${project.name}`,
          message: `Tenggat proyek tersisa ${daysLeft} hari lagi (${formatIDDate(project.targetEndDate)}). Pantau target pengadaan dan progres fisik proyek.`,
          priority: "normal",
          linkUrl: `/workspace/${project.id}`,
          projectId: project.id,
          projectCode: project.projectCode,
          projectName: project.name,
          dedupWindowHours: 24,
        });
      }
    }

    const isHighVariance =
      project.scheduleVarianceDays > 7 ||
      nextEwsStatus === "Warning" ||
      nextEwsStatus === "Critical";

    if (!isOverdue && !isHighVariance) continue;

    const recipients = project.picId ? [project.picId, ...adminIds] : adminIds;
    const reason = isOverdue
      ? `telah melewati target selesai pada tanggal ${formatIDDate(project.targetEndDate)}`
      : `mengalami deviasi keterlambatan +${project.scheduleVarianceDays} hari`;

    notificationCandidates.push({
      userIds: recipients,
      type: "LATE_PROJECT",
      title: `Peringatan keterlambatan: ${project.name}`,
      message: `Proyek ${project.projectCode} ${reason}. Lakukan koordinasi teknis dan adendum waktu bila diperlukan.`,
      priority: "critical",
      linkUrl: `/workspace/${project.id}/execution?tab=schedule`,
      projectId: project.id,
      projectCode: project.projectCode,
      projectName: project.name,
      dedupWindowHours: 24,
    });
  }

  // 2. Approval AFCE Tertunda (PENDING_APPROVAL -> PIC proyek)
  for (const afce of pendingAfces) {
    if (!afce.project || afce.project.deletedAt) continue;
    const targetUserId = afce.project.picId || defaultAdminId;
    if (!targetUserId) continue;

    notificationCandidates.push({
      userIds: [targetUserId],
      type: "PENDING_APPROVAL",
      title: `Persetujuan AFCE menunggu: ${afce.afceNumber}`,
      message: `Dokumen AFCE proyek ${afce.project.name} (${afce.afceNumber}) menunggu persetujuan pada level ${afce.currentLevel} (${afce.currentApproverRole || "Approver"}).`,
      priority: "warning",
      linkUrl: `/workspace/${afce.projectId}/afce`,
      projectId: afce.projectId,
      projectCode: afce.project.projectCode,
      projectName: afce.project.name,
      dedupWindowHours: 24,
    });
  }

  // 4. Monitoring Deadline PR menuju PO (poDeadlineDate)
  let checkedPrCount = 0;
  for (const pr of expiringPrs) {
    if (!pr.project || pr.project.deletedAt || !pr.poDeadlineDate) continue;
    if (pr.purchaseOrders.length > 0) continue;
    const prDeadlineUtc = toWibCalendarUtcMidnight(pr.poDeadlineDate);
    if (!prDeadlineUtc || prDeadlineUtc > threeDaysLater) continue;
    checkedPrCount++;

    const isPrOverdue = prDeadlineUtc < todayMidnight;
    const recipients = pr.project.picId ? [pr.project.picId, ...adminIds] : adminIds;

    notificationCandidates.push({
      userIds: recipients,
      type: isPrOverdue ? "LATE_PROJECT" : "DEADLINE_REMINDER",
      title: `Tenggat PO untuk PR ${pr.prNumber}`,
      message: isPrOverdue
        ? `PR ${pr.prNumber} pada proyek ${pr.project.projectCode} melewati tenggat terbit PO (${formatIDDate(prDeadlineUtc)}).`
        : `PR ${pr.prNumber} pada proyek ${pr.project.projectCode} mendekati tenggat terbit PO (${formatIDDate(prDeadlineUtc)}).`,
      priority: isPrOverdue ? "critical" : "warning",
      linkUrl: `/workspace/${pr.projectId}/procurement`,
      projectId: pr.projectId,
      projectCode: pr.project.projectCode,
      projectName: pr.project.name,
      dedupWindowHours: 24,
    });
  }

  // 5. Monitoring Deadline Material Onsite PO (materialDeadlineDate)
  let checkedPoCount = 0;
  for (const po of expiringPos) {
    if (!po.project || po.project.deletedAt || !po.materialDeadlineDate) continue;
    const poDeadlineUtc = toWibCalendarUtcMidnight(po.materialDeadlineDate);
    if (!poDeadlineUtc || poDeadlineUtc > threeDaysLater) continue;
    checkedPoCount++;

    const isPoOverdue = poDeadlineUtc < todayMidnight;
    const recipients = po.project.picId ? [po.project.picId, ...adminIds] : adminIds;

    notificationCandidates.push({
      userIds: recipients,
      type: isPoOverdue ? "LATE_PROJECT" : "DEADLINE_REMINDER",
      title: `Tenggat material PO ${po.poNumber}`,
      message: isPoOverdue
        ? `Pengiriman material PO ${po.poNumber} pada proyek ${po.project.projectCode} melewati target tiba (${formatIDDate(poDeadlineUtc)}).`
        : `Pengiriman material PO ${po.poNumber} pada proyek ${po.project.projectCode} mendekati target tiba (${formatIDDate(poDeadlineUtc)}).`,
      priority: isPoOverdue ? "critical" : "warning",
      linkUrl: `/workspace/${po.projectId}/procurement?section=po`,
      projectId: po.projectId,
      projectCode: po.project.projectCode,
      projectName: po.project.name,
      dedupWindowHours: 24,
    });
  }

  const createdCount = await createBatchTargetedNotificationsTx(db, notificationCandidates);

  return {
    timestamp: now.toISOString(),
    summary: {
      checkedProjects: activeProjects.length,
      syncedEwsProjects: syncedEwsCount,
      checkedPendingAfces: pendingAfces.length,
      checkedUpcomingDeadlines: upcomingDeadlinesCount,
      checkedPrDeadlines: checkedPrCount,
      checkedPoDeadlines: checkedPoCount,
      newNotificationsCreated: createdCount,
    },
  };
}

function isValidBearerSecret(authHeader: string | null, secret: string | undefined): boolean {
  if (!secret || !authHeader) return false;
  const expected = Buffer.from(`Bearer ${secret}`, "utf8");
  const actual = Buffer.from(authHeader, "utf8");
  if (expected.length !== actual.length) return false;
  return timingSafeEqual(expected, actual);
}

async function authorizeCronRequest(
  req: NextRequest,
  allowAdminSession: boolean,
  deps: CronCheckDeadlinesDeps
) {
  const cronSecret = deps.cronSecret !== undefined ? deps.cronSecret : process.env.CRON_SECRET;
  const authHeader = req.headers.get("authorization");

  if (isValidBearerSecret(authHeader, cronSecret)) {
    return { ok: true as const };
  }

  if (allowAdminSession) {
    const user = await (deps.getCurrentUser ?? defaultGetCurrentUser)();
    if (user && user.role === "ADMIN") {
      return { ok: true as const };
    }
  }

  return {
    ok: false as const,
    status: 401,
    error: "Akses ditolak. Token cron tidak valid atau memerlukan peran Admin.",
  };
}

export async function handleCronCheckDeadlinesGet(
  req: NextRequest,
  deps: CronCheckDeadlinesDeps = {}
): Promise<NextResponse> {
  try {
    // GET hanya menerima Bearer CRON_SECRET (Vercel Cron) untuk mencegah CSRF via sesi browser.
    const authResult = await authorizeCronRequest(req, false, deps);
    if (!authResult.ok) {
      return NextResponse.json(
        { success: false, error: authResult.error },
        { status: authResult.status }
      );
    }
    const { result: data, headerValue } = await measureServerTiming(
      "cron_check_deadlines",
      () => runDeadlineCheck(deps)
    );
    return NextResponse.json(
      { success: true, ...data },
      { headers: { "Server-Timing": headerValue } }
    );
  } catch (error: unknown) {
    console.error("Kesalahan Cron check-deadlines:", error);
    return NextResponse.json(
      { success: false, error: "Gagal memeriksa jadwal dan tenggat proyek. Coba beberapa saat lagi." },
      { status: 500 }
    );
  }
}

export async function handleCronCheckDeadlinesPost(
  req: NextRequest,
  deps: CronCheckDeadlinesDeps = {}
): Promise<NextResponse> {
  try {
    const authResult = await authorizeCronRequest(req, true, deps);
    if (!authResult.ok) {
      return NextResponse.json(
        { success: false, error: authResult.error },
        { status: authResult.status }
      );
    }
    const { result: data, headerValue } = await measureServerTiming(
      "cron_check_deadlines",
      () => runDeadlineCheck(deps)
    );
    return NextResponse.json(
      { success: true, ...data },
      { headers: { "Server-Timing": headerValue } }
    );
  } catch (error: unknown) {
    console.error("Kesalahan Cron check-deadlines (POST):", error);
    return NextResponse.json(
      { success: false, error: "Gagal memeriksa jadwal dan tenggat proyek. Coba beberapa saat lagi." },
      { status: 500 }
    );
  }
}
