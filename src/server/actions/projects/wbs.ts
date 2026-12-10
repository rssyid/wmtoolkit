"use server";

import { db } from "@/server/db";
import { requireProjectManageAccess, requireRole } from "@/server/auth-guard";
import { recordServerAuditLog } from "@/server/audit";
import { formatActionError } from "@/server/errors";
import { toPlainObject } from "@/server/serialize";
import { UpdateWorkItemSchema, WorkItemInputSchema } from "@/server/schemas";
import { recalculateProjectProgressTx } from "@/server/work-item-progress";
import {
  toNullableDate,
  toProjectStatusEnum,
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

    const project = await db.project.findUnique({ where: { id: projectId } });
    if (!project || project.deletedAt) {
      return {
        success: false,
        error:
          "Proyek tidak ditemukan atau sudah berada di Recycle Bin. Pulihkan proyek terlebih dahulu.",
      };
    }

    const item = await db.$transaction(async (tx) => {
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
          progress: Number(parsed.progress) || 0,
          status: toProjectStatusEnum(parsed.status),
          phase: parsed.phase,
          notes: parsed.notes ?? undefined,
          unitCount: parsed.unitCount ?? null,
          unitLabel: parsed.unitLabel?.trim() || null,
          poDeadlineDate: toNullableDate(parsed.poDeadlineDate),
          materialDeadlineDate: toNullableDate(parsed.materialDeadlineDate),
          monthlyRiskStatus: parsed.monthlyRiskStatus ?? null,
          reportNotes: parsed.reportNotes?.trim() || null,
        },
      });
      await recalculateProjectProgressTx(tx, projectId);
      return created;
    });

    await recordServerAuditLog({
      action: "CREATE",
      entityType: "WORK_ITEM",
      entityId: item.id,
      entityTitle: item.name,
      projectId: project.id,
      projectName: project.name,
      afterData: { name: item.name, weight: item.weight, phase: item.phase },
      notes: `Item WBS "${item.name}" ditambahkan oleh ${user.name}`,
    });

    return { success: true, workItem: toPlainObject(item) };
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

    const existing = await db.workItem.findUnique({
      where: { id: workItemId },
      include: { project: { select: { id: true, name: true, deletedAt: true } } },
    });
    if (!existing || existing.project.deletedAt) {
      return {
        success: false,
        error:
          "Item pekerjaan atau proyek induk tidak ditemukan atau sudah diarsipkan. Muat ulang halaman lalu coba lagi.",
      };
    }
    await requireProjectManageAccess(user, existing.projectId);

    const item = await db.$transaction(async (tx) => {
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
          progress: parsed.progress !== undefined ? Number(parsed.progress) : undefined,
          status: parsed.status ? toProjectStatusEnum(parsed.status) : undefined,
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
        },
      });
      await recalculateProjectProgressTx(tx, updated.projectId);
      return updated;
    });

    await recordServerAuditLog({
      action: "UPDATE",
      entityType: "WORK_ITEM",
      entityId: item.id,
      entityTitle: item.name,
      projectId: item.projectId,
      projectName: existing.project.name,
      beforeData: { name: existing.name, weight: existing.weight, progress: existing.progress },
      afterData: { name: item.name, weight: item.weight, progress: item.progress },
      notes: `Item WBS "${item.name}" diperbarui oleh ${user.name}`,
    });

    return { success: true, workItem: toPlainObject(item) };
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
    const [existing, hasPr, hasPo, hasUspk, hasSpk, hasLogs] = await Promise.all([
      db.workItem.findUnique({
        where: { id: workItemId },
        include: { project: { select: { id: true, name: true, deletedAt: true } } },
      }),
      db.purchaseRequisition.count({ where: { workItemId } }),
      db.purchaseOrder.count({ where: { workItemId } }),
      db.uspk.count({ where: { workItemId } }),
      db.spk.count({ where: { workItemId } }),
      db.progressLog.count({ where: { workItemId } }),
    ]);

    if (!existing || existing.project.deletedAt) {
      return {
        success: false,
        error:
          "Item pekerjaan atau proyek induk tidak ditemukan atau sudah diarsipkan. Muat ulang halaman lalu coba lagi.",
      };
    }
    await requireProjectManageAccess(user, existing.projectId);

    if (hasPr > 0 || hasPo > 0 || hasUspk > 0 || hasSpk > 0 || hasLogs > 0) {
      return {
        success: false,
        error:
          "Item pekerjaan belum bisa dihapus karena masih terhubung ke transaksi PR, PO, USPK, SPK, atau log progres. Arsipkan transaksi tersebut terlebih dahulu.",
      };
    }

    await db.$transaction(async (tx) => {
      await tx.workItem.delete({ where: { id: workItemId } });
      await recalculateProjectProgressTx(tx, existing.projectId);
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
