"use server";

import { db } from "@/server/db";
import {
  requireCompanyAccess,
  requireProjectManageAccess,
  requireProjectReadAccess,
  requireRole,
} from "@/server/auth-guard";
import { recordServerAuditLog } from "@/server/audit";
import { UserFacingError, formatActionError } from "@/server/errors";
import { toPlainObject } from "@/server/serialize";
import { APPROVAL_LEVEL_LABELS, ApprovalLevel } from "@/types";
import {
  CreateProjectSchema,
  UpdateProjectSchema,
  ScheduleRevisionSchema,
  WorkItemInputSchema,
  UpdateWorkItemSchema,
  BoqItemInputSchema,
  UpdateBoqItemSchema,
  CloseProjectSchema,
  SaveWmSummaryRowSchema,
} from "@/server/schemas";
import { safeRevalidatePath as revalidatePath } from "@/server/revalidate";
import { getOrCreateGoogleDriveFolder } from "@/server/google-drive";
import { sanitizeR2Segment } from "@/server/cloudflare-r2";
import { getActiveStorageProvider } from "@/server/storage";
import { recalculateProjectProgressTx } from "@/server/work-item-progress";
import { syncDocumentAttachmentTx } from "@/server/document-attachments";
import { createTargetedNotificationsTx } from "@/server/notifications";

function toProjectStatusEnum(
  status?: string
): "PLANNED" | "IN_PROGRESS" | "ON_HOLD" | "COMPLETED" | "CANCELLED" {
  switch (status) {
    case "In Progress":
    case "IN_PROGRESS":
      return "IN_PROGRESS";
    case "On Hold":
    case "ON_HOLD":
      return "ON_HOLD";
    case "Completed":
    case "COMPLETED":
      return "COMPLETED";
    case "Cancelled":
    case "CANCELLED":
      return "CANCELLED";
    default:
      return "PLANNED";
  }
}

function toAfceStatusEnum(
  status?: string
): "DRAFT" | "PENDING_APPROVAL" {
  switch (status) {
    case "Draft":
    case "DRAFT":
      return "DRAFT";
    default:
      return "PENDING_APPROVAL";
  }
}

function toNullableDate(val?: string | null): Date | null {
  if (!val || !val.trim()) return null;
  const parsedDate = new Date(val);
  return Number.isNaN(parsedDate.getTime()) ? null : parsedDate;
}

export async function createProjectAction(rawInput: unknown) {
  try {
    const user = await requireRole(["ADMIN", "PIC"]);
    const parsed = CreateProjectSchema.parse(rawInput);

    if (toProjectStatusEnum(parsed.status) === "COMPLETED") {
      return {
        success: false,
        error: "Proyek baru tidak dapat langsung berstatus Selesai. Gunakan fitur Penutupan Proyek.",
      };
    }

    const locIds = parsed.locationIds?.length
      ? parsed.locationIds
      : parsed.locationId
      ? [parsed.locationId]
      : [];
    const locNames = parsed.locationNames?.length
      ? parsed.locationNames
      : parsed.locationName
      ? [parsed.locationName]
      : [];
    const blkIds = parsed.blockIds?.length
      ? parsed.blockIds
      : parsed.blockId
      ? [parsed.blockId]
      : [];
    const blkCodes = parsed.blockCodes?.length
      ? parsed.blockCodes
      : parsed.blockCode
      ? [parsed.blockCode]
      : [];

    let resolvedCompanyId = parsed.companyId?.trim() || null;
    if (!resolvedCompanyId && locIds.length > 0) {
      const firstLoc = await db.estateLocation.findUnique({
        where: { id: locIds[0] },
        select: { companyId: true },
      });
      resolvedCompanyId = firstLoc?.companyId || null;
    }
    requireCompanyAccess(user, resolvedCompanyId);

    const afceVal = parsed.afceValue || 250000000;
    const afceNum =
      parsed.afceNumber || `AFCE-${new Date().getFullYear()}-${Date.now().toString().slice(-4)}`;
    const afceStatusEnum = toAfceStatusEnum(parsed.afceStatus);
    const now = new Date();

    const dbRules = await db.approvalMatrixRule.findMany({
      where: { active: true },
      orderBy: { minValue: "asc" },
    });

    const matchedTier =
      dbRules.find((t) => afceVal >= Number(t.minValue) && afceVal <= Number(t.maxValue)) ||
      dbRules[dbRules.length - 1];

    const activeCodes: string[] =
      matchedTier && Array.isArray(matchedTier.levels)
        ? (matchedTier.levels as string[]).filter(Boolean)
        : ["WM"];

    const result = await db.$transaction(async (tx) => {
      const newProject = await tx.project.create({
        data: {
          id: parsed.id || undefined,
          projectCode: parsed.code,
          name: parsed.name,
          description: parsed.description,
          picId: user.role === "ADMIN" ? parsed.picId || user.id : user.id,
          status: toProjectStatusEnum(parsed.status),
          projectType: parsed.projectType,
          procurementType: parsed.procurementType,
          locationId: parsed.locationId || locIds[0],
          locationName: parsed.locationName || locNames[0],
          locationIds: locIds.length > 0 ? (locIds as never) : undefined,
          locationNames: locNames.length > 0 ? (locNames as never) : undefined,
          regionId: parsed.regionId,
          regionName: parsed.regionName,
          companyId: resolvedCompanyId ?? parsed.companyId,
          companyName: parsed.companyName,
          blockId: parsed.blockId || blkIds[0],
          blockCode: parsed.blockCode || blkCodes[0],
          blockIds: blkIds.length > 0 ? (blkIds as never) : undefined,
          blockCodes: blkCodes.length > 0 ? (blkCodes as never) : undefined,
          projectCategoryId: parsed.projectCategoryId,
          projectCategoryName: parsed.projectCategoryName,
          baselineStartDate: new Date(parsed.baselineStartDate),
          baselineEndDate: new Date(parsed.baselineEndDate),
          targetEndDate: new Date(parsed.targetEndDate),
          durationDays: parsed.durationDays,
          progressPercent: parsed.progress,
          ewsStatus: parsed.ewsStatus,
          scheduleMatrix: parsed.scheduleMatrix as never,
          unitCount: parsed.unitCount ?? null,
          poDeadlineDate: toNullableDate(parsed.poDeadlineDate),
          materialDeadlineDate: toNullableDate(parsed.materialDeadlineDate),
          monthlyRiskStatus: parsed.monthlyRiskStatus ?? null,
          reportNotes: parsed.reportNotes?.trim() || null,
          createdById: user.id,
          workItems:
            parsed.workItems && parsed.workItems.length > 0
              ? {
                  create: parsed.workItems.map((w) => ({
                    id: w.id || undefined,
                    name: w.name,
                    type: w.type || "Physical",
                    weight: Number(w.weight) || 0,
                    startDate: new Date(w.startDate || parsed.baselineStartDate),
                    endDate: new Date(w.endDate || parsed.baselineEndDate),
                    procurementType: w.procurementType || parsed.procurementType,
                    progressMode: w.progressMode || "Daily",
                    progress: Number(w.progress) || 0,
                    status: toProjectStatusEnum(w.status),
                    phase: w.phase || "Physical Execution",
                    notes: w.notes ?? undefined,
                    unitCount: w.unitCount ?? null,
                    unitLabel: w.unitLabel?.trim() || null,
                    poDeadlineDate: toNullableDate(w.poDeadlineDate),
                    materialDeadlineDate: toNullableDate(w.materialDeadlineDate),
                    monthlyRiskStatus: w.monthlyRiskStatus ?? null,
                    reportNotes: w.reportNotes?.trim() || null,
                  })),
                }
              : undefined,
          boqItems:
            parsed.surveyAndBoq && parsed.surveyAndBoq.length > 0
              ? {
                  create: parsed.surveyAndBoq.map((b) => ({
                    id: b.id || undefined,
                    itemCode: b.itemCode || "ITEM-001",
                    name: b.name,
                    volume: Number(b.volume) || 0,
                    unit: b.unit || "Unit",
                    unitPrice: Number(b.unitPrice) || 0,
                    totalPrice: Number(b.totalPrice) || 0,
                    weight: Number(b.weight) || 0,
                    status: b.status || "Draft",
                  })),
                }
              : undefined,
        },
        include: {
          pic: { select: { id: true, name: true } },
          workItems: true,
          boqItems: true,
        },
      });

      const matrixLevelsData = activeCodes.map((code, idx) => {
        const label = APPROVAL_LEVEL_LABELS[code as ApprovalLevel] || code;
        const levelStatus = afceStatusEnum === "PENDING_APPROVAL" && idx === 0 ? "Pending" : "Waiting";
        return {
          level: idx + 1,
          code,
          label,
          isRequired: true,
          status: levelStatus,
          approverJabatan: label,
        };
      });

      const currentLevel = afceStatusEnum === "PENDING_APPROVAL" ? 1 : 0;
      const currentApproverRole =
        APPROVAL_LEVEL_LABELS[activeCodes[0] as ApprovalLevel] ||
        activeCodes[0] ||
        "Water Management";

      const newAfce = await tx.afce.create({
        data: {
          id: parsed.afceId || undefined,
          projectId: newProject.id,
          afceNumber: afceNum,
          amount: afceVal,
          status: afceStatusEnum,
          sapDocNumber: parsed.sapDocNumber || undefined,
          currentLevel,
          requiredLevels: activeCodes.length,
          currentApproverRole,
          submittedAt: afceStatusEnum !== "DRAFT" ? now : null,
          approvedAt: null,
          createdById: user.id,
          approvalMatrixLevels: {
            create: matrixLevelsData,
          },
          approvalRecords:
            afceStatusEnum !== "DRAFT"
              ? {
                  create: [
                    {
                      approverName: user.name,
                      approverRole: "PIC Proyek",
                      approverJabatan: user.jabatan || "PIC Proyek",
                      action: "Submit",
                      timestamp: now,
                      approvalDate: now,
                      note: "Dokumen AFCE dibuat bersamaan dengan proyek baru dan diajukan sesuai matriks SOP.",
                      previousStatus: "DRAFT",
                      newStatus: "PENDING_APPROVAL",
                      sapDocNumber: parsed.sapDocNumber,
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

      if (newProject.picId && newProject.picId !== user.id) {
        await createTargetedNotificationsTx(tx, {
          userIds: [newProject.picId],
          type: "NEW_TASK",
          title: `Penugasan PIC Proyek ${newProject.projectCode}`,
          message: `Anda ditugaskan sebagai PIC Proyek "${newProject.name}" oleh ${user.name}.`,
          priority: "info",
          linkUrl: `/workspace/${newProject.id}`,
          projectId: newProject.id,
          projectCode: newProject.projectCode,
          projectName: newProject.name,
        });
      }

      return { project: newProject, afce: newAfce };
    });

    await recordServerAuditLog({
      action: "CREATE",
      entityType: "PROJECT",
      entityId: result.project.id,
      entityTitle: result.project.name,
      projectId: result.project.id,
      projectName: result.project.name,
      afterData: {
        projectCode: result.project.projectCode,
        name: result.project.name,
        afceNumber: result.afce.afceNumber,
      },
      notes: `Proyek baru dan dokumen AFCE diinisiasi oleh ${user.name}`,
    });

    revalidatePath("/dashboard");
    revalidatePath("/workspace");
    return {
      success: true,
      project: toPlainObject(result.project),
      afce: toPlainObject(result.afce),
    };
  } catch (err: unknown) {
    console.error("Gagal membuat proyek:", err);
    return { success: false, error: formatActionError(err, "Gagal membuat proyek baru.") };
  }
}

export async function updateProjectAction(projectId: string, rawInput: unknown) {
  try {
    const user = await requireRole(["ADMIN", "PIC"]);
    const parsed = UpdateProjectSchema.parse(rawInput);

    const projectAccess = await requireProjectManageAccess(user, projectId);
    if (!projectAccess) {
      return { success: false, error: "Proyek tidak ditemukan." };
    }

    if (parsed.status && toProjectStatusEnum(parsed.status) === "COMPLETED") {
      return {
        success: false,
        error: "Gunakan fitur Penutupan Proyek untuk menyelesaikan proyek ke status Selesai.",
      };
    }

    if (parsed.companyId !== undefined) {
      requireCompanyAccess(user, parsed.companyId);
    } else if (parsed.locationId || (parsed.locationIds && parsed.locationIds.length > 0)) {
      const targetLocId = parsed.locationId || parsed.locationIds?.[0];
      if (targetLocId) {
        const loc = await db.estateLocation.findUnique({
          where: { id: targetLocId },
          select: { companyId: true },
        });
        if (loc) {
          requireCompanyAccess(user, loc.companyId);
        }
      }
    }

    const existing = await db.project.findUnique({
      where: { id: projectId },
      include: { workItems: true, boqItems: true },
    });
    if (!existing || existing.deletedAt) {
      return { success: false, error: "Proyek tidak ditemukan atau berada dalam arsip terhapus." };
    }

    const result = await db.$transaction(async (tx) => {
      const nextBaselineStart = parsed.baselineStartDate
        ? new Date(parsed.baselineStartDate)
        : existing.baselineStartDate;
      const nextBaselineEnd = parsed.baselineEndDate
        ? new Date(parsed.baselineEndDate)
        : existing.baselineEndDate;
      const nextTargetEnd = parsed.targetEndDate
        ? new Date(parsed.targetEndDate)
        : existing.targetEndDate;

      const computedVariance = Math.max(
        0,
        Math.round((nextTargetEnd.getTime() - nextBaselineEnd.getTime()) / (1000 * 60 * 60 * 24))
      );

      const computedDuration =
        parsed.durationDays !== undefined
          ? parsed.durationDays
          : parsed.baselineStartDate || parsed.baselineEndDate
          ? Math.max(
              1,
              Math.ceil(
                (nextBaselineEnd.getTime() - nextBaselineStart.getTime()) / (1000 * 60 * 60 * 24)
              )
            )
          : undefined;

      const locIds = parsed.locationIds;
      const locNames = parsed.locationNames;
      const blkIds = parsed.blockIds;
      const blkCodes = parsed.blockCodes;

      const updated = await tx.project.update({
        where: { id: projectId },
        data: {
          projectCode: parsed.code,
          name: parsed.name,
          description: parsed.description,
          picId: parsed.picId !== undefined ? parsed.picId || null : undefined,
          status: parsed.status ? toProjectStatusEnum(parsed.status) : undefined,
          projectType: parsed.projectType,
          procurementType: parsed.procurementType,
          locationId: parsed.locationId ?? locIds?.[0],
          locationName: parsed.locationName ?? locNames?.[0],
          locationIds: locIds !== undefined ? (locIds as never) : undefined,
          locationNames: locNames !== undefined ? (locNames as never) : undefined,
          regionId: parsed.regionId,
          regionName: parsed.regionName,
          companyId: parsed.companyId,
          companyName: parsed.companyName,
          blockId: parsed.blockId ?? blkIds?.[0],
          blockCode: parsed.blockCode ?? blkCodes?.[0],
          blockIds: blkIds !== undefined ? (blkIds as never) : undefined,
          blockCodes: blkCodes !== undefined ? (blkCodes as never) : undefined,
          projectCategoryId: parsed.projectCategoryId,
          projectCategoryName: parsed.projectCategoryName,
          baselineStartDate: parsed.baselineStartDate ? nextBaselineStart : undefined,
          baselineEndDate: parsed.baselineEndDate ? nextBaselineEnd : undefined,
          targetEndDate: parsed.targetEndDate ? nextTargetEnd : undefined,
          durationDays: computedDuration,
          scheduleVarianceDays:
            parsed.baselineEndDate || parsed.targetEndDate ? computedVariance : undefined,
          progressPercent: parsed.progress,
          ewsStatus: parsed.ewsStatus,
          scheduleMatrix: parsed.scheduleMatrix as never,
          unitCount: parsed.unitCount !== undefined ? parsed.unitCount : undefined,
          poDeadlineDate:
            parsed.poDeadlineDate !== undefined ? toNullableDate(parsed.poDeadlineDate) : undefined,
          materialDeadlineDate:
            parsed.materialDeadlineDate !== undefined
              ? toNullableDate(parsed.materialDeadlineDate)
              : undefined,
          monthlyRiskStatus:
            parsed.monthlyRiskStatus !== undefined
              ? parsed.monthlyRiskStatus || null
              : undefined,
          reportNotes:
            parsed.reportNotes !== undefined
              ? parsed.reportNotes?.trim() || null
              : undefined,
        },
        include: {
          pic: { select: { id: true, name: true } },
          workItems: true,
          boqItems: true,
        },
      });

      if (parsed.workItems && Array.isArray(parsed.workItems)) {
        const incomingIds = new Set(parsed.workItems.map((w) => w.id).filter(Boolean));

        for (const wi of parsed.workItems) {
          if (wi.id && existing.workItems.some((ew) => ew.id === wi.id)) {
            await tx.workItem.update({
              where: { id: wi.id },
              data: {
                name: wi.name,
                type: wi.type || undefined,
                weight: wi.weight !== undefined ? Number(wi.weight) : undefined,
                startDate: wi.startDate ? new Date(wi.startDate) : undefined,
                endDate: wi.endDate ? new Date(wi.endDate) : undefined,
                procurementType: wi.procurementType || undefined,
                progressMode: wi.progressMode || undefined,
                progress: wi.progress !== undefined ? Number(wi.progress) : undefined,
                status: wi.status ? toProjectStatusEnum(wi.status) : undefined,
                phase: wi.phase || undefined,
                notes: wi.notes !== undefined ? wi.notes : undefined,
                unitCount: wi.unitCount !== undefined ? wi.unitCount : undefined,
                unitLabel:
                  wi.unitLabel !== undefined ? wi.unitLabel?.trim() || null : undefined,
                poDeadlineDate:
                  wi.poDeadlineDate !== undefined ? toNullableDate(wi.poDeadlineDate) : undefined,
                materialDeadlineDate:
                  wi.materialDeadlineDate !== undefined
                    ? toNullableDate(wi.materialDeadlineDate)
                    : undefined,
                monthlyRiskStatus:
                  wi.monthlyRiskStatus !== undefined
                    ? wi.monthlyRiskStatus || null
                    : undefined,
                reportNotes:
                  wi.reportNotes !== undefined ? wi.reportNotes?.trim() || null : undefined,
              },
            });
          } else {
            await tx.workItem.create({
              data: {
                id: wi.id || undefined,
                projectId,
                name: wi.name || "Item Pekerjaan Baru",
                type: wi.type || "Physical",
                weight: Number(wi.weight) || 0,
                startDate: new Date(wi.startDate || existing.baselineStartDate),
                endDate: new Date(wi.endDate || existing.targetEndDate),
                procurementType: wi.procurementType || existing.procurementType,
                progressMode: wi.progressMode || "Daily",
                progress: Number(wi.progress) || 0,
                status: toProjectStatusEnum(wi.status),
                phase: wi.phase || "Physical Execution",
                notes: wi.notes ?? undefined,
                unitCount: wi.unitCount ?? null,
                unitLabel: wi.unitLabel?.trim() || null,
                poDeadlineDate: toNullableDate(wi.poDeadlineDate),
                materialDeadlineDate: toNullableDate(wi.materialDeadlineDate),
                monthlyRiskStatus: wi.monthlyRiskStatus ?? null,
                reportNotes: wi.reportNotes?.trim() || null,
              },
            });
          }
        }

        for (const ew of existing.workItems) {
          if (!incomingIds.has(ew.id)) {
            const [hasPr, hasPo, hasUspk, hasSpk, hasLogs] = await Promise.all([
              tx.purchaseRequisition.count({ where: { workItemId: ew.id } }),
              tx.purchaseOrder.count({ where: { workItemId: ew.id } }),
              tx.uspk.count({ where: { workItemId: ew.id } }),
              tx.spk.count({ where: { workItemId: ew.id } }),
              tx.progressLog.count({ where: { workItemId: ew.id } }),
            ]);
            if (hasPr === 0 && hasPo === 0 && hasUspk === 0 && hasSpk === 0 && hasLogs === 0) {
              await tx.workItem.delete({ where: { id: ew.id } });
            }
          }
        }
        await recalculateProjectProgressTx(tx, projectId);
      }

      if (parsed.surveyAndBoq && Array.isArray(parsed.surveyAndBoq)) {
        const incomingBoqIds = new Set(parsed.surveyAndBoq.map((b) => b.id).filter(Boolean));

        for (const b of parsed.surveyAndBoq) {
          if (b.id && existing.boqItems.some((eb) => eb.id === b.id)) {
            await tx.boqItem.update({
              where: { id: b.id },
              data: {
                itemCode: b.itemCode || undefined,
                name: b.name || undefined,
                volume: b.volume !== undefined ? Number(b.volume) : undefined,
                unit: b.unit || undefined,
                unitPrice: b.unitPrice !== undefined ? Number(b.unitPrice) : undefined,
                totalPrice: b.totalPrice !== undefined ? Number(b.totalPrice) : undefined,
                weight: b.weight !== undefined ? Number(b.weight) : undefined,
                status: b.status || undefined,
              },
            });
          } else {
            await tx.boqItem.create({
              data: {
                id: b.id || undefined,
                projectId,
                itemCode: b.itemCode || "ITEM-001",
                name: b.name || "Item BOQ",
                volume: Number(b.volume) || 0,
                unit: b.unit || "Unit",
                unitPrice: Number(b.unitPrice) || 0,
                totalPrice: Number(b.totalPrice) || 0,
                weight: Number(b.weight) || 0,
                status: b.status || "Draft",
              },
            });
          }
        }

        for (const eb of existing.boqItems) {
          if (!incomingBoqIds.has(eb.id)) {
            await tx.boqItem.delete({ where: { id: eb.id } });
          }
        }
      }

      if (parsed.picId && parsed.picId !== existing.picId && parsed.picId !== user.id) {
        await createTargetedNotificationsTx(tx, {
          userIds: [parsed.picId],
          type: "NEW_TASK",
          title: `Penugasan PIC Proyek ${updated.projectCode}`,
          message: `Anda ditugaskan sebagai PIC Proyek "${updated.name}" oleh ${user.name}.`,
          priority: "info",
          linkUrl: `/workspace/${updated.id}`,
          projectId: updated.id,
          projectCode: updated.projectCode,
          projectName: updated.name,
        });
      }

      return updated;
    });

    await recordServerAuditLog({
      action: "UPDATE",
      entityType: "PROJECT",
      entityId: result.id,
      entityTitle: result.name,
      projectId: result.id,
      projectName: result.name,
      beforeData: { name: existing.name, status: existing.status, targetEndDate: existing.targetEndDate },
      afterData: { name: result.name, status: result.status, targetEndDate: result.targetEndDate },
      notes: `Pembaruan data proyek oleh ${user.name}`,
    });

    revalidatePath("/dashboard");
    revalidatePath("/workspace");
    revalidatePath(`/workspace/${projectId}`);
    return { success: true, project: toPlainObject(result) };
  } catch (err: unknown) {
    console.error("Gagal memperbarui proyek:", err);
    return { success: false, error: formatActionError(err, "Gagal memperbarui proyek.") };
  }
}

export async function addWorkItemAction(projectId: string, data: unknown) {
  try {
    const user = await requireRole(["ADMIN", "PIC"]);
    const parsed = WorkItemInputSchema.parse(data);

    const projectAccess = await requireProjectManageAccess(user, projectId);
    if (!projectAccess) {
      return { success: false, error: "Proyek tidak ditemukan." };
    }

    const project = await db.project.findUnique({ where: { id: projectId } });
    if (!project || project.deletedAt) {
      return { success: false, error: "Proyek tidak ditemukan atau berada dalam arsip terhapus." };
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

    revalidatePath(`/workspace/${projectId}`);
    return { success: true, workItem: toPlainObject(item) };
  } catch (err: unknown) {
    console.error("Gagal menambah item pekerjaan:", err);
    return { success: false, error: formatActionError(err, "Gagal menambah item pekerjaan.") };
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
      return { success: false, error: "Item pekerjaan atau proyek induk tidak ditemukan / sudah diarsipkan." };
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

    revalidatePath(`/workspace/${item.projectId}`);
    revalidatePath("/reports");
    return { success: true, workItem: toPlainObject(item) };
  } catch (err: unknown) {
    console.error("Gagal memperbarui item pekerjaan:", err);
    return { success: false, error: formatActionError(err, "Gagal memperbarui item pekerjaan.") };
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
      return { success: false, error: "Item pekerjaan atau proyek induk tidak ditemukan / sudah diarsipkan." };
    }
    await requireProjectManageAccess(user, existing.projectId);

    if (hasPr > 0 || hasPo > 0 || hasUspk > 0 || hasSpk > 0 || hasLogs > 0) {
      return {
        success: false,
        error:
          "Item pekerjaan tidak dapat dihapus karena masih terhubung dengan transaksi PR, PO, USPK, SPK, atau log progres.",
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

    revalidatePath(`/workspace/${existing.projectId}`);
    return { success: true };
  } catch (err: unknown) {
    console.error("Gagal menghapus item pekerjaan:", err);
    return { success: false, error: formatActionError(err, "Gagal menghapus item pekerjaan.") };
  }
}

export async function addBoqItemAction(projectId: string, data: unknown) {
  try {
    const user = await requireRole(["ADMIN", "PIC"]);
    const parsed = BoqItemInputSchema.parse(data);

    const project = await requireProjectManageAccess(user, projectId);
    if (!project || project.deletedAt) {
      return { success: false, error: "Proyek tidak ditemukan atau berada dalam arsip terhapus." };
    }

    const boq = await db.boqItem.create({
      data: {
        id: parsed.id || undefined,
        projectId,
        itemCode: parsed.itemCode,
        name: parsed.name,
        volume: Number(parsed.volume),
        unit: parsed.unit,
        unitPrice: Number(parsed.unitPrice),
        totalPrice: Number(parsed.totalPrice),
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

    revalidatePath(`/workspace/${projectId}`);
    return { success: true, boqItem: toPlainObject(boq) };
  } catch (err: unknown) {
    console.error("Gagal menambah item BOQ:", err);
    return { success: false, error: formatActionError(err, "Gagal menambah item BOQ.") };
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
      return { success: false, error: "Item BOQ atau proyek induk tidak ditemukan / sudah diarsipkan." };
    }
    await requireProjectManageAccess(user, existing.projectId);

    const nextVolume = parsed.volume !== undefined ? Number(parsed.volume) : Number(existing.volume);
    const nextUnitPrice =
      parsed.unitPrice !== undefined ? Number(parsed.unitPrice) : Number(existing.unitPrice);
    const nextTotalPrice =
      parsed.totalPrice !== undefined
        ? Number(parsed.totalPrice)
        : Math.round(nextVolume * nextUnitPrice);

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

    revalidatePath(`/workspace/${existing.projectId}`);
    return { success: true, boqItem: toPlainObject(updated) };
  } catch (err: unknown) {
    console.error("Gagal memperbarui item BOQ:", err);
    return { success: false, error: formatActionError(err, "Gagal memperbarui item BOQ.") };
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
      return { success: false, error: "Item BOQ atau proyek induk tidak ditemukan / sudah diarsipkan." };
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

    revalidatePath(`/workspace/${existing.projectId}`);
    return { success: true };
  } catch (err: unknown) {
    console.error("Gagal menghapus item BOQ:", err);
    return { success: false, error: formatActionError(err, "Gagal menghapus item BOQ.") };
  }
}

export async function deleteProjectAction(projectId: string) {
  try {
    const user = await requireRole(["ADMIN", "PIC"]);
    const projectAccess = await requireProjectManageAccess(user, projectId);
    if (!projectAccess) {
      return { success: false, error: "Proyek tidak ditemukan." };
    }
    const existing = await db.project.findUnique({ where: { id: projectId } });
    if (!existing) {
      return { success: false, error: "Proyek tidak ditemukan." };
    }

    const updated = await db.project.update({
      where: { id: projectId },
      data: { deletedAt: new Date() },
    });

    await recordServerAuditLog({
      action: "DELETE",
      entityType: "PROJECT",
      entityId: existing.id,
      entityTitle: existing.name,
      projectId: existing.id,
      projectName: existing.name,
      beforeData: { deletedAt: existing.deletedAt },
      afterData: { deletedAt: updated.deletedAt },
      notes: `Proyek dipindahkan ke arsip terhapus (soft delete) oleh ${user.name}`,
    });

    revalidatePath("/workspace");
    revalidatePath("/dashboard");
    return { success: true };
  } catch (err: unknown) {
    console.error("Gagal menghapus proyek:", err);
    return { success: false, error: formatActionError(err, "Gagal memindahkan proyek ke arsip.") };
  }
}

async function cascadeDeleteSingleProject(tx: any, projectId: string) {
  await tx.progressLog.deleteMany({ where: { projectId } });

  const projectPos = await tx.purchaseOrder.findMany({
    where: { projectId },
    select: { id: true },
  });
  const poIds = projectPos.map((p: { id: string }) => p.id);
  if (poIds.length > 0) {
    await tx.goodsHandover.deleteMany({ where: { poId: { in: poIds } } });
    await tx.goodsReceipt.deleteMany({ where: { poId: { in: poIds } } });
    await tx.poItem.deleteMany({ where: { poId: { in: poIds } } });
  }
  await tx.purchaseOrder.deleteMany({ where: { projectId } });

  const projectPrs = await tx.purchaseRequisition.findMany({
    where: { projectId },
    select: { id: true },
  });
  const prIds = projectPrs.map((p: { id: string }) => p.id);
  if (prIds.length > 0) {
    await tx.vendorEvaluation.deleteMany({ where: { prId: { in: prIds } } });
  }
  await tx.purchaseRequisition.deleteMany({ where: { projectId } });

  const projectUspks = await tx.uspk.findMany({
    where: { projectId },
    select: { id: true },
  });
  const uspkIds = projectUspks.map((u: { id: string }) => u.id);
  if (uspkIds.length > 0) {
    await tx.spk.deleteMany({ where: { uspkId: { in: uspkIds } } });
    await tx.technicalEvaluation.deleteMany({ where: { uspkId: { in: uspkIds } } });
  }
  await tx.spk.deleteMany({ where: { projectId } });
  await tx.uspk.deleteMany({ where: { projectId } });

  const projectAfces = await tx.afce.findMany({
    where: { projectId },
    select: { id: true },
  });
  const afceIds = projectAfces.map((a: { id: string }) => a.id);
  if (afceIds.length > 0) {
    await tx.afceApprovalRecord.deleteMany({ where: { afceId: { in: afceIds } } });
    await tx.afceApprovalLevel.deleteMany({ where: { afceId: { in: afceIds } } });
  }
  await tx.afce.deleteMany({ where: { projectId } });

  await tx.scheduleRevision.deleteMany({ where: { projectId } });
  await tx.boqItem.deleteMany({ where: { projectId } });
  await tx.workItem.deleteMany({ where: { projectId } });
  await tx.projectAttachment.deleteMany({ where: { projectId } });
  await tx.projectComment.deleteMany({ where: { projectId } });
  await tx.project.delete({ where: { id: projectId } });
}

export async function hardDeleteProjectAction(projectId: string) {
  try {
    const user = await requireRole(["ADMIN"]);
    const existing = await db.project.findUnique({ where: { id: projectId } });
    if (!existing) {
      return { success: false, error: "Proyek tidak ditemukan." };
    }

    await db.$transaction(async (tx) => {
      await cascadeDeleteSingleProject(tx, projectId);
    });

    await recordServerAuditLog({
      action: "DELETE",
      entityType: "PROJECT",
      entityId: existing.id,
      entityTitle: existing.name,
      projectId: existing.id,
      projectName: existing.name,
      beforeData: { projectCode: existing.projectCode, name: existing.name },
      notes: `Proyek ${existing.projectCode} (${existing.name}) dihapus permanen oleh ${user.name}`,
    });

    revalidatePath("/workspace");
    revalidatePath("/dashboard");
    revalidatePath("/notifications");
    return { success: true };
  } catch (err: unknown) {
    console.error("Gagal menghapus proyek permanen:", err);
    return { success: false, error: formatActionError(err, "Gagal menghapus proyek permanen.") };
  }
}

export async function emptyRecycleBinAction() {
  try {
    const user = await requireRole(["ADMIN"]);
    const deletedProjects = await db.project.findMany({
      where: { deletedAt: { not: null } },
      select: { id: true, projectCode: true, name: true },
    });

    if (deletedProjects.length === 0) {
      return { success: true, count: 0, message: "Arsip terhapus sudah kosong." };
    }

    await db.$transaction(async (tx) => {
      for (const proj of deletedProjects) {
        await cascadeDeleteSingleProject(tx, proj.id);
      }
    });

    await recordServerAuditLog({
      action: "DELETE",
      entityType: "SYSTEM",
      entityId: "system-recycle-bin",
      entityTitle: "Pembersihan Arsip Proyek Terhapus",
      notes: `Admin ${user.name} mengosongkan arsip terhapus (${deletedProjects.length} proyek dihapus permanen: ${deletedProjects.map((p) => p.projectCode).join(", ")})`,
    });

    revalidatePath("/workspace");
    revalidatePath("/dashboard");
    revalidatePath("/notifications");
    return { success: true, count: deletedProjects.length };
  } catch (err: unknown) {
    console.error("Gagal mengosongkan arsip proyek:", err);
    return { success: false, error: formatActionError(err, "Gagal mengosongkan arsip terhapus.") };
  }
}

export async function restoreProjectAction(projectId: string) {
  try {
    const user = await requireRole(["ADMIN", "PIC"]);
    const projectAccess = await requireProjectManageAccess(user, projectId);
    if (!projectAccess) {
      return { success: false, error: "Proyek tidak ditemukan." };
    }
    const existing = await db.project.findUnique({ where: { id: projectId } });
    if (!existing) {
      return { success: false, error: "Proyek tidak ditemukan." };
    }

    const updated = await db.project.update({
      where: { id: projectId },
      data: { deletedAt: null },
    });

    await recordServerAuditLog({
      action: "UPDATE",
      entityType: "PROJECT",
      entityId: existing.id,
      entityTitle: existing.name,
      projectId: existing.id,
      projectName: existing.name,
      beforeData: { deletedAt: existing.deletedAt },
      afterData: { deletedAt: updated.deletedAt },
      notes: `Proyek dipulihkan dari arsip terhapus oleh ${user.name}`,
    });

    revalidatePath("/workspace");
    revalidatePath("/dashboard");
    return { success: true };
  } catch (err: unknown) {
    console.error("Gagal memulihkan proyek:", err);
    return { success: false, error: formatActionError(err, "Gagal memulihkan proyek.") };
  }
}

export async function reviseScheduleAction(projectId: string, rawInput: unknown) {
  try {
    const user = await requireRole(["ADMIN", "PIC"]);
    const parsed = ScheduleRevisionSchema.parse(rawInput);

    const projectAccess = await requireProjectManageAccess(user, projectId);
    if (!projectAccess) {
      return { success: false, error: "Proyek tidak ditemukan." };
    }

    const existing = await db.project.findUnique({ where: { id: projectId } });
    if (!existing || existing.deletedAt) {
      return { success: false, error: "Proyek tidak ditemukan atau berada dalam arsip terhapus." };
    }

    const prevEndMs = new Date(parsed.previousEndDate).getTime();
    const newEndMs = new Date(parsed.newEndDate).getTime();
    if (!Number.isFinite(prevEndMs) || !Number.isFinite(newEndMs) || newEndMs <= prevEndMs) {
      return {
        success: false,
        error: "Tanggal selesai baru harus lebih lambat daripada tanggal selesai sebelumnya.",
      };
    }

    const revision = await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM projects WHERE id = ${projectId} FOR UPDATE`;

      const existingRevisions = await tx.scheduleRevision.findMany({
        where: { projectId },
        select: { revisionNumber: true },
      });
      const maxExistingRev = existingRevisions.reduce(
        (max, r) => Math.max(max, r.revisionNumber),
        0
      );
      const nextRevisionNumber =
        parsed.revisionNumber > maxExistingRev ? parsed.revisionNumber : maxExistingRev + 1;

      const createdRev = await tx.scheduleRevision.create({
        data: {
          projectId,
          revisionNumber: nextRevisionNumber,
          previousEndDate: new Date(parsed.previousEndDate),
          newEndDate: new Date(parsed.newEndDate),
          extendedWeeks: parsed.extendedWeeks,
          reason: parsed.reason,
          revisedAt: new Date(parsed.revisedAt),
          approvalDate: parsed.approvalDate ? new Date(parsed.approvalDate) : null,
          approvedBy: parsed.approvedBy,
          revisedBy: parsed.revisedBy,
          approvalStatus: parsed.approvalStatus,
          attachmentName: parsed.attachmentName,
        },
      });

      if (parsed.approvalStatus === "Approved") {
        const diffDays = Math.round(
          (newEndMs - new Date(existing.baselineEndDate).getTime()) /
            (1000 * 60 * 60 * 24)
        );

        await tx.project.update({
          where: { id: projectId },
          data: {
            targetEndDate: new Date(parsed.newEndDate),
            scheduleVarianceDays: Math.max(0, diffDays),
          },
        });
      }

      await syncDocumentAttachmentTx(tx, {
        projectId,
        attachmentValue: parsed.attachmentName,
        category: "Revisi Jadwal",
        docNumber: `REV-${nextRevisionNumber}`,
        fileNameFallback: `Lampiran Revisi Jadwal #${nextRevisionNumber}`,
        uploadedById: user.id,
        uploadedBy: user.name,
      });

      return createdRev;
    });

    await recordServerAuditLog({
      action: "UPDATE",
      entityType: "SCHEDULE_REVISION",
      entityId: revision.id,
      entityTitle: `Revisi Jadwal #${revision.revisionNumber}`,
      projectId: existing.id,
      projectName: existing.name,
      afterData: {
        revisionNumber: revision.revisionNumber,
        newEndDate: revision.newEndDate,
        extendedWeeks: revision.extendedWeeks,
      },
      notes: `Revisi jadwal dicatat oleh ${user.name}: diperpanjang ${revision.extendedWeeks} minggu karena ${revision.reason}`,
    });

    revalidatePath(`/workspace/${projectId}`);
    revalidatePath("/dashboard");
    return { success: true, revision: toPlainObject(revision) };
  } catch (err: unknown) {
    console.error("Gagal mencatat revisi jadwal:", err);
    return { success: false, error: formatActionError(err, "Gagal mencatat revisi jadwal.") };
  }
}

export async function getProjectDriveFolderAction(projectId: string): Promise<{
  success: boolean;
  provider?: "r2" | "google_drive";
  folderId?: string;
  folderName?: string;
  webViewLink?: string;
  message?: string;
}> {
  try {
    const user = await requireRole(["ADMIN", "PIC", "APPROVER", "VIEWER"]);
    const project = await requireProjectReadAccess(user, projectId);

    if (!project) {
      return { success: false, message: "Proyek tidak ditemukan." };
    }

    const provider = getActiveStorageProvider();
    if (provider === "r2") {
      const r2Prefix = `projects/${sanitizeR2Segment(project.projectCode)}`;
      return {
        success: true,
        provider: "r2",
        folderName: r2Prefix,
        message: `Berkas proyek tersimpan aman di Cloudflare R2 pada direktori ${r2Prefix}.`,
      };
    }

    if (!provider) {
      return {
        success: false,
        message: "Penyimpanan berkas cloud belum dikonfigurasi pada server.",
      };
    }

    const folderName = `[${project.projectCode}] ${project.name}`.trim();
    if (user.role === "VIEWER") {
      return {
        success: true,
        provider: "google_drive",
        folderName,
        message: "Mode baca saja untuk Viewer pada folder proyek.",
      };
    }

    const folderInfo = await getOrCreateGoogleDriveFolder({
      folderName,
      parentFolderId: process.env.GOOGLE_DRIVE_FOLDER_ID,
    });

    return {
      success: true,
      provider: "google_drive",
      folderId: folderInfo.id,
      folderName: folderInfo.name,
      webViewLink: folderInfo.webViewLink,
    };
  } catch (error: unknown) {
    console.error(`Gagal mendapatkan folder penyimpanan untuk proyek ${projectId}:`, error);
    return {
      success: false,
      message: formatActionError(error, "Gagal mengakses folder penyimpanan cloud."),
    };
  }
}

export async function closeProjectAction(projectId: string, rawInput: unknown) {
  try {
    const user = await requireRole(["ADMIN", "PIC"]);
    const parsed = CloseProjectSchema.parse(rawInput);

    const projectAccess = await requireProjectManageAccess(user, projectId);
    if (!projectAccess) {
      return { success: false, error: "Proyek tidak ditemukan atau sudah diarsipkan." };
    }

    const txResult = await db.$transaction(async (tx) => {
      const existing = await tx.project.findFirst({
        where: { id: projectId, deletedAt: null },
        include: {
          workItems: true,
          pos: {
            where: { deletedAt: null, status: { not: "CANCELLED" } },
            include: { goodsHandovers: true },
          },
          spks: {
            where: { deletedAt: null },
            include: { serviceHandovers: true },
          },
        },
      });
      if (!existing) {
        return { error: "Proyek tidak ditemukan atau sudah diarsipkan." } as const;
      }

      const openPosWithoutBast = existing.pos.filter(
        (po) => !po.goodsHandovers.some((h) => h.status === "COMPLETED")
      );
      const openSpks = existing.spks.filter((s) => s.status !== "CLOSED");
      const incompleteWorkItems = existing.workItems.filter((w) => w.progress < 100);

      const hasOpenItems =
        openPosWithoutBast.length > 0 || openSpks.length > 0 || incompleteWorkItems.length > 0;

      if (hasOpenItems && (!parsed.forceClose || (parsed.closingNotes || "").trim().length < 5)) {
        const parts: string[] = [];
        if (incompleteWorkItems.length > 0) {
          parts.push(`${incompleteWorkItems.length} item WBS belum 100%`);
        }
        if (openPosWithoutBast.length > 0) {
          parts.push(`${openPosWithoutBast.length} PO belum memiliki BAST selesai`);
        }
        if (openSpks.length > 0) {
          parts.push(`${openSpks.length} SPK belum berstatus CLOSED`);
        }
        return {
          error: `Penutupan proyek tertahan (${parts.join(", ")}). Lengkapi prasyarat atau konfirmasi dengan catatan penutupan.`,
        } as const;
      }

      const closed = await tx.project.update({
        where: { id: projectId },
        data: {
          status: "COMPLETED",
          actualEndDate: new Date(parsed.actualEndDate),
          progressPercent: 100,
          ewsStatus: "Normal",
        },
      });

      return {
        existing,
        closed,
        hasOpenItems,
      } as const;
    });

    if ("error" in txResult) {
      return { success: false, error: txResult.error };
    }

    await recordServerAuditLog({
      action: "CLOSE",
      entityType: "PROJECT",
      entityId: txResult.closed.id,
      entityTitle: txResult.closed.name,
      projectId: txResult.closed.id,
      projectName: txResult.closed.name,
      beforeData: {
        status: txResult.existing.status,
        progress: txResult.existing.progressPercent,
      },
      afterData: {
        status: txResult.closed.status,
        actualEndDate: parsed.actualEndDate,
        progress: 100,
        openItemsOverridden: txResult.hasOpenItems,
        closingNotes: parsed.closingNotes || undefined,
      },
      notes: `Proyek ditutup resmi (Completed) oleh ${user.name}${
        parsed.closingNotes?.trim() ? `: ${parsed.closingNotes.trim()}` : ""
      }`,
    });

    revalidatePath("/dashboard");
    revalidatePath("/workspace");
    revalidatePath(`/workspace/${projectId}`);
    revalidatePath("/reports");
    return { success: true, project: toPlainObject(txResult.closed) };
  } catch (err: unknown) {
    console.error("Gagal menutup proyek:", err);
    return { success: false, error: formatActionError(err, "Gagal menutup proyek.") };
  }
}

export async function saveWmSummaryRowAction(rawInput: unknown) {
  try {
    const user = await requireRole(["ADMIN", "PIC"]);
    const parsed = SaveWmSummaryRowSchema.parse(rawInput);

    const projectAccess = await requireProjectManageAccess(user, parsed.projectId);
    if (!projectAccess || projectAccess.deletedAt) {
      return {
        success: false,
        error: "Proyek tidak ditemukan atau berada dalam arsip terhapus.",
      };
    }

    const txResult = await db.$transaction(async (tx) => {
      const existingWi = await tx.workItem.findFirst({
        where: { id: parsed.workItemId, projectId: parsed.projectId },
        include: { project: { select: { id: true, name: true, deletedAt: true } } },
      });

      if (!existingWi || existingWi.project.deletedAt) {
        throw new UserFacingError(
          "Item pekerjaan (WBS) atau proyek induk tidak ditemukan / sudah diarsipkan."
        );
      }

      if (parsed.prId && parsed.prUpdates) {
        const existingPr = await tx.purchaseRequisition.findFirst({
          where: { id: parsed.prId, projectId: parsed.projectId, deletedAt: null },
          select: { id: true },
        });
        if (!existingPr) {
          throw new UserFacingError("Dokumen PR tidak ditemukan atau sudah diarsipkan.");
        }

        const prStatus = parsed.prUpdates.status?.toUpperCase();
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

      if (parsed.poId && parsed.poUpdates) {
        const existingPo = await tx.purchaseOrder.findFirst({
          where: { id: parsed.poId, projectId: parsed.projectId, deletedAt: null },
          select: { id: true },
        });
        if (!existingPo) {
          throw new UserFacingError("Dokumen PO tidak ditemukan atau sudah diarsipkan.");
        }

        const poStatus = parsed.poUpdates.status?.toUpperCase();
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
            ...(parsed.poUpdates.poValue !== undefined
              ? { poValue: parsed.poUpdates.poValue }
              : {}),
            ...(parsed.poUpdates.supplierName !== undefined
              ? { supplierName: parsed.poUpdates.supplierName }
              : {}),
            ...(poStatus === "RELEASED" || poStatus === "CLOSED" || poStatus === "CANCELLED" || poStatus === "DRAFT"
              ? { status: poStatus }
              : {}),
            ...(parsed.poUpdates.attachmentName !== undefined
              ? { attachmentName: parsed.poUpdates.attachmentName }
              : {}),
          },
        });
      }

      const wiUpd = parsed.workItemUpdates;
      const updatedWi = wiUpd
        ? await tx.workItem.update({
            where: { id: parsed.workItemId },
            data: {
              ...(wiUpd.name !== undefined ? { name: wiUpd.name } : {}),
              ...(wiUpd.phase !== undefined ? { phase: wiUpd.phase } : {}),
              ...(wiUpd.startDate !== undefined
                ? { startDate: new Date(wiUpd.startDate) }
                : {}),
              ...(wiUpd.endDate !== undefined ? { endDate: new Date(wiUpd.endDate) } : {}),
              ...(wiUpd.progress !== undefined
                ? { progress: Number(wiUpd.progress) }
                : {}),
              ...(wiUpd.status !== undefined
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

      if (wiUpd && (wiUpd.progress !== undefined || wiUpd.status !== undefined)) {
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

    revalidatePath("/reports");
    revalidatePath(`/workspace/${parsed.projectId}`);
    revalidatePath("/dashboard");
    return { success: true, workItem: toPlainObject(txResult.updatedWi) };
  } catch (err: unknown) {
    console.error("Gagal menyimpan ringkasan item WM:", err);
    return {
      success: false,
      error: formatActionError(err, "Gagal menyimpan ringkasan item pembelian."),
    };
  }
}
