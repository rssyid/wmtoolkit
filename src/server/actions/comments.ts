"use server";

import { db } from "@/server/db";
import { requireAuth, requireProjectReadAccess } from "@/server/auth-guard";
import { recordServerAuditLog } from "@/server/audit";
import { UserFacingError, formatActionError } from "@/server/errors";
import { AddCommentSchema } from "@/server/schemas";
import { createTargetedNotificationsTx } from "@/server/notifications";
import { commentToPlainText } from "@/lib/comment-format-utils";

export async function addCommentAction(rawInput: unknown) {
  try {
    const user = await requireAuth();
    const parsed = AddCommentSchema.parse(rawInput);

    const project = await requireProjectReadAccess(user, parsed.projectId);
    if (!project || project.deletedAt) {
      return {
        success: false,
        error: "Proyek tidak ditemukan atau sudah diarsipkan. Muat ulang halaman lalu pilih proyek aktif.",
      };
    }

    const result = await db.$transaction(async (tx) => {
      const comment = await tx.projectComment.create({
        data: {
          projectId: parsed.projectId,
          userId: user.id,
          userName: user.name,
          userRole: user.role,
          content: parsed.content,
          mentionedUserIds: parsed.mentionedUserIds as never,
        },
      });

      const createdAttachments = [];
      if (parsed.attachments && parsed.attachments.length > 0) {
        if (user.role === "VIEWER") {
          throw new UserFacingError(
            "Peran Viewer belum memiliki izin mengunggah lampiran pada komentar. Hubungi Admin jika Anda membutuhkan akses."
          );
        }
        for (const att of parsed.attachments) {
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
              googleDriveFileId: att.googleDriveFileId,
              uploadedById: user.id,
              uploadedBy: user.name,
            },
          });
          createdAttachments.push(createdAtt);
        }
      }

      if (parsed.mentionedUserIds && parsed.mentionedUserIds.length > 0) {
        const recipients = parsed.mentionedUserIds.filter((id) => id !== user.id);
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

      return { comment, attachments: createdAttachments };
    });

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
      include: { project: { select: { id: true, name: true } } },
    });

    if (!comment) {
      return {
        success: false,
        error: "Komentar tidak ditemukan. Muat ulang halaman untuk melihat diskusi terbaru.",
      };
    }

    await requireProjectReadAccess(user, comment.projectId);

    if (comment.userId !== user.id && user.role !== "ADMIN") {
      return {
        success: false,
        error: "Komentar ini hanya dapat dihapus oleh penulis komentar atau Admin.",
      };
    }

    await db.projectComment.delete({
      where: { id: commentId },
    });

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
