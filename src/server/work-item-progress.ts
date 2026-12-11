import type { db } from "@/server/db";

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
  const [project, allWorkItems] = await Promise.all([
    tx.project.findUnique({
      where: { id: projectId },
      select: { status: true, actualStartDate: true },
    }),
    tx.workItem.findMany({
      where: { projectId },
    }),
  ]);

  const overallProgress = computeWeightedProjectProgress(allWorkItems);

  const hasAnyActiveItem = allWorkItems.some(
    (w) => w.status === "IN_PROGRESS" || w.status === "COMPLETED" || w.progress > 0
  );

  let nextProjectStatus = project?.status ?? "PLANNED";
  if (
    nextProjectStatus !== "ON_HOLD" &&
    nextProjectStatus !== "CANCELLED" &&
    nextProjectStatus !== "COMPLETED" &&
    (overallProgress > 0 || hasAnyActiveItem) &&
    nextProjectStatus === "PLANNED"
  ) {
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
 * Menyinkronkan progres WorkItem material berdasarkan seluruh PO aktif terkait.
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
        status: { not: "CANCELLED" },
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
