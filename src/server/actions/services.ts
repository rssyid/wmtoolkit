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
import { syncWorkItemAndProjectProgressTx } from "@/server/work-item-progress";
import { syncDocumentAttachmentTx } from "@/server/document-attachments";

export async function createUspkAction(rawInput: unknown) {
  try {
    const user = await requireRole(["ADMIN", "PIC"]);
    const parsed = CreateUspkSchema.parse(rawInput);

    if (parsed.status === "APPROVED" || parsed.status === "REJECTED") {
      return {
        success: false,
        error: "Status Disetujui atau Ditolak pada USPK hanya ditetapkan melalui hasil Evaluasi teknis.",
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
      const created = await tx.uspk.create({
        data: {
          afceId: afce?.id,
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

    const existing = await db.uspk.findUnique({
      where: { id: uspkId },
      include: { project: { select: { id: true, name: true, deletedAt: true } } },
    });
    if (!existing || existing.deletedAt || existing.project.deletedAt) {
      return {
        success: false,
        error: "Dokumen USPK atau proyek induk tidak ditemukan atau sudah diarsipkan. Muat ulang halaman lalu coba lagi.",
      };
    }

    await requireProjectManageAccess(user, existing.projectId);

    if (parsed.status === "APPROVED" || parsed.status === "REJECTED") {
      return {
        success: false,
        error: "Status Disetujui atau Ditolak pada USPK hanya ditetapkan melalui hasil Evaluasi Teknis.",
      };
    }

    const normalizedWorkItemId =
      parsed.workItemId !== undefined ? parsed.workItemId?.trim() || null : undefined;
    if (normalizedWorkItemId) {
      const workItem = await db.workItem.findFirst({
        where: { id: normalizedWorkItemId, projectId: existing.projectId },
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

    const updated = await db.$transaction(async (tx) => {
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

      return next;
    });

    await recordServerAuditLog({
      action: "UPDATE",
      entityType: "USPK",
      entityId: updated.id,
      entityTitle: `USPK ${updated.uspkNumber}`,
      projectId: updated.projectId,
      projectName: existing.project.name,
      beforeData: {
        uspkNumber: existing.uspkNumber,
        status: existing.status,
        value: Number(existing.value),
      },
      afterData: {
        uspkNumber: updated.uspkNumber,
        status: updated.status,
        value: Number(updated.value),
      },
      notes: `Usulan SPK (${updated.uspkNumber}) diperbarui oleh ${user.name}`,
    });

    return { success: true, uspk: toPlainObject(updated) };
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

    const existing = await db.uspk.findUnique({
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
      return {
        success: false,
        error: "Dokumen USPK atau proyek induk tidak ditemukan atau sudah diarsipkan. Muat ulang halaman lalu coba lagi.",
      };
    }

    await requireProjectApproveAccess(user, existing.projectId);

    const activeSpk = await db.spk.findFirst({
      where: { uspkId: parsed.uspkId, deletedAt: null },
      select: { spkNumber: true },
    });
    if (activeSpk && parsed.status !== existing.status) {
      return {
        success: false,
        error: `Status USPK ${existing.uspkNumber} tidak bisa diubah karena sudah menjadi dasar SPK aktif (${activeSpk.spkNumber}). Arsipkan SPK tersebut terlebih dahulu bila status USPK memang perlu diubah.`,
      };
    }

    if (parsed.status === "APPROVED") {
      const latestEval = existing.technicalEvaluations[0];
      if (!latestEval || latestEval.result !== "RECOMMENDED") {
        return {
          success: false,
          error: "USPK belum bisa disetujui sebelum memiliki Evaluasi teknis terbaru berstatus Direkomendasikan.",
        };
      }
    }

    const updated = await db.uspk.update({
      where: { id: parsed.uspkId },
      data: {
        status: parsed.status as never,
        decidedAt: parsed.decidedAt ? new Date(parsed.decidedAt) : new Date(),
      },
    });

    await recordServerAuditLog({
      action: "UPDATE",
      entityType: "USPK",
      entityId: updated.id,
      entityTitle: `USPK ${updated.uspkNumber}`,
      projectId: updated.projectId,
      projectName: existing.project.name,
      beforeData: { status: existing.status },
      afterData: { status: updated.status },
      notes: `Status USPK diubah menjadi ${parsed.status} oleh ${user.name}`,
    });

    return { success: true, uspk: toPlainObject(updated) };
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
    const existing = await db.uspk.findUnique({
      where: { id: uspkId },
      include: { project: { select: { id: true, name: true } }, spks: true },
    });
    if (!existing) {
      return {
        success: false,
        error: "Dokumen USPK tidak ditemukan. Muat ulang halaman lalu coba lagi.",
      };
    }
    await requireProjectManageAccess(user, existing.projectId);
    if (existing.spks.some((s) => !s.deletedAt)) {
      return {
        success: false,
        error:
          "USPK belum bisa diarsipkan karena sudah memiliki kontrak SPK aktif. Arsipkan SPK tersebut terlebih dahulu.",
      };
    }

    await db.uspk.update({
      where: { id: uspkId },
      data: { deletedAt: new Date() },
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
    const existing = await db.uspk.findUnique({
      where: { id: uspkId },
      include: { project: { select: { id: true, name: true, deletedAt: true } } },
    });
    if (!existing) {
      return { success: false, error: "Dokumen USPK tidak ditemukan." };
    }
    await requireProjectManageAccess(user, existing.projectId);
    if (existing.project.deletedAt) {
      return {
        success: false,
        error: "Proyek induk berada di arsip terhapus. Pulihkan proyek terlebih dahulu sebelum memulihkan USPK.",
      };
    }

    await db.uspk.update({
      where: { id: uspkId },
      data: { deletedAt: null },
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

    const uspk = await db.uspk.findUnique({
      where: { id: parsed.uspkId },
      select: {
        id: true,
        projectId: true,
        uspkNumber: true,
        deletedAt: true,
        project: { select: { deletedAt: true } },
        spks: { where: { deletedAt: null }, select: { id: true, spkNumber: true } },
      },
    });
    if (!uspk || uspk.deletedAt || uspk.project.deletedAt) {
      return {
        success: false,
        error: "USPK rujukan tidak ditemukan atau sudah diarsipkan. Muat ulang halaman lalu coba lagi.",
      };
    }
    await requireProjectApproveAccess(user, uspk.projectId);
    if (parsed.result === "NOT_RECOMMENDED" && uspk.spks.length > 0) {
      return {
        success: false,
        error: `Evaluasi teknis belum bisa ditolak karena USPK sudah memiliki kontrak SPK aktif (${uspk.spks[0].spkNumber}).`,
      };
    }

    const evalDate = new Date(parsed.evaluationDate);

    const evaluation = await db.$transaction(async (tx) => {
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

      await tx.uspk.update({
        where: { id: parsed.uspkId },
        data: {
          status: parsed.result === "RECOMMENDED" ? "APPROVED" : "REJECTED",
          decidedAt: evalDate,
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

      return created;
    });

    await recordServerAuditLog({
      action: "CREATE",
      entityType: "TECHNICAL_EVALUATION",
      entityId: evaluation.id,
      entityTitle: `Evaluasi Teknis ${uspk.uspkNumber}`,
      projectId: uspk.projectId,
      afterData: { uspkNumber: uspk.uspkNumber, result: parsed.result, score: parsed.score },
      notes: `Evaluasi teknis jasa dicatat untuk ${uspk.uspkNumber}: ${parsed.result}`,
    });

    return { success: true, evaluation: toPlainObject(evaluation) };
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
      // Kunci baris USPK induk agar aturan 1 USPK untuk 1 SPK tetap terjaga saat ada permintaan paralel.
      await tx.$queryRaw`SELECT id FROM uspk WHERE id = ${parsed.uspkId} FOR UPDATE`;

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

    const existing = await db.spk.findUnique({
      where: { id: spkId },
      include: { project: { select: { id: true, name: true, deletedAt: true } } },
    });
    if (!existing || existing.deletedAt || existing.project.deletedAt) {
      return {
        success: false,
        error: "Dokumen SPK atau proyek induk tidak ditemukan atau sudah diarsipkan. Pulihkan proyek dari Recycle Bin bila perlu, lalu coba lagi.",
      };
    }
    await requireProjectManageAccess(user, existing.projectId);

    const updated = await db.$transaction(async (tx) => {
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

      if (next.workItemId && parsed.status === "CLOSED") {
        const [wi, logCount] = await Promise.all([
          tx.workItem.findFirst({
            where: { id: next.workItemId, projectId: next.projectId },
            select: { id: true, progress: true },
          }),
          tx.progressLog.count({
            where: { workItemId: next.workItemId, projectId: next.projectId },
          }),
        ]);
        if (wi && wi.progress === 0 && logCount === 0) {
          const updatedWorkItem = await tx.workItem.updateMany({
            where: { id: wi.id, projectId: next.projectId },
            data: { progress: 100, status: "COMPLETED" },
          });
          if (updatedWorkItem.count > 0) {
            await syncWorkItemAndProjectProgressTx(tx, next.projectId, wi.id, 100, {
              skipWorkItemUpdate: true,
            });
          }
        }
      }

      return next;
    });

    await recordServerAuditLog({
      action: updated.status === "CLOSED" && existing.status !== "CLOSED" ? "CLOSE" : "UPDATE",
      entityType: "SPK",
      entityId: updated.id,
      entityTitle: `SPK ${updated.spkNumber}`,
      projectId: updated.projectId,
      projectName: existing.project.name,
      beforeData: { status: existing.status, value: Number(existing.value) },
      afterData: { status: updated.status, value: Number(updated.value) },
      notes: `Dokumen SPK (${updated.spkNumber}) diperbarui oleh ${user.name}`,
    });

    return { success: true, spk: toPlainObject(updated) };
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

    const existing = await db.spk.findUnique({
      where: { id: parsed.spkId },
      include: { project: { select: { id: true, name: true, deletedAt: true } } },
    });
    if (!existing || existing.deletedAt || existing.project.deletedAt) {
      return {
        success: false,
        error: "Dokumen SPK atau proyek induk tidak ditemukan atau sudah diarsipkan. Muat ulang halaman lalu coba lagi.",
      };
    }
    await requireProjectManageAccess(user, existing.projectId);

    const updated = await db.$transaction(async (tx) => {
      const spkUpdated = await tx.spk.update({
        where: { id: parsed.spkId },
        data: { status: parsed.status as never },
      });

      if (spkUpdated.workItemId && parsed.status === "CLOSED") {
        const [wi, logCount] = await Promise.all([
          tx.workItem.findFirst({
            where: { id: spkUpdated.workItemId, projectId: spkUpdated.projectId },
            select: { id: true, progress: true },
          }),
          tx.progressLog.count({
            where: { workItemId: spkUpdated.workItemId, projectId: spkUpdated.projectId },
          }),
        ]);
        if (wi && wi.progress === 0 && logCount === 0) {
          const updatedWorkItem = await tx.workItem.updateMany({
            where: { id: wi.id, projectId: spkUpdated.projectId },
            data: { progress: 100, status: "COMPLETED" },
          });
          if (updatedWorkItem.count > 0) {
            await syncWorkItemAndProjectProgressTx(tx, spkUpdated.projectId, wi.id, 100, {
              skipWorkItemUpdate: true,
            });
          }
        }
      }

      return spkUpdated;
    });

    await recordServerAuditLog({
      action: parsed.status === "CLOSED" ? "CLOSE" : "UPDATE",
      entityType: "SPK",
      entityId: updated.id,
      entityTitle: `SPK ${updated.spkNumber}`,
      projectId: updated.projectId,
      projectName: existing.project.name,
      beforeData: { status: existing.status },
      afterData: { status: updated.status },
      notes: `Status SPK diubah menjadi ${parsed.status} oleh ${user.name}`,
    });

    return { success: true, spk: toPlainObject(updated) };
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
    const existing = await db.spk.findUnique({
      where: { id: spkId },
      include: { project: { select: { id: true, name: true } } },
    });
    if (!existing) {
      return {
        success: false,
        error: "Dokumen SPK tidak ditemukan. Muat ulang halaman lalu coba lagi.",
      };
    }
    await requireProjectManageAccess(user, existing.projectId);

    const [logCount, handoverCount] = await Promise.all([
      db.progressLog.count({ where: { spkId } }),
      db.serviceHandover.count({ where: { spkId } }),
    ]);

    if (logCount > 0 || handoverCount > 0) {
      return {
        success: false,
        error: `SPK belum bisa diarsipkan karena sudah terhubung ke ${logCount} log progres dan ${handoverCount} BAST Jasa (PHO atau FHO).`,
      };
    }

    await db.spk.update({
      where: { id: spkId },
      data: { deletedAt: new Date() },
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
          project: { select: { id: true, name: true, deletedAt: true } },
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

    const spk = await db.spk.findFirst({
      where: { id: parsed.spkId, projectId: parsed.projectId, deletedAt: null },
      include: { project: { select: { id: true, name: true } } },
    });
    if (!spk) {
      return {
        success: false,
        error: "Kontrak SPK rujukan tidak ditemukan atau sudah diarsipkan. Muat ulang halaman lalu coba lagi.",
      };
    }
    if (spk.status === "DRAFT") {
      return {
        success: false,
        error:
          "Serah terima jasa (PHO atau FHO) hanya dapat dicatat untuk SPK berstatus Aktif atau Selesai. Aktifkan SPK terlebih dahulu.",
      };
    }

    const handover = await db.$transaction(async (tx) => {
      // Kunci baris SPK induk agar dua BAST Jasa dengan jenis yang sama tidak tercatat bersamaan.
      await tx.$queryRaw`SELECT id FROM spk WHERE id = ${parsed.spkId} FOR UPDATE`;

      const existingSameType = await tx.serviceHandover.findFirst({
        where: {
          spkId: parsed.spkId,
          handoverType: parsed.handoverType,
        },
        select: { id: true, handoverNumber: true },
      });
      if (existingSameType) {
        throw new UserFacingError(
          `Dokumen ${parsed.handoverType} (${existingSameType.handoverNumber}) sudah tercatat untuk SPK ini.`
        );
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
      }

      return created;
    });

    await recordServerAuditLog({
      action: "CREATE",
      entityType: "SERVICE_HANDOVER",
      entityId: handover.id,
      entityTitle: `${handover.handoverType} ${handover.handoverNumber}`,
      projectId: handover.projectId,
      projectName: spk.project.name,
      afterData: {
        handoverNumber: handover.handoverNumber,
        handoverType: handover.handoverType,
        status: handover.status,
      },
      notes: `BAST Jasa ${handover.handoverType} (${handover.handoverNumber}) untuk SPK ${spk.spkNumber} dicatat oleh ${user.name}`,
    });

    return { success: true, handover: toPlainObject(handover) };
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

    const existing = await db.serviceHandover.findUnique({
      where: { id: handoverId },
      include: {
        project: { select: { id: true, name: true, deletedAt: true } },
        spk: { select: { id: true, spkNumber: true, deletedAt: true } },
      },
    });
    if (!existing || existing.project.deletedAt || existing.spk.deletedAt) {
      return {
        success: false,
        error:
          "Dokumen BAST Jasa, SPK, atau proyek induk tidak ditemukan atau sudah diarsipkan. Muat ulang halaman lalu coba lagi.",
      };
    }
    await requireProjectManageAccess(user, existing.projectId);

    const updated = await db.$transaction(async (tx) => {
      if (parsed.handoverType !== undefined && parsed.handoverType !== existing.handoverType) {
        // Kunci baris SPK induk sebelum memeriksa jenis BAST ganda (PHO/FHO).
        await tx.$queryRaw`SELECT id FROM spk WHERE id = ${existing.spkId} FOR UPDATE`;

        const duplicateType = await tx.serviceHandover.findFirst({
          where: {
            spkId: existing.spkId,
            handoverType: parsed.handoverType,
            id: { not: handoverId },
          },
          select: { handoverNumber: true },
        });
        if (duplicateType) {
          throw new UserFacingError(
            `Jenis BAST tidak bisa diubah menjadi ${parsed.handoverType} karena SPK ini sudah memiliki dokumen ${parsed.handoverType} (${duplicateType.handoverNumber}).`
          );
        }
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
      }

      return next;
    });

    await recordServerAuditLog({
      action: "UPDATE",
      entityType: "SERVICE_HANDOVER",
      entityId: updated.id,
      entityTitle: `${updated.handoverType} ${updated.handoverNumber}`,
      projectId: updated.projectId,
      projectName: existing.project.name,
      beforeData: { status: existing.status, handoverType: existing.handoverType },
      afterData: { status: updated.status, handoverType: updated.handoverType },
      notes: `BAST Jasa ${updated.handoverType} (${updated.handoverNumber}) diperbarui oleh ${user.name}`,
    });

    return { success: true, handover: toPlainObject(updated) };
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
