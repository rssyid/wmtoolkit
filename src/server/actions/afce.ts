"use server";

import { db } from "@/server/db";
import {
  requireProjectApproveAccess,
  requireProjectManageAccess,
  requireRole,
} from "@/server/auth-guard";
import { recordServerAuditLog } from "@/server/audit";
import { UserFacingError, formatActionError } from "@/server/errors";
import { toPlainObject } from "@/server/serialize";
import { APPROVAL_LEVEL_LABELS, ApprovalLevel } from "@/types";
import { findMatchingApprovalTier } from "@/lib/approval-matrix-utils";
import { canAccessCompany } from "@/lib/access-control";
import {
  CreateAfceSchema,
  ProcessAfceActionSchema,
  SubmitAfceApprovalSchema,
  UpdateAfceSchema,
  SyncAfceMatrixSchema,
} from "@/server/schemas";
import { syncDocumentAttachmentTx } from "@/server/document-attachments";
import {
  createTargetedNotificationsTx,
  type TargetedNotificationParams,
} from "@/server/notifications";
import { isProjectClosedOrCancelled } from "@/server/actions/projects/shared";

type AfceTxClient = Parameters<Parameters<typeof db.$transaction>[0]>[0];

async function resolveProjectApproverUserIdsTx(
  tx: AfceTxClient,
  project: { companyId?: string | null; locationId?: string | null },
  excludeUserId?: string
): Promise<string[]> {
  if (!tx.user || typeof tx.user.findMany !== "function") {
    return [];
  }

  let companyId = project.companyId ?? null;
  if (!companyId && project.locationId && tx.estateLocation && typeof tx.estateLocation.findUnique === "function") {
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

async function safeSendTargetedNotificationTx(
  tx: AfceTxClient,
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

export async function createAfceAction(rawInput: unknown) {
  try {
    const user = await requireRole(["ADMIN", "PIC"]);
    const parsed = CreateAfceSchema.parse(rawInput);

    const project = await requireProjectManageAccess(user, parsed.projectId);
    if (!project || project.deletedAt) {
      return {
        success: false,
        error: "Proyek tidak ditemukan atau sudah diarsipkan. Muat ulang halaman lalu pilih proyek aktif.",
      };
    }

    const afceStatusEnum = parsed.status === "Draft" ? "DRAFT" : "PENDING_APPROVAL";
    const now = new Date();
    const dbRules = await db.approvalMatrixRule.findMany({
      where: { active: true },
      orderBy: { minValue: "asc" },
    });
    const matchedTier = findMatchingApprovalTier(parsed.value, dbRules);
    const activeCodes: string[] =
      matchedTier && Array.isArray(matchedTier.levels)
        ? (matchedTier.levels as string[]).filter(Boolean)
        : ["WM"];

    const matrixLevelsData = activeCodes.map((code, idx) => {
      const label = APPROVAL_LEVEL_LABELS[code as ApprovalLevel] || code;
      return {
        level: idx + 1,
        code,
        label,
        isRequired: true,
        status: afceStatusEnum === "PENDING_APPROVAL" && idx === 0 ? "Pending" : "Waiting",
        approverJabatan: label,
      };
    });

    const firstLabel =
      APPROVAL_LEVEL_LABELS[activeCodes[0] as ApprovalLevel] || activeCodes[0] || "Water Management";

    const newAfce = await db.$transaction(async (tx) => {
      // Kunci baris proyek induk agar dua permintaan paralel tidak membuat dua AFCE aktif.
      await tx.$queryRaw`SELECT id FROM projects WHERE id = ${parsed.projectId} FOR UPDATE`;

      const lockedProject = await tx.project.findUnique({
        where: { id: parsed.projectId },
        select: { id: true, status: true, deletedAt: true },
      });
      if (!lockedProject || lockedProject.deletedAt) {
        throw new UserFacingError(
          "Proyek tidak ditemukan atau sudah diarsipkan. Muat ulang halaman lalu pilih proyek aktif."
        );
      }
      if (isProjectClosedOrCancelled(lockedProject.status)) {
        throw new UserFacingError(
          "Dokumen AFCE belum bisa dibuat karena proyek sudah berstatus Selesai atau Dibatalkan."
        );
      }

      const activeNonRejected = await tx.afce.findFirst({
        where: {
          projectId: parsed.projectId,
          deletedAt: null,
          status: { not: "REJECTED" },
        },
        select: { id: true, afceNumber: true, status: true },
      });
      if (activeNonRejected) {
        throw new UserFacingError(
          `Proyek masih memiliki dokumen AFCE aktif (${activeNonRejected.afceNumber} - ${activeNonRejected.status}). Arsipkan atau selesaikan dokumen itu terlebih dahulu.`
        );
      }

      const created = await tx.afce.create({
        data: {
          projectId: parsed.projectId,
          afceNumber: parsed.afceNumber.trim(),
          amount: parsed.value,
          status: afceStatusEnum,
          sapDocNumber: parsed.sapDocNumber || undefined,
          sapReference: parsed.sapReference || undefined,
          sapScreenshotUrl: parsed.sapScreenshotPlaceholder || undefined,
          currentLevel: afceStatusEnum === "PENDING_APPROVAL" ? 1 : 0,
          requiredLevels: activeCodes.length,
          currentApproverRole: firstLabel,
          submittedAt: afceStatusEnum === "PENDING_APPROVAL" ? now : null,
          createdById: user.id,
          approvalMatrixLevels: {
            create: matrixLevelsData,
          },
          approvalRecords:
            afceStatusEnum === "PENDING_APPROVAL"
              ? {
                  create: [
                    {
                      approverName: user.name,
                      approverRole: "PIC Proyek",
                      approverJabatan: user.jabatan || "PIC Proyek",
                      action: "Submit",
                      timestamp: now,
                      approvalDate: now,
                      note: "Dokumen AFCE baru dibuat dan diajukan untuk persetujuan berjenjang SAP.",
                      previousStatus: "DRAFT",
                      newStatus: "PENDING_APPROVAL",
                      sapDocNumber: parsed.sapDocNumber || undefined,
                      recordedById: user.id,
                    },
                  ],
                }
              : undefined,
        },
        include: {
          approvalMatrixLevels: { orderBy: { level: "asc" } },
          approvalRecords: { orderBy: { timestamp: "asc" } },
        },
      });

      await syncDocumentAttachmentTx(tx, {
        projectId: parsed.projectId,
        attachmentValue: parsed.sapScreenshotPlaceholder,
        category: "Dokumen AFCE",
        docNumber: parsed.afceNumber.trim(),
        fileNameFallback: `AFCE ${parsed.afceNumber.trim()}`,
        uploadedById: user.id,
        uploadedBy: user.name,
      });

      if (afceStatusEnum === "PENDING_APPROVAL") {
        const approverIds = await resolveProjectApproverUserIdsTx(tx, project, user.id);
        if (approverIds.length > 0) {
          await safeSendTargetedNotificationTx(tx, {
            userIds: approverIds,
            type: "PENDING_APPROVAL",
            title: `Pengajuan AFCE baru: ${created.afceNumber}`,
            message: `${user.name} mengajukan AFCE ${created.afceNumber} pada proyek ${project.name}. Menunggu persetujuan level 1 (${firstLabel}).`,
            priority: "warning",
            linkUrl: `/workspace/${project.id}/afce`,
            projectId: project.id,
            projectCode: project.projectCode,
            projectName: project.name,
          });
        }
      }

      return created;
    });

    await recordServerAuditLog({
      action: "CREATE",
      entityType: "AFCE",
      entityId: newAfce.id,
      entityTitle: `AFCE ${newAfce.afceNumber}`,
      projectId: project.id,
      projectName: project.name,
      afterData: {
        afceNumber: newAfce.afceNumber,
        amount: Number(newAfce.amount),
        status: newAfce.status,
      },
      notes: `Dokumen AFCE baru (${newAfce.afceNumber}) dicatat oleh ${user.name}`,
    });

    return { success: true, afce: toPlainObject(newAfce) };
  } catch (err: unknown) {
    console.error("Gagal membuat dokumen AFCE:", err);
    return {
      success: false,
      error: formatActionError(
        err,
        "Gagal membuat dokumen AFCE baru. Periksa isian Anda lalu coba lagi."
      ),
    };
  }
}

export async function processAfceApprovalAction(rawInput: unknown) {
  try {
    const user = await requireRole(["ADMIN", "PIC", "APPROVER"]);
    const parsed = ProcessAfceActionSchema.parse(rawInput);

    const afceHeader = await db.afce.findUnique({
      where: { id: parsed.afceId },
      select: {
        id: true,
        projectId: true,
        deletedAt: true,
        project: { select: { id: true, name: true, deletedAt: true } },
      },
    });

    if (!afceHeader) {
      return {
        success: false,
        error: "Dokumen AFCE tidak ditemukan. Muat ulang halaman lalu coba lagi.",
      };
    }

    if (afceHeader.deletedAt || afceHeader.project.deletedAt) {
      return {
        success: false,
        error:
          "Dokumen AFCE atau proyek induk sudah berada di arsip terhapus. Pulihkan terlebih dahulu sebelum mengubah data.",
      };
    }

    await requireProjectApproveAccess(user, afceHeader.projectId);

    const now = new Date();
    const actionDate = parsed.approvalDate ? new Date(parsed.approvalDate) : now;

    const txResult = await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM afce WHERE id = ${parsed.afceId} FOR UPDATE`;

      const afce = await tx.afce.findUnique({
        where: { id: parsed.afceId },
        include: {
          project: true,
          approvalMatrixLevels: { orderBy: { level: "asc" } },
        },
      });

      if (!afce || afce.deletedAt || afce.project.deletedAt) {
        throw new UserFacingError(
          "Dokumen AFCE atau proyek induk sudah berada di arsip terhapus. Pulihkan terlebih dahulu sebelum mengubah data."
        );
      }

      if (isProjectClosedOrCancelled(afce.project.status)) {
        throw new UserFacingError(
          "Persetujuan AFCE tidak dapat diproses karena proyek sudah berstatus Selesai atau Dibatalkan."
        );
      }

      if (afce.status !== "PENDING_APPROVAL") {
        throw new UserFacingError(
          `Persetujuan hanya dapat dicatat saat AFCE berstatus Pending Approval (status saat ini: ${afce.status}).`
        );
      }

      const levels = afce.approvalMatrixLevels;
      const targetIdx =
        parsed.targetLevelIndex ??
        Math.max(
          0,
          levels.findIndex((l) => l.status === "Pending") !== -1
            ? levels.findIndex((l) => l.status === "Pending")
            : afce.currentLevel - 1
        );

      const targetLevel = levels[targetIdx];
      if (levels.length > 0 && !targetLevel) {
        throw new UserFacingError(
          "Level persetujuan yang dipilih tidak valid. Muat ulang halaman lalu coba lagi."
        );
      }

      if (targetLevel) {
        if (targetLevel.status === "Approved") {
          throw new UserFacingError(
            `Level ${targetLevel.level} (${targetLevel.label}) sudah berstatus Disetujui.`
          );
        }
        const unapprovedPrior = levels
          .slice(0, targetIdx)
          .find((lvl) => lvl.isRequired && lvl.status !== "Approved");
        if (unapprovedPrior) {
          throw new UserFacingError(
            `Urutan persetujuan harus berjenjang. Level ${unapprovedPrior.level} (${unapprovedPrior.label}) harus disetujui terlebih dahulu.`
          );
        }
      }

      const previousStatus = afce.status;
      let newStatus: "DRAFT" | "PENDING_APPROVAL" | "APPROVED" | "REJECTED" | "NEED_REVISION" =
        afce.status;
      let nextLevelNum = afce.currentLevel;
      let nextApproverRole = afce.currentApproverRole;

      if (parsed.action === "Reject") {
        newStatus = "REJECTED";
        if (targetLevel) {
          await tx.afceApprovalLevel.update({
            where: { id: targetLevel.id },
            data: {
              status: "Rejected",
              approverName: parsed.approverName,
              approverJabatan: parsed.approverJabatan || parsed.approverRole,
              decidedAt: actionDate,
              note: parsed.note,
              sapDocNumber: parsed.sapDocNumber || undefined,
              sapEvidenceUrl: parsed.sapEvidenceUrl || undefined,
            },
          });
        }
      } else if (parsed.action === "Revise") {
        newStatus = "NEED_REVISION";
        if (targetLevel) {
          await tx.afceApprovalLevel.update({
            where: { id: targetLevel.id },
            data: {
              status: "Need Revision",
              approverName: parsed.approverName,
              approverJabatan: parsed.approverJabatan || parsed.approverRole,
              decidedAt: actionDate,
              note: parsed.note,
              sapDocNumber: parsed.sapDocNumber || undefined,
              sapEvidenceUrl: parsed.sapEvidenceUrl || undefined,
            },
          });
        }
      } else if (parsed.action === "Approve") {
        if (targetLevel) {
          await tx.afceApprovalLevel.update({
            where: { id: targetLevel.id },
            data: {
              status: "Approved",
              approverName: parsed.approverName,
              approverJabatan: parsed.approverJabatan || parsed.approverRole,
              decidedAt: actionDate,
              note: parsed.note,
              sapDocNumber: parsed.sapDocNumber || undefined,
              sapEvidenceUrl: parsed.sapEvidenceUrl || undefined,
            },
          });
        }

        const updatedLevels = await tx.afceApprovalLevel.findMany({
          where: { afceId: afce.id },
          orderBy: { level: "asc" },
        });

        const nextUnapprovedIdx = updatedLevels.findIndex(
          (l) => l.isRequired && l.status !== "Approved"
        );

        if (nextUnapprovedIdx === -1) {
          newStatus = "APPROVED";
          nextLevelNum = updatedLevels.length;
          nextApproverRole =
            updatedLevels[updatedLevels.length - 1]?.label || afce.currentApproverRole;
        } else {
          newStatus = "PENDING_APPROVAL";
          const nextLvl = updatedLevels[nextUnapprovedIdx];
          if (nextLvl.status !== "Pending") {
            await tx.afceApprovalLevel.update({
              where: { id: nextLvl.id },
              data: { status: "Pending" },
            });
          }
          nextLevelNum = nextLvl.level;
          nextApproverRole = nextLvl.label;
        }
      }

      const record = await tx.afceApprovalRecord.create({
        data: {
          afceId: afce.id,
          matrixLevelId: targetLevel?.id,
          approverName: parsed.approverName,
          approverRole: parsed.approverRole,
          approverJabatan: parsed.approverJabatan || parsed.approverRole,
          action: parsed.action,
          timestamp: now,
          approvalDate: actionDate,
          note: parsed.note,
          previousStatus,
          newStatus,
          sapDocNumber: parsed.sapDocNumber,
          sapEvidenceUrl: parsed.sapEvidenceUrl,
          recordedById: user.id,
        },
      });

      const updatedAfce = await tx.afce.update({
        where: { id: afce.id },
        data: {
          status: newStatus as never,
          currentLevel: nextLevelNum,
          currentApproverRole: nextApproverRole,
          sapDocNumber: parsed.sapDocNumber || afce.sapDocNumber,
          sapScreenshotUrl: parsed.sapEvidenceUrl || afce.sapScreenshotUrl,
          approvedAt: newStatus === "APPROVED" ? actionDate : afce.approvedAt,
        },
        include: {
          approvalMatrixLevels: { orderBy: { level: "asc" } },
          approvalRecords: { orderBy: { timestamp: "asc" } },
        },
      });

      // Sinkronkan tanggal pembaruan proyek agar tetap atomik tanpa perlu memanggil updateProjectAction dari klien
      await tx.project.update({
        where: { id: afce.projectId },
        data: { updatedAt: now },
      });

      await syncDocumentAttachmentTx(tx, {
        projectId: afce.projectId,
        attachmentValue: parsed.sapEvidenceUrl,
        category: "Evidence Persetujuan AFCE",
        docNumber: parsed.sapDocNumber || afce.afceNumber,
        fileNameFallback: `Evidence AFCE ${afce.afceNumber}`,
        uploadedById: user.id,
        uploadedBy: user.name,
      });

      const picRecipientIds =
        afce.project.picId && afce.project.picId !== user.id ? [afce.project.picId] : [];

      if (newStatus === "APPROVED" && picRecipientIds.length > 0) {
        await safeSendTargetedNotificationTx(tx, {
          userIds: picRecipientIds,
          type: "PENDING_APPROVAL",
          title: `AFCE disetujui: ${updatedAfce.afceNumber}`,
          message: `Dokumen AFCE ${updatedAfce.afceNumber} pada proyek ${afce.project.name} telah disetujui penuh oleh ${parsed.approverName}.`,
          priority: "info",
          linkUrl: `/workspace/${afce.projectId}/afce`,
          projectId: afce.projectId,
          projectCode: afce.project.projectCode,
          projectName: afce.project.name,
        });
      } else if (newStatus === "NEED_REVISION" && picRecipientIds.length > 0) {
        await safeSendTargetedNotificationTx(tx, {
          userIds: picRecipientIds,
          type: "PENDING_APPROVAL",
          title: `AFCE perlu revisi: ${updatedAfce.afceNumber}`,
          message: `Dokumen AFCE ${updatedAfce.afceNumber} pada proyek ${afce.project.name} diminta revisi oleh ${parsed.approverName}.`,
          priority: "warning",
          linkUrl: `/workspace/${afce.projectId}/afce`,
          projectId: afce.projectId,
          projectCode: afce.project.projectCode,
          projectName: afce.project.name,
        });
      } else if (newStatus === "REJECTED" && picRecipientIds.length > 0) {
        await safeSendTargetedNotificationTx(tx, {
          userIds: picRecipientIds,
          type: "PENDING_APPROVAL",
          title: `AFCE ditolak: ${updatedAfce.afceNumber}`,
          message: `Dokumen AFCE ${updatedAfce.afceNumber} pada proyek ${afce.project.name} ditolak oleh ${parsed.approverName}.`,
          priority: "critical",
          linkUrl: `/workspace/${afce.projectId}/afce`,
          projectId: afce.projectId,
          projectCode: afce.project.projectCode,
          projectName: afce.project.name,
        });
      } else if (parsed.action === "Approve" && newStatus === "PENDING_APPROVAL") {
        if (picRecipientIds.length > 0) {
          await safeSendTargetedNotificationTx(tx, {
            userIds: picRecipientIds,
            type: "PENDING_APPROVAL",
            title: `Persetujuan berjenjang AFCE: ${updatedAfce.afceNumber}`,
            message: `${parsed.approverName} menyetujui level sebelumnya pada AFCE ${updatedAfce.afceNumber}. Lanjut menunggu level ${nextLevelNum} (${nextApproverRole || "Approver"}).`,
            priority: "info",
            linkUrl: `/workspace/${afce.projectId}/afce`,
            projectId: afce.projectId,
            projectCode: afce.project.projectCode,
            projectName: afce.project.name,
          });
        }
        const approverIds = await resolveProjectApproverUserIdsTx(tx, afce.project, user.id);
        if (approverIds.length > 0) {
          await safeSendTargetedNotificationTx(tx, {
            userIds: approverIds,
            type: "PENDING_APPROVAL",
            title: `Persetujuan AFCE menunggu: ${updatedAfce.afceNumber}`,
            message: `Dokumen AFCE ${updatedAfce.afceNumber} pada proyek ${afce.project.name} menunggu persetujuan level ${nextLevelNum} (${nextApproverRole || "Approver"}).`,
            priority: "warning",
            linkUrl: `/workspace/${afce.projectId}/afce`,
            projectId: afce.projectId,
            projectCode: afce.project.projectCode,
            projectName: afce.project.name,
          });
        }
      }

      return { updatedAfce, record, previousStatus, prevLevel: afce.currentLevel, projectName: afce.project.name };
    });

    await recordServerAuditLog({
      action:
        parsed.action === "Approve"
          ? "APPROVE"
          : parsed.action === "Reject"
          ? "REJECT"
          : "UPDATE",
      entityType: "AFCE",
      entityId: txResult.updatedAfce.id,
      entityTitle: `AFCE ${txResult.updatedAfce.afceNumber}`,
      projectId: txResult.updatedAfce.projectId,
      projectName: txResult.projectName,
      beforeData: { status: txResult.previousStatus, currentLevel: txResult.prevLevel },
      afterData: {
        status: txResult.updatedAfce.status,
        currentLevel: txResult.updatedAfce.currentLevel,
      },
      notes: `Otorisasi AFCE (${parsed.action}) dicatat oleh ${user.name} untuk tingkat ${parsed.approverRole}`,
    });

    return {
      success: true,
      afce: toPlainObject(txResult.updatedAfce),
      record: toPlainObject(txResult.record),
    };
  } catch (err: unknown) {
    console.error("Gagal memproses approval AFCE:", err);
    return {
      success: false,
      error: formatActionError(
        err,
        "Gagal memproses persetujuan AFCE. Periksa isian Anda lalu coba lagi."
      ),
    };
  }
}

export async function submitAfceApprovalAction(
  afceId: string,
  note = "",
  submissionDate?: string
) {
  try {
    const user = await requireRole(["ADMIN", "PIC"]);
    const parsed = SubmitAfceApprovalSchema.parse({ afceId, note, submissionDate });

    const afceHeader = await db.afce.findUnique({
      where: { id: parsed.afceId },
      select: {
        id: true,
        projectId: true,
        deletedAt: true,
        project: { select: { id: true, name: true, deletedAt: true } },
      },
    });

    if (!afceHeader) {
      return {
        success: false,
        error: "Dokumen AFCE tidak ditemukan. Muat ulang halaman lalu coba lagi.",
      };
    }

    if (afceHeader.deletedAt || afceHeader.project.deletedAt) {
      return {
        success: false,
        error:
          "Dokumen AFCE atau proyek induk sudah berada di arsip terhapus. Pulihkan terlebih dahulu sebelum mengubah data.",
      };
    }

    await requireProjectManageAccess(user, afceHeader.projectId);

    const subDate = parsed.submissionDate ? new Date(parsed.submissionDate) : new Date();

    const txResult = await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM afce WHERE id = ${parsed.afceId} FOR UPDATE`;

      const afce = await tx.afce.findUnique({
        where: { id: parsed.afceId },
        include: {
          project: true,
          approvalMatrixLevels: { orderBy: { level: "asc" } },
        },
      });

      if (!afce || afce.deletedAt || afce.project.deletedAt) {
        throw new UserFacingError("Dokumen AFCE atau proyek induk berada dalam arsip terhapus.");
      }

      if (isProjectClosedOrCancelled(afce.project.status)) {
        throw new UserFacingError(
          "Dokumen AFCE tidak dapat diajukan karena proyek sudah berstatus Selesai atau Dibatalkan."
        );
      }

      if (afce.status !== "DRAFT" && afce.status !== "NEED_REVISION") {
        throw new UserFacingError(
          `Hanya dokumen AFCE berstatus Draft atau Perlu revisi yang dapat diajukan (status saat ini: ${afce.status}).`
        );
      }

      const levels = afce.approvalMatrixLevels;
      const resetFirstIdx = levels.findIndex((l) => l.status !== "Approved");
      const allLevelsApproved = levels.length > 0 && resetFirstIdx === -1;
      const targetFirst = resetFirstIdx !== -1 ? levels[resetFirstIdx] : levels[levels.length - 1];

      if (!allLevelsApproved) {
        for (const lvl of levels) {
          if (lvl.status !== "Approved") {
            await tx.afceApprovalLevel.update({
              where: { id: lvl.id },
              data: {
                status: targetFirst && lvl.id === targetFirst.id ? "Pending" : "Waiting",
              },
            });
          }
        }
      } else if (targetFirst) {
        // Jangan pernah melakukan auto-promote dari aksi PIC: buka kembali level terakhir untuk otorisasi Approver.
        await tx.afceApprovalLevel.update({
          where: { id: targetFirst.id },
          data: {
            status: "Pending",
            approverName: null,
            approverJabatan: targetFirst.label,
            decidedAt: null,
            note: null,
            sapDocNumber: null,
            sapEvidenceUrl: null,
          },
        });
      }

      const nextStatus = "PENDING_APPROVAL";

      const nextAfce = await tx.afce.update({
        where: { id: afce.id },
        data: {
          status: nextStatus,
          submittedAt: subDate,
          currentLevel: targetFirst ? targetFirst.level : 1,
          currentApproverRole: targetFirst ? targetFirst.label : afce.currentApproverRole,
        },
        include: {
          approvalMatrixLevels: { orderBy: { level: "asc" } },
          approvalRecords: { orderBy: { timestamp: "asc" } },
        },
      });

      await tx.afceApprovalRecord.create({
        data: {
          afceId: afce.id,
          matrixLevelId: targetFirst?.id,
          approverName: user.name,
          approverRole: "PIC Proyek",
          approverJabatan: user.jabatan || "PIC Proyek",
          action: "Submit",
          timestamp: new Date(),
          approvalDate: subDate,
          note:
            parsed.note ||
            "AFCE diajukan untuk proses persetujuan berjenjang sesuai SAP.",
          previousStatus: afce.status,
          newStatus: nextStatus,
          recordedById: user.id,
        },
      });

      const approverIds = await resolveProjectApproverUserIdsTx(tx, afce.project, user.id);
      if (approverIds.length > 0) {
        await safeSendTargetedNotificationTx(tx, {
          userIds: approverIds,
          type: "PENDING_APPROVAL",
          title: `Pengajuan AFCE menunggu: ${nextAfce.afceNumber}`,
          message: `${user.name} mengajukan AFCE ${nextAfce.afceNumber} pada proyek ${afce.project.name}. Menunggu persetujuan level ${nextAfce.currentLevel} (${nextAfce.currentApproverRole || "Approver"}).`,
          priority: "warning",
          linkUrl: `/workspace/${afce.projectId}/afce`,
          projectId: afce.projectId,
          projectCode: afce.project.projectCode,
          projectName: afce.project.name,
        });
      }

      return { nextAfce, previousStatus: afce.status, projectName: afce.project.name };
    });

    await recordServerAuditLog({
      action: "SUBMIT",
      entityType: "AFCE",
      entityId: txResult.nextAfce.id,
      entityTitle: `AFCE ${txResult.nextAfce.afceNumber}`,
      projectId: txResult.nextAfce.projectId,
      projectName: txResult.projectName,
      beforeData: { status: txResult.previousStatus },
      afterData: { status: txResult.nextAfce.status },
      notes: `AFCE diajukan ke proses persetujuan oleh ${user.name}`,
    });

    return { success: true, afce: toPlainObject(txResult.nextAfce) };
  } catch (err: unknown) {
    console.error("Gagal mengajukan persetujuan AFCE:", err);
    return {
      success: false,
      error: formatActionError(err, "Gagal mengajukan dokumen AFCE. Coba beberapa saat lagi."),
    };
  }
}

export async function updateAfceAction(afceId: string, rawUpdates: unknown) {
  try {
    const user = await requireRole(["ADMIN", "PIC"]);
    const parsed = UpdateAfceSchema.parse(rawUpdates);

    const existingHeader = await db.afce.findUnique({
      where: { id: afceId },
      select: {
        id: true,
        projectId: true,
        deletedAt: true,
        project: { select: { id: true, name: true, deletedAt: true } },
      },
    });
    if (!existingHeader || existingHeader.deletedAt || existingHeader.project.deletedAt) {
      return { success: false, error: "Dokumen AFCE atau proyek induk berada dalam arsip terhapus." };
    }

    await requireProjectManageAccess(user, existingHeader.projectId);

    const txResult = await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM afce WHERE id = ${afceId} FOR UPDATE`;

      const existing = await tx.afce.findUnique({
        where: { id: afceId },
        include: { project: true, approvalMatrixLevels: { orderBy: { level: "asc" } } },
      });
      if (!existing || existing.deletedAt || existing.project.deletedAt) {
        throw new UserFacingError("Dokumen AFCE atau proyek induk berada dalam arsip terhapus.");
      }

      if (isProjectClosedOrCancelled(existing.project.status)) {
        throw new UserFacingError(
          "Dokumen AFCE tidak dapat diubah karena proyek sudah berstatus Selesai atau Dibatalkan."
        );
      }

      if (existing.status === "REJECTED") {
        throw new UserFacingError(
          "Dokumen AFCE yang sudah Ditolak tidak dapat diubah lagi. Buat dokumen AFCE baru jika diperlukan."
        );
      }

      if (existing.status === "APPROVED") {
        throw new UserFacingError(
          "Dokumen AFCE yang sudah Disetujui tidak dapat diubah lagi. Seluruh informasi dan dokumen referensi terkunci."
        );
      }

      const nextAmount = parsed.value !== undefined ? parsed.value : Number(existing.amount);
      const amountChanged = parsed.value !== undefined && parsed.value !== Number(existing.amount);
      let approvalLevelsReset = false;

      let matrixSyncData: {
        requiredLevels?: number;
        currentLevel?: number;
        currentApproverRole?: string;
        approvedAt?: Date | null;
      } = {};

      if (amountChanged) {
        const dbRules = await tx.approvalMatrixRule.findMany({
          where: { active: true },
          orderBy: { minValue: "asc" },
        });
        const matchedTier = findMatchingApprovalTier(nextAmount, dbRules);
        const tierCodes =
          matchedTier && Array.isArray(matchedTier.levels)
            ? (matchedTier.levels as string[]).filter(Boolean)
            : [];
        const fallbackCodes = existing.approvalMatrixLevels
          .map((l) => l.code)
          .filter(Boolean);
        const effectiveCodes =
          tierCodes.length > 0
            ? tierCodes
            : fallbackCodes.length > 0
            ? fallbackCodes
            : ["WM"];

        await tx.afceApprovalLevel.deleteMany({ where: { afceId } });

        // Saat nominal AFCE berubah, reset seluruh progres persetujuan level sebelumnya (jangan pernah mempertahankan status Approved atau melakukan auto-promote).
        const mappedLevels = effectiveCodes.map((code, idx) => {
          const label = APPROVAL_LEVEL_LABELS[code as ApprovalLevel] || code;
          return {
            afceId,
            level: idx + 1,
            code,
            label,
            isRequired: true,
            status: existing.status !== "DRAFT" && idx === 0 ? "Pending" : "Waiting",
            approverName: null,
            approverJabatan: label,
            decidedAt: null,
            note: null,
            sapDocNumber: null,
            sapEvidenceUrl: null,
          };
        });

        await tx.afceApprovalLevel.createMany({
          data: mappedLevels,
        });

        approvalLevelsReset = existing.status !== "DRAFT";
        matrixSyncData = {
          requiredLevels: effectiveCodes.length,
          currentLevel: existing.status === "DRAFT" ? 0 : 1,
          currentApproverRole: mappedLevels[0]?.label || "Water Management",
          approvedAt: null,
        };
      }

      const savedAfce = await tx.afce.update({
        where: { id: afceId },
        data: {
          afceNumber: parsed.afceNumber,
          amount: parsed.value !== undefined ? parsed.value : undefined,
          sapDocNumber:
            parsed.sapDocNumber !== undefined ? parsed.sapDocNumber : undefined,
          sapReference:
            parsed.sapReference !== undefined ? parsed.sapReference : undefined,
          sapScreenshotUrl:
            parsed.sapScreenshotUrl !== undefined
              ? parsed.sapScreenshotUrl
              : parsed.sapScreenshotPlaceholder !== undefined
              ? parsed.sapScreenshotPlaceholder
              : undefined,
          ...matrixSyncData,
        },
        include: {
          approvalMatrixLevels: { orderBy: { level: "asc" } },
          approvalRecords: { orderBy: { timestamp: "asc" } },
        },
      });

      await syncDocumentAttachmentTx(tx, {
        projectId: existing.projectId,
        attachmentValue: parsed.sapScreenshotUrl ?? parsed.sapScreenshotPlaceholder,
        category: "Dokumen AFCE",
        docNumber: savedAfce.afceNumber,
        fileNameFallback: `AFCE ${savedAfce.afceNumber}`,
        uploadedById: user.id,
        uploadedBy: user.name,
      });

      return { savedAfce, existing, approvalLevelsReset };
    });

    await recordServerAuditLog({
      action: "UPDATE",
      entityType: "AFCE",
      entityId: txResult.existing.id,
      entityTitle: `AFCE ${txResult.savedAfce.afceNumber}`,
      projectId: txResult.existing.projectId,
      projectName: txResult.existing.project.name,
      beforeData: {
        afceNumber: txResult.existing.afceNumber,
        amount: Number(txResult.existing.amount),
        status: txResult.existing.status,
      },
      afterData: {
        afceNumber: txResult.savedAfce.afceNumber,
        amount: Number(txResult.savedAfce.amount),
        status: txResult.savedAfce.status,
      },
      notes: txResult.approvalLevelsReset
        ? `Dokumen AFCE diperbarui oleh ${user.name}; seluruh level persetujuan direset ulang karena nominal anggaran berubah.`
        : `Dokumen AFCE diperbarui oleh ${user.name}`,
    });

    return { success: true, afce: toPlainObject(txResult.savedAfce) };
  } catch (err: unknown) {
    console.error("Gagal memperbarui AFCE:", err);
    return {
      success: false,
      error: formatActionError(
        err,
        "Gagal memperbarui dokumen AFCE. Periksa isian Anda lalu coba lagi."
      ),
    };
  }
}

export async function syncAfceWithMatrixAction(afceId: string, _matrixLevels?: unknown[]) {
  try {
    const user = await requireRole(["ADMIN", "PIC"]);
    const parsed = SyncAfceMatrixSchema.parse({ afceId, matrixLevels: _matrixLevels });

    const afceHeader = await db.afce.findUnique({
      where: { id: parsed.afceId },
      select: {
        id: true,
        projectId: true,
        deletedAt: true,
        project: { select: { id: true, name: true, deletedAt: true } },
      },
    });

    if (!afceHeader || afceHeader.deletedAt || afceHeader.project.deletedAt) {
      return { success: false, error: "Dokumen AFCE atau proyek induk berada dalam arsip terhapus." };
    }

    await requireProjectManageAccess(user, afceHeader.projectId);

    const txResult = await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM afce WHERE id = ${parsed.afceId} FOR UPDATE`;

      const afce = await tx.afce.findUnique({
        where: { id: parsed.afceId },
        include: { approvalMatrixLevels: { orderBy: { level: "asc" } }, project: true },
      });

      if (!afce || afce.deletedAt || afce.project.deletedAt) {
        throw new UserFacingError("Dokumen AFCE atau proyek induk berada dalam arsip terhapus.");
      }

      if (isProjectClosedOrCancelled(afce.project.status)) {
        throw new UserFacingError(
          "Matriks persetujuan AFCE tidak dapat disinkronkan karena proyek sudah berstatus Selesai atau Dibatalkan."
        );
      }

      if (afce.status === "APPROVED") {
        throw new UserFacingError(
          "Matriks persetujuan AFCE yang sudah Disetujui tidak dapat diubah ulang."
        );
      }

      if (afce.status === "REJECTED") {
        throw new UserFacingError(
          "Matriks persetujuan AFCE yang sudah Ditolak tidak dapat disinkronkan ulang."
        );
      }

      const afceAmount = Number(afce.amount);
      const dbRules = await tx.approvalMatrixRule.findMany({
        where: { active: true },
        orderBy: { minValue: "asc" },
      });
      const matchedTier = findMatchingApprovalTier(afceAmount, dbRules);

      const activeCodes =
        matchedTier && Array.isArray(matchedTier.levels)
          ? (matchedTier.levels as string[]).filter(Boolean)
          : [];
      const effectiveCodes = activeCodes.length > 0 ? activeCodes : ["WM"];

      const existingByCode = new Map(afce.approvalMatrixLevels.map((lvl) => [lvl.code, lvl]));

      await tx.afceApprovalLevel.deleteMany({
        where: { afceId: parsed.afceId },
      });

      const serverLevels = effectiveCodes.map((code, idx) => {
        const label = APPROVAL_LEVEL_LABELS[code as ApprovalLevel] || code;
        const prevMatch = existingByCode.get(code);
        const wasApproved = afce.status !== "DRAFT" && prevMatch?.status === "Approved";
        return {
          afceId: parsed.afceId,
          level: idx + 1,
          code,
          label,
          isRequired: true,
          status: wasApproved ? "Approved" : "Waiting",
          approverName: wasApproved ? prevMatch.approverName : null,
          approverJabatan: prevMatch?.approverJabatan || label,
          decidedAt: wasApproved ? prevMatch.decidedAt : null,
          note: wasApproved ? prevMatch.note : null,
          sapDocNumber: wasApproved ? prevMatch.sapDocNumber : null,
          sapEvidenceUrl: wasApproved ? prevMatch.sapEvidenceUrl : null,
        };
      });

      const firstUnapproved = serverLevels.findIndex((l) => l.status !== "Approved");
      if (afce.status !== "DRAFT") {
        if (firstUnapproved !== -1) {
          serverLevels[firstUnapproved].status = "Pending";
        } else if (serverLevels.length > 0) {
          // Ketika aturan matriks menyusut dan seluruh level tersisa pernah Approved,
          // JANGAN pernah auto-promote ke APPROVED oleh PIC; buka kembali level terakhir untuk pengesahan Approver.
          const lastIdx = serverLevels.length - 1;
          serverLevels[lastIdx] = {
            ...serverLevels[lastIdx],
            status: "Pending",
            approverName: null,
            approverJabatan: serverLevels[lastIdx].label,
            decidedAt: null,
            note: null,
            sapDocNumber: null,
            sapEvidenceUrl: null,
          };
        }
      }

      await tx.afceApprovalLevel.createMany({
        data: serverLevels,
      });

      const nextStatus =
        afce.status === "DRAFT"
          ? "DRAFT"
          : afce.status === "NEED_REVISION"
          ? "NEED_REVISION"
          : "PENDING_APPROVAL";

      const currentLevel =
        afce.status === "DRAFT"
          ? 0
          : firstUnapproved !== -1
          ? firstUnapproved + 1
          : serverLevels.length;
      const currentApproverRole =
        firstUnapproved !== -1
          ? serverLevels[firstUnapproved]?.label
          : serverLevels[serverLevels.length - 1]?.label || afce.currentApproverRole;

      const updated = await tx.afce.update({
        where: { id: parsed.afceId },
        data: {
          requiredLevels: serverLevels.length,
          currentLevel,
          currentApproverRole,
          status: nextStatus as never,
        },
        include: {
          approvalMatrixLevels: { orderBy: { level: "asc" } },
          approvalRecords: { orderBy: { timestamp: "asc" } },
        },
      });

      return {
        updated,
        previousStatus: afce.status,
        previousRequiredLevels: afce.requiredLevels,
        projectName: afce.project.name,
      };
    });

    await recordServerAuditLog({
      action: "UPDATE",
      entityType: "AFCE",
      entityId: txResult.updated.id,
      entityTitle: `AFCE ${txResult.updated.afceNumber}`,
      projectId: txResult.updated.projectId,
      projectName: txResult.projectName,
      beforeData: {
        status: txResult.previousStatus,
        requiredLevels: txResult.previousRequiredLevels,
      },
      afterData: {
        status: txResult.updated.status,
        requiredLevels: txResult.updated.requiredLevels,
      },
      notes: `Matriks otorisasi AFCE disinkronkan dengan SOP terbaru oleh ${user.name}`,
    });

    return { success: true, afce: toPlainObject(txResult.updated) };
  } catch (err: unknown) {
    console.error("Gagal menyinkronkan matriks AFCE:", err);
    return {
      success: false,
      error: formatActionError(err, "Gagal menyinkronkan matriks AFCE. Coba beberapa saat lagi."),
    };
  }
}

export async function softDeleteAfceAction(afceId: string) {
  try {
    const user = await requireRole(["ADMIN", "PIC"]);
    const existingHeader = await db.afce.findUnique({
      where: { id: afceId },
      select: { id: true, projectId: true },
    });
    if (!existingHeader) {
      return { success: false, error: "Dokumen AFCE tidak ditemukan." };
    }
    await requireProjectManageAccess(user, existingHeader.projectId);

    const txResult = await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM afce WHERE id = ${afceId} FOR UPDATE`;

      const existing = await tx.afce.findUnique({
        where: { id: afceId },
        include: { project: { select: { id: true, name: true, status: true, deletedAt: true } } },
      });
      if (!existing || existing.project.deletedAt) {
        throw new UserFacingError("Dokumen AFCE atau proyek induk tidak ditemukan.");
      }
      if (isProjectClosedOrCancelled(existing.project.status)) {
        throw new UserFacingError(
          "Dokumen AFCE tidak dapat diarsipkan karena proyek sudah berstatus Selesai atau Dibatalkan."
        );
      }

      const [activeLinkedPr, activeLinkedUspk] = await Promise.all([
        tx.purchaseRequisition.count({
          where: { afceId, deletedAt: null },
        }),
        tx.uspk.count({
          where: { afceId, deletedAt: null },
        }),
      ]);

      if (activeLinkedPr > 0 || activeLinkedUspk > 0) {
        throw new UserFacingError(
          "AFCE belum bisa diarsipkan karena masih terhubung ke PR atau USPK aktif. Arsipkan PR atau USPK tersebut terlebih dahulu."
        );
      }

      const updated = await tx.afce.update({
        where: { id: afceId },
        data: { deletedAt: new Date() },
      });

      return { existing, updated };
    });

    await recordServerAuditLog({
      action: "DELETE",
      entityType: "AFCE",
      entityId: txResult.existing.id,
      entityTitle: `AFCE ${txResult.existing.afceNumber}`,
      projectId: txResult.existing.projectId,
      projectName: txResult.existing.project.name,
      beforeData: { deletedAt: txResult.existing.deletedAt },
      afterData: { deletedAt: txResult.updated.deletedAt },
      notes: `Dokumen AFCE ${txResult.existing.afceNumber} dipindahkan ke arsip terhapus oleh ${user.name}`,
    });

    return { success: true };
  } catch (err: unknown) {
    console.error("Gagal mengarsipkan AFCE:", err);
    return {
      success: false,
      error: formatActionError(err, "Gagal mengarsipkan dokumen AFCE. Coba beberapa saat lagi."),
    };
  }
}

export async function restoreAfceAction(afceId: string) {
  try {
    const user = await requireRole(["ADMIN", "PIC"]);
    const existingHeader = await db.afce.findUnique({
      where: { id: afceId },
      select: { id: true, projectId: true },
    });
    if (!existingHeader) {
      return { success: false, error: "Dokumen AFCE tidak ditemukan." };
    }
    await requireProjectManageAccess(user, existingHeader.projectId);

    const existing = await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM projects WHERE id = ${existingHeader.projectId} FOR UPDATE`;

      const row = await tx.afce.findUnique({
        where: { id: afceId },
        include: { project: { select: { id: true, name: true, status: true, deletedAt: true } } },
      });
      if (!row) {
        throw new UserFacingError("Dokumen AFCE tidak ditemukan.");
      }
      if (row.project.deletedAt) {
        throw new UserFacingError(
          "Proyek induk berada di arsip terhapus. Pulihkan proyek terlebih dahulu sebelum memulihkan AFCE."
        );
      }
      if (isProjectClosedOrCancelled(row.project.status)) {
        throw new UserFacingError(
          "Dokumen AFCE tidak dapat dipulihkan karena proyek sudah berstatus Selesai atau Dibatalkan."
        );
      }

      if (row.status !== "REJECTED") {
        const conflictAfce = await tx.afce.findFirst({
          where: {
            projectId: row.projectId,
            deletedAt: null,
            status: { not: "REJECTED" },
            id: { not: afceId },
          },
          select: { id: true, afceNumber: true },
        });
        if (conflictAfce) {
          throw new UserFacingError(
            `Proyek sudah memiliki AFCE aktif (${conflictAfce.afceNumber}). Arsipkan AFCE itu terlebih dahulu.`
          );
        }
      }

      await tx.afce.update({
        where: { id: afceId },
        data: { deletedAt: null },
      });

      return row;
    });

    await recordServerAuditLog({
      action: "UPDATE",
      entityType: "AFCE",
      entityId: existing.id,
      entityTitle: `AFCE ${existing.afceNumber}`,
      projectId: existing.projectId,
      projectName: existing.project.name,
      beforeData: { deletedAt: existing.deletedAt },
      afterData: { deletedAt: null },
      notes: `Dokumen AFCE ${existing.afceNumber} dipulihkan oleh ${user.name}`,
    });

    return { success: true };
  } catch (err: unknown) {
    console.error("Gagal memulihkan AFCE:", err);
    return {
      success: false,
      error: formatActionError(err, "Gagal memulihkan dokumen AFCE. Coba beberapa saat lagi."),
    };
  }
}
