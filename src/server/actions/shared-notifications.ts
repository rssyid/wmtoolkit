import { canAccessCompany } from "@/lib/access-control";
import type { db } from "@/server/db";
import {
  createTargetedNotificationsTx,
  type TargetedNotificationParams,
} from "@/server/notifications";

export type NotificationTxClient = Parameters<Parameters<typeof db.$transaction>[0]>[0];

/**
 * Mengambil daftar ID pengguna Approver aktif yang memiliki akses ke perusahaan proyek.
 */
export async function resolveProjectApproverUserIdsTx(
  tx: NotificationTxClient,
  project: { companyId?: string | null; locationId?: string | null },
  excludeUserId?: string
): Promise<string[]> {
  if (!tx.user || typeof tx.user.findMany !== "function") {
    return [];
  }

  let companyId = project.companyId ?? null;
  if (
    !companyId &&
    project.locationId &&
    tx.estateLocation &&
    typeof tx.estateLocation.findUnique === "function"
  ) {
    const loc = await tx.estateLocation.findUnique({
      where: { id: project.locationId },
      select: { companyId: true },
    });
    companyId = loc?.companyId ?? null;
  }

  if (!companyId) return [];

  const approvers = await tx.user.findMany({
    where: { role: "APPROVER", isActive: true },
    select: { id: true, role: true, assignedCompanyIds: true },
  });

  return approvers
    .filter((approver) => canAccessCompany(approver, companyId))
    .map((approver) => approver.id)
    .filter((id) => !excludeUserId || id !== excludeUserId);
}

/**
 * Mengirim notifikasi tertarget di dalam transaksi hanya bila model notifikasi tersedia pada client.
 */
export async function safeSendTargetedNotificationTx(
  tx: NotificationTxClient,
  params: TargetedNotificationParams
): Promise<void> {
  if (
    !tx.user ||
    typeof tx.user.findMany !== "function" ||
    !tx.notification ||
    typeof tx.notification.createMany !== "function" ||
    !tx.notificationSetting ||
    typeof tx.notificationSetting.findMany !== "function"
  ) {
    return;
  }
  await createTargetedNotificationsTx(tx, params);
}
