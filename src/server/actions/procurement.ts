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
  CreatePrSchema,
  UpdatePrSchema,
  CreateVendorEvaluationSchema,
  CreatePoSchema,
  UpdatePoSchema,
  CreateGoodsReceiptSchema,
  CreateGoodsHandoverSchema,
  UpdateGoodsHandoverSchema,
} from "@/server/schemas";
import { syncMaterialWorkItemFromPosTx } from "@/server/work-item-progress";
import { syncDocumentAttachmentTx } from "@/server/document-attachments";

function toPrStatusEnum(status?: string): "DRAFT" | "RELEASED" | "CLOSED" | "CANCELLED" {
  switch (status?.toUpperCase()) {
    case "RELEASED":
    case "APPROVED":
      return "RELEASED";
    case "CLOSED":
      return "CLOSED";
    case "CANCELLED":
      return "CANCELLED";
    default:
      return "DRAFT";
  }
}

function toPoStatusEnum(status?: string): "DRAFT" | "RELEASED" | "CLOSED" | "CANCELLED" {
  switch (status?.toUpperCase()) {
    case "RELEASED":
    case "ISSUED":
    case "ORDERED":
      return "RELEASED";
    case "CLOSED":
      return "CLOSED";
    case "CANCELLED":
      return "CANCELLED";
    default:
      return "DRAFT";
  }
}

function toNullableDate(val?: string | null): Date | null {
  if (!val || !val.trim()) return null;
  const parsedDate = new Date(val);
  return Number.isNaN(parsedDate.getTime()) ? null : parsedDate;
}

export async function createPrAction(rawInput: unknown) {
  try {
    const user = await requireRole(["ADMIN", "PIC"]);
    const parsed = CreatePrSchema.parse(rawInput);

    const project = await requireProjectManageAccess(user, parsed.projectId);
    if (!project || project.deletedAt) {
      return {
        success: false,
        error: "Proyek rujukan tidak ditemukan atau sudah berada di Recycle Bin. Pulihkan proyek terlebih dahulu.",
      };
    }

    const afce = await db.afce.findFirst({
      where: { projectId: parsed.projectId, deletedAt: null, status: "APPROVED" },
    });
    if (!afce) {
      return {
        success: false,
        error: "Purchase Requisition (PR) belum bisa dicatat sebelum dokumen AFCE proyek berstatus Disetujui.",
      };
    }

    if (parsed.workItemId) {
      const wi = await db.workItem.findFirst({
        where: { id: parsed.workItemId, projectId: parsed.projectId },
        select: { id: true },
      });
      if (!wi) {
        return {
          success: false,
          error: "Item pekerjaan (WBS) rujukan tidak ditemukan pada proyek ini. Pilih ulang item WBS lalu coba lagi.",
        };
      }
    }

    const pr = await db.$transaction(async (tx) => {
      const created = await tx.purchaseRequisition.create({
        data: {
          afceId: afce.id,
          projectId: parsed.projectId,
          workItemId: parsed.workItemId || undefined,
          prNumber: parsed.prNumber,
          sapPrNumber: parsed.sapPrNumber,
          prType: parsed.prType,
          description: parsed.description,
          status: toPrStatusEnum(parsed.status),
          releaseDate: new Date(parsed.releaseDate),
          poDeadlineDate: toNullableDate(parsed.poDeadlineDate),
          attachmentName: parsed.attachmentName,
          createdById: user.id,
        },
        include: { project: true },
      });

      await syncDocumentAttachmentTx(tx, {
        projectId: parsed.projectId,
        attachmentValue: parsed.attachmentName,
        category: "Purchase Requisition (PR)",
        docNumber: created.prNumber,
        fileNameFallback: `PR ${created.prNumber}`,
        uploadedById: user.id,
        uploadedBy: user.name,
      });

      return created;
    });

    await recordServerAuditLog({
      action: "CREATE",
      entityType: "PR",
      entityId: pr.id,
      entityTitle: `PR ${pr.prNumber}`,
      projectId: pr.projectId,
      projectName: pr.project.name,
      afterData: { prNumber: pr.prNumber, status: pr.status },
      notes: `Pencatatan Purchase Requisition baru (${pr.prNumber}) oleh ${user.name}`,
    });

    return { success: true, pr: toPlainObject(pr) };
  } catch (err: unknown) {
    console.error("Gagal mencatat PR:", err);
    return {
      success: false,
      error: formatActionError(
        err,
        "Gagal mencatat Purchase Requisition. Periksa isian Anda lalu coba lagi."
      ),
    };
  }
}

export async function updatePrAction(prId: string, rawInput: unknown) {
  try {
    const user = await requireRole(["ADMIN", "PIC"]);
    const parsed = UpdatePrSchema.parse(rawInput);

    const existing = await db.purchaseRequisition.findUnique({
      where: { id: prId },
      include: { project: { select: { id: true, name: true, deletedAt: true } } },
    });
    if (!existing || existing.deletedAt || existing.project.deletedAt) {
      return {
        success: false,
        error: "Dokumen PR atau proyek induk tidak ditemukan atau sudah diarsipkan. Muat ulang halaman lalu coba lagi.",
      };
    }
    await requireProjectManageAccess(user, existing.projectId);

    if (parsed.workItemId) {
      const wi = await db.workItem.findFirst({
        where: { id: parsed.workItemId, projectId: existing.projectId },
        select: { id: true },
      });
      if (!wi) {
        return { success: false, error: "Item pekerjaan (WBS) referensi tidak ditemukan pada proyek ini." };
      }
    }

    const updated = await db.$transaction(async (tx) => {
      const next = await tx.purchaseRequisition.update({
        where: { id: prId },
        data: {
          ...(parsed.prNumber !== undefined ? { prNumber: parsed.prNumber } : {}),
          ...(parsed.sapPrNumber !== undefined ? { sapPrNumber: parsed.sapPrNumber } : {}),
          ...(parsed.workItemId !== undefined
            ? { workItemId: parsed.workItemId || null }
            : {}),
          ...(parsed.prType !== undefined ? { prType: parsed.prType } : {}),
          ...(parsed.description !== undefined ? { description: parsed.description } : {}),
          ...(parsed.status !== undefined ? { status: toPrStatusEnum(parsed.status) } : {}),
          ...(parsed.releaseDate !== undefined ? { releaseDate: new Date(parsed.releaseDate) } : {}),
          ...(parsed.poDeadlineDate !== undefined
            ? { poDeadlineDate: toNullableDate(parsed.poDeadlineDate) }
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
          category: "Purchase Requisition (PR)",
          docNumber: next.prNumber,
          fileNameFallback: `PR ${next.prNumber}`,
          uploadedById: user.id,
          uploadedBy: user.name,
        });
      }

      return next;
    });

    await recordServerAuditLog({
      action: "UPDATE",
      entityType: "PR",
      entityId: updated.id,
      entityTitle: `PR ${updated.prNumber}`,
      projectId: updated.projectId,
      projectName: existing.project.name,
      beforeData: { prNumber: existing.prNumber, status: existing.status },
      afterData: { prNumber: updated.prNumber, status: updated.status },
      notes: `Purchase Requisition (${updated.prNumber}) diperbarui oleh ${user.name}`,
    });

    return { success: true, pr: toPlainObject(updated) };
  } catch (err: unknown) {
    console.error("Gagal memperbarui PR:", err);
    return {
      success: false,
      error: formatActionError(
        err,
        "Gagal memperbarui Purchase Requisition. Periksa isian Anda lalu coba lagi."
      ),
    };
  }
}

export async function softDeletePrAction(prId: string) {
  try {
    const user = await requireRole(["ADMIN", "PIC"]);
    const existing = await db.purchaseRequisition.findUnique({
      where: { id: prId },
      include: { project: { select: { id: true, name: true } } },
    });
    if (!existing) {
      return {
        success: false,
        error: "Dokumen PR tidak ditemukan. Muat ulang halaman lalu coba lagi.",
      };
    }
    await requireProjectManageAccess(user, existing.projectId);

    const activePoCount = await db.purchaseOrder.count({
      where: { prId, deletedAt: null },
    });
    if (activePoCount > 0) {
      return {
        success: false,
        error: `PR belum bisa diarsipkan karena masih terhubung ke ${activePoCount} PO aktif. Arsipkan PO tersebut terlebih dahulu.`,
      };
    }

    await db.purchaseRequisition.update({
      where: { id: prId },
      data: { deletedAt: new Date() },
    });

    await recordServerAuditLog({
      action: "DELETE",
      entityType: "PR",
      entityId: existing.id,
      entityTitle: `PR ${existing.prNumber}`,
      projectId: existing.projectId,
      projectName: existing.project.name,
      notes: `PR ${existing.prNumber} dipindahkan ke arsip terhapus oleh ${user.name}`,
    });

    return { success: true };
  } catch (err: unknown) {
    console.error("Gagal mengarsipkan PR:", err);
    return {
      success: false,
      error: formatActionError(err, "Gagal mengarsipkan PR. Coba beberapa saat lagi."),
    };
  }
}

export async function restorePrAction(prId: string) {
  try {
    const user = await requireRole(["ADMIN", "PIC"]);
    const existing = await db.purchaseRequisition.findUnique({
      where: { id: prId },
      include: { project: { select: { id: true, name: true, deletedAt: true } } },
    });
    if (!existing) {
      return { success: false, error: "Dokumen PR tidak ditemukan." };
    }
    await requireProjectManageAccess(user, existing.projectId);
    if (existing.project.deletedAt) {
      return {
        success: false,
        error: "Proyek induk berada di arsip terhapus. Pulihkan proyek terlebih dahulu sebelum memulihkan PR.",
      };
    }

    await db.purchaseRequisition.update({
      where: { id: prId },
      data: { deletedAt: null },
    });

    await recordServerAuditLog({
      action: "UPDATE",
      entityType: "PR",
      entityId: existing.id,
      entityTitle: `PR ${existing.prNumber}`,
      projectId: existing.projectId,
      projectName: existing.project.name,
      notes: `PR ${existing.prNumber} dipulihkan dari arsip oleh ${user.name}`,
    });

    return { success: true };
  } catch (err: unknown) {
    console.error("Gagal memulihkan PR:", err);
    return {
      success: false,
      error: formatActionError(err, "Gagal memulihkan PR. Coba beberapa saat lagi."),
    };
  }
}

export async function recordVendorEvaluationAction(rawInput: unknown) {
  try {
    const user = await requireRole(["ADMIN", "PIC"]);
    const parsed = CreateVendorEvaluationSchema.parse(rawInput);

    const pr = await db.purchaseRequisition.findUnique({
      where: { id: parsed.prId },
      select: {
        id: true,
        projectId: true,
        prNumber: true,
        deletedAt: true,
        project: { select: { deletedAt: true } },
      },
    });
    if (!pr || pr.deletedAt || pr.project.deletedAt) {
      return {
        success: false,
        error: "PR rujukan tidak ditemukan atau sudah diarsipkan. Muat ulang halaman lalu coba lagi.",
      };
    }
    await requireProjectApproveAccess(user, pr.projectId);

    const evaluation = await db.$transaction(async (tx) => {
      const created = await tx.vendorEvaluation.create({
        data: {
          prId: parsed.prId,
          projectId: pr.projectId,
          supplierId: parsed.supplierId || undefined,
          supplierName: parsed.supplierName,
          evaluatorId: user.id,
          evaluatorName: parsed.evaluatorName,
          evaluatorJabatan: parsed.evaluatorJabatan,
          evaluationDate: new Date(parsed.evaluationDate),
          result: parsed.result,
          score: parsed.score,
          notes: parsed.notes,
          attachmentName: parsed.attachmentName,
        },
      });

      await syncDocumentAttachmentTx(tx, {
        projectId: pr.projectId,
        attachmentValue: parsed.attachmentName,
        category: "Evaluasi Rekanan",
        docNumber: pr.prNumber,
        fileNameFallback: `Evaluasi ${parsed.supplierName} (${pr.prNumber})`,
        uploadedById: user.id,
        uploadedBy: user.name,
      });

      return created;
    });

    await recordServerAuditLog({
      action: "CREATE",
      entityType: "VENDOR_EVALUATION",
      entityId: evaluation.id,
      entityTitle: `Evaluasi Rekanan ${parsed.supplierName}`,
      projectId: pr.projectId,
      afterData: { supplierName: parsed.supplierName, result: parsed.result },
      notes: `Evaluasi rekanan dicatat untuk ${pr.prNumber}: ${parsed.result}`,
    });

    return { success: true, evaluation: toPlainObject(evaluation) };
  } catch (err: unknown) {
    console.error("Gagal mencatat evaluasi vendor:", err);
    return {
      success: false,
      error: formatActionError(
        err,
        "Gagal mencatat evaluasi rekanan. Periksa isian Anda lalu coba lagi."
      ),
    };
  }
}

export async function createPoAction(rawInput: unknown) {
  try {
    const user = await requireRole(["ADMIN", "PIC"]);
    const parsed = CreatePoSchema.parse(rawInput);

    const projectAccess = await requireProjectManageAccess(user, parsed.projectId);
    if (!projectAccess || projectAccess.deletedAt) {
      return {
        success: false,
        error: "Proyek rujukan tidak ditemukan atau sudah diarsipkan. Muat ulang halaman lalu pilih proyek aktif.",
      };
    }

    const relatedPr = await db.purchaseRequisition.findFirst({
      where: { id: parsed.relatedPrId, projectId: parsed.projectId, deletedAt: null },
      select: { id: true, status: true, prNumber: true },
    });
    if (!relatedPr) {
      return {
        success: false,
        error: "PR rujukan tidak ditemukan atau sudah diarsipkan. Muat ulang halaman lalu coba lagi.",
      };
    }
    if (relatedPr.status !== "RELEASED") {
      return {
        success: false,
        error: `PO hanya dapat diterbitkan dari PR berstatus Released (status ${relatedPr.prNumber}: ${relatedPr.status}). Ubah status PR menjadi Released terlebih dahulu.`,
      };
    }

    // Guardrail: PO wajib merujuk PR yang sudah memiliki minimal 1 evaluasi vendor RECOMMENDED
    const recommendedEval = await db.vendorEvaluation.findFirst({
      where: {
        prId: parsed.relatedPrId,
        result: "RECOMMENDED",
      },
    });
    if (!recommendedEval) {
      return {
        success: false,
        error:
          "PO belum bisa diterbitkan sebelum PR memiliki minimal satu Evaluasi rekanan berstatus Direkomendasikan.",
      };
    }

    if (parsed.workItemId) {
      const wi = await db.workItem.findFirst({
        where: { id: parsed.workItemId, projectId: parsed.projectId },
        select: { id: true },
      });
      if (!wi) {
        return {
          success: false,
          error: "Item pekerjaan (WBS) referensi tidak ditemukan pada proyek ini.",
        };
      }
    }

    const sanitizedItems = parsed.items.map((item) => {
      const vol = Number(item.volume);
      const unitPrice = Number(item.unitPrice);
      const totalPrice = Math.round(vol * unitPrice * 100) / 100;
      return {
        materialName: item.materialName,
        sapMaterialCode: item.sapMaterialCode,
        volume: vol,
        unit: item.unit,
        unitPrice,
        totalPrice,
        receivedVolume: 0,
        remainingVolume: vol,
        status: "Ordered",
      };
    });

    const computedPoValue =
      sanitizedItems.length > 0
        ? Math.round(sanitizedItems.reduce((sum, item) => sum + item.totalPrice, 0) * 100) / 100
        : Number(parsed.poValue);

    const po = await db.$transaction(async (tx) => {
      const createdPo = await tx.purchaseOrder.create({
        data: {
          poNumber: parsed.poNumber,
          prId: parsed.relatedPrId,
          projectId: parsed.projectId,
          workItemId: parsed.workItemId || undefined,
          supplierId: parsed.supplierId || undefined,
          supplierName: parsed.supplierName,
          poDate: new Date(parsed.poDate),
          releaseDate: parsed.releaseDate ? new Date(parsed.releaseDate) : null,
          materialDeadlineDate: toNullableDate(parsed.materialDeadlineDate),
          poValue: computedPoValue,
          status: toPoStatusEnum(parsed.status),
          attachmentName: parsed.attachmentName,
          createdById: user.id,
          items: {
            create: sanitizedItems,
          },
        },
        include: { project: true, items: true },
      });

      await syncDocumentAttachmentTx(tx, {
        projectId: createdPo.projectId,
        attachmentValue: parsed.attachmentName,
        category: "Purchase Order (PO)",
        docNumber: createdPo.poNumber,
        fileNameFallback: `PO ${createdPo.poNumber}`,
        uploadedById: user.id,
        uploadedBy: user.name,
      });

      if (createdPo.workItemId && createdPo.status !== "DRAFT" && createdPo.status !== "CANCELLED") {
        await syncMaterialWorkItemFromPosTx(tx, createdPo.projectId, createdPo.workItemId);
      }

      return createdPo;
    });

    const overBudgetNote = parsed.overBudgetReason?.trim()
      ? ` | Alasan Over-Budget AFCE: ${parsed.overBudgetReason.trim()}`
      : "";

    await recordServerAuditLog({
      action: "CREATE",
      entityType: "PO",
      entityId: po.id,
      entityTitle: `PO ${po.poNumber}`,
      projectId: po.projectId,
      projectName: po.project.name,
      afterData: {
        poNumber: po.poNumber,
        poValue: Number(po.poValue),
        supplierName: po.supplierName,
        overBudgetReason: parsed.overBudgetReason || undefined,
      },
      notes: `Purchase Order ${po.poNumber} diterbitkan kepada ${po.supplierName} oleh ${user.name}${overBudgetNote}`,
    });

    return { success: true, po: toPlainObject(po) };
  } catch (err: unknown) {
    console.error("Gagal menerbitkan PO:", err);
    return {
      success: false,
      error: formatActionError(
        err,
        "Gagal menerbitkan Purchase Order. Periksa isian Anda lalu coba lagi."
      ),
    };
  }
}

export async function updatePoAction(poId: string, rawInput: unknown) {
  try {
    const user = await requireRole(["ADMIN", "PIC"]);
    const parsed = UpdatePoSchema.parse(rawInput);

    const existing = await db.purchaseOrder.findUnique({
      where: { id: poId },
      include: { project: { select: { id: true, name: true, deletedAt: true } } },
    });
    if (!existing || existing.deletedAt || existing.project.deletedAt) {
      return {
        success: false,
        error: "Dokumen PO atau proyek induk tidak ditemukan atau sudah diarsipkan. Muat ulang halaman lalu coba lagi.",
      };
    }
    await requireProjectManageAccess(user, existing.projectId);

    const updated = await db.$transaction(async (tx) => {
      const next = await tx.purchaseOrder.update({
        where: { id: poId },
        data: {
          ...(parsed.poNumber !== undefined ? { poNumber: parsed.poNumber } : {}),
          ...(parsed.poDate !== undefined ? { poDate: new Date(parsed.poDate) } : {}),
          ...(parsed.releaseDate !== undefined
            ? { releaseDate: toNullableDate(parsed.releaseDate) }
            : {}),
          ...(parsed.materialDeadlineDate !== undefined
            ? { materialDeadlineDate: toNullableDate(parsed.materialDeadlineDate) }
            : {}),
          ...(parsed.status !== undefined ? { status: toPoStatusEnum(parsed.status) } : {}),
          ...(parsed.attachmentName !== undefined
            ? { attachmentName: parsed.attachmentName }
            : {}),
        },
        include: { items: true },
      });

      if (parsed.attachmentName) {
        await syncDocumentAttachmentTx(tx, {
          projectId: existing.projectId,
          attachmentValue: parsed.attachmentName,
          category: "Purchase Order (PO)",
          docNumber: next.poNumber,
          fileNameFallback: `PO ${next.poNumber}`,
          uploadedById: user.id,
          uploadedBy: user.name,
        });
      }

      if (next.workItemId) {
        await syncMaterialWorkItemFromPosTx(tx, next.projectId, next.workItemId);
      }

      return next;
    });

    await recordServerAuditLog({
      action: "UPDATE",
      entityType: "PO",
      entityId: updated.id,
      entityTitle: `PO ${updated.poNumber}`,
      projectId: updated.projectId,
      projectName: existing.project.name,
      beforeData: {
        poNumber: existing.poNumber,
        status: existing.status,
        materialDeadlineDate: existing.materialDeadlineDate,
      },
      afterData: {
        poNumber: updated.poNumber,
        status: updated.status,
        materialDeadlineDate: updated.materialDeadlineDate,
      },
      notes: `Purchase Order ${updated.poNumber} diperbarui oleh ${user.name}`,
    });

    return { success: true, po: toPlainObject(updated) };
  } catch (err: unknown) {
    console.error("Gagal memperbarui PO:", err);
    return {
      success: false,
      error: formatActionError(
        err,
        "Gagal memperbarui Purchase Order. Periksa isian Anda lalu coba lagi."
      ),
    };
  }
}

export async function softDeletePoAction(poId: string) {
  try {
    const user = await requireRole(["ADMIN", "PIC"]);
    const existing = await db.purchaseOrder.findUnique({
      where: { id: poId },
      include: { project: { select: { id: true, name: true } } },
    });
    if (!existing) {
      return {
        success: false,
        error: "Dokumen PO tidak ditemukan. Muat ulang halaman lalu coba lagi.",
      };
    }
    await requireProjectManageAccess(user, existing.projectId);

    await db.$transaction(async (tx) => {
      // Kunci baris PO agar GR atau BAST baru tidak masuk saat PO sedang diarsipkan.
      await tx.$queryRaw`SELECT id FROM purchase_orders WHERE id = ${poId} FOR UPDATE`;

      const [grCount, handoverCount] = await Promise.all([
        tx.goodsReceipt.count({ where: { poId } }),
        tx.goodsHandover.count({ where: { poId } }),
      ]);
      if (grCount > 0 || handoverCount > 0) {
        throw new UserFacingError(
          handoverCount > 0
            ? `PO ${existing.poNumber} tidak bisa diarsipkan karena sudah memiliki BAST Barang. Dokumen serah terima itu menjadi jejak penerimaan barang yang sah.`
            : `PO ${existing.poNumber} belum bisa diarsipkan karena masih memiliki ${grCount} catatan penerimaan barang (GR). Hapus catatan GR yang salah input terlebih dahulu, lalu coba lagi.`
        );
      }

      await tx.purchaseOrder.update({
        where: { id: poId },
        data: { deletedAt: new Date() },
      });
      if (existing.workItemId) {
        await syncMaterialWorkItemFromPosTx(tx, existing.projectId, existing.workItemId);
      }
    });

    await recordServerAuditLog({
      action: "DELETE",
      entityType: "PO",
      entityId: existing.id,
      entityTitle: `PO ${existing.poNumber}`,
      projectId: existing.projectId,
      projectName: existing.project.name,
      notes: `PO ${existing.poNumber} dipindahkan ke arsip terhapus oleh ${user.name}`,
    });

    return { success: true };
  } catch (err: unknown) {
    console.error("Gagal mengarsipkan PO:", err);
    return {
      success: false,
      error: formatActionError(err, "Gagal mengarsipkan PO. Coba beberapa saat lagi."),
    };
  }
}

export async function restorePoAction(poId: string) {
  try {
    const user = await requireRole(["ADMIN", "PIC"]);
    const existing = await db.purchaseOrder.findUnique({
      where: { id: poId },
      include: {
        project: { select: { id: true, name: true, deletedAt: true } },
        pr: { select: { id: true, prNumber: true, deletedAt: true } },
      },
    });
    if (!existing) {
      return {
        success: false,
        error: "Dokumen PO tidak ditemukan. Muat ulang halaman lalu coba lagi.",
      };
    }
    await requireProjectManageAccess(user, existing.projectId);
    if (existing.project.deletedAt) {
      return {
        success: false,
        error: "Proyek induk berada di arsip terhapus. Pulihkan proyek terlebih dahulu sebelum memulihkan PO.",
      };
    }
    if (existing.pr?.deletedAt) {
      return {
        success: false,
        error: `PR rujukan (${existing.pr.prNumber}) masih berada di arsip terhapus. Pulihkan PR terlebih dahulu sebelum memulihkan PO.`,
      };
    }

    await db.$transaction(async (tx) => {
      await tx.purchaseOrder.update({
        where: { id: poId },
        data: { deletedAt: null },
      });
      if (existing.workItemId) {
        await syncMaterialWorkItemFromPosTx(tx, existing.projectId, existing.workItemId);
      }
    });

    await recordServerAuditLog({
      action: "UPDATE",
      entityType: "PO",
      entityId: existing.id,
      entityTitle: `PO ${existing.poNumber}`,
      projectId: existing.projectId,
      projectName: existing.project.name,
      notes: `PO ${existing.poNumber} dipulihkan dari arsip oleh ${user.name}`,
    });

    return { success: true };
  } catch (err: unknown) {
    console.error("Gagal memulihkan PO:", err);
    return {
      success: false,
      error: formatActionError(err, "Gagal memulihkan PO. Coba beberapa saat lagi."),
    };
  }
}

export async function recordGoodsReceiptAction(rawInput: unknown) {
  try {
    const user = await requireRole(["ADMIN", "PIC"]);
    const parsed = CreateGoodsReceiptSchema.parse(rawInput);

    const poHeader = await db.purchaseOrder.findUnique({
      where: { id: parsed.poId },
      select: {
        id: true,
        projectId: true,
        deletedAt: true,
        project: { select: { deletedAt: true } },
      },
    });
    if (!poHeader || poHeader.deletedAt || poHeader.project.deletedAt) {
      return {
        success: false,
        error: "Purchase Order atau proyek induk tidak ditemukan atau sudah diarsipkan. Muat ulang halaman lalu coba lagi.",
      };
    }
    await requireProjectManageAccess(user, poHeader.projectId);

    const txResult = await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM purchase_orders WHERE id = ${parsed.poId} FOR UPDATE`;
      if (parsed.itemId) {
        await tx.$queryRaw`SELECT id FROM po_items WHERE id = ${parsed.itemId} AND "poId" = ${parsed.poId} FOR UPDATE`;
      }

      const po = await tx.purchaseOrder.findUnique({
        where: { id: parsed.poId },
        include: {
          items: true,
          project: { select: { deletedAt: true } },
        },
      });
      if (!po || po.deletedAt || po.project.deletedAt) {
        throw new UserFacingError(
          "Purchase Order atau proyek induk tidak ditemukan atau sudah diarsipkan. Muat ulang halaman lalu coba lagi."
        );
      }
      if (po.status !== "RELEASED") {
        throw new UserFacingError(
          "Penerimaan barang (GR) hanya dapat dicatat untuk PO berstatus Released."
        );
      }
      if (po.items.length > 0 && !parsed.itemId) {
        throw new UserFacingError("Pilih item material PO yang diterima terlebih dahulu.");
      }
      if (parsed.itemId) {
        const targetItem = po.items.find((it) => it.id === parsed.itemId);
        if (!targetItem) {
          throw new UserFacingError(
            "Item material PO tidak ditemukan pada kontrak PO ini. Muat ulang halaman lalu pilih ulang item."
          );
        }
        if (parsed.receivedVolume > targetItem.remainingVolume) {
          throw new UserFacingError(
            `Volume diterima (${parsed.receivedVolume}) melebihi sisa pesanan (${targetItem.remainingVolume} ${targetItem.unit}). Kurangi jumlah volume lalu coba lagi.`
          );
        }
      }

      const gr = await tx.goodsReceipt.create({
        data: {
          grNumber: parsed.grNumber,
          poId: parsed.poId,
          itemId: parsed.itemId || undefined,
          materialName: parsed.materialName,
          receiptDate: new Date(parsed.receiptDate),
          receivedVolume: parsed.receivedVolume,
          unit: parsed.unit,
          notes: parsed.notes,
          attachmentName: parsed.attachmentName,
          recordedById: user.id,
          recordedByName: parsed.recordedBy || user.name,
        },
        include: { po: true },
      });

      await syncDocumentAttachmentTx(tx, {
        projectId: po.projectId,
        attachmentValue: parsed.attachmentName,
        category: "Goods Receipt (GR)",
        docNumber: gr.grNumber,
        fileNameFallback: `GR ${gr.grNumber} (${po.poNumber})`,
        uploadedById: user.id,
        uploadedBy: user.name,
      });

      if (parsed.itemId) {
        const item = await tx.poItem.findUnique({ where: { id: parsed.itemId } });
        if (item) {
          const newRec = item.receivedVolume + parsed.receivedVolume;
          const newRem = Math.max(0, item.volume - newRec);
          await tx.poItem.update({
            where: { id: parsed.itemId },
            data: {
              receivedVolume: newRec,
              remainingVolume: newRem,
              status: newRem === 0 ? "Received" : "Partially Received",
            },
          });
        }
      }

      const updatedItems = await tx.poItem.findMany({ where: { poId: parsed.poId } });
      const totalOrdered = updatedItems.reduce((sum, it) => sum + it.volume, 0);
      const totalReceived = updatedItems.reduce(
        (sum, it) => sum + Math.min(it.receivedVolume, it.volume),
        0
      );
      const receiptProgressPercent =
        totalOrdered > 0 ? Math.min(100, Math.round((totalReceived / totalOrdered) * 100)) : 0;

      await tx.purchaseOrder.update({
        where: { id: parsed.poId },
        data: { receiptProgressPercent },
      });

      if (po.workItemId) {
        await syncMaterialWorkItemFromPosTx(tx, po.projectId, po.workItemId);
      }

      return { gr, receiptProgressPercent };
    });

    await recordServerAuditLog({
      action: "CREATE",
      entityType: "GR",
      entityId: txResult.gr.id,
      entityTitle: `Penerimaan Barang ${txResult.gr.grNumber}`,
      projectId: txResult.gr.po.projectId,
      afterData: {
        grNumber: txResult.gr.grNumber,
        receivedVolume: txResult.gr.receivedVolume,
        receiptProgressPercent: txResult.receiptProgressPercent,
      },
      notes: `Penerimaan barang dicatat: ${txResult.gr.receivedVolume} ${txResult.gr.unit} ${txResult.gr.materialName} untuk PO ${txResult.gr.po.poNumber}`,
    });

    return {
      success: true,
      gr: toPlainObject(txResult.gr),
      receiptProgressPercent: txResult.receiptProgressPercent,
    };
  } catch (err: unknown) {
    console.error("Gagal mencatat Goods Receipt:", err);
    return {
      success: false,
      error: formatActionError(
        err,
        "Gagal mencatat penerimaan barang. Periksa isian Anda lalu coba lagi."
      ),
    };
  }
}

export async function deleteGoodsReceiptAction(grId: string) {
  try {
    const user = await requireRole(["ADMIN", "PIC"]);

    const existingHeader = await db.goodsReceipt.findUnique({
      where: { id: grId },
      select: {
        id: true,
        poId: true,
        itemId: true,
        po: {
          select: {
            projectId: true,
            deletedAt: true,
            project: { select: { deletedAt: true } },
          },
        },
      },
    });
    if (!existingHeader || existingHeader.po.deletedAt || existingHeader.po.project.deletedAt) {
      return {
        success: false,
        error:
          "Catatan penerimaan barang (GR) atau PO tidak ditemukan atau sudah diarsipkan. Muat ulang halaman lalu coba lagi.",
      };
    }
    await requireProjectManageAccess(user, existingHeader.po.projectId);

    const txResult = await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM purchase_orders WHERE id = ${existingHeader.poId} FOR UPDATE`;
      if (existingHeader.itemId) {
        await tx.$queryRaw`SELECT id FROM po_items WHERE id = ${existingHeader.itemId} FOR UPDATE`;
      }

      const existing = await tx.goodsReceipt.findUnique({
        where: { id: grId },
        include: {
          po: {
            include: {
              project: { select: { id: true, name: true, deletedAt: true } },
              goodsHandovers: true,
              items: true,
            },
          },
        },
      });
      if (!existing || existing.po.deletedAt || existing.po.project.deletedAt) {
        throw new UserFacingError(
          "Catatan penerimaan barang (GR) atau PO tidak ditemukan atau sudah diarsipkan. Muat ulang halaman lalu coba lagi."
        );
      }

      const hasCompletedBast = existing.po.goodsHandovers.some((h) => h.status === "COMPLETED");
      if (hasCompletedBast) {
        throw new UserFacingError(
          "GR belum bisa dihapus karena PO sudah memiliki BAST Barang berstatus Selesai."
        );
      }

      await tx.goodsReceipt.delete({ where: { id: grId } });

      if (existing.itemId) {
        const item = existing.po.items.find((it) => it.id === existing.itemId);
        if (item) {
          const remainingGrs = await tx.goodsReceipt.findMany({
            where: { poId: existing.poId, itemId: existing.itemId },
            select: { receivedVolume: true },
          });
          const nextReceived = remainingGrs.reduce((s, r) => s + Number(r.receivedVolume || 0), 0);
          const nextRemaining = Math.max(0, item.volume - nextReceived);
          const nextStatus =
            nextReceived <= 0
              ? "Ordered"
              : nextRemaining === 0
              ? "Received"
              : "Partially Received";

          await tx.poItem.update({
            where: { id: item.id },
            data: {
              receivedVolume: nextReceived,
              remainingVolume: nextRemaining,
              status: nextStatus,
            },
          });
        }
      }

      const refreshedItems = await tx.poItem.findMany({ where: { poId: existing.poId } });
      const totalOrdered = refreshedItems.reduce((sum, it) => sum + it.volume, 0);
      const totalReceived = refreshedItems.reduce(
        (sum, it) => sum + Math.min(it.receivedVolume, it.volume),
        0
      );
      const receiptProgressPercent =
        totalOrdered > 0 ? Math.min(100, Math.round((totalReceived / totalOrdered) * 100)) : 0;

      await tx.purchaseOrder.update({
        where: { id: existing.poId },
        data: { receiptProgressPercent },
      });

      if (existing.po.workItemId) {
        await syncMaterialWorkItemFromPosTx(tx, existing.po.projectId, existing.po.workItemId);
      }

      return { existing, receiptProgressPercent };
    });

    await recordServerAuditLog({
      action: "DELETE",
      entityType: "GR",
      entityId: txResult.existing.id,
      entityTitle: `Penerimaan Barang ${txResult.existing.grNumber}`,
      projectId: txResult.existing.po.projectId,
      projectName: txResult.existing.po.project.name,
      beforeData: {
        grNumber: txResult.existing.grNumber,
        receivedVolume: txResult.existing.receivedVolume,
      },
      afterData: { receiptProgressPercent: txResult.receiptProgressPercent },
      notes: `Catatan GR ${txResult.existing.grNumber} dihapus oleh ${user.name}`,
    });

    return { success: true, receiptProgressPercent: txResult.receiptProgressPercent };
  } catch (err: unknown) {
    console.error("Gagal menghapus Goods Receipt:", err);
    return {
      success: false,
      error: formatActionError(err, "Gagal menghapus penerimaan barang. Coba beberapa saat lagi."),
    };
  }
}

export async function recordGoodsHandoverAction(rawInput: unknown) {
  try {
    const user = await requireRole(["ADMIN", "PIC"]);
    const parsed = CreateGoodsHandoverSchema.parse(rawInput);

    const projectAccess = await requireProjectManageAccess(user, parsed.projectId);
    if (!projectAccess || projectAccess.deletedAt) {
      return {
        success: false,
        error: "Proyek tidak ditemukan atau sudah diarsipkan. Muat ulang halaman lalu pilih proyek aktif.",
      };
    }

    const handover = await db.$transaction(async (tx) => {
      // Kunci baris PO induk agar aturan 1 PO untuk 1 BAST Barang tetap terjaga saat ada permintaan paralel.
      await tx.$queryRaw`SELECT id FROM purchase_orders WHERE id = ${parsed.poId} FOR UPDATE`;

      const po = await tx.purchaseOrder.findFirst({
        where: { id: parsed.poId, projectId: parsed.projectId, deletedAt: null },
        select: { id: true, poNumber: true, status: true },
      });
      if (!po) {
        throw new UserFacingError(
          "Purchase Order rujukan tidak ditemukan pada proyek ini atau sudah diarsipkan. Muat ulang halaman lalu coba lagi."
        );
      }
      if (po.status !== "RELEASED") {
        throw new UserFacingError(
          `BAST Barang hanya dapat dicatat untuk PO berstatus Released (status ${po.poNumber}: ${po.status}).`
        );
      }

      if (parsed.status === "COMPLETED") {
        const grCount = await tx.goodsReceipt.count({ where: { poId: parsed.poId } });
        if (grCount === 0) {
          throw new UserFacingError(
            "Catat penerimaan barang (GR) terlebih dahulu sebelum menyelesaikan BAST Barang."
          );
        }
      }

      const existingHandover = await tx.goodsHandover.findFirst({
        where: { poId: parsed.poId },
        select: { id: true, handoverNumber: true },
      });
      if (existingHandover) {
        throw new UserFacingError(
          `BAST Barang (${existingHandover.handoverNumber}) sudah tercatat untuk PO ini.`
        );
      }

      const created = await tx.goodsHandover.create({
        data: {
          handoverNumber: parsed.handoverNumber,
          poId: parsed.poId,
          projectId: parsed.projectId,
          supplierId: parsed.supplierId || undefined,
          supplierName: parsed.supplierName,
          handoverDate: new Date(parsed.handoverDate),
          receiverName: parsed.receiverName,
          receiverJabatan: parsed.receiverJabatan,
          giverName: parsed.giverName,
          giverCompany: parsed.giverCompany,
          notes: parsed.notes,
          status: parsed.status as never,
          attachmentName: parsed.attachmentName,
          createdById: user.id,
        },
      });

      await syncDocumentAttachmentTx(tx, {
        projectId: parsed.projectId,
        attachmentValue: parsed.attachmentName,
        category: "BAST Barang",
        docNumber: created.handoverNumber,
        fileNameFallback: `BAST ${created.handoverNumber}`,
        uploadedById: user.id,
        uploadedBy: user.name,
      });

      if (parsed.status === "COMPLETED") {
        const poItems = await tx.poItem.findMany({ where: { poId: parsed.poId } });
        for (const item of poItems) {
          await tx.poItem.update({
            where: { id: item.id },
            data: {
              receivedVolume: item.volume,
              remainingVolume: 0,
              status: "Received",
            },
          });
        }
        const updatedPo = await tx.purchaseOrder.update({
          where: { id: parsed.poId },
          data: { status: "CLOSED", receiptProgressPercent: 100 },
          select: { projectId: true, workItemId: true },
        });
        if (updatedPo.workItemId) {
          await syncMaterialWorkItemFromPosTx(tx, updatedPo.projectId, updatedPo.workItemId);
        }
      }

      return created;
    });

    await recordServerAuditLog({
      action: "CREATE",
      entityType: "GOODS_HANDOVER",
      entityId: handover.id,
      entityTitle: `BAST ${handover.handoverNumber}`,
      projectId: handover.projectId,
      afterData: { handoverNumber: handover.handoverNumber, status: handover.status },
      notes: `Berita Acara Serah Terima Barang (BAST ${handover.handoverNumber}) dicatat oleh ${user.name}`,
    });

    return { success: true, handover: toPlainObject(handover) };
  } catch (err: unknown) {
    console.error("Gagal mencatat BAST:", err);
    return {
      success: false,
      error: formatActionError(
        err,
        "Gagal mencatat BAST Barang. Periksa isian Anda lalu coba lagi."
      ),
    };
  }
}

export async function updateGoodsHandoverAction(handoverId: string, rawInput: unknown) {
  try {
    const user = await requireRole(["ADMIN", "PIC"]);
    const parsed = UpdateGoodsHandoverSchema.parse(rawInput);

    const existing = await db.goodsHandover.findUnique({
      where: { id: handoverId },
      include: {
        po: {
          select: {
            deletedAt: true,
            project: { select: { id: true, name: true, deletedAt: true } },
          },
        },
      },
    });
    if (!existing || existing.po.deletedAt || existing.po.project.deletedAt) {
      return {
        success: false,
        error:
          "Dokumen BAST Barang, PO, atau proyek induk tidak ditemukan atau sudah diarsipkan. Muat ulang halaman lalu coba lagi.",
      };
    }
    await requireProjectManageAccess(user, existing.projectId);

    if (existing.status === "COMPLETED" && parsed.status === "PENDING") {
      return {
        success: false,
        error: "Status BAST Barang yang sudah Selesai belum bisa diturunkan kembali ke Pending.",
      };
    }

    const updated = await db.$transaction(async (tx) => {
      if (parsed.status === "COMPLETED" && existing.status !== "COMPLETED") {
        const grCount = await tx.goodsReceipt.count({ where: { poId: existing.poId } });
        if (grCount === 0) {
          throw new UserFacingError(
            "Catat penerimaan barang (GR) terlebih dahulu sebelum menyelesaikan BAST Barang."
          );
        }
      }
      const next = await tx.goodsHandover.update({
        where: { id: handoverId },
        data: {
          ...(parsed.handoverNumber !== undefined ? { handoverNumber: parsed.handoverNumber } : {}),
          ...(parsed.handoverDate !== undefined
            ? { handoverDate: new Date(parsed.handoverDate) }
            : {}),
          ...(parsed.receiverName !== undefined ? { receiverName: parsed.receiverName } : {}),
          ...(parsed.receiverJabatan !== undefined
            ? { receiverJabatan: parsed.receiverJabatan }
            : {}),
          ...(parsed.giverName !== undefined ? { giverName: parsed.giverName } : {}),
          ...(parsed.giverCompany !== undefined ? { giverCompany: parsed.giverCompany } : {}),
          ...(parsed.notes !== undefined ? { notes: parsed.notes } : {}),
          ...(parsed.status !== undefined ? { status: parsed.status as never } : {}),
          ...(parsed.attachmentName !== undefined
            ? { attachmentName: parsed.attachmentName }
            : {}),
        },
      });

      if (parsed.attachmentName) {
        await syncDocumentAttachmentTx(tx, {
          projectId: existing.projectId,
          attachmentValue: parsed.attachmentName,
          category: "BAST Barang",
          docNumber: next.handoverNumber,
          fileNameFallback: `BAST ${next.handoverNumber}`,
          uploadedById: user.id,
          uploadedBy: user.name,
        });
      }

      if (next.status === "COMPLETED") {
        const poItems = await tx.poItem.findMany({ where: { poId: next.poId } });
        for (const item of poItems) {
          await tx.poItem.update({
            where: { id: item.id },
            data: {
              receivedVolume: item.volume,
              remainingVolume: 0,
              status: "Received",
            },
          });
        }
        const updatedPo = await tx.purchaseOrder.update({
          where: { id: next.poId },
          data: { status: "CLOSED", receiptProgressPercent: 100 },
          select: { projectId: true, workItemId: true },
        });
        if (updatedPo.workItemId) {
          await syncMaterialWorkItemFromPosTx(tx, updatedPo.projectId, updatedPo.workItemId);
        }
      }

      return next;
    });

    await recordServerAuditLog({
      action: "UPDATE",
      entityType: "GOODS_HANDOVER",
      entityId: updated.id,
      entityTitle: `BAST ${updated.handoverNumber}`,
      projectId: updated.projectId,
      projectName: existing.po.project.name,
      beforeData: { status: existing.status },
      afterData: { status: updated.status },
      notes: `BAST Barang (${updated.handoverNumber}) diperbarui ke status ${updated.status} oleh ${user.name}`,
    });

    return { success: true, handover: toPlainObject(updated) };
  } catch (err: unknown) {
    console.error("Gagal memperbarui BAST Barang:", err);
    return {
      success: false,
      error: formatActionError(
        err,
        "Gagal memperbarui BAST Barang. Periksa isian Anda lalu coba lagi."
      ),
    };
  }
}
