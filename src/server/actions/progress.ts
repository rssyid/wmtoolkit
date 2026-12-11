"use server";

import { db } from "@/server/db";
import { Prisma } from "@/generated/prisma/client";
import { requireProjectManageAccess, requireRole } from "@/server/auth-guard";
import { recordServerAuditLog } from "@/server/audit";
import { formatActionError } from "@/server/errors";
import { toPlainObject } from "@/server/serialize";
import {
  CreateDailyProgressSchema,
  CreateWeeklyProgressSchema,
  UpdateProgressLogSchema,
} from "@/server/schemas";
import { syncPhysicalWorkItemProgressTx } from "@/server/work-item-progress";
import { syncDocumentAttachmentTx } from "@/server/document-attachments";

type TxClient = Parameters<Parameters<typeof db.$transaction>[0]>[0];

const USPK_STATUS_RANK: Record<string, number> = {
  APPROVED: 3,
  SUBMITTED: 2,
  DRAFT: 1,
};

function getProjectProgressMutationLockError(status?: string | null): string | null {
  if (status === "COMPLETED") {
    return "Proyek ini sudah berstatus Selesai sehingga log progres tidak dapat ditambahkan atau diubah.";
  }
  if (status === "CANCELLED") {
    return "Proyek ini sudah berstatus Dibatalkan sehingga log progres tidak dapat dicatat atau diubah.";
  }
  return null;
}

type PhysicalTargetResolution =
  | {
      ok: true;
      workItemName: string;
      progressMode: "Daily" | "Weekly";
      spkId?: string;
      targetVolume: number;
      unit: string;
      priorRealizedVolume: number;
    }
  | {
      ok: false;
      error: string;
    };

/**
 * Memastikan input realisasi hanya berlaku untuk pekerjaan fisik pada proyek aktif
 * yang memiliki SPK aktif atau USPK Swakelola dengan target volume,
 * serta menghitung akumulasi volume terdahulu per spkId/Swakelola sesuai progressMode WBS.
 */
async function resolveServerPhysicalTargetTx(
  tx: TxClient,
  projectId: string,
  workItemId: string,
  requestedSpkId?: string,
  options?: { upToDate?: Date }
): Promise<PhysicalTargetResolution> {
  const [project, workItem] = await Promise.all([
    tx.project.findUnique({
      where: { id: projectId },
      select: { id: true, status: true, procurementType: true, deletedAt: true },
    }),
    tx.workItem.findFirst({
      where: { id: workItemId, projectId },
      select: {
        id: true,
        name: true,
        type: true,
        phase: true,
        progressMode: true,
        procurementType: true,
      },
    }),
  ]);

  if (!project || project.deletedAt) {
    return {
      ok: false,
      error: "Proyek tidak ditemukan atau sudah diarsipkan. Muat ulang halaman lalu pilih proyek aktif.",
    };
  }

  const projectLockError = getProjectProgressMutationLockError(project.status);
  if (projectLockError) {
    return { ok: false, error: projectLockError };
  }

  if (!workItem) {
    return {
      ok: false,
      error: "Item pekerjaan (WBS) tidak ditemukan pada proyek ini. Muat ulang halaman lalu pilih item yang sesuai.",
    };
  }

  const isPhysical = workItem.type === "Physical" || workItem.phase === "Physical Execution";
  if (!isPhysical) {
    return {
      ok: false,
      error:
        "Input realisasi progres hanya berlaku untuk item pekerjaan fisik. Progres item material dihitung otomatis dari PO, GR, dan BAST.",
    };
  }

  const isExplicitSwakelola = requestedSpkId === "none";
  let resolvedSpkId: string | undefined;
  let targetVolume = 0;
  let unit = "M3";

  if (requestedSpkId && !isExplicitSwakelola) {
    const explicitSpk = await tx.spk.findFirst({
      where: { id: requestedSpkId, projectId, deletedAt: null },
      select: { id: true, workItemId: true, status: true, targetVolume: true, unit: true },
    });
    if (!explicitSpk) {
      return {
        ok: false,
        error: "SPK yang dipilih tidak ditemukan pada proyek ini. Pilih ulang SPK lalu coba lagi.",
      };
    }
    if (explicitSpk.workItemId && explicitSpk.workItemId !== workItemId) {
      return {
        ok: false,
        error: "Kontrak SPK yang dipilih belum terhubung ke item pekerjaan fisik ini. Pilih SPK yang sesuai.",
      };
    }
    if (explicitSpk.status !== "ACTIVE") {
      return {
        ok: false,
        error: "Progres fisik hanya dapat dicatat pada SPK berstatus Aktif. Aktifkan SPK terlebih dahulu.",
      };
    }
    if ((explicitSpk.targetVolume ?? 0) > 0) {
      resolvedSpkId = explicitSpk.id;
      targetVolume = Number(explicitSpk.targetVolume);
      unit = explicitSpk.unit?.trim() || "M3";
    }
  }

  // Bila pengguna tidak memilih Swakelola ("none"), cari SPK aktif terlebih dahulu
  if (!isExplicitSwakelola && targetVolume <= 0) {
    const matchedSpk = await tx.spk.findFirst({
      where: {
        projectId,
        workItemId,
        deletedAt: null,
        status: "ACTIVE",
        targetVolume: { gt: 0 },
      },
      orderBy: { createdAt: "desc" },
      select: { id: true, targetVolume: true, unit: true },
    });
    if (matchedSpk && (matchedSpk.targetVolume ?? 0) > 0) {
      resolvedSpkId = matchedSpk.id;
      targetVolume = Number(matchedSpk.targetVolume);
      unit = matchedSpk.unit?.trim() || "M3";
    }
  }

  // Mode Swakelola ("none") atau item tanpa SPK aktif: cari USPK aktif/non-rejected dengan target volume
  if (targetVolume <= 0) {
    const candidateUspks = await tx.uspk.findMany({
      where: {
        projectId,
        workItemId,
        deletedAt: null,
        status: { not: "REJECTED" },
        targetVolume: { gt: 0 },
      },
      select: { id: true, status: true, targetVolume: true, unit: true, createdAt: true },
    });
    candidateUspks.sort((a, b) => {
      const rankDiff = (USPK_STATUS_RANK[b.status] ?? 0) - (USPK_STATUS_RANK[a.status] ?? 0);
      if (rankDiff !== 0) return rankDiff;
      return b.createdAt.getTime() - a.createdAt.getTime();
    });

    const isSwakelolaItem =
      workItem.procurementType === "Swakelola" || project.procurementType === "Swakelola";

    if (candidateUspks.length > 0 && (isExplicitSwakelola || isSwakelolaItem)) {
      const chosenUspk = candidateUspks[0];
      resolvedSpkId = undefined;
      targetVolume = Number(chosenUspk.targetVolume);
      unit = chosenUspk.unit?.trim() || "M3";
    }
  }

  if (targetVolume <= 0) {
    return {
      ok: false,
      error: isExplicitSwakelola
        ? "Mode Swakelola memerlukan USPK dengan target volume pada item pekerjaan ini. Buat USPK terlebih dahulu atau pilih SPK aktif."
        : "Item pekerjaan fisik belum memiliki SPK berstatus Aktif (atau USPK Swakelola) dengan target volume. Terbitkan atau aktifkan SPK terlebih dahulu.",
    };
  }

  const normalizedMode: "Daily" | "Weekly" =
    workItem.progressMode === "Weekly" ? "Weekly" : "Daily";
  const authoritativePeriodType = normalizedMode === "Weekly" ? "WEEKLY" : "DAILY";

  const existingLogs = await tx.progressLog.findMany({
    where: {
      projectId,
      workItemId,
      periodType: authoritativePeriodType,
      ...(options?.upToDate ? { logDate: { lte: options.upToDate } } : {}),
    },
    select: { spkId: true, actualVolume: true },
  });

  // Pisahkan kolam akumulasi secara ketat per spkId (atau non-SPK khusus Swakelola)
  const priorRealizedVolume = existingLogs
    .filter((row) => (resolvedSpkId ? row.spkId === resolvedSpkId : !row.spkId))
    .reduce((sum, row) => sum + Number(row.actualVolume || 0), 0);

  return {
    ok: true,
    workItemName: workItem.name,
    progressMode: normalizedMode,
    spkId: resolvedSpkId,
    targetVolume: Math.round(targetVolume * 1000) / 1000,
    unit,
    priorRealizedVolume: Math.round(priorRealizedVolume * 1000) / 1000,
  };
}

/**
 * Menghitung ulang seluruh cumulativeVolume, remainingVolume, progressPercent per spkId
 * menggunakan batch SQL UPDATE (tanpa N+1 loop), lalu menyinkronkan agregasi progres WBS/proyek.
 */
async function recalculateWorkItemProgressLogsTx(
  tx: TxClient,
  projectId: string,
  workItemId: string
): Promise<number> {
  const workItem = await tx.workItem.findUnique({
    where: { id: workItemId },
    select: { id: true, progressMode: true },
  });
  if (!workItem) return 0;

  const isWeeklyMode = workItem.progressMode === "Weekly";
  const allLogs = await tx.progressLog.findMany({
    where: { projectId, workItemId },
    orderBy: [{ logDate: "asc" }, { recordedAt: "asc" }],
  });

  const authoritativeLogs = allLogs.filter((l) =>
    isWeeklyMode ? l.periodType === "WEEKLY" : l.periodType === "DAILY"
  );

  const runningBySpkBucket = new Map<string, number>();
  const batchUpdates: Array<{
    id: string;
    actualVolume: number;
    cumulativeVolume: number;
    remainingVolume: number;
    progressPercent: number;
    actualProgress: number | null;
    variance: number | null;
    achievement: number | null;
  }> = [];

  for (const row of authoritativeLogs) {
    const bucketKey = row.spkId ?? "__swakelola__";
    const targetVol = Number(row.targetVolume || 0);
    const actualVol = Number(row.actualVolume || 0);
    const nextCum =
      Math.round(((runningBySpkBucket.get(bucketKey) ?? 0) + actualVol) * 1000) / 1000;
    runningBySpkBucket.set(bucketKey, nextCum);

    const remaining = Math.max(0, Math.round((targetVol - nextCum) * 1000) / 1000);
    const pct =
      targetVol > 0
        ? Math.min(100, Math.max(0, Math.round((nextCum / targetVol) * 100)))
        : 0;

    const plannedPct = Number(row.plannedProgress || 0);
    const isWeeklyRow = row.periodType === "WEEKLY";
    const variance = isWeeklyRow ? pct - plannedPct : row.variance;
    const achievement = isWeeklyRow
      ? plannedPct > 0
        ? Math.round((pct / plannedPct) * 100)
        : 100
      : row.achievement;

    batchUpdates.push({
      id: row.id,
      actualVolume: actualVol,
      cumulativeVolume: nextCum,
      remainingVolume: remaining,
      progressPercent: pct,
      actualProgress: isWeeklyRow ? pct : row.actualProgress,
      variance: variance ?? null,
      achievement: achievement ?? null,
    });
  }

  if (!isWeeklyMode) {
    const weeklySummaries = allLogs.filter((l) => l.periodType === "WEEKLY");
    const dailyLogs = allLogs.filter((l) => l.periodType === "DAILY");
    for (const w of weeklySummaries) {
      const wStart = w.startDate ? new Date(w.startDate).getTime() : new Date(w.logDate).getTime();
      const wEnd = w.endDate ? new Date(w.endDate).getTime() : new Date(w.logDate).getTime();

      const scopedDailyLogs = dailyLogs.filter((d) =>
        w.spkId ? d.spkId === w.spkId : !d.spkId
      );

      const periodDailyVol = scopedDailyLogs
        .filter((d) => {
          const ms = new Date(d.logDate).getTime();
          return ms >= wStart && ms <= wEnd;
        })
        .reduce((s, d) => s + Number(d.actualVolume || 0), 0);

      const cumDailyUpToEnd = scopedDailyLogs
        .filter((d) => new Date(d.logDate).getTime() <= wEnd)
        .reduce((s, d) => s + Number(d.actualVolume || 0), 0);

      const roundedPeriodVol = Math.round(periodDailyVol * 1000) / 1000;
      const roundedCumVol = Math.round(cumDailyUpToEnd * 1000) / 1000;
      const targetVol = Number(w.targetVolume || 0);
      const remaining = Math.max(0, Math.round((targetVol - roundedCumVol) * 1000) / 1000);
      const pct =
        targetVol > 0
          ? Math.min(100, Math.max(0, Math.round((roundedCumVol / targetVol) * 100)))
          : 0;
      const plannedPct = Number(w.plannedProgress || 0);
      const variance = pct - plannedPct;
      const achievement = plannedPct > 0 ? Math.round((pct / plannedPct) * 100) : 100;

      batchUpdates.push({
        id: w.id,
        actualVolume: roundedPeriodVol,
        cumulativeVolume: roundedCumVol,
        remainingVolume: remaining,
        progressPercent: pct,
        actualProgress: pct,
        variance,
        achievement,
      });
    }
  }

  if (batchUpdates.length > 0) {
    if (typeof tx.$executeRaw === "function") {
      const valueRows = batchUpdates.map(
        (u) =>
          Prisma.sql`(${u.id}::text, ${u.actualVolume}::double precision, ${u.cumulativeVolume}::double precision, ${u.remainingVolume}::double precision, ${u.progressPercent}::double precision, ${u.actualProgress}::double precision, ${u.variance}::double precision, ${u.achievement}::double precision)`
      );
      await tx.$executeRaw(Prisma.sql`
        UPDATE "progress_logs" AS p
        SET
          "actualVolume" = v.actual_volume,
          "cumulativeVolume" = v.cumulative_volume,
          "remainingVolume" = v.remaining_volume,
          "progressPercent" = v.progress_percent,
          "actualProgress" = v.actual_progress,
          "variance" = v.variance,
          "achievement" = v.achievement
        FROM (VALUES ${Prisma.join(valueRows)}) AS v(
          id,
          actual_volume,
          cumulative_volume,
          remaining_volume,
          progress_percent,
          actual_progress,
          variance,
          achievement
        )
        WHERE p."id" = v.id
      `);
    } else {
      for (const u of batchUpdates) {
        await tx.progressLog.update({
          where: { id: u.id },
          data: {
            actualVolume: u.actualVolume,
            cumulativeVolume: u.cumulativeVolume,
            remainingVolume: u.remainingVolume,
            progressPercent: u.progressPercent,
            actualProgress: u.actualProgress,
            variance: u.variance,
            achievement: u.achievement,
          },
        });
      }
    }
  }

  return syncPhysicalWorkItemProgressTx(tx, projectId, workItemId);
}

export async function addDailyProgressAction(rawInput: unknown) {
  try {
    const user = await requireRole(["ADMIN", "PIC"]);
    const parsed = CreateDailyProgressSchema.parse(rawInput);

    const projectAccess = await requireProjectManageAccess(user, parsed.projectId);
    if (!projectAccess || projectAccess.deletedAt) {
      return {
        success: false,
        error: "Proyek tidak ditemukan atau sudah diarsipkan. Muat ulang halaman lalu pilih proyek aktif.",
      };
    }

    const txResult = await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM work_items WHERE id = ${parsed.workItemId} FOR UPDATE`;

      const target = await resolveServerPhysicalTargetTx(
        tx,
        parsed.projectId,
        parsed.workItemId,
        parsed.spkId
      );
      if (!target.ok) {
        return { error: target.error } as const;
      }

      if (target.progressMode === "Weekly") {
        return {
          error:
            "Item pekerjaan ini memakai mode pelaporan mingguan. Catat realisasi melalui Laporan mingguan.",
        } as const;
      }

      const cumulativeVolume =
        Math.round((target.priorRealizedVolume + parsed.actualVolume) * 1000) / 1000;
      const remainingVolume = Math.max(
        0,
        Math.round((target.targetVolume - cumulativeVolume) * 1000) / 1000
      );
      const computedPercent = Math.min(
        100,
        Math.max(0, Math.round((cumulativeVolume / target.targetVolume) * 100))
      );

      const log = await tx.progressLog.create({
        data: {
          projectId: parsed.projectId,
          workItemId: parsed.workItemId,
          spkId: target.spkId || undefined,
          periodType: "DAILY",
          logDate: new Date(parsed.date),
          activity: parsed.activity,
          targetVolume: target.targetVolume,
          plannedVolume: target.targetVolume,
          actualVolume: parsed.actualVolume,
          remainingVolume,
          cumulativeVolume,
          unit: target.unit,
          progressPercent: computedPercent,
          manpower: parsed.manpower,
          weather: parsed.weather,
          notes: parsed.notes,
          photoName: parsed.photoName,
          photoUrl: parsed.photoUrl,
          createdById: user.id,
        },
        include: { project: true, workItem: true },
      });

      await syncDocumentAttachmentTx(tx, {
        projectId: parsed.projectId,
        attachmentValue: parsed.photoUrl || parsed.photoName,
        category: "Foto Progres Harian",
        docNumber: parsed.date,
        fileNameFallback: parsed.photoName || `Foto Harian ${parsed.date}`,
        uploadedById: user.id,
        uploadedBy: user.name,
      });

      const [laterDailyLog, overlappingOrLaterWeekly] = await Promise.all([
        tx.progressLog.findFirst({
          where: {
            projectId: parsed.projectId,
            workItemId: parsed.workItemId,
            periodType: "DAILY",
            id: { not: log.id },
            logDate: { gt: log.logDate },
          },
          select: { id: true },
        }),
        tx.progressLog.findFirst({
          where: {
            projectId: parsed.projectId,
            workItemId: parsed.workItemId,
            periodType: "WEEKLY",
            OR: [
              { endDate: { gte: log.logDate } },
              { logDate: { gte: log.logDate } },
            ],
          },
          select: { id: true },
        }),
      ]);

      const shouldRecalculate = Boolean(laterDailyLog || overlappingOrLaterWeekly);
      const newOverallProgress = shouldRecalculate
        ? await recalculateWorkItemProgressLogsTx(tx, parsed.projectId, parsed.workItemId)
        : await syncPhysicalWorkItemProgressTx(tx, parsed.projectId, parsed.workItemId);

      const refreshedLog = shouldRecalculate
        ? (await tx.progressLog.findUnique({
            where: { id: log.id },
            include: { project: true, workItem: true },
          })) || log
        : log;

      return {
        log: refreshedLog,
        newOverallProgress,
        computedPercent: refreshedLog.progressPercent,
      } as const;
    });

    if ("error" in txResult) {
      return { success: false, error: txResult.error };
    }

    await recordServerAuditLog({
      action: "CREATE",
      entityType: "PROGRESS_LOG",
      entityId: txResult.log.id,
      entityTitle: `Log Harian ${parsed.date} - ${txResult.log.workItem.name}`,
      projectId: txResult.log.projectId,
      projectName: txResult.log.project.name,
      afterData: {
        actualVolume: txResult.log.actualVolume,
        remainingVolume: txResult.log.remainingVolume,
        progressPercent: txResult.computedPercent,
        overallProgress: txResult.newOverallProgress,
      },
      notes: `Pencatatan log harian progres fisik (${txResult.computedPercent}%) oleh ${user.name}`,
    });

    return {
      success: true,
      log: toPlainObject(txResult.log),
      newOverallProgress: txResult.newOverallProgress,
    };
  } catch (err: unknown) {
    console.error("Gagal mencatat progres harian:", err);
    return {
      success: false,
      error: formatActionError(err, "Gagal mencatat progres harian. Periksa isian Anda lalu coba lagi."),
    };
  }
}

export async function addWeeklyProgressAction(rawInput: unknown) {
  try {
    const user = await requireRole(["ADMIN", "PIC"]);
    const parsed = CreateWeeklyProgressSchema.parse(rawInput);

    const projectAccess = await requireProjectManageAccess(user, parsed.projectId);
    if (!projectAccess || projectAccess.deletedAt) {
      return {
        success: false,
        error: "Proyek tidak ditemukan atau sudah diarsipkan. Muat ulang halaman lalu pilih proyek aktif.",
      };
    }

    const txResult = await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM work_items WHERE id = ${parsed.workItemId} FOR UPDATE`;

      const target = await resolveServerPhysicalTargetTx(
        tx,
        parsed.projectId,
        parsed.workItemId,
        parsed.spkId,
        { upToDate: new Date(parsed.endDate) }
      );
      if (!target.ok) {
        return { error: target.error } as const;
      }

      let storedActualVolume = parsed.actualVolume;
      let cumulativeVolume =
        Math.round((target.priorRealizedVolume + parsed.actualVolume) * 1000) / 1000;

      if (target.progressMode === "Daily") {
        // WBS mode Daily: laporan mingguan menjadi ringkasan deviasi Kurva-S s.d. endDate tanpa menambah volume ganda
        const dailyInRange = await tx.progressLog.findMany({
          where: {
            projectId: parsed.projectId,
            workItemId: parsed.workItemId,
            periodType: "DAILY",
            logDate: { gte: new Date(parsed.startDate), lte: new Date(parsed.endDate) },
          },
          select: { spkId: true, actualVolume: true },
        });
        const aggregatedDailyVol = dailyInRange
          .filter((row) => (target.spkId ? row.spkId === target.spkId : !row.spkId))
          .reduce((sum, row) => sum + Number(row.actualVolume || 0), 0);
        storedActualVolume = Math.round(aggregatedDailyVol * 1000) / 1000;
        cumulativeVolume = target.priorRealizedVolume;
      }

      const remainingVolume = Math.max(
        0,
        Math.round((target.targetVolume - cumulativeVolume) * 1000) / 1000
      );
      const computedPercent = Math.min(
        100,
        Math.max(0, Math.round((cumulativeVolume / target.targetVolume) * 100))
      );
      const variance = computedPercent - parsed.plannedProgress;
      const achievement =
        parsed.plannedProgress > 0
          ? Math.round((computedPercent / parsed.plannedProgress) * 100)
          : 100;

      const log = await tx.progressLog.create({
        data: {
          projectId: parsed.projectId,
          workItemId: parsed.workItemId,
          spkId: target.spkId || undefined,
          periodType: "WEEKLY",
          logDate: new Date(parsed.endDate),
          period: parsed.period,
          startDate: new Date(parsed.startDate),
          endDate: new Date(parsed.endDate),
          targetVolume: target.targetVolume,
          plannedVolume: target.targetVolume,
          actualVolume: storedActualVolume,
          remainingVolume,
          cumulativeVolume,
          unit: target.unit,
          progressPercent: computedPercent,
          plannedProgress: parsed.plannedProgress,
          actualProgress: computedPercent,
          variance,
          achievement,
          notes: parsed.notes,
          reportName: parsed.reportName,
          photoUrl: parsed.photoUrl,
          createdById: user.id,
        },
        include: { project: true, workItem: true },
      });

      await syncDocumentAttachmentTx(tx, {
        projectId: parsed.projectId,
        attachmentValue: parsed.photoUrl || parsed.reportName,
        category: "Laporan Mingguan",
        docNumber: parsed.period,
        fileNameFallback: parsed.reportName || `Laporan ${parsed.period}`,
        uploadedById: user.id,
        uploadedBy: user.name,
      });

      const laterWeeklyLog =
        target.progressMode === "Weekly"
          ? await tx.progressLog.findFirst({
              where: {
                projectId: parsed.projectId,
                workItemId: parsed.workItemId,
                periodType: "WEEKLY",
                id: { not: log.id },
                logDate: { gt: log.logDate },
              },
              select: { id: true },
            })
          : null;

      const newOverallProgress = laterWeeklyLog
        ? await recalculateWorkItemProgressLogsTx(tx, parsed.projectId, parsed.workItemId)
        : await syncPhysicalWorkItemProgressTx(tx, parsed.projectId, parsed.workItemId);

      const refreshedLog = laterWeeklyLog
        ? (await tx.progressLog.findUnique({
            where: { id: log.id },
            include: { project: true, workItem: true },
          })) || log
        : log;

      return {
        log: refreshedLog,
        newOverallProgress,
        computedPercent: refreshedLog.progressPercent,
      } as const;
    });

    if ("error" in txResult) {
      return { success: false, error: txResult.error };
    }

    await recordServerAuditLog({
      action: "CREATE",
      entityType: "PROGRESS_LOG",
      entityId: txResult.log.id,
      entityTitle: `Laporan Mingguan ${parsed.period}`,
      projectId: txResult.log.projectId,
      projectName: txResult.log.project.name,
      afterData: {
        actualVolume: txResult.log.actualVolume,
        remainingVolume: txResult.log.remainingVolume,
        plannedProgress: parsed.plannedProgress,
        actualProgress: txResult.computedPercent,
        overallProgress: txResult.newOverallProgress,
      },
      notes: `Pencatatan evaluasi kurva-S mingguan (Rencana: ${parsed.plannedProgress}%, Realisasi: ${txResult.computedPercent}%) oleh ${user.name}`,
    });

    return {
      success: true,
      log: toPlainObject(txResult.log),
      newOverallProgress: txResult.newOverallProgress,
    };
  } catch (err: unknown) {
    console.error("Gagal mencatat laporan mingguan:", err);
    return {
      success: false,
      error: formatActionError(err, "Gagal mencatat laporan mingguan. Periksa isian Anda lalu coba lagi."),
    };
  }
}

export async function updateProgressLogAction(logId: string, rawInput: unknown) {
  try {
    const user = await requireRole(["ADMIN", "PIC"]);
    const parsed = UpdateProgressLogSchema.parse(rawInput);

    const existing = await db.progressLog.findUnique({
      where: { id: logId },
      include: {
        project: { select: { id: true, name: true, status: true, deletedAt: true } },
        workItem: { select: { id: true, name: true, progressMode: true } },
      },
    });
    if (!existing || existing.project.deletedAt) {
      return {
        success: false,
        error: "Log progres tidak ditemukan atau proyek berada di arsip terhapus. Muat ulang halaman lalu coba lagi.",
      };
    }
    const updateLockError = getProjectProgressMutationLockError(existing.project.status);
    if (updateLockError) {
      return { success: false, error: updateLockError };
    }
    await requireProjectManageAccess(user, existing.projectId);

    const txResult = await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM work_items WHERE id = ${existing.workItemId} FOR UPDATE`;
      const freshProject = await tx.project.findUnique({
        where: { id: existing.projectId },
        select: { status: true, deletedAt: true },
      });
      if (!freshProject || freshProject.deletedAt) {
        return {
          error: "Proyek tidak ditemukan atau sudah diarsipkan. Muat ulang halaman lalu coba lagi.",
        } as const;
      }
      const freshLockError = getProjectProgressMutationLockError(freshProject.status);
      if (freshLockError) {
        return { error: freshLockError } as const;
      }
      const nextActualVolume =
        parsed.actualVolume !== undefined
          ? existing.periodType === "WEEKLY" && existing.workItem.progressMode === "Daily"
            ? Number(existing.actualVolume)
            : Number(parsed.actualVolume)
          : undefined;

      const updatedLog = await tx.progressLog.update({
        where: { id: logId },
        data: {
          ...(parsed.logDate ? { logDate: new Date(parsed.logDate) } : {}),
          ...(parsed.activity !== undefined ? { activity: parsed.activity } : {}),
          ...(parsed.period !== undefined ? { period: parsed.period } : {}),
          ...(parsed.startDate ? { startDate: new Date(parsed.startDate) } : {}),
          ...(parsed.endDate
            ? { endDate: new Date(parsed.endDate), logDate: new Date(parsed.endDate) }
            : {}),
          ...(nextActualVolume !== undefined ? { actualVolume: nextActualVolume } : {}),
          ...(parsed.plannedProgress !== undefined
            ? { plannedProgress: parsed.plannedProgress }
            : {}),
          ...(parsed.manpower !== undefined ? { manpower: parsed.manpower } : {}),
          ...(parsed.weather !== undefined ? { weather: parsed.weather } : {}),
          ...(parsed.notes !== undefined ? { notes: parsed.notes } : {}),
          ...(parsed.photoName !== undefined ? { photoName: parsed.photoName } : {}),
          ...(parsed.photoUrl !== undefined ? { photoUrl: parsed.photoUrl } : {}),
          ...(parsed.reportName !== undefined ? { reportName: parsed.reportName } : {}),
        },
      });

      const docValue = parsed.photoUrl || parsed.photoName || parsed.reportName;
      if (docValue) {
        await syncDocumentAttachmentTx(tx, {
          projectId: existing.projectId,
          attachmentValue: docValue,
          category: existing.periodType === "WEEKLY" ? "Laporan Mingguan" : "Foto Progres Harian",
          docNumber: existing.period || existing.logDate.toISOString().slice(0, 10),
          fileNameFallback:
            parsed.photoName || parsed.reportName || `Lampiran Progres ${existing.workItem.name}`,
          uploadedById: user.id,
          uploadedBy: user.name,
        });
      }

      const newOverallProgress = await recalculateWorkItemProgressLogsTx(
        tx,
        existing.projectId,
        existing.workItemId
      );

      const refreshedLog = await tx.progressLog.findUnique({ where: { id: updatedLog.id } });
      return { log: refreshedLog || updatedLog, newOverallProgress } as const;
    });

    if ("error" in txResult) {
      return { success: false, error: txResult.error };
    }

    await recordServerAuditLog({
      action: "UPDATE",
      entityType: "PROGRESS_LOG",
      entityId: existing.id,
      entityTitle:
        existing.periodType === "WEEKLY"
          ? `Laporan Mingguan ${txResult.log.period || existing.period}`
          : `Log Harian - ${existing.workItem.name}`,
      projectId: existing.projectId,
      projectName: existing.project.name,
      beforeData: {
        actualVolume: existing.actualVolume,
        progressPercent: existing.progressPercent,
      },
      afterData: {
        actualVolume: txResult.log.actualVolume,
        progressPercent: txResult.log.progressPercent,
        overallProgress: txResult.newOverallProgress,
      },
      notes: `Log progres diperbarui oleh ${user.name}`,
    });

    return {
      success: true,
      log: toPlainObject(txResult.log),
      newOverallProgress: txResult.newOverallProgress,
    };
  } catch (err: unknown) {
    console.error("Gagal memperbarui log progres:", err);
    return {
      success: false,
      error: formatActionError(err, "Gagal memperbarui log progres. Periksa isian Anda lalu coba lagi."),
    };
  }
}

export async function deleteProgressLogAction(logId: string) {
  try {
    const user = await requireRole(["ADMIN", "PIC"]);

    const existing = await db.progressLog.findUnique({
      where: { id: logId },
      include: {
        project: { select: { id: true, name: true, status: true, deletedAt: true } },
        workItem: { select: { id: true, name: true } },
      },
    });
    if (!existing || existing.project.deletedAt) {
      return {
        success: false,
        error: "Log progres tidak ditemukan atau proyek berada di arsip terhapus. Muat ulang halaman lalu coba lagi.",
      };
    }
    const deleteLockError = getProjectProgressMutationLockError(existing.project.status);
    if (deleteLockError) {
      return { success: false, error: deleteLockError };
    }
    await requireProjectManageAccess(user, existing.projectId);

    const txResult = await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM work_items WHERE id = ${existing.workItemId} FOR UPDATE`;
      const freshProject = await tx.project.findUnique({
        where: { id: existing.projectId },
        select: { status: true, deletedAt: true },
      });
      if (!freshProject || freshProject.deletedAt) {
        return {
          error: "Proyek tidak ditemukan atau sudah diarsipkan. Muat ulang halaman lalu coba lagi.",
        } as const;
      }
      const freshLockError = getProjectProgressMutationLockError(freshProject.status);
      if (freshLockError) {
        return { error: freshLockError } as const;
      }
      await tx.progressLog.delete({ where: { id: logId } });
      const newOverallProgress = await recalculateWorkItemProgressLogsTx(
        tx,
        existing.projectId,
        existing.workItemId
      );
      return { newOverallProgress } as const;
    });

    if ("error" in txResult) {
      return { success: false, error: txResult.error };
    }

    const newOverallProgress = txResult.newOverallProgress;

    await recordServerAuditLog({
      action: "DELETE",
      entityType: "PROGRESS_LOG",
      entityId: existing.id,
      entityTitle:
        existing.periodType === "WEEKLY"
          ? `Laporan Mingguan ${existing.period}`
          : `Log Harian - ${existing.workItem.name}`,
      projectId: existing.projectId,
      projectName: existing.project.name,
      beforeData: {
        actualVolume: existing.actualVolume,
        progressPercent: existing.progressPercent,
      },
      afterData: { overallProgress: newOverallProgress },
      notes: `Log progres dihapus oleh ${user.name}`,
    });

    return { success: true, newOverallProgress };
  } catch (err: unknown) {
    console.error("Gagal menghapus log progres:", err);
    return {
      success: false,
      error: formatActionError(err, "Gagal menghapus log progres. Coba beberapa saat lagi."),
    };
  }
}
