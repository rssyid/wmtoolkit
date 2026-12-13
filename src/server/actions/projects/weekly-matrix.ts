"use server";

import { db } from "@/server/db";
import { requireProjectManageAccess, requireRole } from "@/server/auth-guard";
import { recordServerAuditLog } from "@/server/audit";
import { UserFacingError, formatActionError } from "@/server/errors";
import { toPlainObject } from "@/server/serialize";
import { SaveWeeklyMatrixRowSchema } from "@/server/schemas";
import { recalculateProjectProgressTx } from "@/server/work-item-progress";
import {
  isWorkItemBoundToExecutionTx,
  toProjectStatusEnum,
} from "@/server/actions/projects/shared";

export async function saveWeeklyMatrixRowAction(rawInput: unknown) {
  try {
    const user = await requireRole(["ADMIN", "PIC"]);
    const parsed = SaveWeeklyMatrixRowSchema.parse(rawInput);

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
        include: {
          project: {
            select: { id: true, name: true, status: true, deletedAt: true },
          },
        },
      });

      if (!existingWi || existingWi.project.deletedAt) {
        throw new UserFacingError(
          "Item pekerjaan (WBS) atau proyek induk tidak ditemukan atau sudah diarsipkan. Muat ulang halaman lalu coba lagi."
        );
      }

      const wiUpd = parsed.workItemUpdates;
      if (wiUpd?.locationId && wiUpd.locationId.trim()) {
        const loc = await tx.estateLocation.findUnique({
          where: { id: wiUpd.locationId.trim() },
          select: { id: true },
        });
        if (!loc) {
          throw new UserFacingError(
            "Lokasi kebun (UO) yang dipilih tidak ditemukan. Muat ulang halaman lalu pilih ulang."
          );
        }
      }

      let parsedEndDate: Date | undefined;
      if (wiUpd?.endDate !== undefined && wiUpd.endDate.trim()) {
        const dt = new Date(wiUpd.endDate);
        if (Number.isNaN(dt.getTime())) {
          throw new UserFacingError("Format target tanggal selesai tidak valid.");
        }
        parsedEndDate = dt;
      }

      const isBoundToExecution = await isWorkItemBoundToExecutionTx(tx, parsed.workItemId);
      const allowManualStatus = !isBoundToExecution && wiUpd?.status !== undefined;

      const updatedWi = wiUpd
        ? await tx.workItem.update({
            where: { id: parsed.workItemId },
            data: {
              ...(wiUpd.locationId !== undefined
                ? { locationId: wiUpd.locationId?.trim() || null }
                : {}),
              ...(wiUpd.plannedVolume !== undefined
                ? { plannedVolume: wiUpd.plannedVolume }
                : {}),
              ...(wiUpd.unit !== undefined
                ? { unit: wiUpd.unit?.trim() || null }
                : {}),
              ...(allowManualStatus && wiUpd.status !== undefined
                ? { status: toProjectStatusEnum(wiUpd.status) }
                : {}),
              ...(parsedEndDate !== undefined ? { endDate: parsedEndDate } : {}),
              ...(wiUpd.reportNotes !== undefined
                ? { reportNotes: wiUpd.reportNotes?.trim() || null }
                : {}),
            },
          })
        : existingWi;

      const upsertedEntries = [];
      for (const entry of parsed.entries) {
        const saved = await tx.workItemWeeklyEntry.upsert({
          where: {
            workItemId_year_month_weekOrder: {
              workItemId: parsed.workItemId,
              year: parsed.year,
              month: parsed.month,
              weekOrder: entry.weekOrder,
            },
          },
          update: {
            plannedVolume: Number(entry.plannedVolume) || 0,
            ...(entry.manualActualVolume !== undefined
              ? { manualActualVolume: entry.manualActualVolume }
              : {}),
            ...(entry.notes !== undefined
              ? { notes: entry.notes?.trim() || null }
              : {}),
            updatedById: user.id,
          },
          create: {
            projectId: parsed.projectId,
            workItemId: parsed.workItemId,
            year: parsed.year,
            month: parsed.month,
            weekOrder: entry.weekOrder,
            plannedVolume: Number(entry.plannedVolume) || 0,
            manualActualVolume: entry.manualActualVolume ?? null,
            notes: entry.notes?.trim() || null,
            updatedById: user.id,
          },
        });
        upsertedEntries.push(saved);
      }

      if (allowManualStatus) {
        await recalculateProjectProgressTx(tx, parsed.projectId);
      } else {
        await tx.project.update({
          where: { id: parsed.projectId },
          data: { updatedAt: new Date() },
        });
      }

      return { existingWi, updatedWi, upsertedEntries };
    });

    await recordServerAuditLog({
      action: "UPDATE",
      entityType: "WORK_ITEM",
      entityId: txResult.updatedWi.id,
      entityTitle: txResult.updatedWi.name,
      projectId: parsed.projectId,
      projectName: txResult.existingWi.project.name,
      beforeData: {
        locationId: txResult.existingWi.locationId,
        plannedVolume: txResult.existingWi.plannedVolume,
        unit: txResult.existingWi.unit,
        status: txResult.existingWi.status,
      },
      afterData: {
        locationId: txResult.updatedWi.locationId,
        plannedVolume: txResult.updatedWi.plannedVolume,
        unit: txResult.updatedWi.unit,
        status: txResult.updatedWi.status,
        year: parsed.year,
        month: parsed.month,
        entriesCount: txResult.upsertedEntries.length,
      },
      notes: `Matriks mingguan WBS "${txResult.updatedWi.name}" (${parsed.month}/${parsed.year}) diperbarui oleh ${user.name}`,
    });

    return {
      success: true,
      workItem: toPlainObject(txResult.updatedWi),
      entries: toPlainObject(txResult.upsertedEntries),
    };
  } catch (err: unknown) {
    console.error("Gagal menyimpan baris matriks mingguan:", err);
    return {
      success: false,
      error: formatActionError(
        err,
        "Gagal menyimpan data matriks mingguan. Periksa isian Anda lalu coba lagi."
      ),
    };
  }
}
