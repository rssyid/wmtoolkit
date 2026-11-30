"use server";

import { db } from "@/server/db";
import { requireRole } from "@/server/auth-guard";
import { recordServerAuditLog } from "@/server/audit";
import { formatActionError } from "@/server/errors";
import { toPlainObject } from "@/server/serialize";
import { CreateDailyProgressSchema, CreateWeeklyProgressSchema } from "@/server/schemas";
import { safeRevalidatePath as revalidatePath } from "@/server/revalidate";
import { syncWorkItemAndProjectProgressTx } from "@/server/work-item-progress";

type TxClient = Parameters<Parameters<typeof db.$transaction>[0]>[0];

type PhysicalTargetResolution =
  | {
      ok: true;
      workItemName: string;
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
 * Memastikan input realisasi hanya berlaku untuk pekerjaan fisik yang sudah memiliki target volume di USPK/SPK,
 * serta menghitung akumulasi volume terdahulu dari gabungan log Harian & Mingguan secara otoritatif.
 */
async function resolveServerPhysicalTargetTx(
  tx: TxClient,
  projectId: string,
  workItemId: string,
  requestedSpkId?: string
): Promise<PhysicalTargetResolution> {
  const workItem = await tx.workItem.findFirst({
    where: { id: workItemId, projectId },
    select: { id: true, name: true, type: true, phase: true },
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
      select: { id: true, workItemId: true, targetVolume: true, unit: true },
    });
    if (explicitSpk && explicitSpk.workItemId && explicitSpk.workItemId !== workItemId) {
      return {
        ok: false,
        error: "Kontrak SPK yang dipilih tidak terikat pada item pekerjaan fisik ini.",
      };
    }
    if (explicitSpk && (explicitSpk.targetVolume ?? 0) > 0) {
      resolvedSpkId = explicitSpk.id;
      targetVolume = Number(explicitSpk.targetVolume);
      unit = explicitSpk.unit?.trim() || "M3";
    }
  }

  if (targetVolume <= 0) {
    const activeSpks = await tx.spk.findMany({
      where: { projectId, workItemId, deletedAt: null },
      orderBy: { createdAt: "desc" },
      select: { id: true, status: true, targetVolume: true, unit: true },
    });
    const matchedSpk =
      activeSpks.find((s) => s.status === "ACTIVE" && (s.targetVolume ?? 0) > 0) ||
      activeSpks.find((s) => (s.targetVolume ?? 0) > 0);
    if (matchedSpk && (matchedSpk.targetVolume ?? 0) > 0) {
      resolvedSpkId = matchedSpk.id;
      targetVolume = Number(matchedSpk.targetVolume);
      unit = matchedSpk.unit?.trim() || "M3";
    }
  }

  if (targetVolume <= 0) {
    const activeUspks = await tx.uspk.findMany({
      where: { projectId, workItemId, deletedAt: null, status: { not: "REJECTED" } },
      orderBy: { createdAt: "desc" },
      select: { id: true, status: true, targetVolume: true, unit: true },
    });
    const matchedUspk =
      activeUspks.find((u) => u.status === "APPROVED" && (u.targetVolume ?? 0) > 0) ||
      activeUspks.find((u) => (u.targetVolume ?? 0) > 0);
    if (matchedUspk && (matchedUspk.targetVolume ?? 0) > 0) {
      targetVolume = Number(matchedUspk.targetVolume);
      unit = matchedUspk.unit?.trim() || "M3";
    }
  }

  if (targetVolume <= 0) {
    return {
      ok: false,
      error:
        "Item pekerjaan fisik belum memiliki target volume pada USPK atau SPK. Buat USPK/SPK terlebih dahulu.",
    };
  }

  const existingLogs = await tx.progressLog.findMany({
    where: { projectId, workItemId },
    select: { spkId: true, actualVolume: true },
  });

  const priorRealizedVolume = existingLogs
    .filter((row) => (!resolvedSpkId ? true : !row.spkId || row.spkId === resolvedSpkId))
    .reduce((sum, row) => sum + Number(row.actualVolume || 0), 0);

  return {
    ok: true,
    workItemName: workItem.name,
    spkId: resolvedSpkId,
    targetVolume,
    unit,
    priorRealizedVolume,
  };
}

export async function addDailyProgressAction(rawInput: unknown) {
  try {
    const user = await requireRole(["ADMIN", "PIC"]);
    const parsed = CreateDailyProgressSchema.parse(rawInput);

    const txResult = await db.$transaction(async (tx) => {
      const target = await resolveServerPhysicalTargetTx(
        tx,
        parsed.projectId,
        parsed.workItemId,
        parsed.spkId
      );
      if (!target.ok) {
        return { error: target.error } as const;
      }

      const cumulativeVolume = target.priorRealizedVolume + parsed.actualVolume;
      const remainingVolume = Math.max(0, target.targetVolume - cumulativeVolume);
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

      const newOverallProgress = await syncWorkItemAndProjectProgressTx(
        tx,
        parsed.projectId,
        parsed.workItemId,
        computedPercent
      );

      return { log, newOverallProgress, computedPercent } as const;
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

    const txResult = await db.$transaction(async (tx) => {
      const target = await resolveServerPhysicalTargetTx(
        tx,
        parsed.projectId,
        parsed.workItemId,
        parsed.spkId
      );
      if (!target.ok) {
        return { error: target.error } as const;
      }

      const cumulativeVolume = target.priorRealizedVolume + parsed.actualVolume;
      const remainingVolume = Math.max(0, target.targetVolume - cumulativeVolume);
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
          actualVolume: parsed.actualVolume,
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
          createdById: user.id,
        },
        include: { project: true, workItem: true },
      });

      const newOverallProgress = await syncWorkItemAndProjectProgressTx(
        tx,
        parsed.projectId,
        parsed.workItemId,
        computedPercent
      );

      return { log, newOverallProgress, computedPercent } as const;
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
