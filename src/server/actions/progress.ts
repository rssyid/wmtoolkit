"use server";

import { db } from "@/server/db";
import { requireProjectManageAccess, requireRole } from "@/server/auth-guard";
import { recordServerAuditLog } from "@/server/audit";
import { formatActionError } from "@/server/errors";
import { toPlainObject } from "@/server/serialize";
import {
  CreateDailyProgressSchema,
  CreateWeeklyProgressSchema,
  UpdateProgressLogSchema,
} from "@/server/schemas";
import { safeRevalidatePath as revalidatePath } from "@/server/revalidate";
import { syncWorkItemAndProjectProgressTx } from "@/server/work-item-progress";
import { syncDocumentAttachmentTx } from "@/server/document-attachments";

type TxClient = Parameters<Parameters<typeof db.$transaction>[0]>[0];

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
 * Memastikan input realisasi hanya berlaku untuk pekerjaan fisik yang memiliki SPK aktif,
 * serta menghitung akumulasi volume terdahulu sesuai progressMode WBS (Daily vs Weekly)
 * agar tidak terjadi penghitungan ganda.
 */
async function resolveServerPhysicalTargetTx(
  tx: TxClient,
  projectId: string,
  workItemId: string,
  requestedSpkId?: string
): Promise<PhysicalTargetResolution> {
  const workItem = await tx.workItem.findFirst({
    where: { id: workItemId, projectId },
    select: { id: true, name: true, type: true, phase: true, progressMode: true },
  });

  if (!workItem) {
    return { ok: false, error: "Item pekerjaan (WBS) tidak ditemukan pada proyek ini." };
  }

  const isPhysical = workItem.type === "Physical" || workItem.phase === "Physical Execution";
  if (!isPhysical) {
    return {
      ok: false,
      error:
        "Input realisasi progres hanya berlaku untuk item pekerjaan fisik. Progres item material dihitung otomatis dari PO/GR/BAST.",
    };
  }

  let resolvedSpkId: string | undefined;
  let targetVolume = 0;
  let unit = "M3";

  if (requestedSpkId && requestedSpkId !== "none") {
    const explicitSpk = await tx.spk.findFirst({
      where: { id: requestedSpkId, projectId, deletedAt: null },
      select: { id: true, workItemId: true, status: true, targetVolume: true, unit: true },
    });
    if (!explicitSpk) {
      return { ok: false, error: "SPK yang dipilih tidak ditemukan pada proyek ini." };
    }
    if (explicitSpk.workItemId && explicitSpk.workItemId !== workItemId) {
      return {
        ok: false,
        error: "Kontrak SPK yang dipilih tidak terikat pada item pekerjaan fisik ini.",
      };
    }
    if (explicitSpk.status !== "ACTIVE") {
      return {
        ok: false,
        error: "Progres fisik hanya dapat dicatat pada SPK dengan status Aktif (ACTIVE).",
      };
    }
    if ((explicitSpk.targetVolume ?? 0) > 0) {
      resolvedSpkId = explicitSpk.id;
      targetVolume = Number(explicitSpk.targetVolume);
      unit = explicitSpk.unit?.trim() || "M3";
    }
  }

  if (targetVolume <= 0) {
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

  if (targetVolume <= 0) {
    return {
      ok: false,
      error:
        "Item pekerjaan fisik belum memiliki SPK berstatus Aktif (ACTIVE) dengan target volume. Terbitkan atau aktifkan SPK terlebih dahulu.",
    };
  }

  const normalizedMode: "Daily" | "Weekly" =
    workItem.progressMode === "Weekly" ? "Weekly" : "Daily";
  const authoritativePeriodType = normalizedMode === "Weekly" ? "WEEKLY" : "DAILY";

  const existingLogs = await tx.progressLog.findMany({
    where: { projectId, workItemId, periodType: authoritativePeriodType },
    select: { spkId: true, actualVolume: true },
  });

  const priorRealizedVolume = existingLogs
    .filter((row) => (!resolvedSpkId ? true : !row.spkId || row.spkId === resolvedSpkId))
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
 * Menghitung ulang seluruh cumulativeVolume, remainingVolume, progressPercent,
 * dan progres WBS/proyek setelah log progres diubah atau dihapus.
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

  let runningCumulative = 0;
  let latestPercent = 0;

  for (const row of authoritativeLogs) {
    const targetVol = Number(row.targetVolume || 0);
    runningCumulative = Math.round((runningCumulative + Number(row.actualVolume || 0)) * 1000) / 1000;
    const remaining = Math.max(0, Math.round((targetVol - runningCumulative) * 1000) / 1000);
    const pct =
      targetVol > 0
        ? Math.min(100, Math.max(0, Math.round((runningCumulative / targetVol) * 100)))
        : 0;
    latestPercent = pct;

    const plannedPct = Number(row.plannedProgress || 0);
    const variance = row.periodType === "WEEKLY" ? pct - plannedPct : row.variance;
    const achievement =
      row.periodType === "WEEKLY"
        ? plannedPct > 0
          ? Math.round((pct / plannedPct) * 100)
          : 100
        : row.achievement;

    await tx.progressLog.update({
      where: { id: row.id },
      data: {
        cumulativeVolume: runningCumulative,
        remainingVolume: remaining,
        progressPercent: pct,
        ...(row.periodType === "WEEKLY"
          ? { actualProgress: pct, variance, achievement }
          : {}),
      },
    });
  }

  if (!isWeeklyMode) {
    const weeklySummaries = allLogs.filter((l) => l.periodType === "WEEKLY");
    const dailyLogs = allLogs.filter((l) => l.periodType === "DAILY");
    for (const w of weeklySummaries) {
      const wStart = w.startDate ? new Date(w.startDate).getTime() : new Date(w.logDate).getTime();
      const wEnd = w.endDate ? new Date(w.endDate).getTime() : new Date(w.logDate).getTime();

      const periodDailyVol = dailyLogs
        .filter((d) => {
          const ms = new Date(d.logDate).getTime();
          return ms >= wStart && ms <= wEnd;
        })
        .reduce((s, d) => s + Number(d.actualVolume || 0), 0);

      const cumDailyUpToEnd = dailyLogs
        .filter((d) => new Date(d.logDate).getTime() <= wEnd)
        .reduce((s, d) => s + Number(d.actualVolume || 0), 0);

      const targetVol = Number(w.targetVolume || 0);
      const remaining = Math.max(0, Math.round((targetVol - cumDailyUpToEnd) * 1000) / 1000);
      const pct =
        targetVol > 0
          ? Math.min(100, Math.max(0, Math.round((cumDailyUpToEnd / targetVol) * 100)))
          : 0;
      const plannedPct = Number(w.plannedProgress || 0);
      const variance = pct - plannedPct;
      const achievement = plannedPct > 0 ? Math.round((pct / plannedPct) * 100) : 100;

      await tx.progressLog.update({
        where: { id: w.id },
        data: {
          actualVolume: Math.round(periodDailyVol * 1000) / 1000,
          cumulativeVolume: Math.round(cumDailyUpToEnd * 1000) / 1000,
          remainingVolume: remaining,
          progressPercent: pct,
          actualProgress: pct,
          variance,
          achievement,
        },
      });
    }
  }

  return syncWorkItemAndProjectProgressTx(tx, projectId, workItemId, latestPercent, {
    forceStatus: authoritativeLogs.length === 0 ? "PLANNED" : undefined,
  });
}

export async function addDailyProgressAction(rawInput: unknown) {
  try {
    const user = await requireRole(["ADMIN", "PIC"]);
    const parsed = CreateDailyProgressSchema.parse(rawInput);

    const projectAccess = await requireProjectManageAccess(user, parsed.projectId);
    if (!projectAccess || projectAccess.deletedAt) {
      return { success: false, error: "Proyek tidak ditemukan atau sudah diarsipkan." };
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
            "Item pekerjaan ini menggunakan mode Pelaporan Mingguan. Catat realisasi melalui Laporan Mingguan.",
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

      const laterDailyLog = await tx.progressLog.findFirst({
        where: {
          projectId: parsed.projectId,
          workItemId: parsed.workItemId,
          periodType: "DAILY",
          id: { not: log.id },
          logDate: { gt: log.logDate },
        },
        select: { id: true },
      });

      const newOverallProgress = laterDailyLog
        ? await recalculateWorkItemProgressLogsTx(tx, parsed.projectId, parsed.workItemId)
        : await syncWorkItemAndProjectProgressTx(
            tx,
            parsed.projectId,
            parsed.workItemId,
            computedPercent
          );

      const refreshedLog = laterDailyLog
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

    revalidatePath(`/workspace/${txResult.log.projectId}/execution`);
    revalidatePath(`/workspace/${txResult.log.projectId}`);
    revalidatePath("/dashboard");
    return {
      success: true,
      log: toPlainObject(txResult.log),
      newOverallProgress: txResult.newOverallProgress,
    };
  } catch (err: unknown) {
    console.error("Gagal mencatat progres harian:", err);
    return { success: false, error: formatActionError(err, "Gagal mencatat progres harian.") };
  }
}

export async function addWeeklyProgressAction(rawInput: unknown) {
  try {
    const user = await requireRole(["ADMIN", "PIC"]);
    const parsed = CreateWeeklyProgressSchema.parse(rawInput);

    const projectAccess = await requireProjectManageAccess(user, parsed.projectId);
    if (!projectAccess || projectAccess.deletedAt) {
      return { success: false, error: "Proyek tidak ditemukan atau sudah diarsipkan." };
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

      let storedActualVolume = parsed.actualVolume;
      let cumulativeVolume =
        Math.round((target.priorRealizedVolume + parsed.actualVolume) * 1000) / 1000;

      if (target.progressMode === "Daily") {
        // WBS mode Daily: laporan mingguan menjadi ringkasan deviasi Kurva-S dan tidak menambah volume ganda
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
          .filter((row) => (!target.spkId ? true : !row.spkId || row.spkId === target.spkId))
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
        : await syncWorkItemAndProjectProgressTx(
            tx,
            parsed.projectId,
            parsed.workItemId,
            computedPercent
          );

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

    revalidatePath(`/workspace/${txResult.log.projectId}/execution`);
    revalidatePath(`/workspace/${txResult.log.projectId}`);
    revalidatePath("/dashboard");
    return {
      success: true,
      log: toPlainObject(txResult.log),
      newOverallProgress: txResult.newOverallProgress,
    };
  } catch (err: unknown) {
    console.error("Gagal mencatat laporan mingguan:", err);
    return { success: false, error: formatActionError(err, "Gagal mencatat laporan mingguan.") };
  }
}

export async function updateProgressLogAction(logId: string, rawInput: unknown) {
  try {
    const user = await requireRole(["ADMIN", "PIC"]);
    const parsed = UpdateProgressLogSchema.parse(rawInput);

    const existing = await db.progressLog.findUnique({
      where: { id: logId },
      include: { project: { select: { id: true, name: true, deletedAt: true } }, workItem: { select: { id: true, name: true, progressMode: true } } },
    });
    if (!existing || existing.project.deletedAt) {
      return { success: false, error: "Log progres tidak ditemukan atau proyek berada dalam arsip terhapus." };
    }
    await requireProjectManageAccess(user, existing.projectId);

    const txResult = await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM work_items WHERE id = ${existing.workItemId} FOR UPDATE`;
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
      return { log: refreshedLog || updatedLog, newOverallProgress };
    });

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

    revalidatePath(`/workspace/${existing.projectId}/execution`);
    revalidatePath(`/workspace/${existing.projectId}`);
    revalidatePath("/dashboard");
    return {
      success: true,
      log: toPlainObject(txResult.log),
      newOverallProgress: txResult.newOverallProgress,
    };
  } catch (err: unknown) {
    console.error("Gagal memperbarui log progres:", err);
    return { success: false, error: formatActionError(err, "Gagal memperbarui log progres.") };
  }
}

export async function deleteProgressLogAction(logId: string) {
  try {
    const user = await requireRole(["ADMIN", "PIC"]);

    const existing = await db.progressLog.findUnique({
      where: { id: logId },
      include: { project: { select: { id: true, name: true, deletedAt: true } }, workItem: { select: { id: true, name: true } } },
    });
    if (!existing || existing.project.deletedAt) {
      return { success: false, error: "Log progres tidak ditemukan atau proyek berada dalam arsip terhapus." };
    }
    await requireProjectManageAccess(user, existing.projectId);

    const newOverallProgress = await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM work_items WHERE id = ${existing.workItemId} FOR UPDATE`;
      await tx.progressLog.delete({ where: { id: logId } });
      return recalculateWorkItemProgressLogsTx(tx, existing.projectId, existing.workItemId);
    });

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

    revalidatePath(`/workspace/${existing.projectId}/execution`);
    revalidatePath(`/workspace/${existing.projectId}`);
    revalidatePath("/dashboard");
    return { success: true, newOverallProgress };
  } catch (err: unknown) {
    console.error("Gagal menghapus log progres:", err);
    return { success: false, error: formatActionError(err, "Gagal menghapus log progres.") };
  }
}
