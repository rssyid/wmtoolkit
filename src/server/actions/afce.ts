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
import {
  CreateAfceSchema,
  ProcessAfceActionSchema,
  SubmitAfceApprovalSchema,
  UpdateAfceSchema,
  SyncAfceMatrixSchema,
} from "@/server/schemas";
import { syncDocumentAttachmentTx } from "@/server/document-attachments";

function toAfceDbStatus(
  status?: string
): "DRAFT" | "PENDING_APPROVAL" | "APPROVED" | "REJECTED" | "NEED_REVISION" | undefined {
  switch (status) {
    case "Draft":
    case "DRAFT":
      return "DRAFT";
    case "Pending Approval":
    case "PENDING_APPROVAL":
      return "PENDING_APPROVAL";
    case "Approved":
    case "APPROVED":
      return "APPROVED";
    case "Rejected":
    case "REJECTED":
      return "REJECTED";
    case "Need Revision":
    case "NEED_REVISION":
      return "NEED_REVISION";
    default:
      return undefined;
  }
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
    const matchedTier =
      dbRules.find((t) => parsed.value >= Number(t.minValue) && parsed.value <= Number(t.maxValue)) ||
      dbRules[dbRules.length - 1];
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

      if (afce.status !== "DRAFT" && afce.status !== "NEED_REVISION") {
        throw new UserFacingError(
          `Hanya dokumen AFCE berstatus Draft atau Perlu revisi yang dapat diajukan (status saat ini: ${afce.status}).`
        );
      }

      const levels = afce.approvalMatrixLevels;
      const resetFirstIdx = levels.findIndex((l) => l.status !== "Approved");
      const targetFirst = resetFirstIdx !== -1 ? levels[resetFirstIdx] : levels[0];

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

      const nextAfce = await tx.afce.update({
        where: { id: afce.id },
        data: {
          status: "PENDING_APPROVAL",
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
          note: parsed.note || "AFCE diajukan untuk proses persetujuan berjenjang sesuai SAP.",
          previousStatus: afce.status,
          newStatus: "PENDING_APPROVAL",
          recordedById: user.id,
        },
      });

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

      const nextAmount = parsed.value !== undefined ? parsed.value : Number(existing.amount);
      const amountChanged = parsed.value !== undefined && parsed.value !== Number(existing.amount);

      if (existing.status === "APPROVED" && amountChanged) {
        throw new UserFacingError(
          "Nominal anggaran AFCE yang sudah berstatus Disetujui belum bisa diubah."
        );
      }

      let matrixSyncData: {
        requiredLevels?: number;
        currentLevel?: number;
        currentApproverRole?: string;
        status?: "DRAFT" | "PENDING_APPROVAL" | "APPROVED" | "REJECTED" | "NEED_REVISION";
        approvedAt?: Date | null;
      } = {};

      if (amountChanged) {
        const dbRules = await tx.approvalMatrixRule.findMany({
          where: { active: true },
          orderBy: { minValue: "asc" },
        });
        const matchedTier =
          dbRules.find(
            (t) => nextAmount >= Number(t.minValue) && nextAmount <= Number(t.maxValue)
          ) || dbRules[dbRules.length - 1];

        if (matchedTier && Array.isArray(matchedTier.levels)) {
          const activeCodes = (matchedTier.levels as string[]).filter(Boolean);
          const effectiveCodes = activeCodes.length > 0 ? activeCodes : ["WM"];

          await tx.afceApprovalLevel.deleteMany({ where: { afceId } });

          const mappedLevels = effectiveCodes.map((code, idx) => {
            const label = APPROVAL_LEVEL_LABELS[code as ApprovalLevel] || code;
            const prevMatch = existing.approvalMatrixLevels.find((l) => l.code === code);
            const lvlStatus = prevMatch?.status === "Approved" ? "Approved" : "Waiting";
            return {
              afceId,
              level: idx + 1,
              code,
              label,
              isRequired: true,
              status: lvlStatus,
              approverName: prevMatch?.status === "Approved" ? prevMatch.approverName : undefined,
              approverJabatan: prevMatch?.approverJabatan || label,
              decidedAt: prevMatch?.status === "Approved" ? prevMatch.decidedAt : undefined,
              note: prevMatch?.status === "Approved" ? prevMatch.note : undefined,
              sapDocNumber: prevMatch?.status === "Approved" ? prevMatch.sapDocNumber : undefined,
              sapEvidenceUrl: prevMatch?.status === "Approved" ? prevMatch.sapEvidenceUrl : undefined,
            };
          });

          const firstUnapprovedIdx = mappedLevels.findIndex((l) => l.status !== "Approved");
          if (existing.status !== "DRAFT" && firstUnapprovedIdx !== -1) {
            mappedLevels[firstUnapprovedIdx].status = "Pending";
          }

          await tx.afceApprovalLevel.createMany({
            data: mappedLevels,
          });

          if (firstUnapprovedIdx === -1) {
            matrixSyncData = {
              requiredLevels: effectiveCodes.length,
              currentLevel: effectiveCodes.length,
              currentApproverRole: mappedLevels[mappedLevels.length - 1]?.label || existing.currentApproverRole || "Water Management",
            };
          } else {
            const nextStatus =
              existing.status === "APPROVED" ? "PENDING_APPROVAL" : existing.status;
            matrixSyncData = {
              requiredLevels: effectiveCodes.length,
              currentLevel: existing.status === "DRAFT" ? 0 : firstUnapprovedIdx + 1,
              currentApproverRole: mappedLevels[firstUnapprovedIdx]?.label || "Water Management",
              status: nextStatus,
              ...(existing.status === "APPROVED" ? { approvedAt: null } : {}),
            };
          }
        }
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

      return { savedAfce, existing };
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
      notes: `Dokumen AFCE diperbarui oleh ${user.name}`,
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

      if (afce.status === "APPROVED") {
        throw new UserFacingError(
          "Matriks persetujuan AFCE yang sudah Disetujui tidak dapat diubah ulang."
        );
      }

      const afceAmount = Number(afce.amount);
      const dbRules = await tx.approvalMatrixRule.findMany({
        where: { active: true },
        orderBy: { minValue: "asc" },
      });
      const matchedTier =
        dbRules.find((t) => afceAmount >= Number(t.minValue) && afceAmount <= Number(t.maxValue)) ||
        dbRules[dbRules.length - 1];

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
        const wasApproved = prevMatch?.status === "Approved";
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
      if (afce.status !== "DRAFT" && firstUnapproved !== -1) {
        serverLevels[firstUnapproved].status = "Pending";
      }

      await tx.afceApprovalLevel.createMany({
        data: serverLevels,
      });

      const nextStatus =
        afce.status === "DRAFT"
          ? "DRAFT"
          : afce.status === "REJECTED"
          ? "REJECTED"
          : afce.status === "NEED_REVISION"
          ? "NEED_REVISION"
          : "PENDING_APPROVAL";

      const currentLevel =
        firstUnapproved !== -1 ? firstUnapproved + 1 : serverLevels.length;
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

      return { updated, projectName: afce.project.name };
    });

    await recordServerAuditLog({
      action: "UPDATE",
      entityType: "AFCE",
      entityId: txResult.updated.id,
      entityTitle: `AFCE ${txResult.updated.afceNumber}`,
      projectId: txResult.updated.projectId,
      projectName: txResult.projectName,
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
    const existing = await db.afce.findUnique({
      where: { id: afceId },
      include: { project: { select: { id: true, name: true } } },
    });
    if (!existing) {
      return { success: false, error: "Dokumen AFCE tidak ditemukan." };
    }
    await requireProjectManageAccess(user, existing.projectId);

    const activeLinkedPr = await db.purchaseRequisition.count({
      where: { afceId, deletedAt: null },
    });
    const activeLinkedUspk = await db.uspk.count({
      where: { afceId, deletedAt: null },
    });
    if (activeLinkedPr > 0 || activeLinkedUspk > 0) {
      return {
        success: false,
        error:
          "AFCE belum bisa diarsipkan karena masih terhubung ke PR atau USPK aktif. Arsipkan PR atau USPK tersebut terlebih dahulu.",
      };
    }

    const updated = await db.afce.update({
      where: { id: afceId },
      data: { deletedAt: new Date() },
    });

    await recordServerAuditLog({
      action: "DELETE",
      entityType: "AFCE",
      entityId: existing.id,
      entityTitle: `AFCE ${existing.afceNumber}`,
      projectId: existing.projectId,
      projectName: existing.project.name,
      beforeData: { deletedAt: existing.deletedAt },
      afterData: { deletedAt: updated.deletedAt },
      notes: `Dokumen AFCE ${existing.afceNumber} dipindahkan ke arsip terhapus oleh ${user.name}`,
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
        include: { project: { select: { id: true, name: true, deletedAt: true } } },
      });
      if (!row) {
        throw new UserFacingError("Dokumen AFCE tidak ditemukan.");
      }
      if (row.project.deletedAt) {
        throw new UserFacingError(
          "Proyek induk berada di arsip terhapus. Pulihkan proyek terlebih dahulu sebelum memulihkan AFCE."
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
