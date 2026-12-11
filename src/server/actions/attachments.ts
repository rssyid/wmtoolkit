"use server";

import { db } from "@/server/db";
import { requireProjectApproveAccess, requireRole } from "@/server/auth-guard";
import { recordServerAuditLog } from "@/server/audit";
import { formatActionError } from "@/server/errors";
import { AddAttachmentSchema } from "@/server/schemas";
import { deleteFileFromStorage } from "@/server/storage";
import {
  assertStorageAttachmentOwnershipForProject,
  bindUnassignedStorageObjectToProject,
  checkPhysicalStorageDeletionEligibility,
  findLegacyStorageFileReferences,
} from "@/server/document-attachments";

export async function addAttachmentAction(rawInput: unknown) {
  try {
    const user = await requireRole(["ADMIN", "PIC", "APPROVER"]);
    const parsed = AddAttachmentSchema.parse(rawInput);

    const project = await requireProjectApproveAccess(user, parsed.projectId);
    if (!project || project.deletedAt) {
      return {
        success: false,
        error: "Proyek tidak ditemukan atau sudah diarsipkan. Muat ulang halaman lalu pilih proyek aktif.",
      };
    }

    if (parsed.commentId) {
      const comment = await db.projectComment.findFirst({
        where: {
          id: parsed.commentId,
          projectId: parsed.projectId,
        },
        select: { id: true },
      });
      if (!comment) {
        return {
          success: false,
          error: "Komentar tidak ditemukan pada proyek ini. Muat ulang halaman lalu coba lagi.",
        };
      }
    }

    const { resolvedFileId } = await assertStorageAttachmentOwnershipForProject({
      projectId: parsed.projectId,
      user,
      source: parsed.source,
      fileUrl: parsed.fileUrl,
      fileName: parsed.fileName,
      googleDriveFileId: parsed.googleDriveFileId,
    });

    const attachment = await db.projectAttachment.create({
      data: {
        projectId: parsed.projectId,
        commentId: parsed.commentId,
        source: parsed.source,
        fileName: parsed.fileName,
        fileUrl: parsed.fileUrl,
        fileSize: parsed.fileSize || "",
        mimeType: parsed.mimeType,
        category: parsed.category || "Dokumen Proyek",
        docNumber: parsed.docNumber,
        googleDriveFileId: resolvedFileId ?? parsed.googleDriveFileId,
        uploadedById: user.id,
        uploadedBy: user.name,
      },
    });

    if (resolvedFileId) {
      await bindUnassignedStorageObjectToProject(resolvedFileId, parsed.projectId);
    }

    await recordServerAuditLog({
      action: "CREATE",
      entityType: "ATTACHMENT",
      entityId: attachment.id,
      entityTitle: attachment.fileName,
      projectId: project.id,
      projectName: project.name,
      afterData: {
        fileName: attachment.fileName,
        source: attachment.source,
        category: attachment.category,
      },
      notes: `Berkas "${attachment.fileName}" ditautkan ke proyek oleh ${user.name}.`,
    });

    return { success: true, attachment };
  } catch (error: unknown) {
    console.error("Gagal menyimpan lampiran:", error);
    return {
      success: false,
      error: formatActionError(error, "Gagal menyimpan lampiran. Coba unggah ulang beberapa saat lagi."),
    };
  }
}

export async function deleteAttachmentAction(attachmentId: string) {
  try {
    const user = await requireRole(["ADMIN", "PIC", "APPROVER"]);

    const existing = await db.projectAttachment.findUnique({
      where: { id: attachmentId },
      include: { project: { select: { id: true, name: true } } },
    });

    if (!existing) {
      return {
        success: false,
        error: "Lampiran tidak ditemukan. Muat ulang halaman untuk melihat daftar terbaru.",
      };
    }

    const projectAccess = await requireProjectApproveAccess(user, existing.projectId);
    if (!projectAccess || projectAccess.deletedAt) {
      return {
        success: false,
        error: "Proyek tidak ditemukan atau sudah diarsipkan. Muat ulang halaman lalu pilih proyek aktif.",
      };
    }

    if (existing.uploadedById !== user.id && user.role !== "ADMIN") {
      return {
        success: false,
        error: "Lampiran ini hanya dapat dihapus oleh pengunggah berkas atau Admin.",
      };
    }

    const physicalDeletion = await checkPhysicalStorageDeletionEligibility({
      projectId: existing.projectId,
      user,
      source: existing.source,
      fileUrl: existing.fileUrl,
      googleDriveFileId: existing.googleDriveFileId,
    });

    await db.projectAttachment.delete({
      where: { id: attachmentId },
    });

    if (physicalDeletion.eligible && physicalDeletion.cleanId) {
      const remainingRefs = await findLegacyStorageFileReferences(physicalDeletion.cleanId);
      if (remainingRefs.projectIds.length === 0) {
        await deleteFileFromStorage(physicalDeletion.cleanId);
        if (physicalDeletion.hasRegistryRecord) {
          await db.storageObject.deleteMany({
            where: { fileId: physicalDeletion.cleanId },
          });
        }
      }
    }

    await recordServerAuditLog({
      action: "DELETE",
      entityType: "ATTACHMENT",
      entityId: existing.id,
      entityTitle: existing.fileName,
      projectId: existing.projectId,
      projectName: existing.project.name,
      beforeData: {
        fileName: existing.fileName,
        source: existing.source,
      },
      notes: `Lampiran "${existing.fileName}" dihapus oleh ${user.name}.`,
    });

    return { success: true };
  } catch (error: unknown) {
    console.error("Gagal menghapus lampiran:", error);
    return {
      success: false,
      error: formatActionError(error, "Gagal menghapus lampiran. Coba beberapa saat lagi."),
    };
  }
}
