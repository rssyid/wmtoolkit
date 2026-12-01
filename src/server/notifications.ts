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

/**
 * Membuat notifikasi terarah pada server untuk daftar userId tertentu sambil menghormati
 * preferensi NotificationSetting masing-masing pengguna serta opsi deduplikasi harian.
 */
export async function createTargetedNotificationsTx(
  tx: PrismaNotificationClient,
  params: TargetedNotificationParams
): Promise<number> {
  const uniqueUserIds = Array.from(
    new Set(params.userIds.filter((id): id is string => typeof id === "string" && id.trim().length > 0))
  );
  if (uniqueUserIds.length === 0) return 0;

  const [activeUsers, settings] = await Promise.all([
    tx.user.findMany({
      where: { id: { in: uniqueUserIds }, isActive: true },
      select: { id: true },
    }),
    params.type === "SYSTEM"
      ? Promise.resolve([])
      : tx.notificationSetting.findMany({
          where: {
            userId: { in: uniqueUserIds },
            notificationType: params.type,
          },
          select: { userId: true, isEnabled: true },
        }),
  ]);

  const activeSet = new Set(activeUsers.map((u) => u.id));
  const disabledSet = new Set(
    settings.filter((s) => s.isEnabled === false).map((s) => s.userId)
  );

  const eligibleUserIds = uniqueUserIds.filter((id) => activeSet.has(id) && !disabledSet.has(id));
  if (eligibleUserIds.length === 0) return 0;

  let dedupSkipSet = new Set<string>();
  if (params.dedupWindowHours && params.dedupWindowHours > 0) {
    const cutoff = new Date(Date.now() - params.dedupWindowHours * 60 * 60 * 1000);
    const recentMatches = await tx.notification.findMany({
      where: {
        userId: { in: eligibleUserIds },
        type: params.type,
        projectId: params.projectId ?? undefined,
        title: params.title,
        createdAt: { gte: cutoff },
      },
      select: { userId: true },
    });
    dedupSkipSet = new Set(recentMatches.map((r) => r.userId));
  }

  const finalTargets = eligibleUserIds.filter((id) => !dedupSkipSet.has(id));
  if (finalTargets.length === 0) return 0;

  await tx.notification.createMany({
    data: finalTargets.map((userId) => ({
      userId,
      type: params.type,
      title: params.title,
      message: params.message,
      priority: params.priority || "normal",
      linkUrl: params.linkUrl,
      projectId: params.projectId,
      projectCode: params.projectCode,
      projectName: params.projectName,
      isRead: false,
    })),
  });

  return finalTargets.length;
}
