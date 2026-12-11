"use server";

import { db } from "@/server/db";
import { requireProjectManageAccess, requireRole } from "@/server/auth-guard";
import { recordServerAuditLog } from "@/server/audit";
import { UserFacingError, formatActionError } from "@/server/errors";
import { toPlainObject } from "@/server/serialize";
import { ScheduleRevisionSchema } from "@/server/schemas";
import { syncDocumentAttachmentTx } from "@/server/document-attachments";
import { isProjectClosedOrCancelled } from "@/server/actions/projects/shared";

export async function reviseScheduleAction(projectId: string, rawInput: unknown) {
  try {
    const user = await requireRole(["ADMIN", "PIC"]);
    const parsed = ScheduleRevisionSchema.parse(rawInput);

    const projectAccess = await requireProjectManageAccess(user, projectId);
    if (!projectAccess) {
      return {
        success: false,
        error: "Proyek tidak ditemukan. Muat ulang halaman lalu pilih proyek aktif.",
      };
    }

    const newEndDate = new Date(parsed.newEndDate);
    const newEndMs = newEndDate.getTime();
    if (!Number.isFinite(newEndMs)) {
      return {
        success: false,
        error:
          "Format tanggal selesai baru tidak valid. Pilih tanggal yang benar lalu coba lagi.",
      };
    }

    const txResult = await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM projects WHERE id = ${projectId} FOR UPDATE`;

      const existing = await tx.project.findUnique({ where: { id: projectId } });
      if (!existing || existing.deletedAt) {
        throw new UserFacingError(
          "Proyek tidak ditemukan atau sudah berada di Recycle Bin. Pulihkan proyek terlebih dahulu."
        );
      }

      if (isProjectClosedOrCancelled(existing.status)) {
        throw new UserFacingError(
          "Revisi jadwal tidak dapat dicatat karena proyek sudah berstatus Selesai atau Dibatalkan."
        );
      }

      const currentTargetEnd = new Date(existing.targetEndDate);
      const currentTargetEndMs = currentTargetEnd.getTime();
      if (!Number.isFinite(currentTargetEndMs) || newEndMs <= currentTargetEndMs) {
        throw new UserFacingError(
          "Tanggal selesai baru harus lebih lambat dari target selesai proyek saat ini. Periksa tanggal pilihan Anda lalu coba lagi."
        );
      }

      const existingRevisions = await tx.scheduleRevision.findMany({
        where: { projectId },
        select: { revisionNumber: true },
      });
      const maxExistingRev = existingRevisions.reduce(
        (max, r) => Math.max(max, r.revisionNumber),
        0
      );
      const nextRevisionNumber =
        parsed.revisionNumber > maxExistingRev ? parsed.revisionNumber : maxExistingRev + 1;

      await syncDocumentAttachmentTx(tx, {
        projectId,
        attachmentValue: parsed.attachmentName,
        category: "Revisi Jadwal",
        docNumber: `REV-${nextRevisionNumber}`,
        fileNameFallback: `Lampiran Revisi Jadwal #${nextRevisionNumber}`,
        uploadedById: user.id,
        uploadedByRole: user.role,
        uploadedBy: user.name,
      });

      const createdRev = await tx.scheduleRevision.create({
        data: {
          projectId,
          revisionNumber: nextRevisionNumber,
          previousEndDate: currentTargetEnd,
          newEndDate,
          extendedWeeks: parsed.extendedWeeks,
          reason: parsed.reason,
          revisedAt: new Date(parsed.revisedAt),
          approvalDate: parsed.approvalDate ? new Date(parsed.approvalDate) : null,
          approvedBy: parsed.approvedBy,
          revisedBy: parsed.revisedBy,
          approvalStatus: parsed.approvalStatus,
          attachmentName: parsed.attachmentName,
        },
      });

      if (parsed.approvalStatus === "Approved") {
        const diffDays = Math.round(
          (newEndMs - new Date(existing.baselineEndDate).getTime()) /
            (1000 * 60 * 60 * 24)
        );

        await tx.project.update({
          where: { id: projectId },
          data: {
            targetEndDate: newEndDate,
            scheduleVarianceDays: Math.max(0, diffDays),
          },
        });
      }

      return { existing, revision: createdRev };
    });

    await recordServerAuditLog({
      action: "UPDATE",
      entityType: "SCHEDULE_REVISION",
      entityId: txResult.revision.id,
      entityTitle: `Revisi Jadwal #${txResult.revision.revisionNumber}`,
      projectId: txResult.existing.id,
      projectName: txResult.existing.name,
      afterData: {
        revisionNumber: txResult.revision.revisionNumber,
        newEndDate: txResult.revision.newEndDate,
        extendedWeeks: txResult.revision.extendedWeeks,
      },
      notes: `Revisi jadwal dicatat oleh ${user.name}: diperpanjang ${txResult.revision.extendedWeeks} minggu karena ${txResult.revision.reason}`,
    });

    return { success: true, revision: toPlainObject(txResult.revision) };
  } catch (err: unknown) {
    console.error("Gagal mencatat revisi jadwal:", err);
    return {
      success: false,
      error: formatActionError(err, "Gagal mencatat revisi jadwal. Periksa isian Anda lalu coba lagi."),
    };
  }
}
