"use server";

import { db } from "@/server/db";
import {
  requireAuth,
  requireProjectApproveAccess,
  requireProjectReadAccess,
} from "@/server/auth-guard";
import { recordServerAuditLog } from "@/server/audit";
import { formatActionError } from "@/server/errors";
import { AddCommentSchema } from "@/server/schemas";
import { createTargetedNotificationsTx } from "@/server/notifications";
import { commentToPlainText } from "@/lib/comment-format-utils";
import { canAccessCompany } from "@/lib/access-control";
import {
  assertStorageAttachmentOwnershipForProject,
  bindUnassignedStorageObjectToProject,
  cleanupStorageObjectsByUrlsTx,
} from "@/server/document-attachments";

export async function addCommentAction(rawInput: unknown) {
  try {
    const user = await requireAuth();
    const parsed = AddCommentSchema.parse(rawInput);

    const hasAttachments = Boolean(parsed.attachments && parsed.attachments.length > 0);
    const project = hasAttachments
      ? await requireProjectApproveAccess(user, parsed.projectId)
      : await requireProjectReadAccess(user, parsed.projectId);

    if (!project || project.deletedAt) {
      return {
        success: false,
        error: "Proyek tidak ditemukan atau sudah diarsipkan. Muat ulang halaman lalu pilih proyek aktif.",
      };
    }

    const validatedAttachments: Array<{
      att: NonNullable<typeof parsed.attachments>[number];
      resolvedFileId: string | null;
    }> = [];

    if (hasAttachments && parsed.attachments) {
      for (const att of parsed.attachments) {
        const { resolvedFileId } = await assertStorageAttachmentOwnershipForProject({
          projectId: parsed.projectId,
          user,
          source: att.source || "UPLOAD",
          fileUrl: att.fileUrl,
          fileName: att.fileName,
          googleDriveFileId: att.googleDriveFileId,
        });
        validatedAttachments.push({ att, resolvedFileId });
      }
    }

    // Filter mention hanya untuk pengguna aktif yang memiliki akses ke perusahaan (PT) proyek ini.
    let authorizedMentionedUserIds: string[] = [];
    if (parsed.mentionedUserIds && parsed.mentionedUserIds.length > 0) {
      const uniqueMentionIds = Array.from(
        new Set(parsed.mentionedUserIds.map((id) => id.trim()).filter(Boolean))
      );
      if (uniqueMentionIds.length > 0) {
        const candidateUsers = await db.user.findMany({
          where: {
            id: { in: uniqueMentionIds },
            isActive: true,
          },
          select: {
            id: true,
            role: true,
            assignedCompanyIds: true,
          },
        });
        const targetCompanyId = project.companyId || project.resolvedCompanyId;
        authorizedMentionedUserIds = candidateUsers
          .filter((candidate) => canAccessCompany(candidate, targetCompanyId))
          .map((candidate) => candidate.id);
      }
    }

    const result = await db.$transaction(async (tx) => {
      const comment = await tx.projectComment.create({
        data: {
          projectId: parsed.projectId,
          userId: user.id,
          userName: user.name,
          userRole: user.role,
          content: parsed.content,
          mentionedUserIds: authorizedMentionedUserIds as never,
        },
      });

      const createdAttachments = [];
      for (const { att, resolvedFileId } of validatedAttachments) {
        const createdAtt = await tx.projectAttachment.create({
          data: {
            projectId: parsed.projectId,
            commentId: comment.id,
            source: att.source || "UPLOAD",
            fileName: att.fileName,
            fileUrl: att.fileUrl,
            fileSize: att.fileSize || "",
            mimeType: att.mimeType,
            category: att.category || "Lampiran Diskusi",
            docNumber: att.docNumber,
            googleDriveFileId: resolvedFileId ?? att.googleDriveFileId,
            uploadedById: user.id,
            uploadedBy: user.name,
          },
        });
        createdAttachments.push(createdAtt);
      }

      if (authorizedMentionedUserIds.length > 0) {
        const recipients = authorizedMentionedUserIds.filter((id) => id !== user.id);
        if (recipients.length > 0) {
          const plainPreview = commentToPlainText(parsed.content);
          await createTargetedNotificationsTx(tx, {
            userIds: recipients,
            type: "NEW_TASK",
            title: `Mention: diskusi proyek ${project.projectCode}`,
            message: `${user.name} menyebut Anda: "${plainPreview.slice(0, 75)}${
              plainPreview.length > 75 ? "..." : ""
            }"`,
            priority: "info",
            linkUrl: `/workspace/${project.id}/comments`,
            projectId: project.id,
            projectCode: project.projectCode,
            projectName: project.name,
          });
        }
      }

      return { comment, attachments: createdAttachments };
    });

    for (const { resolvedFileId } of validatedAttachments) {
      if (resolvedFileId) {
        await bindUnassignedStorageObjectToProject(resolvedFileId, parsed.projectId);
      }
    }

    await recordServerAuditLog({
      action: "CREATE",
      entityType: "COMMENT",
      entityId: result.comment.id,
      entityTitle: `Komentar pada ${project.name}`,
      projectId: project.id,
      projectName: project.name,
      afterData: {
        content: result.comment.content,
        attachmentCount: result.attachments.length,
      },
      notes: `Komentar baru dikirim oleh ${user.name}${
        result.attachments.length > 0 ? ` dengan ${result.attachments.length} lampiran` : ""
      }.`,
    });

    return {
      success: true,
      comment: result.comment,
      attachments: result.attachments,
    };
  } catch (error: unknown) {
    console.error("Gagal menyimpan komentar:", error);
    return {
      success: false,
      error: formatActionError(error, "Gagal mengirim komentar. Periksa isian Anda lalu coba lagi."),
    };
  }
}

export async function deleteCommentAction(commentId: string) {
  try {
    const user = await requireAuth();

    const comment = await db.projectComment.findUnique({
      where: { id: commentId },
      include: {
        project: { select: { id: true, name: true, deletedAt: true } },
        attachments: { select: { fileUrl: true, googleDriveFileId: true } },
      },
    });

    if (!comment) {
      return {
        success: false,
        error: "Komentar tidak ditemukan. Muat ulang halaman untuk melihat diskusi terbaru.",
      };
    }

    if (comment.project.deletedAt) {
      return {
        success: false,
        error: "Proyek ini sudah diarsipkan di Tempat Sampah. Pulihkan proyek terlebih dahulu sebelum menghapus komentar.",
      };
    }

    await requireProjectReadAccess(user, comment.projectId);

    if (comment.userId !== user.id && user.role !== "ADMIN") {
      return {
        success: false,
        error: "Komentar ini hanya dapat dihapus oleh penulis komentar atau Admin.",
      };
    }

    const attachmentUrlsOrIds = comment.attachments.flatMap((att) => [
      att.googleDriveFileId,
      att.fileUrl,
    ]);

    const storageCleanup = await db.$transaction(async (tx) => {
      await tx.projectComment.delete({
        where: { id: commentId },
      });

      return cleanupStorageObjectsByUrlsTx(tx, {
        projectId: comment.projectId,
        urlsOrFileIds: attachmentUrlsOrIds,
      });
    });

    await storageCleanup.deletePhysicalFiles();

    await recordServerAuditLog({
      action: "DELETE",
      entityType: "COMMENT",
      entityId: comment.id,
      entityTitle: `Komentar pada ${comment.project.name}`,
      projectId: comment.projectId,
      projectName: comment.project.name,
      beforeData: { content: comment.content, userName: comment.userName },
      notes: `Komentar dihapus oleh ${user.name}.`,
    });

    return { success: true };
  } catch (error: unknown) {
    console.error("Gagal menghapus komentar:", error);
    return {
      success: false,
      error: formatActionError(error, "Gagal menghapus komentar. Coba beberapa saat lagi."),
    };
  }
}
