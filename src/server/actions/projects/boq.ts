"use server";

import { db } from "@/server/db";
import { requireProjectManageAccess, requireRole } from "@/server/auth-guard";
import { recordServerAuditLog } from "@/server/audit";
import { UserFacingError, formatActionError } from "@/server/errors";
import { toPlainObject } from "@/server/serialize";
import { BoqItemInputSchema, UpdateBoqItemSchema } from "@/server/schemas";
import { isProjectClosedOrCancelled, roundCurrency } from "@/server/actions/projects/shared";

export async function addBoqItemAction(projectId: string, data: unknown) {
  try {
    const user = await requireRole(["ADMIN", "PIC"]);
    const parsed = BoqItemInputSchema.parse(data);

    const projectAccess = await requireProjectManageAccess(user, projectId);
    if (!projectAccess || projectAccess.deletedAt) {
      return {
        success: false,
        error: "Proyek tidak ditemukan atau sudah berada di Recycle Bin. Pulihkan proyek terlebih dahulu.",
      };
    }

    const volume = Number(parsed.volume);
    const unitPrice = Number(parsed.unitPrice);
    const totalPrice = roundCurrency(volume * unitPrice);

    const txResult = await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM projects WHERE id = ${projectId} FOR UPDATE`;

      const project = await tx.project.findUnique({
        where: { id: projectId },
        select: { id: true, name: true, status: true, deletedAt: true },
      });
      if (!project || project.deletedAt) {
        throw new UserFacingError(
          "Proyek tidak ditemukan atau sudah berada di Recycle Bin. Pulihkan proyek terlebih dahulu."
        );
      }
      if (isProjectClosedOrCancelled(project.status)) {
        throw new UserFacingError(
          "Item BOQ belum bisa ditambahkan karena proyek sudah berstatus Selesai atau Dibatalkan."
        );
      }

      const boq = await tx.boqItem.create({
        data: {
          id: parsed.id || undefined,
          projectId,
          itemCode: parsed.itemCode,
          name: parsed.name,
          volume,
          unit: parsed.unit,
          unitPrice,
          totalPrice,
          weight: Number(parsed.weight),
          status: parsed.status,
        },
      });

      return { project, boq };
    });

    await recordServerAuditLog({
      action: "CREATE",
      entityType: "BOQ_ITEM",
      entityId: txResult.boq.id,
      entityTitle: `${txResult.boq.itemCode} - ${txResult.boq.name}`,
      projectId: txResult.project.id,
      projectName: txResult.project.name,
      afterData: {
        itemCode: txResult.boq.itemCode,
        name: txResult.boq.name,
        totalPrice: Number(txResult.boq.totalPrice),
      },
      notes: `Item BOQ "${txResult.boq.name}" ditambahkan oleh ${user.name}`,
    });

    return { success: true, boqItem: toPlainObject(txResult.boq) };
  } catch (err: unknown) {
    console.error("Gagal menambah item BOQ:", err);
    return {
      success: false,
      error: formatActionError(err, "Gagal menambah item BOQ. Periksa isian Anda lalu coba lagi."),
    };
  }
}

export async function updateBoqItemAction(boqItemId: string, rawData: unknown) {
  try {
    const user = await requireRole(["ADMIN", "PIC"]);
    const parsed = UpdateBoqItemSchema.parse(rawData);

    const existingLookup = await db.boqItem.findUnique({
      where: { id: boqItemId },
      select: { id: true, projectId: true },
    });
    if (!existingLookup) {
      return {
        success: false,
        error:
          "Item BOQ atau proyek induk tidak ditemukan atau sudah diarsipkan. Muat ulang halaman lalu coba lagi.",
      };
    }
    await requireProjectManageAccess(user, existingLookup.projectId);

    const txResult = await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM projects WHERE id = ${existingLookup.projectId} FOR UPDATE`;

      const existing = await tx.boqItem.findUnique({
        where: { id: boqItemId },
        include: { project: { select: { id: true, name: true, status: true, deletedAt: true } } },
      });
      if (!existing || existing.project.deletedAt) {
        throw new UserFacingError(
          "Item BOQ atau proyek induk tidak ditemukan atau sudah diarsipkan. Muat ulang halaman lalu coba lagi."
        );
      }
      if (isProjectClosedOrCancelled(existing.project.status)) {
        throw new UserFacingError(
          "Item BOQ tidak dapat diubah karena proyek sudah berstatus Selesai atau Dibatalkan."
        );
      }

      const nextVolume = parsed.volume !== undefined ? Number(parsed.volume) : Number(existing.volume);
      const nextUnitPrice =
        parsed.unitPrice !== undefined ? Number(parsed.unitPrice) : Number(existing.unitPrice);
      const nextTotalPrice = roundCurrency(nextVolume * nextUnitPrice);

      const updated = await tx.boqItem.update({
        where: { id: boqItemId },
        data: {
          ...(parsed.itemCode !== undefined ? { itemCode: parsed.itemCode } : {}),
          ...(parsed.name !== undefined ? { name: parsed.name } : {}),
          ...(parsed.volume !== undefined ? { volume: nextVolume } : {}),
          ...(parsed.unit !== undefined ? { unit: parsed.unit } : {}),
          ...(parsed.unitPrice !== undefined ? { unitPrice: nextUnitPrice } : {}),
          totalPrice: nextTotalPrice,
          ...(parsed.weight !== undefined ? { weight: Number(parsed.weight) } : {}),
          ...(parsed.status !== undefined ? { status: parsed.status } : {}),
        },
      });

      return { existing, updated };
    });

    await recordServerAuditLog({
      action: "UPDATE",
      entityType: "BOQ_ITEM",
      entityId: txResult.updated.id,
      entityTitle: `${txResult.updated.itemCode} - ${txResult.updated.name}`,
      projectId: txResult.existing.projectId,
      projectName: txResult.existing.project.name,
      beforeData: {
        itemCode: txResult.existing.itemCode,
        name: txResult.existing.name,
        volume: Number(txResult.existing.volume),
        totalPrice: Number(txResult.existing.totalPrice),
      },
      afterData: {
        itemCode: txResult.updated.itemCode,
        name: txResult.updated.name,
        volume: Number(txResult.updated.volume),
        totalPrice: Number(txResult.updated.totalPrice),
      },
      notes: `Item BOQ "${txResult.updated.name}" diperbarui oleh ${user.name}`,
    });

    return { success: true, boqItem: toPlainObject(txResult.updated) };
  } catch (err: unknown) {
    console.error("Gagal memperbarui item BOQ:", err);
    return {
      success: false,
      error: formatActionError(err, "Gagal memperbarui item BOQ. Periksa isian Anda lalu coba lagi."),
    };
  }
}

export async function deleteBoqItemAction(boqItemId: string) {
  try {
    const user = await requireRole(["ADMIN", "PIC"]);
    const existingLookup = await db.boqItem.findUnique({
      where: { id: boqItemId },
      select: { id: true, projectId: true },
    });
    if (!existingLookup) {
      return {
        success: false,
        error:
          "Item BOQ atau proyek induk tidak ditemukan atau sudah diarsipkan. Muat ulang halaman lalu coba lagi.",
      };
    }
    await requireProjectManageAccess(user, existingLookup.projectId);

    const existing = await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM projects WHERE id = ${existingLookup.projectId} FOR UPDATE`;

      const row = await tx.boqItem.findUnique({
        where: { id: boqItemId },
        include: { project: { select: { id: true, name: true, status: true, deletedAt: true } } },
      });
      if (!row || row.project.deletedAt) {
        throw new UserFacingError(
          "Item BOQ atau proyek induk tidak ditemukan atau sudah diarsipkan. Muat ulang halaman lalu coba lagi."
        );
      }
      if (isProjectClosedOrCancelled(row.project.status)) {
        throw new UserFacingError(
          "Item BOQ tidak dapat dihapus karena proyek sudah berstatus Selesai atau Dibatalkan."
        );
      }

      await tx.boqItem.delete({ where: { id: boqItemId } });
      return row;
    });

    await recordServerAuditLog({
      action: "DELETE",
      entityType: "BOQ_ITEM",
      entityId: existing.id,
      entityTitle: `${existing.itemCode} - ${existing.name}`,
      projectId: existing.projectId,
      projectName: existing.project.name,
      beforeData: { itemCode: existing.itemCode, name: existing.name },
      notes: `Item BOQ "${existing.name}" dihapus oleh ${user.name}`,
    });

    return { success: true };
  } catch (err: unknown) {
    console.error("Gagal menghapus item BOQ:", err);
    return {
      success: false,
      error: formatActionError(err, "Gagal menghapus item BOQ. Coba beberapa saat lagi."),
    };
  }
}
