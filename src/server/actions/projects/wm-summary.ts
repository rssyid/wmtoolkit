"use server";

import { db } from "@/server/db";
import { requireProjectManageAccess, requireRole } from "@/server/auth-guard";
import { recordServerAuditLog } from "@/server/audit";
import { UserFacingError, formatActionError } from "@/server/errors";
import { toPlainObject } from "@/server/serialize";
import { SaveWmSummaryRowSchema } from "@/server/schemas";
import { syncDocumentAttachmentTx } from "@/server/document-attachments";
import {
  recalculateProjectProgressTx,
  syncMaterialWorkItemFromPosTx,
} from "@/server/work-item-progress";
import {
  isWorkItemBoundToExecutionTx,
  toNullableDate,
  toProjectStatusEnum,
} from "@/server/actions/projects/shared";

export async function saveWmSummaryRowAction(rawInput: unknown) {
  try {
    const user = await requireRole(["ADMIN", "PIC"]);
    const parsed = SaveWmSummaryRowSchema.parse(rawInput);

    const projectAccess = await requireProjectManageAccess(user, parsed.projectId);
    if (!projectAccess || projectAccess.deletedAt) {
      return {
        success: false,
        error:
          "Proyek tidak ditemukan atau sudah berada di Recycle Bin. Pulihkan proyek terlebih dahulu.",
      };
    }

    const txResult = await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM projects WHERE id = ${parsed.projectId} FOR UPDATE`;

      const existingWi = await tx.workItem.findFirst({
        where: { id: parsed.workItemId, projectId: parsed.projectId },
        include: { project: { select: { id: true, name: true, status: true, deletedAt: true } } },
      });

      if (!existingWi || existingWi.project.deletedAt) {
        throw new UserFacingError(
          "Item pekerjaan (WBS) atau proyek induk tidak ditemukan atau sudah diarsipkan. Muat ulang halaman lalu coba lagi."
        );
      }

      if (parsed.prId && parsed.prUpdates) {
        const existingPr = await tx.purchaseRequisition.findFirst({
          where: { id: parsed.prId, projectId: parsed.projectId, deletedAt: null },
          select: {
            id: true,
            prNumber: true,
            status: true,
            purchaseOrders: {
              where: { deletedAt: null, status: { not: "CANCELLED" } },
              select: { id: true, status: true },
            },
          },
        });
        if (!existingPr) {
          throw new UserFacingError(
            "Dokumen PR tidak ditemukan atau sudah diarsipkan. Muat ulang halaman lalu coba lagi."
          );
        }

        const prStatus = parsed.prUpdates.status?.toUpperCase();
        if (
          (prStatus === "DRAFT" || prStatus === "CANCELLED") &&
          existingPr.purchaseOrders.length > 0
        ) {
          throw new UserFacingError(
            `Status PR ${existingPr.prNumber} belum bisa diubah karena masih memiliki ${existingPr.purchaseOrders.length} PO aktif. Batalkan atau selesaikan PO terkait terlebih dahulu.`
          );
        }

        if (prStatus === "CLOSED" && existingPr.status !== "CLOSED") {
          if (existingPr.purchaseOrders.length === 0) {
            throw new UserFacingError(
              `Status PR ${existingPr.prNumber} belum bisa diubah menjadi Closed karena belum memiliki Purchase Order (PO) aktif. Buat PO dan selesaikan penerimaan barang terlebih dahulu.`
            );
          }
          const hasUnclosedPo = existingPr.purchaseOrders.some((po) => po.status !== "CLOSED");
          if (hasUnclosedPo) {
            throw new UserFacingError(
              `Status PR ${existingPr.prNumber} belum bisa diubah menjadi Closed karena masih ada PO terkait yang belum selesai. Selesaikan penerimaan barang (GR) dan BAST Barang terlebih dahulu.`
            );
          }
        }

        const nextPrNumber = parsed.prUpdates.prNumber || existingPr.prNumber;
        if (parsed.prUpdates.attachmentName?.trim()) {
          await syncDocumentAttachmentTx(tx, {
            projectId: parsed.projectId,
            attachmentValue: parsed.prUpdates.attachmentName,
            category: "Purchase Requisition (PR)",
            docNumber: nextPrNumber,
            fileNameFallback: `PR ${nextPrNumber}`,
            uploadedById: user.id,
            uploadedByRole: user.role,
            uploadedBy: user.name,
          });
        }

        await tx.purchaseRequisition.update({
          where: { id: parsed.prId },
          data: {
            ...(parsed.prUpdates.prNumber !== undefined
              ? { prNumber: parsed.prUpdates.prNumber }
              : {}),
            ...(parsed.prUpdates.releaseDate !== undefined
              ? { releaseDate: new Date(parsed.prUpdates.releaseDate) }
              : {}),
            ...(parsed.prUpdates.poDeadlineDate !== undefined
              ? { poDeadlineDate: toNullableDate(parsed.prUpdates.poDeadlineDate) }
              : {}),
            ...(prStatus === "RELEASED" || prStatus === "CLOSED" || prStatus === "CANCELLED" || prStatus === "DRAFT"
              ? { status: prStatus }
              : {}),
            ...(parsed.prUpdates.attachmentName !== undefined
              ? { attachmentName: parsed.prUpdates.attachmentName }
              : {}),
          },
        });
      }

      let poSyncWorkItemId: string | null = null;

      if (parsed.poId && parsed.poUpdates) {
        const existingPo = await tx.purchaseOrder.findFirst({
          where: { id: parsed.poId, projectId: parsed.projectId, deletedAt: null },
          select: {
            id: true,
            poNumber: true,
            poValue: true,
            status: true,
            workItemId: true,
            _count: {
              select: {
                items: true,
                goodsReceipts: true,
              },
            },
            goodsHandovers: {
              select: { status: true },
            },
          },
        });
        if (!existingPo) {
          throw new UserFacingError(
            "Dokumen PO tidak ditemukan atau sudah diarsipkan. Muat ulang halaman lalu coba lagi."
          );
        }

        const hasDetailedItems = existingPo._count.items > 0;
        if (
          hasDetailedItems &&
          parsed.poUpdates.poValue !== undefined &&
          Math.abs(parsed.poUpdates.poValue - Number(existingPo.poValue)) > 0.01
        ) {
          throw new UserFacingError(
            `Nilai PO ${existingPo.poNumber} tidak bisa diubah langsung karena dihitung otomatis dari ${existingPo._count.items} rincian item PO. Perbarui nilai melalui rincian item pada halaman Pengadaan Barang.`
          );
        }

        const poStatus = parsed.poUpdates.status?.toUpperCase();
        const hasCompletedHandover = existingPo.goodsHandovers.some(
          (h) => h.status === "COMPLETED"
        );
        if (
          (poStatus === "DRAFT" || poStatus === "CANCELLED") &&
          (existingPo._count.goodsReceipts > 0 || hasCompletedHandover)
        ) {
          throw new UserFacingError(
            `Status PO ${existingPo.poNumber} tidak dapat diturunkan ke Draft atau Dibatalkan karena sudah memiliki catatan penerimaan barang (GR) atau BAST selesai.`
          );
        }

        if (poStatus === "CLOSED" && existingPo.status !== "CLOSED") {
          if (existingPo._count.goodsReceipts === 0) {
            throw new UserFacingError(
              `Status PO ${existingPo.poNumber} belum bisa diubah menjadi Closed karena belum memiliki catatan penerimaan barang (GR). Catat GR dan BAST Barang terlebih dahulu.`
            );
          }
          if (!hasCompletedHandover) {
            throw new UserFacingError(
              `Status PO ${existingPo.poNumber} belum bisa diubah menjadi Closed sebelum BAST Barang berstatus Selesai. Selesaikan BAST Barang pada modul Pengadaan Barang terlebih dahulu.`
            );
          }
        }

        const nextPoNumber = parsed.poUpdates.poNumber || existingPo.poNumber;
        if (parsed.poUpdates.attachmentName?.trim()) {
          await syncDocumentAttachmentTx(tx, {
            projectId: parsed.projectId,
            attachmentValue: parsed.poUpdates.attachmentName,
            category: "Purchase Order (PO)",
            docNumber: nextPoNumber,
            fileNameFallback: `PO ${nextPoNumber}`,
            uploadedById: user.id,
            uploadedByRole: user.role,
            uploadedBy: user.name,
          });
        }

        const normalizedPoStatus =
          poStatus === "RELEASED" ||
          poStatus === "CLOSED" ||
          poStatus === "CANCELLED" ||
          poStatus === "DRAFT"
            ? poStatus
            : undefined;

        await tx.purchaseOrder.update({
          where: { id: parsed.poId },
          data: {
            ...(parsed.poUpdates.poNumber !== undefined
              ? { poNumber: parsed.poUpdates.poNumber }
              : {}),
            ...(parsed.poUpdates.poDate !== undefined
              ? { poDate: new Date(parsed.poUpdates.poDate) }
              : {}),
            ...(parsed.poUpdates.releaseDate !== undefined
              ? { releaseDate: toNullableDate(parsed.poUpdates.releaseDate) }
              : {}),
            ...(parsed.poUpdates.materialDeadlineDate !== undefined
              ? { materialDeadlineDate: toNullableDate(parsed.poUpdates.materialDeadlineDate) }
              : {}),
            ...(!hasDetailedItems && parsed.poUpdates.poValue !== undefined
              ? { poValue: parsed.poUpdates.poValue }
              : {}),
            ...(parsed.poUpdates.supplierName !== undefined
              ? { supplierName: parsed.poUpdates.supplierName }
              : {}),
            ...(normalizedPoStatus ? { status: normalizedPoStatus } : {}),
            ...(parsed.poUpdates.attachmentName !== undefined
              ? { attachmentName: parsed.poUpdates.attachmentName }
              : {}),
          },
        });

        if (normalizedPoStatus && normalizedPoStatus !== existingPo.status) {
          poSyncWorkItemId = existingPo.workItemId || parsed.workItemId;
        }
      }

      const wiUpd = parsed.workItemUpdates;
      const isBoundToExecution = await isWorkItemBoundToExecutionTx(tx, parsed.workItemId);
      const allowManualProgressStatus =
        !isBoundToExecution && poSyncWorkItemId !== parsed.workItemId;

      let updatedWi = wiUpd
        ? await tx.workItem.update({
            where: { id: parsed.workItemId },
            data: {
              ...(wiUpd.name !== undefined ? { name: wiUpd.name } : {}),
              ...(wiUpd.phase !== undefined ? { phase: wiUpd.phase } : {}),
              ...(wiUpd.startDate !== undefined
                ? { startDate: new Date(wiUpd.startDate) }
                : {}),
              ...(wiUpd.endDate !== undefined ? { endDate: new Date(wiUpd.endDate) } : {}),
              ...(allowManualProgressStatus && wiUpd.progress !== undefined
                ? { progress: Number(wiUpd.progress) }
                : {}),
              ...(allowManualProgressStatus && wiUpd.status !== undefined
                ? { status: toProjectStatusEnum(wiUpd.status) }
                : {}),
              ...(wiUpd.notes !== undefined ? { notes: wiUpd.notes } : {}),
              ...(wiUpd.unitCount !== undefined ? { unitCount: wiUpd.unitCount } : {}),
              ...(wiUpd.unitLabel !== undefined
                ? { unitLabel: wiUpd.unitLabel?.trim() || null }
                : {}),
              ...(wiUpd.poDeadlineDate !== undefined
                ? { poDeadlineDate: toNullableDate(wiUpd.poDeadlineDate) }
                : {}),
              ...(wiUpd.materialDeadlineDate !== undefined
                ? { materialDeadlineDate: toNullableDate(wiUpd.materialDeadlineDate) }
                : {}),
              ...(wiUpd.monthlyRiskStatus !== undefined
                ? { monthlyRiskStatus: wiUpd.monthlyRiskStatus || null }
                : {}),
              ...(wiUpd.reportNotes !== undefined
                ? { reportNotes: wiUpd.reportNotes?.trim() || null }
                : {}),
            },
          })
        : existingWi;

      if (poSyncWorkItemId) {
        await syncMaterialWorkItemFromPosTx(tx, parsed.projectId, poSyncWorkItemId);
        const refreshedWi = await tx.workItem.findUnique({ where: { id: parsed.workItemId } });
        if (refreshedWi) {
          updatedWi = refreshedWi;
        }
      } else if (
        wiUpd &&
        allowManualProgressStatus &&
        (wiUpd.progress !== undefined || wiUpd.status !== undefined)
      ) {
        await recalculateProjectProgressTx(tx, parsed.projectId);
      } else {
        await tx.project.update({
          where: { id: parsed.projectId },
          data: { updatedAt: new Date() },
        });
      }

      return { existingWi, updatedWi };
    });

    await recordServerAuditLog({
      action: "UPDATE",
      entityType: "WORK_ITEM",
      entityId: txResult.updatedWi.id,
      entityTitle: txResult.updatedWi.name,
      projectId: parsed.projectId,
      projectName: txResult.existingWi.project.name,
      beforeData: {
        unitCount: txResult.existingWi.unitCount,
        monthlyRiskStatus: txResult.existingWi.monthlyRiskStatus,
      },
      afterData: {
        unitCount: txResult.updatedWi.unitCount,
        monthlyRiskStatus: txResult.updatedWi.monthlyRiskStatus,
      },
      notes: `Ringkasan item pembelian WM "${txResult.updatedWi.name}" diperbarui oleh ${user.name}`,
    });

    return { success: true, workItem: toPlainObject(txResult.updatedWi) };
  } catch (err: unknown) {
    console.error("Gagal menyimpan ringkasan item WM:", err);
    return {
      success: false,
      error: formatActionError(
        err,
        "Gagal menyimpan ringkasan item pembelian. Periksa isian Anda lalu coba lagi."
      ),
    };
  }
}
