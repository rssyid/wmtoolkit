"use server";

import { db } from "@/server/db";
import { requireProjectManageAccess, requireRole } from "@/server/auth-guard";
import { recordServerAuditLog } from "@/server/audit";
import { formatActionError } from "@/server/errors";
import { toPlainObject } from "@/server/serialize";
import { ScheduleRevisionSchema } from "@/server/schemas";
import { syncDocumentAttachmentTx } from "@/server/document-attachments";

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

    const existing = await db.project.findUnique({ where: { id: projectId } });
    if (!existing || existing.deletedAt) {
      return {
        success: false,
        error:
          "Proyek tidak ditemukan atau sudah berada di Recycle Bin. Pulihkan proyek terlebih dahulu.",
      };
    }

    const prevEndMs = new Date(parsed.previousEndDate).getTime();
    const newEndMs = new Date(parsed.newEndDate).getTime();
    if (!Number.isFinite(prevEndMs) || !Number.isFinite(newEndMs) || newEndMs <= prevEndMs) {
      return {
        success: false,
        error:
          "Tanggal selesai baru harus lebih lambat dari tanggal selesai sebelumnya. Periksa tanggal pilihan Anda lalu coba lagi.",
      };
    }

    const revision = await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM projects WHERE id = ${projectId} FOR UPDATE`;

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

      const createdRev = await tx.scheduleRevision.create({
        data: {
          projectId,
          revisionNumber: nextRevisionNumber,
          previousEndDate: new Date(parsed.previousEndDate),
          newEndDate: new Date(parsed.newEndDate),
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
            targetEndDate: new Date(parsed.newEndDate),
            scheduleVarianceDays: Math.max(0, diffDays),
          },
        });
      }

      await syncDocumentAttachmentTx(tx, {
        projectId,
        attachmentValue: parsed.attachmentName,
        category: "Revisi Jadwal",
        docNumber: `REV-${nextRevisionNumber}`,
        fileNameFallback: `Lampiran Revisi Jadwal #${nextRevisionNumber}`,
        uploadedById: user.id,
        uploadedBy: user.name,
      });

      return createdRev;
    });

    await recordServerAuditLog({
      action: "UPDATE",
      entityType: "SCHEDULE_REVISION",
      entityId: revision.id,
      entityTitle: `Revisi Jadwal #${revision.revisionNumber}`,
      projectId: existing.id,
      projectName: existing.name,
      afterData: {
        revisionNumber: revision.revisionNumber,
        newEndDate: revision.newEndDate,
        extendedWeeks: revision.extendedWeeks,
      },
      notes: `Revisi jadwal dicatat oleh ${user.name}: diperpanjang ${revision.extendedWeeks} minggu karena ${revision.reason}`,
    });

    return { success: true, revision: toPlainObject(revision) };
  } catch (err: unknown) {
    console.error("Gagal mencatat revisi jadwal:", err);
    return {
      success: false,
      error: formatActionError(err, "Gagal mencatat revisi jadwal. Periksa isian Anda lalu coba lagi."),
    };
  }
}
