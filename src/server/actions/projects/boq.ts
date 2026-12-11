"use server";

import { db } from "@/server/db";
import { requireProjectManageAccess, requireRole } from "@/server/auth-guard";
import { recordServerAuditLog } from "@/server/audit";
import { formatActionError } from "@/server/errors";
import { toPlainObject } from "@/server/serialize";
import { BoqItemInputSchema, UpdateBoqItemSchema } from "@/server/schemas";
import { roundCurrency } from "@/server/actions/projects/shared";

export async function addBoqItemAction(projectId: string, data: unknown) {
  try {
    const user = await requireRole(["ADMIN", "PIC"]);
    const parsed = BoqItemInputSchema.parse(data);

    const project = await requireProjectManageAccess(user, projectId);
    if (!project || project.deletedAt) {
      return {
        success: false,
        error: "Proyek tidak ditemukan atau sudah berada di Recycle Bin. Pulihkan proyek terlebih dahulu.",
      };
    }

    const volume = Number(parsed.volume);
    const unitPrice = Number(parsed.unitPrice);
    const totalPrice = roundCurrency(volume * unitPrice);

    const boq = await db.boqItem.create({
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

    await recordServerAuditLog({
      action: "CREATE",
      entityType: "BOQ_ITEM",
      entityId: boq.id,
      entityTitle: `${boq.itemCode} - ${boq.name}`,
      projectId: project.id,
      projectName: project.name,
      afterData: { itemCode: boq.itemCode, name: boq.name, totalPrice: Number(boq.totalPrice) },
      notes: `Item BOQ "${boq.name}" ditambahkan oleh ${user.name}`,
    });

    return { success: true, boqItem: toPlainObject(boq) };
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

    const existing = await db.boqItem.findUnique({
      where: { id: boqItemId },
      include: { project: { select: { id: true, name: true, deletedAt: true } } },
    });
    if (!existing || existing.project.deletedAt) {
      return {
        success: false,
        error:
          "Item BOQ atau proyek induk tidak ditemukan atau sudah diarsipkan. Muat ulang halaman lalu coba lagi.",
      };
    }
    await requireProjectManageAccess(user, existing.projectId);

    const nextVolume = parsed.volume !== undefined ? Number(parsed.volume) : Number(existing.volume);
    const nextUnitPrice =
      parsed.unitPrice !== undefined ? Number(parsed.unitPrice) : Number(existing.unitPrice);
    const nextTotalPrice = roundCurrency(nextVolume * nextUnitPrice);

    const updated = await db.boqItem.update({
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

    await recordServerAuditLog({
      action: "UPDATE",
      entityType: "BOQ_ITEM",
      entityId: updated.id,
      entityTitle: `${updated.itemCode} - ${updated.name}`,
      projectId: existing.projectId,
      projectName: existing.project.name,
      beforeData: {
        itemCode: existing.itemCode,
        name: existing.name,
        volume: Number(existing.volume),
        totalPrice: Number(existing.totalPrice),
      },
      afterData: {
        itemCode: updated.itemCode,
        name: updated.name,
        volume: Number(updated.volume),
        totalPrice: Number(updated.totalPrice),
      },
      notes: `Item BOQ "${updated.name}" diperbarui oleh ${user.name}`,
    });

    return { success: true, boqItem: toPlainObject(updated) };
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
    const existing = await db.boqItem.findUnique({
      where: { id: boqItemId },
      include: { project: { select: { id: true, name: true, deletedAt: true } } },
    });
    if (!existing || existing.project.deletedAt) {
      return {
        success: false,
        error:
          "Item BOQ atau proyek induk tidak ditemukan atau sudah diarsipkan. Muat ulang halaman lalu coba lagi.",
      };
    }
    await requireProjectManageAccess(user, existing.projectId);

    await db.boqItem.delete({ where: { id: boqItemId } });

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
