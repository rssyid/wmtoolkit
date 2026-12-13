import { canAccessCompany, type AccessControlUser } from "@/lib/access-control";
import { db } from "@/server/db";
import {
  cleanupProjectStorageObjectsTx,
  type StorageCleanupHandle,
} from "@/server/document-attachments";
import { UserFacingError } from "@/server/errors";

export type PrismaTx = Parameters<Parameters<typeof db.$transaction>[0]>[0];

export function toProjectStatusEnum(
  status?: string
): "PLANNED" | "IN_PROGRESS" | "ON_HOLD" | "COMPLETED" | "CANCELLED" {
  switch (status) {
    case "In Progress":
    case "IN_PROGRESS":
      return "IN_PROGRESS";
    case "On Hold":
    case "ON_HOLD":
      return "ON_HOLD";
    case "Completed":
    case "COMPLETED":
      return "COMPLETED";
    case "Cancelled":
    case "CANCELLED":
      return "CANCELLED";
    default:
      return "PLANNED";
  }
}

export function toAfceStatusEnum(status?: string): "DRAFT" | "PENDING_APPROVAL" {
  switch (status) {
    case "Draft":
    case "DRAFT":
      return "DRAFT";
    default:
      return "PENDING_APPROVAL";
  }
}

export function toNullableDate(val?: string | null): Date | null {
  if (!val || !val.trim()) return null;
  const parsedDate = new Date(val);
  return Number.isNaN(parsedDate.getTime()) ? null : parsedDate;
}

export function roundCurrency(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 100) / 100;
}

export function isProjectClosedOrCancelled(status?: string | null): boolean {
  return status === "COMPLETED" || status === "CANCELLED";
}

/**
 * Memeriksa apakah suatu item pekerjaan (WBS) sudah terikat transaksi eksekusi
 * (PO aktif non-cancelled, SPK non-arsip, atau log progres fisik).
 */
export async function isWorkItemBoundToExecutionTx(
  tx: PrismaTx,
  workItemId: string
): Promise<boolean> {
  const [activePoCount, activeSpkCount, progressLogCount] = await Promise.all([
    tx.purchaseOrder.count({
      where: {
        workItemId,
        deletedAt: null,
        status: { not: "CANCELLED" },
      },
    }),
    tx.spk.count({
      where: {
        workItemId,
        deletedAt: null,
      },
    }),
    tx.progressLog.count({
      where: { workItemId },
    }),
  ]);

  return activePoCount > 0 || activeSpkCount > 0 || progressLogCount > 0;
}

/**
 * Mengembalikan himpunan ID WorkItem yang sudah terikat transaksi eksekusi
 * (PO aktif non-cancelled, SPK non-arsip, atau log progres) secara batch.
 */
export async function getBoundWorkItemIdsTx(
  tx: PrismaTx,
  workItemIds: string[]
): Promise<Set<string>> {
  const uniqueIds = Array.from(new Set(workItemIds.map((id) => id.trim()).filter(Boolean)));
  if (uniqueIds.length === 0) return new Set();

  const [poRows, spkRows, logRows] = await Promise.all([
    tx.purchaseOrder.findMany({
      where: {
        workItemId: { in: uniqueIds },
        deletedAt: null,
        status: { not: "CANCELLED" },
      },
      select: { workItemId: true },
    }),
    tx.spk.findMany({
      where: {
        workItemId: { in: uniqueIds },
        deletedAt: null,
      },
      select: { workItemId: true },
    }),
    tx.progressLog.findMany({
      where: { workItemId: { in: uniqueIds } },
      select: { workItemId: true },
    }),
  ]);

  const bound = new Set<string>();
  for (const row of poRows) {
    if (row.workItemId) bound.add(row.workItemId);
  }
  for (const row of spkRows) {
    if (row.workItemId) bound.add(row.workItemId);
  }
  for (const row of logRows) {
    if (row.workItemId) bound.add(row.workItemId);
  }
  return bound;
}

/**
 * Menghapus satu atau banyak proyek beserta seluruh relasi anak dan registri `storage_objects`
 * secara batch di dalam transaksi, lalu mengembalikan handle pembersihan berkas fisik pasca-commit.
 */
export async function cascadeDeleteProjectsTx(
  tx: PrismaTx,
  projectIds: string[]
): Promise<StorageCleanupHandle> {
  const uniqueIds = Array.from(new Set(projectIds.map((id) => id.trim()).filter(Boolean)));
  if (uniqueIds.length === 0) {
    return {
      fileIds: [],
      deletePhysicalFiles: async () => ({ deletedCount: 0, failedFileIds: [] }),
    };
  }

  // Kumpulkan & hapus registri storage_objects SEBELUM project dihapus (FK onDelete: SetNull)
  const storageCleanup = await cleanupProjectStorageObjectsTx(tx, uniqueIds);

  await tx.progressLog.deleteMany({ where: { projectId: { in: uniqueIds } } });

  const projectPos = await tx.purchaseOrder.findMany({
    where: { projectId: { in: uniqueIds } },
    select: { id: true },
  });
  const poIds = projectPos.map((p: { id: string }) => p.id);
  if (poIds.length > 0) {
    await tx.goodsHandover.deleteMany({ where: { poId: { in: poIds } } });
    await tx.goodsReceipt.deleteMany({ where: { poId: { in: poIds } } });
    await tx.poItem.deleteMany({ where: { poId: { in: poIds } } });
  }
  await tx.goodsHandover.deleteMany({ where: { projectId: { in: uniqueIds } } });
  await tx.purchaseOrder.deleteMany({ where: { projectId: { in: uniqueIds } } });

  const projectPrs = await tx.purchaseRequisition.findMany({
    where: { projectId: { in: uniqueIds } },
    select: { id: true },
  });
  const prIds = projectPrs.map((p: { id: string }) => p.id);
  if (prIds.length > 0) {
    await tx.vendorEvaluation.deleteMany({ where: { prId: { in: prIds } } });
  }
  await tx.purchaseRequisition.deleteMany({ where: { projectId: { in: uniqueIds } } });

  await tx.serviceHandover.deleteMany({ where: { projectId: { in: uniqueIds } } });

  const projectUspks = await tx.uspk.findMany({
    where: { projectId: { in: uniqueIds } },
    select: { id: true },
  });
  const uspkIds = projectUspks.map((u: { id: string }) => u.id);
  if (uspkIds.length > 0) {
    await tx.spk.deleteMany({ where: { uspkId: { in: uspkIds } } });
    await tx.technicalEvaluation.deleteMany({ where: { uspkId: { in: uspkIds } } });
  }
  await tx.spk.deleteMany({ where: { projectId: { in: uniqueIds } } });
  await tx.uspk.deleteMany({ where: { projectId: { in: uniqueIds } } });

  const projectAfces = await tx.afce.findMany({
    where: { projectId: { in: uniqueIds } },
    select: { id: true },
  });
  const afceIds = projectAfces.map((a: { id: string }) => a.id);
  if (afceIds.length > 0) {
    await tx.afceApprovalRecord.deleteMany({ where: { afceId: { in: afceIds } } });
    await tx.afceApprovalLevel.deleteMany({ where: { afceId: { in: afceIds } } });
  }
  await tx.afce.deleteMany({ where: { projectId: { in: uniqueIds } } });

  await tx.scheduleRevision.deleteMany({ where: { projectId: { in: uniqueIds } } });
  await tx.boqItem.deleteMany({ where: { projectId: { in: uniqueIds } } });
  await tx.workItem.deleteMany({ where: { projectId: { in: uniqueIds } } });
  await tx.projectAttachment.deleteMany({ where: { projectId: { in: uniqueIds } } });
  await tx.projectComment.deleteMany({ where: { projectId: { in: uniqueIds } } });
  await tx.notification.deleteMany({ where: { projectId: { in: uniqueIds } } });
  await tx.project.deleteMany({ where: { id: { in: uniqueIds } } });

  return storageCleanup;
}

export async function cascadeDeleteSingleProject(
  tx: PrismaTx,
  projectId: string
): Promise<StorageCleanupHandle> {
  return cascadeDeleteProjectsTx(tx, [projectId]);
}

/**
 * Memvalidasi bahwa `locationId` pada item WBS terdaftar di `estate_locations`,
 * berada pada perusahaan (PT) yang sama dengan proyek, dan dapat diakses oleh pengguna.
 */
export async function validateWorkItemLocationTx(params: {
  tx: PrismaTx;
  user: AccessControlUser;
  locationId: string | null | undefined;
  projectCompanyId: string | null | undefined;
}): Promise<void> {
  const trimmedLocationId = params.locationId?.trim();
  if (!trimmedLocationId) {
    return;
  }

  const loc = await params.tx.estateLocation.findUnique({
    where: { id: trimmedLocationId },
    select: { id: true, companyId: true },
  });
  if (!loc) {
    throw new UserFacingError(
      "Lokasi kebun (UO) yang dipilih tidak ditemukan. Muat ulang halaman lalu pilih ulang."
    );
  }

  const normalizedProjectCompanyId = params.projectCompanyId?.trim() || null;
  const normalizedLocationCompanyId = loc.companyId?.trim() || null;
  if (
    !normalizedProjectCompanyId ||
    !normalizedLocationCompanyId ||
    normalizedLocationCompanyId !== normalizedProjectCompanyId
  ) {
    throw new UserFacingError(
      "Lokasi kebun (UO) yang dipilih tidak sesuai dengan perusahaan (PT) proyek. Pilih lokasi kebun dalam perusahaan (PT) yang sama."
    );
  }

  if (!canAccessCompany(params.user, normalizedLocationCompanyId)) {
    throw new UserFacingError(
      "Akun Anda belum memiliki akses ke perusahaan (PT) dari lokasi kebun yang dipilih. Hubungi Admin untuk meminta penambahan akses."
    );
  }
}
