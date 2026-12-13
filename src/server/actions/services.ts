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
import {
  CreateUspkSchema,
  UpdateUspkSchema,
  UpdateUspkStatusSchema,
  CreateTechnicalEvaluationSchema,
  CreateSpkSchema,
  UpdateSpkSchema,
  UpdateSpkStatusSchema,
  CreateServiceHandoverSchema,
  UpdateServiceHandoverSchema,
} from "@/server/schemas";
import { syncPhysicalWorkItemProgressTx } from "@/server/work-item-progress";
import { syncDocumentAttachmentTx } from "@/server/document-attachments";
import { canAccessCompany } from "@/lib/access-control";
import {
  createTargetedNotificationsTx,
  type TargetedNotificationParams,
} from "@/server/notifications";
import {
  validateServiceHandoverMutation,
  validateSpkCreateStatus,
  validateSpkStatusTransition,
  validateUspkCreateStatus,
  validateUspkStatusTransition,
} from "@/server/workflow-state-guards";
import { isProjectClosedOrCancelled } from "@/server/actions/projects/shared";

type ServicesTxClient = Parameters<Parameters<typeof db.$transaction>[0]>[0];

async function resolveProjectApproverUserIdsTx(
  tx: ServicesTxClient,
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

async function safeSendTargetedNotificationTx(
  tx: ServicesTxClient,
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

export async function createUspkAction(rawInput: unknown) {
  try {
    const user = await requireRole(["ADMIN", "PIC"]);
    const parsed = CreateUspkSchema.parse(rawInput);

    const uspkCreateGuard = validateUspkCreateStatus(parsed.status);
    if (!uspkCreateGuard.allowed) {
      return {
        success: false,
        error: uspkCreateGuard.message,
      };
    }

    const project = await requireProjectManageAccess(user, parsed.projectId);
    if (!project || project.deletedAt) {
      return {
        success: false,
        error: "Proyek rujukan tidak ditemukan atau sudah diarsipkan. Muat ulang halaman lalu pilih proyek aktif.",
      };
    }

    const afce = parsed.afceId
      ? await db.afce.findFirst({
          where: { id: parsed.afceId, projectId: parsed.projectId, deletedAt: null, status: "APPROVED" },
          select: { id: true },
        })
      : await db.afce.findFirst({
          where: { projectId: parsed.projectId, deletedAt: null, status: "APPROVED" },
          select: { id: true },
        });

    if (!afce) {
      return {
        success: false,
        error: "Usulan SPK (USPK) belum bisa dibuat sebelum dokumen AFCE proyek berstatus Disetujui.",
      };
    }

    const normalizedWorkItemId = parsed.workItemId?.trim() || undefined;
    if (normalizedWorkItemId) {
      const workItem = await db.workItem.findFirst({
        where: { id: normalizedWorkItemId, projectId: parsed.projectId },
        select: { id: true },
      });
      if (!workItem) {
        return {
          success: false,
          error: "Item pekerjaan (WBS) rujukan tidak ditemukan pada proyek ini. Pilih ulang item WBS lalu coba lagi.",
        };
      }
    }

    const uspk = await db.$transaction(async (tx) => {
      // Kunci baris proyek dan AFCE agar status proyek & persetujuan AFCE tidak berubah secara konkuren (anti-TOCTOU).
      await tx.$queryRaw`SELECT id FROM projects WHERE id = ${parsed.projectId} FOR UPDATE`;
      await tx.$queryRaw`SELECT id FROM afce WHERE "projectId" = ${parsed.projectId} AND "deletedAt" IS NULL FOR UPDATE`;

      const lockedProject = await tx.project.findUnique({
        where: { id: parsed.projectId },
        select: { id: true, status: true, deletedAt: true },
      });
      if (!lockedProject || lockedProject.deletedAt) {
        throw new UserFacingError(
          "Proyek rujukan tidak ditemukan atau sudah berada di Recycle Bin. Pulihkan proyek terlebih dahulu."
        );
      }
      if (isProjectClosedOrCancelled(lockedProject.status)) {
        throw new UserFacingError(
          "Usulan SPK (USPK) belum bisa dibuat karena proyek sudah berstatus Selesai atau Dibatalkan."
        );
      }

      const lockedAfce = parsed.afceId
        ? await tx.afce.findFirst({
            where: {
              id: parsed.afceId,
              projectId: parsed.projectId,
              deletedAt: null,
              status: "APPROVED",
            },
            select: { id: true, status: true },
          })
        : await tx.afce.findFirst({
            where: { projectId: parsed.projectId, deletedAt: null, status: "APPROVED" },
            select: { id: true, status: true },
          });

      if (!lockedAfce || (lockedAfce.status !== undefined && lockedAfce.status !== "APPROVED")) {
        throw new UserFacingError(
          "Usulan SPK (USPK) belum bisa dibuat sebelum dokumen AFCE proyek berstatus Disetujui."
        );
      }

      const created = await tx.uspk.create({
        data: {
          afceId: lockedAfce.id,
          projectId: parsed.projectId,
          workItemId: normalizedWorkItemId,
          uspkNumber: parsed.uspkNumber,
          vendorName: parsed.vendorName,
          vendorId: parsed.vendorId || undefined,
          scope: parsed.scope,
          value: parsed.value,
          targetVolume: parsed.targetVolume,
          unit: parsed.unit,
          startDate: new Date(parsed.startDate),
          endDate: new Date(parsed.endDate),
          status: parsed.status as never,
          submittedAt: parsed.submittedAt
            ? new Date(parsed.submittedAt)
            : parsed.status === "SUBMITTED"
            ? new Date()
            : undefined,
          attachmentName: parsed.attachmentName,
          createdById: user.id,
          createdBy: parsed.createdBy || user.name,
        },
        include: { project: true },
      });

      await syncDocumentAttachmentTx(tx, {
        projectId: parsed.projectId,
        attachmentValue: parsed.attachmentName,
        category: "Usulan SPK (USPK)",
        docNumber: created.uspkNumber,
        fileNameFallback: `USPK ${created.uspkNumber}`,
        uploadedById: user.id,
        uploadedBy: user.name,
      });

      return created;
    });

    const overBudgetNote = parsed.overBudgetReason?.trim()
      ? ` | Alasan Over-Budget AFCE: ${parsed.overBudgetReason.trim()}`
      : "";

    await recordServerAuditLog({
      action: "CREATE",
      entityType: "USPK",
      entityId: uspk.id,
      entityTitle: `USPK ${uspk.uspkNumber}`,
      projectId: uspk.projectId,
      projectName: uspk.project.name,
      afterData: {
        uspkNumber: uspk.uspkNumber,
        vendorName: uspk.vendorName,
        value: Number(uspk.value),
        overBudgetReason: parsed.overBudgetReason || undefined,
      },
      notes: `Usulan SPK (${uspk.uspkNumber}) jasa kontraktor ${uspk.vendorName} dibuat oleh ${user.name}${overBudgetNote}`,
    });

    return { success: true, uspk: toPlainObject(uspk) };
  } catch (err: unknown) {
    console.error("Gagal membuat USPK:", err);
    return {
      success: false,
      error: formatActionError(err, "Gagal membuat Usulan SPK. Periksa isian Anda lalu coba lagi."),
    };
  }
}

export async function updateUspkAction(uspkId: string, rawInput: unknown) {
  try {
    const user = await requireRole(["ADMIN", "PIC"]);
    const parsed = UpdateUspkSchema.parse(rawInput);

    const existingHeader = await db.uspk.findUnique({
      where: { id: uspkId },
      include: { project: { select: { id: true, name: true, deletedAt: true } } },
    });
    if (!existingHeader || existingHeader.deletedAt || existingHeader.project.deletedAt) {
      return {
        success: false,
        error: "Dokumen USPK atau proyek induk tidak ditemukan atau sudah diarsipkan. Muat ulang halaman lalu coba lagi.",
      };
    }

    await requireProjectManageAccess(user, existingHeader.projectId);

    const normalizedWorkItemId =
      parsed.workItemId !== undefined ? parsed.workItemId?.trim() || null : undefined;
    if (normalizedWorkItemId) {
      const workItem = await db.workItem.findFirst({
        where: { id: normalizedWorkItemId, projectId: existingHeader.projectId },
        select: { id: true },
      });
      if (!workItem) {
        return {
          success: false,
          error:
            "Item pekerjaan (WBS) rujukan tidak ditemukan pada proyek ini. Pilih ulang item WBS lalu coba lagi.",
        };
      }
    }

    const txResult = await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM uspk WHERE id = ${uspkId} FOR UPDATE`;

      const existing = await tx.uspk.findUnique({
        where: { id: uspkId },
        include: { project: { select: { id: true, name: true, status: true, deletedAt: true } } },
      });
      if (!existing || existing.deletedAt || existing.project.deletedAt) {
        throw new UserFacingError(
          "Dokumen USPK atau proyek induk tidak ditemukan atau sudah diarsipkan. Muat ulang halaman lalu coba lagi."
        );
      }
      if (isProjectClosedOrCancelled(existing.project.status)) {
        throw new UserFacingError(
          "Usulan SPK (USPK) tidak dapat diubah karena proyek sudah berstatus Selesai atau Dibatalkan."
        );
      }

      if (parsed.status !== undefined) {
        const activeSpk = await tx.spk.findFirst({
          where: { uspkId, deletedAt: null },
          select: { spkNumber: true },
        });
        const guard = validateUspkStatusTransition({
          uspkNumber: existing.uspkNumber,
          currentStatus: existing.status,
          nextStatus: parsed.status,
          allowDecisionStatuses: false,
          activeSpkNumber: activeSpk?.spkNumber,
        });
        if (!guard.allowed) {
          throw new UserFacingError(guard.message);
        }
      }

      const next = await tx.uspk.update({
        where: { id: uspkId },
        data: {
          ...(parsed.uspkNumber !== undefined ? { uspkNumber: parsed.uspkNumber } : {}),
          ...(parsed.vendorName !== undefined ? { vendorName: parsed.vendorName } : {}),
          ...(parsed.vendorId !== undefined ? { vendorId: parsed.vendorId || null } : {}),
          ...(normalizedWorkItemId !== undefined ? { workItemId: normalizedWorkItemId } : {}),
          ...(parsed.scope !== undefined ? { scope: parsed.scope } : {}),
          ...(parsed.value !== undefined ? { value: parsed.value } : {}),
          ...(parsed.targetVolume !== undefined ? { targetVolume: parsed.targetVolume } : {}),
          ...(parsed.unit !== undefined ? { unit: parsed.unit } : {}),
          ...(parsed.startDate !== undefined ? { startDate: new Date(parsed.startDate) } : {}),
          ...(parsed.endDate !== undefined ? { endDate: new Date(parsed.endDate) } : {}),
          ...(parsed.status !== undefined
            ? {
                status: parsed.status as never,
                submittedAt:
                  parsed.status === "SUBMITTED" && !existing.submittedAt
                    ? new Date()
                    : existing.submittedAt,
              }
            : {}),
          ...(parsed.attachmentName !== undefined
            ? { attachmentName: parsed.attachmentName }
            : {}),
        },
      });

      if (parsed.attachmentName) {
        await syncDocumentAttachmentTx(tx, {
          projectId: existing.projectId,
          attachmentValue: parsed.attachmentName,
          category: "Usulan SPK (USPK)",
          docNumber: next.uspkNumber,
          fileNameFallback: `USPK ${next.uspkNumber}`,
          uploadedById: user.id,
          uploadedBy: user.name,
        });
      }

      return { existing, updated: next };
    });

    await recordServerAuditLog({
      action: "UPDATE",
      entityType: "USPK",
      entityId: txResult.updated.id,
      entityTitle: `USPK ${txResult.updated.uspkNumber}`,
      projectId: txResult.updated.projectId,
      projectName: txResult.existing.project.name,
      beforeData: {
        uspkNumber: txResult.existing.uspkNumber,
        status: txResult.existing.status,
        value: Number(txResult.existing.value),
      },
      afterData: {
        uspkNumber: txResult.updated.uspkNumber,
        status: txResult.updated.status,
        value: Number(txResult.updated.value),
      },
      notes: `Usulan SPK (${txResult.updated.uspkNumber}) diperbarui oleh ${user.name}`,
    });

    return { success: true, uspk: toPlainObject(txResult.updated) };
  } catch (err: unknown) {
    console.error("Gagal memperbarui USPK:", err);
    return {
      success: false,
      error: formatActionError(err, "Gagal memperbarui Usulan SPK. Periksa isian Anda lalu coba lagi."),
    };
  }
}

export async function updateUspkStatusAction(uspkId: string, status: string, decidedAt?: string) {
  try {
    const user = await requireRole(["ADMIN", "PIC", "APPROVER"]);
    const parsed = UpdateUspkStatusSchema.parse({ uspkId, status, decidedAt });

    const existingHeader = await db.uspk.findUnique({
      where: { id: parsed.uspkId },
      select: {
        id: true,
        projectId: true,
        deletedAt: true,
        project: { select: { deletedAt: true } },
      },
    });
    if (!existingHeader || existingHeader.deletedAt || existingHeader.project.deletedAt) {
      return {
        success: false,
        error: "Dokumen USPK atau proyek induk tidak ditemukan atau sudah diarsipkan. Muat ulang halaman lalu coba lagi.",
      };
    }

    await requireProjectApproveAccess(user, existingHeader.projectId);

    const txResult = await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM uspk WHERE id = ${parsed.uspkId} FOR UPDATE`;

      const existing = await tx.uspk.findUnique({
        where: { id: parsed.uspkId },
        include: {
          project: true,
          technicalEvaluations: {
            orderBy: [{ evaluationDate: "desc" }, { createdAt: "desc" }],
            take: 1,
          },
        },
      });
      if (!existing || existing.deletedAt || existing.project.deletedAt) {
        throw new UserFacingError(
          "Dokumen USPK atau proyek induk tidak ditemukan atau sudah diarsipkan. Muat ulang halaman lalu coba lagi."
        );
      }
      if (isProjectClosedOrCancelled(existing.project.status)) {
        throw new UserFacingError(
          "Status USPK tidak dapat diperbarui karena proyek sudah berstatus Selesai atau Dibatalkan."
        );
      }

      const activeSpk = await tx.spk.findFirst({
        where: { uspkId: parsed.uspkId, deletedAt: null },
        select: { spkNumber: true },
      });

      const latestEval = existing.technicalEvaluations[0];
      const guard = validateUspkStatusTransition({
        uspkNumber: existing.uspkNumber,
        currentStatus: existing.status,
        nextStatus: parsed.status,
        allowDecisionStatuses: true,
        activeSpkNumber: activeSpk?.spkNumber,
        hasRecommendedLatestEval: latestEval?.result === "RECOMMENDED",
      });
      if (!guard.allowed) {
        throw new UserFacingError(guard.message);
      }

      const updated = await tx.uspk.update({
        where: { id: parsed.uspkId },
        data: {
          status: parsed.status as never,
          decidedAt: parsed.decidedAt ? new Date(parsed.decidedAt) : new Date(),
        },
      });

      return { existing, updated };
    });

    await recordServerAuditLog({
      action: "UPDATE",
      entityType: "USPK",
      entityId: txResult.updated.id,
      entityTitle: `USPK ${txResult.updated.uspkNumber}`,
      projectId: txResult.updated.projectId,
      projectName: txResult.existing.project.name,
      beforeData: { status: txResult.existing.status },
      afterData: { status: txResult.updated.status },
      notes: `Status USPK diubah menjadi ${parsed.status} oleh ${user.name}`,
    });

    return { success: true, uspk: toPlainObject(txResult.updated) };
  } catch (err: unknown) {
    console.error("Gagal memperbarui status USPK:", err);
    return {
      success: false,
      error: formatActionError(err, "Gagal memperbarui status USPK. Coba beberapa saat lagi."),
    };
  }
}

export async function softDeleteUspkAction(uspkId: string) {
  try {
    const user = await requireRole(["ADMIN", "PIC"]);
    const existingHeader = await db.uspk.findUnique({
      where: { id: uspkId },
      select: { id: true, projectId: true },
    });
    if (!existingHeader) {
      return {
        success: false,
        error: "Dokumen USPK tidak ditemukan. Muat ulang halaman lalu coba lagi.",
      };
    }
    await requireProjectManageAccess(user, existingHeader.projectId);

    const existing = await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM uspk WHERE id = ${uspkId} FOR UPDATE`;

      const row = await tx.uspk.findUnique({
        where: { id: uspkId },
        include: { project: { select: { id: true, name: true, status: true, deletedAt: true } } },
      });
      if (!row || row.project.deletedAt) {
        throw new UserFacingError("Dokumen USPK tidak ditemukan. Muat ulang halaman lalu coba lagi.");
      }
      if (isProjectClosedOrCancelled(row.project.status)) {
        throw new UserFacingError(
          "Usulan SPK (USPK) tidak dapat diarsipkan karena proyek sudah berstatus Selesai atau Dibatalkan."
        );
      }

      const activeSpkCount = await tx.spk.count({
        where: { uspkId, deletedAt: null },
      });
      if (activeSpkCount > 0) {
        throw new UserFacingError(
          "USPK belum bisa diarsipkan karena sudah memiliki kontrak SPK aktif. Arsipkan SPK tersebut terlebih dahulu."
        );
      }

      await tx.uspk.update({
        where: { id: uspkId },
        data: { deletedAt: new Date() },
      });

      return row;
    });

    await recordServerAuditLog({
      action: "DELETE",
      entityType: "USPK",
      entityId: existing.id,
      entityTitle: `USPK ${existing.uspkNumber}`,
      projectId: existing.projectId,
      projectName: existing.project.name,
      notes: `USPK ${existing.uspkNumber} dipindahkan ke arsip terhapus oleh ${user.name}`,
    });

    return { success: true };
  } catch (err: unknown) {
    console.error("Gagal mengarsipkan USPK:", err);
    return {
      success: false,
      error: formatActionError(err, "Gagal mengarsipkan USPK. Coba beberapa saat lagi."),
    };
  }
}

export async function restoreUspkAction(uspkId: string) {
  try {
    const user = await requireRole(["ADMIN", "PIC"]);
    const existingHeader = await db.uspk.findUnique({
      where: { id: uspkId },
      select: { id: true, projectId: true },
    });
    if (!existingHeader) {
      return { success: false, error: "Dokumen USPK tidak ditemukan." };
    }
    await requireProjectManageAccess(user, existingHeader.projectId);

    const existing = await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM uspk WHERE id = ${uspkId} FOR UPDATE`;

      const row = await tx.uspk.findUnique({
        where: { id: uspkId },
        include: {
          project: { select: { id: true, name: true, status: true, deletedAt: true } },
          afce: { select: { id: true, afceNumber: true, deletedAt: true } },
        },
      });
      if (!row) {
        throw new UserFacingError("Dokumen USPK tidak ditemukan.");
      }
      if (row.project.deletedAt) {
        throw new UserFacingError(
          "Proyek induk berada di arsip terhapus. Pulihkan proyek terlebih dahulu sebelum memulihkan USPK."
        );
      }
      if (isProjectClosedOrCancelled(row.project.status)) {
        throw new UserFacingError(
          "Usulan SPK (USPK) tidak dapat dipulihkan karena proyek sudah berstatus Selesai atau Dibatalkan."
        );
      }
      if (row.afce?.deletedAt) {
        throw new UserFacingError(
          `AFCE rujukan (${row.afce.afceNumber}) masih berada di arsip terhapus. Pulihkan AFCE terlebih dahulu sebelum memulihkan USPK.`
        );
      }

      await tx.uspk.update({
        where: { id: uspkId },
        data: { deletedAt: null },
      });

      return row;
    });

    await recordServerAuditLog({
      action: "UPDATE",
      entityType: "USPK",
      entityId: existing.id,
      entityTitle: `USPK ${existing.uspkNumber}`,
      projectId: existing.projectId,
      projectName: existing.project.name,
      notes: `USPK ${existing.uspkNumber} dipulihkan dari arsip oleh ${user.name}`,
    });

    return { success: true };
  } catch (err: unknown) {
    console.error("Gagal memulihkan USPK:", err);
    return {
      success: false,
      error: formatActionError(err, "Gagal memulihkan USPK. Coba beberapa saat lagi."),
    };
  }
}

export async function recordTechnicalEvaluationAction(rawInput: unknown) {
  try {
    const user = await requireRole(["ADMIN", "PIC", "APPROVER"]);
    const parsed = CreateTechnicalEvaluationSchema.parse(rawInput);

    const uspkHeader = await db.uspk.findUnique({
      where: { id: parsed.uspkId },
      select: {
        id: true,
        projectId: true,
        deletedAt: true,
        project: { select: { deletedAt: true } },
      },
    });
    if (!uspkHeader || uspkHeader.deletedAt || uspkHeader.project.deletedAt) {
      return {
        success: false,
        error: "USPK rujukan tidak ditemukan atau sudah diarsipkan. Muat ulang halaman lalu coba lagi.",
      };
    }
    await requireProjectApproveAccess(user, uspkHeader.projectId);

    const evalDate = new Date(parsed.evaluationDate);

    const txResult = await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM uspk WHERE id = ${parsed.uspkId} FOR UPDATE`;

      const uspk = await tx.uspk.findUnique({
        where: { id: parsed.uspkId },
        select: {
          id: true,
          projectId: true,
          uspkNumber: true,
          deletedAt: true,
          project: {
            select: {
              id: true,
              name: true,
              projectCode: true,
              picId: true,
              companyId: true,
              locationId: true,
              status: true,
              deletedAt: true,
            },
          },
          spks: { where: { deletedAt: null }, select: { id: true, spkNumber: true } },
        },
      });
      if (!uspk || uspk.deletedAt || uspk.project.deletedAt) {
        throw new UserFacingError(
          "USPK rujukan tidak ditemukan atau sudah diarsipkan. Muat ulang halaman lalu coba lagi."
        );
      }
      if (isProjectClosedOrCancelled(uspk.project.status)) {
        throw new UserFacingError(
          "Evaluasi teknis tidak dapat dicatat karena proyek sudah berstatus Selesai atau Dibatalkan."
        );
      }

      const created = await tx.technicalEvaluation.create({
        data: {
          uspkId: parsed.uspkId,
          projectId: uspk.projectId,
          evaluatorId: user.id,
          evaluatorName: parsed.evaluatorName,
          evaluatorJabatan: parsed.evaluatorJabatan,
          evaluationDate: evalDate,
          result: parsed.result,
          rekomendasi: parsed.rekomendasi,
          score: parsed.score,
          notes: parsed.notes,
          attachmentName: parsed.attachmentName,
        },
      });

      // Tentukan status USPK berdasarkan evaluasi teknis terbaru menurut evaluationDate (bukan selalu input terakhir).
      const latestEval = await tx.technicalEvaluation.findFirst({
        where: { uspkId: parsed.uspkId },
        orderBy: [{ evaluationDate: "desc" }, { createdAt: "desc" }],
        select: { result: true, evaluationDate: true },
      });
      const effectiveResult = latestEval?.result ?? parsed.result;
      const effectiveDecidedAt = latestEval?.evaluationDate ?? evalDate;

      if (effectiveResult === "NOT_RECOMMENDED" && uspk.spks.length > 0) {
        throw new UserFacingError(
          `Evaluasi teknis belum bisa ditolak karena USPK sudah memiliki kontrak SPK aktif (${uspk.spks[0].spkNumber}).`
        );
      }

      const nextUspkStatus = effectiveResult === "RECOMMENDED" ? "APPROVED" : "REJECTED";
      await tx.uspk.update({
        where: { id: parsed.uspkId },
        data: {
          status: nextUspkStatus,
          decidedAt: effectiveDecidedAt,
        },
      });

      await syncDocumentAttachmentTx(tx, {
        projectId: uspk.projectId,
        attachmentValue: parsed.attachmentName,
        category: "Evaluasi Teknis Jasa",
        docNumber: uspk.uspkNumber,
        fileNameFallback: `Evaluasi Teknis ${uspk.uspkNumber}`,
        uploadedById: user.id,
        uploadedBy: user.name,
      });

      const approverIds = await resolveProjectApproverUserIdsTx(tx, uspk.project, user.id);
      const notifyRecipientIds = Array.from(
        new Set([
          ...(uspk.project.picId && uspk.project.picId !== user.id ? [uspk.project.picId] : []),
          ...approverIds,
        ])
      );
      if (notifyRecipientIds.length > 0) {
        const resultLabel =
          parsed.result === "RECOMMENDED" ? "Direkomendasikan" : "Tidak Direkomendasikan";
        await safeSendTargetedNotificationTx(tx, {
          userIds: notifyRecipientIds,
          type: "PENDING_APPROVAL",
          title: `Evaluasi teknis USPK ${uspk.uspkNumber}: ${resultLabel}`,
          message: `${parsed.evaluatorName} mencatat evaluasi teknis USPK ${uspk.uspkNumber} pada proyek ${uspk.project.name} dengan hasil ${resultLabel} (skor ${parsed.score}).`,
          priority: parsed.result === "RECOMMENDED" ? "info" : "warning",
          linkUrl: `/workspace/${uspk.projectId}/services`,
          projectId: uspk.projectId,
          projectCode: uspk.project.projectCode,
          projectName: uspk.project.name,
        });
      }

      return { evaluation: created, uspk, nextUspkStatus };
    });

    await recordServerAuditLog({
      action: "CREATE",
      entityType: "TECHNICAL_EVALUATION",
      entityId: txResult.evaluation.id,
      entityTitle: `Evaluasi Teknis ${txResult.uspk.uspkNumber}`,
      projectId: txResult.uspk.projectId,
      projectName: txResult.uspk.project.name,
      afterData: {
        uspkNumber: txResult.uspk.uspkNumber,
        result: parsed.result,
        uspkStatus: txResult.nextUspkStatus,
        score: parsed.score,
      },
      notes: `Evaluasi teknis jasa dicatat untuk ${txResult.uspk.uspkNumber}: ${parsed.result}`,
    });

    return { success: true, evaluation: toPlainObject(txResult.evaluation) };
  } catch (err: unknown) {
    console.error("Gagal mencatat evaluasi teknis:", err);
    return {
      success: false,
      error: formatActionError(err, "Gagal mencatat evaluasi teknis. Periksa isian Anda lalu coba lagi."),
    };
  }
}

export async function createSpkAction(rawInput: unknown) {
  try {
    const user = await requireRole(["ADMIN", "PIC"]);
    const parsed = CreateSpkSchema.parse(rawInput);

    const spkCreateGuard = validateSpkCreateStatus(parsed.status);
    if (!spkCreateGuard.allowed) {
      return {
        success: false,
        error: spkCreateGuard.message,
      };
    }

    const projectAccess = await requireProjectManageAccess(user, parsed.projectId);
    if (!projectAccess || projectAccess.deletedAt) {
      return {
        success: false,
        error: "Proyek tidak ditemukan atau sudah diarsipkan. Muat ulang halaman lalu pilih proyek aktif.",
      };
    }

    const uspk = await db.uspk.findUnique({
      where: { id: parsed.uspkId },
      include: {
        technicalEvaluations: {
          orderBy: [{ evaluationDate: "desc" }, { createdAt: "desc" }],
        },
      },
    });
    if (!uspk || uspk.deletedAt || uspk.projectId !== parsed.projectId) {
      return {
        success: false,
        error: "USPK rujukan tidak ditemukan atau tidak sesuai dengan proyek ini. Pilih ulang USPK lalu coba lagi.",
      };
    }

    const latestTechEval = uspk.technicalEvaluations[0];
    const isRecommended =
      uspk.status === "APPROVED" && latestTechEval?.result === "RECOMMENDED";
    if (!isRecommended) {
      return {
        success: false,
        error:
          "SPK belum bisa diterbitkan sebelum USPK berstatus Disetujui dan memiliki Evaluasi teknis terbaru berstatus Direkomendasikan.",
      };
    }

    const normalizedWorkItemId = parsed.workItemId?.trim() || undefined;
    if (normalizedWorkItemId) {
      const workItem = await db.workItem.findFirst({
        where: { id: normalizedWorkItemId, projectId: parsed.projectId },
        select: { id: true },
      });
      if (!workItem) {
        return {
          success: false,
          error:
            "Item pekerjaan (WBS) rujukan tidak ditemukan pada proyek ini. Pilih ulang item WBS lalu coba lagi.",
        };
      }
    }

    const spk = await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM projects WHERE id = ${parsed.projectId} FOR UPDATE`;
      // Kunci baris USPK induk agar aturan 1 USPK untuk 1 SPK tetap terjaga saat ada permintaan paralel.
      await tx.$queryRaw`SELECT id FROM uspk WHERE id = ${parsed.uspkId} FOR UPDATE`;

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
          "Surat Perintah Kerja (SPK) belum bisa diterbitkan karena proyek sudah berstatus Selesai atau Dibatalkan."
        );
      }

      const lockedUspk = await tx.uspk.findUnique({
        where: { id: parsed.uspkId },
        select: { deletedAt: true, status: true },
      });
      if (!lockedUspk || lockedUspk.deletedAt || lockedUspk.status !== "APPROVED") {
        throw new UserFacingError(
          "USPK rujukan sudah diarsipkan atau statusnya berubah. Muat ulang halaman lalu periksa status USPK."
        );
      }

      const activeSpk = await tx.spk.findFirst({
        where: { uspkId: parsed.uspkId, deletedAt: null },
        select: { spkNumber: true },
      });
      if (activeSpk) {
        throw new UserFacingError(
          `USPK ${uspk.uspkNumber} sudah memiliki kontrak SPK (${activeSpk.spkNumber}) karena aturan 1 USPK untuk 1 SPK.`
        );
      }

      const created = await tx.spk.create({
        data: {
          uspkId: parsed.uspkId,
          projectId: parsed.projectId,
          workItemId: normalizedWorkItemId,
          spkNumber: parsed.spkNumber,
          vendorName: parsed.vendorName,
          vendorId: parsed.vendorId || undefined,
          targetVolume: parsed.targetVolume,
          unit: parsed.unit,
          value: parsed.value,
          startDate: new Date(parsed.startDate),
          endDate: new Date(parsed.endDate),
          status: parsed.status as never,
          releasedAt: parsed.releasedAt
            ? new Date(parsed.releasedAt)
            : parsed.status === "ACTIVE"
            ? new Date()
            : null,
          attachmentName: parsed.attachmentName,
          notes: parsed.notes,
          createdById: user.id,
          createdBy: parsed.createdBy || user.name,
        },
        include: { project: true },
      });

      await syncDocumentAttachmentTx(tx, {
        projectId: parsed.projectId,
        attachmentValue: parsed.attachmentName,
        category: "Surat Perintah Kerja (SPK)",
        docNumber: created.spkNumber,
        fileNameFallback: `SPK ${created.spkNumber}`,
        uploadedById: user.id,
        uploadedBy: user.name,
      });

      if (created.workItemId && created.status === "ACTIVE") {
        await syncPhysicalWorkItemProgressTx(tx, created.projectId, created.workItemId);
      }

      return created;
    });

    const overBudgetNote = parsed.overBudgetReason?.trim()
      ? ` | Alasan Over-Budget AFCE: ${parsed.overBudgetReason.trim()}`
      : "";

    await recordServerAuditLog({
      action: "CREATE",
      entityType: "SPK",
      entityId: spk.id,
      entityTitle: `SPK ${spk.spkNumber}`,
      projectId: spk.projectId,
      projectName: spk.project.name,
      afterData: {
        spkNumber: spk.spkNumber,
        vendorName: spk.vendorName,
        value: Number(spk.value),
        overBudgetReason: parsed.overBudgetReason || undefined,
      },
      notes: `Surat Perintah Kerja (${spk.spkNumber}) diterbitkan kepada ${spk.vendorName} oleh ${user.name}${overBudgetNote}`,
    });

    return { success: true, spk: toPlainObject(spk) };
  } catch (err: unknown) {
    console.error("Gagal menerbitkan SPK:", err);
    return {
      success: false,
      error: formatActionError(
        err,
        "Gagal menerbitkan Surat Perintah Kerja. Periksa isian Anda lalu coba lagi."
      ),
    };
  }
}

export async function updateSpkAction(spkId: string, rawInput: unknown) {
  try {
    const user = await requireRole(["ADMIN", "PIC"]);
    const parsed = UpdateSpkSchema.parse(rawInput);

    const existingHeader = await db.spk.findUnique({
      where: { id: spkId },
      include: { project: { select: { id: true, name: true, deletedAt: true } } },
    });
    if (!existingHeader || existingHeader.deletedAt || existingHeader.project.deletedAt) {
      return {
        success: false,
        error: "Dokumen SPK atau proyek induk tidak ditemukan atau sudah diarsipkan. Pulihkan proyek dari Recycle Bin bila perlu, lalu coba lagi.",
      };
    }
    await requireProjectManageAccess(user, existingHeader.projectId);

    const txResult = await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM spk WHERE id = ${spkId} FOR UPDATE`;

      const existing = await tx.spk.findUnique({
        where: { id: spkId },
        include: { project: { select: { id: true, name: true, status: true, deletedAt: true } } },
      });
      if (!existing || existing.deletedAt || existing.project.deletedAt) {
        throw new UserFacingError(
          "Dokumen SPK atau proyek induk tidak ditemukan atau sudah diarsipkan. Pulihkan proyek dari Recycle Bin bila perlu, lalu coba lagi."
        );
      }
      if (isProjectClosedOrCancelled(existing.project.status)) {
        throw new UserFacingError(
          "Surat Perintah Kerja (SPK) tidak dapat diubah karena proyek sudah berstatus Selesai atau Dibatalkan."
        );
      }

      if (parsed.status !== undefined) {
        const [progressLogCount, handovers] = await Promise.all([
          tx.progressLog.count({ where: { spkId } }),
          tx.serviceHandover.findMany({
            where: { spkId },
            select: { handoverType: true, status: true },
          }),
        ]);
        const hasCompletedFho = handovers.some(
          (h) => h.handoverType === "FHO" && h.status === "COMPLETED"
        );
        const guard = validateSpkStatusTransition({
          spkNumber: existing.spkNumber,
          currentStatus: existing.status,
          nextStatus: parsed.status,
          progressLogCount,
          serviceHandoverCount: handovers.length,
          hasCompletedFho,
        });
        if (!guard.allowed) {
          throw new UserFacingError(guard.message);
        }
      }

      const next = await tx.spk.update({
        where: { id: spkId },
        data: {
          ...(parsed.spkNumber !== undefined ? { spkNumber: parsed.spkNumber } : {}),
          ...(parsed.value !== undefined ? { value: parsed.value } : {}),
          ...(parsed.targetVolume !== undefined ? { targetVolume: parsed.targetVolume } : {}),
          ...(parsed.unit !== undefined ? { unit: parsed.unit } : {}),
          ...(parsed.startDate !== undefined ? { startDate: new Date(parsed.startDate) } : {}),
          ...(parsed.endDate !== undefined ? { endDate: new Date(parsed.endDate) } : {}),
          ...(parsed.notes !== undefined ? { notes: parsed.notes } : {}),
          ...(parsed.attachmentName !== undefined
            ? { attachmentName: parsed.attachmentName }
            : {}),
          ...(parsed.status !== undefined
            ? {
                status: parsed.status as never,
                releasedAt:
                  parsed.status === "ACTIVE" && !existing.releasedAt
                    ? new Date()
                    : existing.releasedAt,
              }
            : {}),
        },
      });

      if (parsed.attachmentName) {
        await syncDocumentAttachmentTx(tx, {
          projectId: existing.projectId,
          attachmentValue: parsed.attachmentName,
          category: "Surat Perintah Kerja (SPK)",
          docNumber: next.spkNumber,
          fileNameFallback: `SPK ${next.spkNumber}`,
          uploadedById: user.id,
          uploadedBy: user.name,
        });
      }

      if (
        next.workItemId &&
        (parsed.status !== undefined || parsed.targetVolume !== undefined)
      ) {
        await syncPhysicalWorkItemProgressTx(tx, next.projectId, next.workItemId);
      }

      return { existing, updated: next };
    });

    await recordServerAuditLog({
      action:
        txResult.updated.status === "CLOSED" && txResult.existing.status !== "CLOSED"
          ? "CLOSE"
          : "UPDATE",
      entityType: "SPK",
      entityId: txResult.updated.id,
      entityTitle: `SPK ${txResult.updated.spkNumber}`,
      projectId: txResult.updated.projectId,
      projectName: txResult.existing.project.name,
      beforeData: { status: txResult.existing.status, value: Number(txResult.existing.value) },
      afterData: { status: txResult.updated.status, value: Number(txResult.updated.value) },
      notes: `Dokumen SPK (${txResult.updated.spkNumber}) diperbarui oleh ${user.name}`,
    });

    return { success: true, spk: toPlainObject(txResult.updated) };
  } catch (err: unknown) {
    console.error("Gagal memperbarui SPK:", err);
    return {
      success: false,
      error: formatActionError(
        err,
        "Gagal memperbarui Surat Perintah Kerja. Periksa isian Anda lalu coba lagi."
      ),
    };
  }
}

export async function updateSpkStatusAction(spkId: string, status: string) {
  try {
    const user = await requireRole(["ADMIN", "PIC"]);
    const parsed = UpdateSpkStatusSchema.parse({ spkId, status });

    const existingHeader = await db.spk.findUnique({
      where: { id: parsed.spkId },
      include: { project: { select: { id: true, name: true, deletedAt: true } } },
    });
    if (!existingHeader || existingHeader.deletedAt || existingHeader.project.deletedAt) {
      return {
        success: false,
        error: "Dokumen SPK atau proyek induk tidak ditemukan atau sudah diarsipkan. Muat ulang halaman lalu coba lagi.",
      };
    }
    await requireProjectManageAccess(user, existingHeader.projectId);

    const txResult = await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM spk WHERE id = ${parsed.spkId} FOR UPDATE`;

      const existing = await tx.spk.findUnique({
        where: { id: parsed.spkId },
        include: { project: { select: { id: true, name: true, status: true, deletedAt: true } } },
      });
      if (!existing || existing.deletedAt || existing.project.deletedAt) {
        throw new UserFacingError(
          "Dokumen SPK atau proyek induk tidak ditemukan atau sudah diarsipkan. Muat ulang halaman lalu coba lagi."
        );
      }
      if (isProjectClosedOrCancelled(existing.project.status)) {
        throw new UserFacingError(
          "Status SPK tidak dapat diperbarui karena proyek sudah berstatus Selesai atau Dibatalkan."
        );
      }

      const [progressLogCount, handovers] = await Promise.all([
        tx.progressLog.count({ where: { spkId: parsed.spkId } }),
        tx.serviceHandover.findMany({
          where: { spkId: parsed.spkId },
          select: { handoverType: true, status: true },
        }),
      ]);
      const hasCompletedFho = handovers.some(
        (h) => h.handoverType === "FHO" && h.status === "COMPLETED"
      );
      const guard = validateSpkStatusTransition({
        spkNumber: existing.spkNumber,
        currentStatus: existing.status,
        nextStatus: parsed.status,
        progressLogCount,
        serviceHandoverCount: handovers.length,
        hasCompletedFho,
      });
      if (!guard.allowed) {
        throw new UserFacingError(guard.message);
      }

      const spkUpdated = await tx.spk.update({
        where: { id: parsed.spkId },
        data: {
          status: parsed.status as never,
          releasedAt:
            parsed.status === "ACTIVE" && !existing.releasedAt
              ? new Date()
              : existing.releasedAt,
        },
      });

      if (spkUpdated.workItemId) {
        await syncPhysicalWorkItemProgressTx(tx, spkUpdated.projectId, spkUpdated.workItemId);
      }

      return { existing, updated: spkUpdated };
    });

    await recordServerAuditLog({
      action: parsed.status === "CLOSED" ? "CLOSE" : "UPDATE",
      entityType: "SPK",
      entityId: txResult.updated.id,
      entityTitle: `SPK ${txResult.updated.spkNumber}`,
      projectId: txResult.updated.projectId,
      projectName: txResult.existing.project.name,
      beforeData: { status: txResult.existing.status },
      afterData: { status: txResult.updated.status },
      notes: `Status SPK diubah menjadi ${parsed.status} oleh ${user.name}`,
    });

    return { success: true, spk: toPlainObject(txResult.updated) };
  } catch (err: unknown) {
    console.error("Gagal memperbarui status SPK:", err);
    return {
      success: false,
      error: formatActionError(err, "Gagal memperbarui status SPK. Coba beberapa saat lagi."),
    };
  }
}

export async function softDeleteSpkAction(spkId: string) {
  try {
    const user = await requireRole(["ADMIN", "PIC"]);
    const existingHeader = await db.spk.findUnique({
      where: { id: spkId },
      select: { id: true, projectId: true },
    });
    if (!existingHeader) {
      return {
        success: false,
        error: "Dokumen SPK tidak ditemukan. Muat ulang halaman lalu coba lagi.",
      };
    }
    await requireProjectManageAccess(user, existingHeader.projectId);

    const existing = await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM spk WHERE id = ${spkId} FOR UPDATE`;

      const row = await tx.spk.findUnique({
        where: { id: spkId },
        include: { project: { select: { id: true, name: true, status: true, deletedAt: true } } },
      });
      if (!row || row.project.deletedAt) {
        throw new UserFacingError("Dokumen SPK tidak ditemukan. Muat ulang halaman lalu coba lagi.");
      }
      if (isProjectClosedOrCancelled(row.project.status)) {
        throw new UserFacingError(
          "Surat Perintah Kerja (SPK) tidak dapat diarsipkan karena proyek sudah berstatus Selesai atau Dibatalkan."
        );
      }

      const [logCount, handoverCount] = await Promise.all([
        tx.progressLog.count({ where: { spkId } }),
        tx.serviceHandover.count({ where: { spkId } }),
      ]);

      if (logCount > 0 || handoverCount > 0) {
        throw new UserFacingError(
          `SPK belum bisa diarsipkan karena sudah terhubung ke ${logCount} log progres dan ${handoverCount} BAST Jasa (PHO atau FHO).`
        );
      }

      await tx.spk.update({
        where: { id: spkId },
        data: { deletedAt: new Date() },
      });

      if (row.workItemId) {
        await syncPhysicalWorkItemProgressTx(tx, row.projectId, row.workItemId);
      }

      return row;
    });

    await recordServerAuditLog({
      action: "DELETE",
      entityType: "SPK",
      entityId: existing.id,
      entityTitle: `SPK ${existing.spkNumber}`,
      projectId: existing.projectId,
      projectName: existing.project.name,
      notes: `SPK ${existing.spkNumber} dipindahkan ke arsip terhapus oleh ${user.name}`,
    });

    return { success: true };
  } catch (err: unknown) {
    console.error("Gagal mengarsipkan SPK:", err);
    return {
      success: false,
      error: formatActionError(err, "Gagal mengarsipkan SPK. Coba beberapa saat lagi."),
    };
  }
}

export async function restoreSpkAction(spkId: string) {
  try {
    const user = await requireRole(["ADMIN", "PIC"]);
    const existingHeader = await db.spk.findUnique({
      where: { id: spkId },
      select: { id: true, projectId: true },
    });
    if (!existingHeader) {
      return { success: false, error: "Dokumen SPK tidak ditemukan." };
    }
    await requireProjectManageAccess(user, existingHeader.projectId);

    const existing = await db.$transaction(async (tx) => {
      const spkRow = await tx.spk.findUnique({
        where: { id: spkId },
        include: {
          project: { select: { id: true, name: true, status: true, deletedAt: true } },
          uspk: { select: { id: true, uspkNumber: true, deletedAt: true } },
        },
      });
      if (!spkRow) {
        throw new UserFacingError("Dokumen SPK tidak ditemukan.");
      }
      if (spkRow.project.deletedAt) {
        throw new UserFacingError(
          "Proyek induk berada di arsip terhapus. Pulihkan proyek terlebih dahulu sebelum memulihkan SPK."
        );
      }
      if (isProjectClosedOrCancelled(spkRow.project.status)) {
        throw new UserFacingError(
          "Surat Perintah Kerja (SPK) tidak dapat dipulihkan karena proyek sudah berstatus Selesai atau Dibatalkan."
        );
      }
      if (spkRow.uspk?.deletedAt) {
        throw new UserFacingError(
          `USPK rujukan (${spkRow.uspk.uspkNumber}) masih berada di arsip terhapus. Pulihkan USPK terlebih dahulu sebelum memulihkan SPK.`
        );
      }
      if (spkRow.uspkId) {
        await tx.$queryRaw`SELECT id FROM uspk WHERE id = ${spkRow.uspkId} FOR UPDATE`;
        const conflictSpk = await tx.spk.findFirst({
          where: {
            uspkId: spkRow.uspkId,
            deletedAt: null,
            id: { not: spkId },
          },
          select: { id: true, spkNumber: true },
        });
        if (conflictSpk) {
          throw new UserFacingError(
            `USPK ${spkRow.uspk?.uspkNumber || spkRow.uspkId} sudah memiliki kontrak SPK aktif (${conflictSpk.spkNumber}). Arsipkan SPK aktif itu terlebih dahulu.`
          );
        }
      }

      await tx.spk.update({
        where: { id: spkId },
        data: { deletedAt: null },
      });

      if (spkRow.workItemId) {
        await syncPhysicalWorkItemProgressTx(tx, spkRow.projectId, spkRow.workItemId);
      }

      return spkRow;
    });

    await recordServerAuditLog({
      action: "UPDATE",
      entityType: "SPK",
      entityId: existing.id,
      entityTitle: `SPK ${existing.spkNumber}`,
      projectId: existing.projectId,
      projectName: existing.project.name,
      notes: `SPK ${existing.spkNumber} dipulihkan dari arsip oleh ${user.name}`,
    });

    return { success: true };
  } catch (err: unknown) {
    console.error("Gagal memulihkan SPK:", err);
    return {
      success: false,
      error: formatActionError(err, "Gagal memulihkan SPK. Coba beberapa saat lagi."),
    };
  }
}

export async function recordServiceHandoverAction(rawInput: unknown) {
  try {
    const user = await requireRole(["ADMIN", "PIC"]);
    const parsed = CreateServiceHandoverSchema.parse(rawInput);

    const projectAccess = await requireProjectManageAccess(user, parsed.projectId);
    if (!projectAccess || projectAccess.deletedAt) {
      return { success: false, error: "Proyek tidak ditemukan atau sudah diarsipkan." };
    }

    const txResult = await db.$transaction(async (tx) => {
      // Kunci baris SPK induk agar pengecekan status SPK & BAST PHO/FHO berjalan atomik.
      await tx.$queryRaw`SELECT id FROM spk WHERE id = ${parsed.spkId} FOR UPDATE`;

      const spk = await tx.spk.findFirst({
        where: { id: parsed.spkId, projectId: parsed.projectId, deletedAt: null },
        include: { project: { select: { id: true, name: true, status: true, deletedAt: true } } },
      });
      if (!spk || spk.project.deletedAt) {
        throw new UserFacingError(
          "Kontrak SPK rujukan tidak ditemukan atau sudah diarsipkan. Muat ulang halaman lalu coba lagi."
        );
      }
      if (isProjectClosedOrCancelled(spk.project.status)) {
        throw new UserFacingError(
          "BAST Jasa (PHO atau FHO) tidak dapat dicatat karena proyek sudah berstatus Selesai atau Dibatalkan."
        );
      }
      if (spk.status === "DRAFT") {
        throw new UserFacingError(
          "Serah terima jasa (PHO atau FHO) hanya dapat dicatat untuk SPK berstatus Aktif atau Selesai. Aktifkan SPK terlebih dahulu."
        );
      }

      const existingHandovers = await tx.serviceHandover.findMany({
        where: { spkId: parsed.spkId },
        select: { id: true, handoverNumber: true, handoverType: true, status: true },
      });

      const existingSameType = existingHandovers.find(
        (h) => h.handoverType === parsed.handoverType
      );
      if (existingSameType) {
        throw new UserFacingError(
          `Dokumen ${parsed.handoverType} (${existingSameType.handoverNumber}) sudah tercatat untuk SPK ini.`
        );
      }

      const hasCompletedPho = existingHandovers.some(
        (h) => h.handoverType === "PHO" && h.status === "COMPLETED"
      );
      const handoverGuard = validateServiceHandoverMutation({
        nextStatus: parsed.status,
        nextType: parsed.handoverType,
        hasCompletedPho,
      });
      if (!handoverGuard.allowed) {
        throw new UserFacingError(handoverGuard.message);
      }

      const created = await tx.serviceHandover.create({
        data: {
          handoverNumber: parsed.handoverNumber,
          spkId: parsed.spkId,
          projectId: parsed.projectId,
          handoverType: parsed.handoverType,
          handoverDate: new Date(parsed.handoverDate),
          retentionEndDate: parsed.retentionEndDate ? new Date(parsed.retentionEndDate) : null,
          receiverName: parsed.receiverName,
          receiverJabatan: parsed.receiverJabatan,
          giverName: parsed.giverName,
          giverCompany: parsed.giverCompany,
          status: parsed.status as never,
          notes: parsed.notes,
          attachmentName: parsed.attachmentName,
          createdById: user.id,
        },
      });

      await syncDocumentAttachmentTx(tx, {
        projectId: parsed.projectId,
        attachmentValue: parsed.attachmentName,
        category: `BAST Jasa (${parsed.handoverType})`,
        docNumber: created.handoverNumber,
        fileNameFallback: `${parsed.handoverType} ${created.handoverNumber}`,
        uploadedById: user.id,
        uploadedBy: user.name,
      });

      if (parsed.status === "COMPLETED" && parsed.handoverType === "FHO") {
        await tx.spk.update({
          where: { id: parsed.spkId },
          data: { status: "CLOSED" },
        });
        if (spk.workItemId) {
          await syncPhysicalWorkItemProgressTx(tx, parsed.projectId, spk.workItemId);
        }
      }

      return { handover: created, spk };
    });

    await recordServerAuditLog({
      action: "CREATE",
      entityType: "SERVICE_HANDOVER",
      entityId: txResult.handover.id,
      entityTitle: `${txResult.handover.handoverType} ${txResult.handover.handoverNumber}`,
      projectId: txResult.handover.projectId,
      projectName: txResult.spk.project.name,
      afterData: {
        handoverNumber: txResult.handover.handoverNumber,
        handoverType: txResult.handover.handoverType,
        status: txResult.handover.status,
      },
      notes: `BAST Jasa ${txResult.handover.handoverType} (${txResult.handover.handoverNumber}) untuk SPK ${txResult.spk.spkNumber} dicatat oleh ${user.name}`,
    });

    return { success: true, handover: toPlainObject(txResult.handover) };
  } catch (err: unknown) {
    console.error("Gagal mencatat BAST Jasa:", err);
    return {
      success: false,
      error: formatActionError(
        err,
        "Gagal mencatat serah terima jasa (PHO atau FHO). Periksa isian Anda lalu coba lagi."
      ),
    };
  }
}

export async function updateServiceHandoverAction(handoverId: string, rawInput: unknown) {
  try {
    const user = await requireRole(["ADMIN", "PIC"]);
    const parsed = UpdateServiceHandoverSchema.parse(rawInput);

    const existingHeader = await db.serviceHandover.findUnique({
      where: { id: handoverId },
      select: {
        id: true,
        spkId: true,
        projectId: true,
        project: { select: { deletedAt: true } },
        spk: { select: { deletedAt: true } },
      },
    });
    if (!existingHeader || existingHeader.project.deletedAt || existingHeader.spk.deletedAt) {
      return {
        success: false,
        error:
          "Dokumen BAST Jasa, SPK, atau proyek induk tidak ditemukan atau sudah diarsipkan. Muat ulang halaman lalu coba lagi.",
      };
    }
    await requireProjectManageAccess(user, existingHeader.projectId);

    const txResult = await db.$transaction(async (tx) => {
      // Selalu kunci baris SPK induk agar perubahan jenis/status BAST Jasa bebas TOCTOU.
      await tx.$queryRaw`SELECT id FROM spk WHERE id = ${existingHeader.spkId} FOR UPDATE`;

      const existing = await tx.serviceHandover.findUnique({
        where: { id: handoverId },
        include: {
          project: { select: { id: true, name: true, status: true, deletedAt: true } },
          spk: { select: { id: true, spkNumber: true, workItemId: true, deletedAt: true } },
        },
      });
      if (!existing || existing.project.deletedAt || existing.spk.deletedAt) {
        throw new UserFacingError(
          "Dokumen BAST Jasa, SPK, atau proyek induk tidak ditemukan atau sudah diarsipkan. Muat ulang halaman lalu coba lagi."
        );
      }
      if (isProjectClosedOrCancelled(existing.project.status)) {
        throw new UserFacingError(
          "BAST Jasa (PHO atau FHO) tidak dapat diubah karena proyek sudah berstatus Selesai atau Dibatalkan."
        );
      }

      const allHandovers = await tx.serviceHandover.findMany({
        where: { spkId: existing.spkId },
        select: { id: true, handoverNumber: true, handoverType: true, status: true },
      });

      const nextType = parsed.handoverType ?? existing.handoverType;
      const nextStatus = parsed.status ?? existing.status;

      if (nextType !== existing.handoverType) {
        const duplicateType = allHandovers.find(
          (h) => h.id !== handoverId && h.handoverType === nextType
        );
        if (duplicateType) {
          throw new UserFacingError(
            `Jenis BAST tidak bisa diubah menjadi ${nextType} karena SPK ini sudah memiliki dokumen ${nextType} (${duplicateType.handoverNumber}).`
          );
        }
      }

      const hasCompletedPho = allHandovers.some(
        (h) => h.id !== handoverId && h.handoverType === "PHO" && h.status === "COMPLETED"
      );
      const handoverGuard = validateServiceHandoverMutation({
        currentStatus: existing.status,
        currentType: existing.handoverType,
        nextStatus,
        nextType,
        hasCompletedPho,
      });
      if (!handoverGuard.allowed) {
        throw new UserFacingError(handoverGuard.message);
      }

      const next = await tx.serviceHandover.update({
        where: { id: handoverId },
        data: {
          ...(parsed.handoverNumber !== undefined ? { handoverNumber: parsed.handoverNumber } : {}),
          ...(parsed.handoverType !== undefined ? { handoverType: parsed.handoverType } : {}),
          ...(parsed.handoverDate !== undefined
            ? { handoverDate: new Date(parsed.handoverDate) }
            : {}),
          ...(parsed.retentionEndDate !== undefined
            ? {
                retentionEndDate: parsed.retentionEndDate
                  ? new Date(parsed.retentionEndDate)
                  : null,
              }
            : {}),
          ...(parsed.receiverName !== undefined ? { receiverName: parsed.receiverName } : {}),
          ...(parsed.receiverJabatan !== undefined
            ? { receiverJabatan: parsed.receiverJabatan }
            : {}),
          ...(parsed.giverName !== undefined ? { giverName: parsed.giverName } : {}),
          ...(parsed.giverCompany !== undefined ? { giverCompany: parsed.giverCompany } : {}),
          ...(parsed.status !== undefined ? { status: parsed.status as never } : {}),
          ...(parsed.notes !== undefined ? { notes: parsed.notes } : {}),
          ...(parsed.attachmentName !== undefined
            ? { attachmentName: parsed.attachmentName }
            : {}),
        },
      });

      if (parsed.attachmentName) {
        await syncDocumentAttachmentTx(tx, {
          projectId: existing.projectId,
          attachmentValue: parsed.attachmentName,
          category: `BAST Jasa (${next.handoverType})`,
          docNumber: next.handoverNumber,
          fileNameFallback: `${next.handoverType} ${next.handoverNumber}`,
          uploadedById: user.id,
          uploadedBy: user.name,
        });
      }

      if (next.status === "COMPLETED" && next.handoverType === "FHO") {
        await tx.spk.update({
          where: { id: next.spkId },
          data: { status: "CLOSED" },
        });
        if (existing.spk.workItemId) {
          await syncPhysicalWorkItemProgressTx(tx, next.projectId, existing.spk.workItemId);
        }
      }

      return { existing, updated: next };
    });

    await recordServerAuditLog({
      action: "UPDATE",
      entityType: "SERVICE_HANDOVER",
      entityId: txResult.updated.id,
      entityTitle: `${txResult.updated.handoverType} ${txResult.updated.handoverNumber}`,
      projectId: txResult.updated.projectId,
      projectName: txResult.existing.project.name,
      beforeData: {
        status: txResult.existing.status,
        handoverType: txResult.existing.handoverType,
      },
      afterData: {
        status: txResult.updated.status,
        handoverType: txResult.updated.handoverType,
      },
      notes: `BAST Jasa ${txResult.updated.handoverType} (${txResult.updated.handoverNumber}) diperbarui oleh ${user.name}`,
    });

    return { success: true, handover: toPlainObject(txResult.updated) };
  } catch (err: unknown) {
    console.error("Gagal memperbarui BAST Jasa:", err);
    return {
      success: false,
      error: formatActionError(
        err,
        "Gagal memperbarui serah terima jasa (PHO atau FHO). Periksa isian Anda lalu coba lagi."
      ),
    };
  }
}
