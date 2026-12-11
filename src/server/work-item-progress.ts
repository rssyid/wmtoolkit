import type { db } from "@/server/db";
import { computeAggregatedWorkItemProgress } from "@/lib/work-item-progress-utils";

type TxClient = Parameters<Parameters<typeof db.$transaction>[0]>[0];

/**
 * Menghitung progres agregat proyek (0-100) dari daftar WorkItem.
 * Bila total bobot eksplisit <= 0, setiap WorkItem diberi bobot setara (1 / jumlah item)
 * agar hasilnya selaras dengan Kurva-S dan Weekly Report.
 */
export function computeWeightedProjectProgress(
  workItems: ReadonlyArray<{ progress: number; weight: number | null }>
): number {
  if (workItems.length === 0) return 0;

  const totalWeight = workItems.reduce((acc, w) => acc + Math.max(0, w.weight || 0), 0);
  const weightedProgress =
    totalWeight > 0
      ? workItems.reduce(
          (acc, w) => acc + ((w.progress || 0) * Math.max(0, w.weight || 0)) / totalWeight,
          0
        )
      : workItems.reduce((acc, w) => acc + (w.progress || 0), 0) / workItems.length;

  return Math.max(0, Math.min(100, Math.round(weightedProgress)));
}

/**
 * Menghitung ulang progres agregat Proyek dari seluruh WorkItem tanpa mengubah progres individual WorkItem.
 */
export async function recalculateProjectProgressTx(
  tx: TxClient,
  projectId: string
): Promise<number> {
  if (typeof tx.$queryRaw === "function") {
    await tx.$queryRaw`SELECT id FROM projects WHERE id = ${projectId} FOR UPDATE`;
  }

  const [project, allWorkItems] = await Promise.all([
    tx.project.findUnique({
      where: { id: projectId },
      select: { status: true, actualStartDate: true, progressPercent: true },
    }),
    tx.workItem.findMany({
      where: { projectId },
    }),
  ]);

  if (project?.status === "COMPLETED" || project?.status === "CANCELLED") {
    return Number(project.progressPercent ?? (project.status === "COMPLETED" ? 100 : 0));
  }

  const overallProgress = computeWeightedProjectProgress(allWorkItems);

  const hasAnyActiveItem = allWorkItems.some(
    (w) => w.status === "IN_PROGRESS" || w.status === "COMPLETED" || w.progress > 0
  );

  let nextProjectStatus = project?.status ?? "PLANNED";
  if (nextProjectStatus === "PLANNED" && (overallProgress > 0 || hasAnyActiveItem)) {
    nextProjectStatus = "IN_PROGRESS";
  }

  await tx.project.update({
    where: { id: projectId },
    data: {
      progressPercent: overallProgress,
      status: nextProjectStatus,
      ...(nextProjectStatus === "IN_PROGRESS" && !project?.actualStartDate
        ? { actualStartDate: new Date() }
        : {}),
    },
  });

  return overallProgress;
}

/**
 * Memperbarui progres serta status WorkItem dan menghitung ulang progres agregat Proyek.
 * Dipakai bersama oleh modul Progres Lapangan, Pengadaan Barang (GR/BAST), dan Jasa (SPK).
 */
export async function syncWorkItemAndProjectProgressTx(
  tx: TxClient,
  projectId: string,
  workItemId: string,
  nextWorkItemProgress: number,
  options?: {
    forceStatus?: "PLANNED" | "IN_PROGRESS" | "COMPLETED";
    skipWorkItemUpdate?: boolean;
  }
): Promise<number> {
  if (!options?.skipWorkItemUpdate) {
    const clampedProgress = Math.max(0, Math.min(100, Math.round(nextWorkItemProgress)));
    const nextStatus =
      clampedProgress >= 100
        ? "COMPLETED"
        : clampedProgress > 0
        ? "IN_PROGRESS"
        : options?.forceStatus ?? "PLANNED";

    await tx.workItem.update({
      where: { id: workItemId },
      data: {
        progress: clampedProgress,
        status: nextStatus,
      },
    });
  }

  return recalculateProjectProgressTx(tx, projectId);
}

/**
 * Menyinkronkan progres WorkItem fisik berdasarkan agregasi seluruh SPK aktif/selesai
 * dan log progres otoritatif (serta USPK Swakelola bila tanpa SPK).
 * Mencegah satu SPK yang ditutup memaksa WBS 100% saat masih ada SPK aktif lain.
 */
export async function syncPhysicalWorkItemProgressTx(
  tx: TxClient,
  projectId: string,
  workItemId: string
): Promise<number> {
  const workItem = await tx.workItem.findUnique({
    where: { id: workItemId },
    select: { id: true, progressMode: true },
  });
  if (!workItem) {
    return recalculateProjectProgressTx(tx, projectId);
  }

  const authoritativePeriodType = workItem.progressMode === "Weekly" ? "WEEKLY" : "DAILY";

  const [spks, logs, uspks] = await Promise.all([
    tx.spk.findMany({
      where: {
        projectId,
        workItemId,
        deletedAt: null,
      },
      select: { id: true, status: true, targetVolume: true, deletedAt: true },
    }),
    tx.progressLog.findMany({
      where: {
        projectId,
        workItemId,
        periodType: authoritativePeriodType,
      },
      select: {
        spkId: true,
        actualVolume: true,
        targetVolume: true,
        progressPercent: true,
        actualProgress: true,
      },
    }),
    tx.uspk.findMany({
      where: {
        projectId,
        workItemId,
        deletedAt: null,
        status: { not: "REJECTED" },
        targetVolume: { gt: 0 },
      },
      select: { targetVolume: true, status: true, createdAt: true },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  const fallbackTargetVolume = uspks.length > 0 ? Number(uspks[0].targetVolume || 0) : 0;

  const aggregatedProgress = computeAggregatedWorkItemProgress({
    spks,
    logs,
    fallbackTargetVolume,
    treatClosedSpkAsFull: true,
  });

  const hasExecutingSpk = spks.some((s) => s.status === "ACTIVE" || s.status === "CLOSED");
  const forceStatus: "PLANNED" | "IN_PROGRESS" | undefined =
    aggregatedProgress === 0
      ? hasExecutingSpk || logs.length > 0
        ? "IN_PROGRESS"
        : "PLANNED"
      : undefined;

  return syncWorkItemAndProjectProgressTx(tx, projectId, workItemId, aggregatedProgress, {
    forceStatus,
  });
}

/**
 * Menyinkronkan progres WorkItem material berdasarkan seluruh PO aktif terkait.
 * PO berstatus DRAFT dan CANCELLED dikecualikan agar tidak menurunkan rata-rata progres PO yang sedang berjalan.
 * Hanya menimpa progres bila item bertipe Material atau belum memiliki log progres fisik.
 */
export async function syncMaterialWorkItemFromPosTx(
  tx: TxClient,
  projectId: string,
  workItemId: string
): Promise<number | null> {
  const [workItem, progressLogCount, activePos] = await Promise.all([
    tx.workItem.findUnique({ where: { id: workItemId } }),
    tx.progressLog.count({ where: { workItemId } }),
    tx.purchaseOrder.findMany({
      where: {
        projectId,
        workItemId,
        deletedAt: null,
        status: { notIn: ["CANCELLED", "DRAFT"] },
      },
      select: { status: true, receiptProgressPercent: true },
    }),
  ]);

  if (!workItem) return null;
  if (workItem.type !== "Material" && progressLogCount > 0) return null;

  if (activePos.length === 0) {
    return syncWorkItemAndProjectProgressTx(tx, projectId, workItemId, 0, {
      forceStatus: "PLANNED",
    });
  }

  const poProgressList = activePos.map((po) =>
    po.status === "CLOSED" ? Math.max(po.receiptProgressPercent, 100) : po.receiptProgressPercent
  );
  const avgProgress = Math.round(
    poProgressList.reduce((sum, val) => sum + val, 0) / poProgressList.length
  );
  const hasReleasedOrActivePo = activePos.some(
    (po) => po.status === "RELEASED" || po.status === "CLOSED" || po.receiptProgressPercent > 0
  );

  return syncWorkItemAndProjectProgressTx(tx, projectId, workItemId, avgProgress, {
    forceStatus: hasReleasedOrActivePo ? "IN_PROGRESS" : "PLANNED",
  });
}
