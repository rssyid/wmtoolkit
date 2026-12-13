"use server";

import { db } from "@/server/db";
import { requireProjectManageAccess, requireRole } from "@/server/auth-guard";
import { recordServerAuditLog } from "@/server/audit";
import { UserFacingError, formatActionError } from "@/server/errors";
import { toPlainObject } from "@/server/serialize";
import { UpdateWorkItemSchema, WorkItemInputSchema } from "@/server/schemas";
import { recalculateProjectProgressTx } from "@/server/work-item-progress";
import {
  isProjectClosedOrCancelled,
  isWorkItemBoundToExecutionTx,
  toNullableDate,
  toProjectStatusEnum,
  validateWorkItemLocationTx,
} from "@/server/actions/projects/shared";

export async function addWorkItemAction(projectId: string, data: unknown) {
  try {
    const user = await requireRole(["ADMIN", "PIC"]);
    const parsed = WorkItemInputSchema.parse(data);

    const projectAccess = await requireProjectManageAccess(user, projectId);
    if (!projectAccess) {
      return {
        success: false,
        error: "Proyek tidak ditemukan. Muat ulang halaman lalu pilih proyek aktif.",
      };
    }

    const txResult = await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM projects WHERE id = ${projectId} FOR UPDATE`;

      const project = await tx.project.findUnique({ where: { id: projectId } });
      if (!project || project.deletedAt) {
        throw new UserFacingError(
          "Proyek tidak ditemukan atau sudah berada di Recycle Bin. Pulihkan proyek terlebih dahulu."
        );
      }

      if (isProjectClosedOrCancelled(project.status)) {
        throw new UserFacingError(
          "Item pekerjaan belum bisa ditambahkan karena proyek sudah berstatus Selesai atau Dibatalkan."
        );
      }

      await validateWorkItemLocationTx({
        tx,
        user,
        locationId: parsed.locationId,
        projectCompanyId: project.companyId || projectAccess.resolvedCompanyId,
      });

      const created = await tx.workItem.create({
        data: {
          id: parsed.id || undefined,
          projectId,
          name: parsed.name,
          type: parsed.type,
          weight: Number(parsed.weight) || 0,
          startDate: new Date(parsed.startDate || project.baselineStartDate),
          endDate: new Date(parsed.endDate || project.targetEndDate),
          procurementType: parsed.procurementType || project.procurementType,
          progressMode: parsed.progressMode,
          progress: 0,
          status: "PLANNED",
          phase: parsed.phase,
          notes: parsed.notes ?? undefined,
          unitCount: parsed.unitCount ?? null,
          unitLabel: parsed.unitLabel?.trim() || null,
          poDeadlineDate: toNullableDate(parsed.poDeadlineDate),
          materialDeadlineDate: toNullableDate(parsed.materialDeadlineDate),
          monthlyRiskStatus: parsed.monthlyRiskStatus ?? null,
          reportNotes: parsed.reportNotes?.trim() || null,
          locationId: parsed.locationId?.trim() || null,
          plannedVolume: parsed.plannedVolume ?? null,
          unit: parsed.unit?.trim() || null,
        },
      });
      await recalculateProjectProgressTx(tx, projectId);
      return { project, item: created };
    });

    await recordServerAuditLog({
      action: "CREATE",
      entityType: "WORK_ITEM",
      entityId: txResult.item.id,
      entityTitle: txResult.item.name,
      projectId: txResult.project.id,
      projectName: txResult.project.name,
      afterData: { name: txResult.item.name, weight: txResult.item.weight, phase: txResult.item.phase },
      notes: `Item WBS "${txResult.item.name}" ditambahkan oleh ${user.name}`,
    });

    return { success: true, workItem: toPlainObject(txResult.item) };
  } catch (err: unknown) {
    console.error("Gagal menambah item pekerjaan:", err);
    return {
      success: false,
      error: formatActionError(
        err,
        "Gagal menambah item pekerjaan. Periksa isian Anda lalu coba lagi."
      ),
    };
  }
}

export async function updateWorkItemAction(workItemId: string, updates: unknown) {
  try {
    const user = await requireRole(["ADMIN", "PIC"]);
    const parsed = UpdateWorkItemSchema.parse(updates);

    const existingLookup = await db.workItem.findUnique({
      where: { id: workItemId },
      select: { id: true, projectId: true },
    });
    if (!existingLookup) {
      return {
        success: false,
        error:
          "Item pekerjaan atau proyek induk tidak ditemukan atau sudah diarsipkan. Muat ulang halaman lalu coba lagi.",
      };
    }
    const projectAccess = await requireProjectManageAccess(user, existingLookup.projectId);
    if (!projectAccess) {
      return {
        success: false,
        error:
          "Item pekerjaan atau proyek induk tidak ditemukan atau sudah diarsipkan. Muat ulang halaman lalu coba lagi.",
      };
    }

    const txResult = await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM projects WHERE id = ${existingLookup.projectId} FOR UPDATE`;

      const existing = await tx.workItem.findUnique({
        where: { id: workItemId },
        include: {
          project: { select: { id: true, name: true, status: true, companyId: true, deletedAt: true } },
        },
      });
      if (!existing || existing.project.deletedAt) {
        throw new UserFacingError(
          "Item pekerjaan atau proyek induk tidak ditemukan atau sudah diarsipkan. Muat ulang halaman lalu coba lagi."
        );
      }

      if (isProjectClosedOrCancelled(existing.project.status)) {
        throw new UserFacingError(
          "Item pekerjaan tidak dapat diubah karena proyek sudah berstatus Selesai atau Dibatalkan."
        );
      }

      await validateWorkItemLocationTx({
        tx,
        user,
        locationId: parsed.locationId,
        projectCompanyId: existing.project.companyId || projectAccess.resolvedCompanyId,
      });

      const isBound = await isWorkItemBoundToExecutionTx(tx, workItemId);

      const updated = await tx.workItem.update({
        where: { id: workItemId },
        data: {
          name: parsed.name,
          type: parsed.type,
          weight: parsed.weight !== undefined ? Number(parsed.weight) : undefined,
          startDate: parsed.startDate ? new Date(parsed.startDate) : undefined,
          endDate: parsed.endDate ? new Date(parsed.endDate) : undefined,
          procurementType: parsed.procurementType,
          progressMode: parsed.progressMode,
          progress: !isBound && parsed.progress !== undefined ? Number(parsed.progress) : undefined,
          status: !isBound && parsed.status ? toProjectStatusEnum(parsed.status) : undefined,
          phase: parsed.phase,
          notes: parsed.notes !== undefined ? parsed.notes : undefined,
          unitCount: parsed.unitCount !== undefined ? parsed.unitCount : undefined,
          unitLabel:
            parsed.unitLabel !== undefined ? parsed.unitLabel?.trim() || null : undefined,
          poDeadlineDate:
            parsed.poDeadlineDate !== undefined ? toNullableDate(parsed.poDeadlineDate) : undefined,
          materialDeadlineDate:
            parsed.materialDeadlineDate !== undefined
              ? toNullableDate(parsed.materialDeadlineDate)
              : undefined,
          monthlyRiskStatus:
            parsed.monthlyRiskStatus !== undefined ? parsed.monthlyRiskStatus || null : undefined,
          reportNotes:
            parsed.reportNotes !== undefined ? parsed.reportNotes?.trim() || null : undefined,
          locationId:
            parsed.locationId !== undefined ? parsed.locationId?.trim() || null : undefined,
          plannedVolume:
            parsed.plannedVolume !== undefined ? parsed.plannedVolume : undefined,
          unit: parsed.unit !== undefined ? parsed.unit?.trim() || null : undefined,
        },
      });
      await recalculateProjectProgressTx(tx, updated.projectId);
      return { existing, item: updated };
    });

    await recordServerAuditLog({
      action: "UPDATE",
      entityType: "WORK_ITEM",
      entityId: txResult.item.id,
      entityTitle: txResult.item.name,
      projectId: txResult.item.projectId,
      projectName: txResult.existing.project.name,
      beforeData: {
        name: txResult.existing.name,
        weight: txResult.existing.weight,
        progress: txResult.existing.progress,
      },
      afterData: {
        name: txResult.item.name,
        weight: txResult.item.weight,
        progress: txResult.item.progress,
      },
      notes: `Item WBS "${txResult.item.name}" diperbarui oleh ${user.name}`,
    });

    return { success: true, workItem: toPlainObject(txResult.item) };
  } catch (err: unknown) {
    console.error("Gagal memperbarui item pekerjaan:", err);
    return {
      success: false,
      error: formatActionError(
        err,
        "Gagal memperbarui item pekerjaan. Periksa isian Anda lalu coba lagi."
      ),
    };
  }
}

export async function deleteWorkItemAction(workItemId: string) {
  try {
    const user = await requireRole(["ADMIN", "PIC"]);
    const existingLookup = await db.workItem.findUnique({
      where: { id: workItemId },
      select: { id: true, projectId: true },
    });

    if (!existingLookup) {
      return {
        success: false,
        error:
          "Item pekerjaan atau proyek induk tidak ditemukan atau sudah diarsipkan. Muat ulang halaman lalu coba lagi.",
      };
    }
    await requireProjectManageAccess(user, existingLookup.projectId);

    const existing = await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM projects WHERE id = ${existingLookup.projectId} FOR UPDATE`;

      const current = await tx.workItem.findUnique({
        where: { id: workItemId },
        include: { project: { select: { id: true, name: true, status: true, deletedAt: true } } },
      });
      if (!current || current.project.deletedAt) {
        throw new UserFacingError(
          "Item pekerjaan atau proyek induk tidak ditemukan atau sudah diarsipkan. Muat ulang halaman lalu coba lagi."
        );
      }

      if (isProjectClosedOrCancelled(current.project.status)) {
        throw new UserFacingError(
          "Item pekerjaan tidak dapat dihapus karena proyek sudah berstatus Selesai atau Dibatalkan."
        );
      }

      const [hasPr, hasPo, hasUspk, hasSpk, hasLogs] = await Promise.all([
        tx.purchaseRequisition.count({ where: { workItemId } }),
        tx.purchaseOrder.count({ where: { workItemId } }),
        tx.uspk.count({ where: { workItemId } }),
        tx.spk.count({ where: { workItemId } }),
        tx.progressLog.count({ where: { workItemId } }),
      ]);

      if (hasPr > 0 || hasPo > 0 || hasUspk > 0 || hasSpk > 0 || hasLogs > 0) {
        throw new UserFacingError(
          "Item pekerjaan belum bisa dihapus karena masih terhubung ke transaksi PR, PO, USPK, SPK, atau log progres. Arsipkan transaksi tersebut terlebih dahulu."
        );
      }

      await tx.workItem.delete({ where: { id: workItemId } });
      await recalculateProjectProgressTx(tx, current.projectId);
      return current;
    });

    await recordServerAuditLog({
      action: "DELETE",
      entityType: "WORK_ITEM",
      entityId: existing.id,
      entityTitle: existing.name,
      projectId: existing.projectId,
      projectName: existing.project.name,
      beforeData: { name: existing.name, weight: existing.weight },
      notes: `Item WBS "${existing.name}" dihapus oleh ${user.name}`,
    });

    return { success: true };
  } catch (err: unknown) {
    console.error("Gagal menghapus item pekerjaan:", err);
    return {
      success: false,
      error: formatActionError(err, "Gagal menghapus item pekerjaan. Coba beberapa saat lagi."),
    };
  }
}
