"use server";

import { db } from "@/server/db";
import { requireProjectManageAccess, requireRole } from "@/server/auth-guard";
import { recordServerAuditLog } from "@/server/audit";
import { UserFacingError, formatActionError } from "@/server/errors";
import { toPlainObject } from "@/server/serialize";
import { SaveWeeklyOutlookRowSchema } from "@/server/schemas";
import { isProjectClosedOrCancelled } from "@/server/actions/projects/shared";

export async function saveWeeklyOutlookRowAction(rawInput: unknown) {
  try {
    const user = await requireRole(["ADMIN", "PIC"]);
    const parsed = SaveWeeklyOutlookRowSchema.parse(rawInput);

    const projectAccess = await requireProjectManageAccess(user, parsed.projectId);
    if (!projectAccess || projectAccess.deletedAt) {
      return {
        success: false,
        error:
          "Proyek tidak ditemukan atau sudah berada di Recycle Bin. Pulihkan proyek terlebih dahulu.",
      };
    }

    const txResult = await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM projects WHERE id = ${parsed.projectId} FOR UPDATE`;

      const existing = await tx.project.findFirst({
        where: { id: parsed.projectId, deletedAt: null },
        select: {
          id: true,
          name: true,
          projectCode: true,
          status: true,
          weeklyOutlook: true,
          reportUom: true,
          reportVolume: true,
          reportNotes: true,
          needsAttention: true,
          weeklyIssue: true,
          correctiveAction: true,
        },
      });

      if (!existing) {
        throw new UserFacingError(
          "Proyek tidak ditemukan atau sudah diarsipkan. Muat ulang halaman lalu coba lagi."
        );
      }

      if (isProjectClosedOrCancelled(existing.status)) {
        throw new UserFacingError(
          "Laporan mingguan proyek tidak dapat diubah karena proyek sudah berstatus Selesai atau Dibatalkan."
        );
      }

      const updated = await tx.project.update({
        where: { id: parsed.projectId },
        data: {
          ...(parsed.weeklyOutlook !== undefined
            ? { weeklyOutlook: parsed.weeklyOutlook || null }
            : {}),
          ...(parsed.reportUom !== undefined
            ? { reportUom: parsed.reportUom?.trim() || null }
            : {}),
          ...(parsed.reportVolume !== undefined
            ? { reportVolume: parsed.reportVolume }
            : {}),
          ...(parsed.reportNotes !== undefined
            ? { reportNotes: parsed.reportNotes?.trim() || null }
            : {}),
          ...(parsed.needsAttention !== undefined
            ? { needsAttention: parsed.needsAttention }
            : {}),
          ...(parsed.weeklyIssue !== undefined
            ? { weeklyIssue: parsed.weeklyIssue?.trim() || null }
            : {}),
          ...(parsed.correctiveAction !== undefined
            ? { correctiveAction: parsed.correctiveAction?.trim() || null }
            : {}),
        },
      });

      return { existing, updated };
    });

    await recordServerAuditLog({
      action: "UPDATE",
      entityType: "PROJECT",
      entityId: txResult.updated.id,
      entityTitle: txResult.updated.name,
      projectId: txResult.updated.id,
      projectName: txResult.updated.name,
      beforeData: {
        weeklyOutlook: txResult.existing.weeklyOutlook,
        reportUom: txResult.existing.reportUom,
        reportVolume: txResult.existing.reportVolume,
        needsAttention: txResult.existing.needsAttention,
        weeklyIssue: txResult.existing.weeklyIssue,
        correctiveAction: txResult.existing.correctiveAction,
        reportNotes: txResult.existing.reportNotes,
      },
      afterData: {
        weeklyOutlook: txResult.updated.weeklyOutlook,
        reportUom: txResult.updated.reportUom,
        reportVolume: txResult.updated.reportVolume,
        needsAttention: txResult.updated.needsAttention,
        weeklyIssue: txResult.updated.weeklyIssue,
        correctiveAction: txResult.updated.correctiveAction,
        reportNotes: txResult.updated.reportNotes,
      },
      notes: `Data laporan mingguan proyek "${txResult.updated.name}" diperbarui oleh ${user.name}`,
    });

    return { success: true, project: toPlainObject(txResult.updated) };
  } catch (err: unknown) {
    console.error("Gagal menyimpan Weekly Report proyek:", err);
    return {
      success: false,
      error: formatActionError(
        err,
        "Gagal menyimpan pembaruan laporan mingguan proyek. Periksa isian Anda lalu coba lagi."
      ),
    };
  }
}
