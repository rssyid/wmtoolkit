"use server";

import { db } from "@/server/db";
import { canAccessCompany } from "@/lib/access-control";
import {
  requireProjectManageAccess,
  requireProjectReadAccess,
  requireRole,
  type SessionUser,
} from "@/server/auth-guard";
import { recordServerAuditLog } from "@/server/audit";
import { UserFacingError, formatActionError } from "@/server/errors";
import { toPlainObject } from "@/server/serialize";
import { APPROVAL_LEVEL_LABELS, ApprovalLevel } from "@/types";
import { findMatchingApprovalTier } from "@/lib/approval-matrix-utils";
import {
  CloseProjectSchema,
  CreateProjectSchema,
  UpdateProjectSchema,
} from "@/server/schemas";
import { sanitizeR2Segment } from "@/server/cloudflare-r2";
import { getActiveStorageProvider } from "@/server/storage";
import { recalculateProjectProgressTx } from "@/server/work-item-progress";
import { createTargetedNotificationsTx } from "@/server/notifications";
import {
  cascadeDeleteProjectsTx,
  cascadeDeleteSingleProject,
  getBoundWorkItemIdsTx,
  isProjectClosedOrCancelled,
  roundCurrency,
  toAfceStatusEnum,
  toNullableDate,
  toProjectStatusEnum,
} from "@/server/actions/projects/shared";

function extractExistingLocationIds(project: {
  locationId: string | null;
  locationIds: unknown;
}): string[] {
  const ids: string[] = [];
  if (typeof project.locationId === "string" && project.locationId.trim()) {
    ids.push(project.locationId.trim());
  }
  if (Array.isArray(project.locationIds)) {
    for (const item of project.locationIds) {
      if (typeof item === "string" && item.trim()) {
        ids.push(item.trim());
      }
    }
  }
  return Array.from(new Set(ids));
}

async function resolveAndValidateProjectCompanyAndLocations(params: {
  user: SessionUser;
  explicitCompanyId?: string | null;
  fallbackCompanyId?: string | null;
  locationIds: string[];
}): Promise<{ ok: true; companyId: string | null } | { ok: false; error: string }> {
  const { user, explicitCompanyId, fallbackCompanyId, locationIds } = params;

  const trimmedLocationIds: string[] = [];
  for (const rawId of locationIds) {
    const trimmed = rawId.trim();
    if (!trimmed) {
      return {
        ok: false,
        error: "Daftar lokasi kebun memuat ID lokasi kosong. Pilih ulang lokasi kebun yang valid lalu coba lagi.",
      };
    }
    trimmedLocationIds.push(trimmed);
  }
  const uniqueLocationIds = Array.from(new Set(trimmedLocationIds));

  let resolvedCompanyId =
    explicitCompanyId !== undefined
      ? explicitCompanyId?.trim() || null
      : fallbackCompanyId?.trim() || null;

  if (uniqueLocationIds.length > 0) {
    const locations = await db.estateLocation.findMany({
      where: { id: { in: uniqueLocationIds } },
      select: { id: true, companyId: true },
    });

    if (locations.length !== uniqueLocationIds.length) {
      return {
        ok: false,
        error:
          "Sebagian lokasi kebun yang dipilih tidak ditemukan. Pilih ulang lokasi kebun yang tersedia lalu coba lagi.",
      };
    }

    const locationCompanyIds = Array.from(
      new Set(locations.map((loc) => loc.companyId.trim()).filter(Boolean))
    );
    if (locationCompanyIds.length !== 1) {
      return {
        ok: false,
        error:
          "Semua lokasi kebun pada satu proyek harus berada dalam satu perusahaan (PT) yang sama. Sesuaikan pilihan lokasi lalu coba lagi.",
      };
    }

    const locationsCompanyId = locationCompanyIds[0];
    if (resolvedCompanyId && resolvedCompanyId !== locationsCompanyId) {
      return {
        ok: false,
        error:
          "Lokasi kebun yang dipilih tidak sesuai dengan perusahaan (PT) proyek. Pilih lokasi yang berada pada perusahaan yang sama.",
      };
    }

    if (!resolvedCompanyId) {
      resolvedCompanyId = locationsCompanyId;
    }

    for (const loc of locations) {
      if (!canAccessCompany(user, loc.companyId)) {
        return {
          ok: false,
          error:
            "Akun Anda belum memiliki akses ke perusahaan (PT) dari lokasi kebun yang dipilih. Hubungi Admin untuk meminta penambahan akses.",
        };
      }
    }
  }

  if (!canAccessCompany(user, resolvedCompanyId)) {
    return {
      ok: false,
      error:
        "Akun Anda belum memiliki akses ke perusahaan (PT) proyek ini. Hubungi Admin untuk meminta penambahan akses.",
    };
  }

  return { ok: true, companyId: resolvedCompanyId };
}

async function validateTargetPicUser(
  picId: string,
  companyId: string | null
): Promise<{ ok: true } | { ok: false; error: string }> {
  const targetPic = await db.user.findUnique({
    where: { id: picId },
    select: {
      id: true,
      role: true,
      isActive: true,
      assignedCompanyIds: true,
    },
  });
  if (!targetPic || !targetPic.isActive) {
    return {
      ok: false,
      error: "Pengguna target PIC tidak ditemukan atau sedang nonaktif. Pilih PIC aktif lalu coba lagi.",
    };
  }
  if (targetPic.role !== "PIC" && targetPic.role !== "ADMIN") {
    return {
      ok: false,
      error:
        "Pengguna target PIC harus memiliki peran PIC atau Admin. Peran Approver maupun Viewer tidak dapat ditugaskan sebagai PIC proyek.",
    };
  }
  if (!canAccessCompany(targetPic, companyId)) {
    return {
      ok: false,
      error:
        "Pengguna target PIC belum memiliki akses ke perusahaan (PT) proyek ini. Tambahkan akses perusahaan terlebih dahulu atau pilih PIC lain.",
    };
  }
  return { ok: true };
}

export async function createProjectAction(rawInput: unknown) {
  try {
    const user = await requireRole(["ADMIN", "PIC"]);
    const parsed = CreateProjectSchema.parse(rawInput);

    if (toProjectStatusEnum(parsed.status) === "COMPLETED") {
      return {
        success: false,
        error:
          "Proyek baru belum bisa langsung berstatus Selesai. Gunakan fitur Penutupan proyek setelah proyek berjalan.",
      };
    }

    const requestedLocationId = parsed.locationId?.trim() || undefined;
    const rawLocIds =
      parsed.locationIds !== undefined
        ? parsed.locationIds
        : requestedLocationId
        ? [requestedLocationId]
        : [];
    const allLocIdsToValidate = [
      ...rawLocIds,
      ...(requestedLocationId ? [requestedLocationId] : []),
    ];

    const companyValidation = await resolveAndValidateProjectCompanyAndLocations({
      user,
      explicitCompanyId: parsed.companyId !== undefined ? parsed.companyId : undefined,
      fallbackCompanyId: null,
      locationIds: allLocIdsToValidate,
    });
    if (!companyValidation.ok) {
      return { success: false, error: companyValidation.error };
    }

    const locIds = Array.from(new Set(rawLocIds.map((id) => id.trim()).filter(Boolean)));
    const resolvedCompanyId = companyValidation.companyId;
    const resolvedPicId =
      user.role === "ADMIN" ? parsed.picId?.trim() || user.id : user.id;

    if (user.role === "ADMIN" && resolvedPicId !== user.id) {
      const picValidation = await validateTargetPicUser(resolvedPicId, resolvedCompanyId);
      if (!picValidation.ok) {
        return { success: false, error: picValidation.error };
      }
    }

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

    if (
      parsed.afceValue === undefined ||
      !Number.isFinite(parsed.afceValue) ||
      parsed.afceValue <= 0
    ) {
      return {
        success: false,
        error:
          "Nilai anggaran AFCE harus lebih dari 0. Isi estimasi nilai AFCE yang valid lalu coba lagi.",
      };
    }

    const afceVal = parsed.afceValue;
    const afceNum =
      parsed.afceNumber || `AFCE-${new Date().getFullYear()}-${Date.now().toString().slice(-4)}`;
    const afceStatusEnum = toAfceStatusEnum(parsed.afceStatus);
    const now = new Date();

    const dbRules = await db.approvalMatrixRule.findMany({
      where: { active: true },
      orderBy: { minValue: "asc" },
    });

    const matchedTier = findMatchingApprovalTier(afceVal, dbRules);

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
          picId: resolvedPicId,
          status: toProjectStatusEnum(parsed.status),
          projectType: parsed.projectType,
          procurementType: parsed.procurementType,
          locationId: requestedLocationId || locIds[0],
          locationName: parsed.locationName || locNames[0],
          locationIds: locIds.length > 0 ? (locIds as never) : undefined,
          locationNames: locNames.length > 0 ? (locNames as never) : undefined,
          regionId: parsed.regionId,
          regionName: parsed.regionName,
          companyId: resolvedCompanyId,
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
          progressPercent: 0,
          ewsStatus: parsed.ewsStatus,
          scheduleMatrix: parsed.scheduleMatrix as never,
          unitCount: parsed.unitCount ?? null,
          poDeadlineDate: toNullableDate(parsed.poDeadlineDate),
          materialDeadlineDate: toNullableDate(parsed.materialDeadlineDate),
          monthlyRiskStatus: parsed.monthlyRiskStatus ?? null,
          reportNotes: parsed.reportNotes?.trim() || null,
          weeklyOutlook: parsed.weeklyOutlook ?? null,
          reportUom: parsed.reportUom?.trim() || null,
          reportVolume: parsed.reportVolume ?? null,
          needsAttention: parsed.needsAttention ?? false,
          weeklyIssue: parsed.weeklyIssue?.trim() || null,
          correctiveAction: parsed.correctiveAction?.trim() || null,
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
                    progress: 0,
                    status: "PLANNED",
                    phase: w.phase || "Physical Execution",
                    notes: w.notes ?? undefined,
                    unitCount: w.unitCount ?? null,
                    unitLabel: w.unitLabel?.trim() || null,
                    poDeadlineDate: toNullableDate(w.poDeadlineDate),
                    materialDeadlineDate: toNullableDate(w.materialDeadlineDate),
                    monthlyRiskStatus: w.monthlyRiskStatus ?? null,
                    reportNotes: w.reportNotes?.trim() || null,
                    locationId: w.locationId?.trim() || null,
                    plannedVolume: w.plannedVolume ?? null,
                    unit: w.unit?.trim() || null,
                  })),
                }
              : undefined,
          boqItems:
            parsed.surveyAndBoq && parsed.surveyAndBoq.length > 0
              ? {
                  create: parsed.surveyAndBoq.map((b) => {
                    const volume = Number(b.volume) || 0;
                    const unitPrice = Number(b.unitPrice) || 0;
                    return {
                      id: b.id || undefined,
                      itemCode: b.itemCode || "ITEM-001",
                      name: b.name,
                      volume,
                      unit: b.unit || "Unit",
                      unitPrice,
                      totalPrice: roundCurrency(volume * unitPrice),
                      weight: Number(b.weight) || 0,
                      status: b.status || "Draft",
                    };
                  }),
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
          title: `Penugasan PIC proyek ${newProject.projectCode}`,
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

    return {
      success: true,
      project: toPlainObject(result.project),
      afce: toPlainObject(result.afce),
    };
  } catch (err: unknown) {
    console.error("Gagal membuat proyek:", err);
    return {
      success: false,
      error: formatActionError(err, "Gagal membuat proyek baru. Periksa isian Anda lalu coba lagi."),
    };
  }
}

export async function updateProjectAction(projectId: string, rawInput: unknown) {
  try {
    const user = await requireRole(["ADMIN", "PIC"]);
    const parsed = UpdateProjectSchema.parse(rawInput);

    const projectAccess = await requireProjectManageAccess(user, projectId);
    if (!projectAccess) {
      return {
        success: false,
        error: "Proyek tidak ditemukan. Muat ulang halaman lalu pilih proyek aktif.",
      };
    }

    if (parsed.status && toProjectStatusEnum(parsed.status) === "COMPLETED") {
      return {
        success: false,
        error: "Gunakan fitur Penutupan proyek untuk menyelesaikan proyek ke status Selesai.",
      };
    }

    const existing = await db.project.findUnique({
      where: { id: projectId },
      include: { workItems: true, boqItems: true },
    });
    if (!existing || existing.deletedAt) {
      return {
        success: false,
        error:
          "Proyek tidak ditemukan atau sudah berada di Recycle Bin. Pulihkan proyek terlebih dahulu.",
      };
    }

    const hasCompanyOrLocationUpdate =
      parsed.companyId !== undefined ||
      parsed.locationId !== undefined ||
      parsed.locationIds !== undefined;

    const previousCompanyId =
      projectAccess.resolvedCompanyId || existing.companyId?.trim() || null;

    let effectiveCompanyId = previousCompanyId;

    if (hasCompanyOrLocationUpdate) {
      const requestedLocationId =
        parsed.locationId !== undefined ? parsed.locationId.trim() : undefined;
      const locationsToValidate =
        parsed.locationIds !== undefined
          ? [
              ...parsed.locationIds,
              ...(requestedLocationId ? [requestedLocationId] : []),
            ]
          : requestedLocationId !== undefined
          ? [
              ...(requestedLocationId ? [requestedLocationId] : []),
              ...extractExistingLocationIds(existing),
            ]
          : extractExistingLocationIds(existing);

      const companyValidation = await resolveAndValidateProjectCompanyAndLocations({
        user,
        explicitCompanyId: parsed.companyId !== undefined ? parsed.companyId : undefined,
        fallbackCompanyId: effectiveCompanyId,
        locationIds: locationsToValidate,
      });
      if (!companyValidation.ok) {
        return { success: false, error: companyValidation.error };
      }
      effectiveCompanyId = companyValidation.companyId;
    }

    let nextPicId: string | null | undefined = undefined;
    if (parsed.picId !== undefined) {
      const currentPicId = existing.picId?.trim() || null;
      const requestedPicId = parsed.picId.trim() || null;
      if (requestedPicId !== currentPicId) {
        if (user.role !== "ADMIN") {
          return {
            success: false,
            error:
              "Hanya Admin yang dapat mengubah PIC proyek. Hubungi Admin jika perlu pengalihan PIC.",
          };
        }
        if (requestedPicId !== null) {
          const picValidation = await validateTargetPicUser(requestedPicId, effectiveCompanyId);
          if (!picValidation.ok) {
            return { success: false, error: picValidation.error };
          }
        }
        nextPicId = requestedPicId;
      }
    }

    const companyChanged = effectiveCompanyId !== previousCompanyId;
    const retainedPicId = nextPicId === undefined ? existing.picId?.trim() || null : null;
    if (companyChanged && retainedPicId) {
      const existingPic = await db.user.findUnique({
        where: { id: retainedPicId },
        select: {
          id: true,
          role: true,
          isActive: true,
          assignedCompanyIds: true,
        },
      });
      if (
        existingPic &&
        existingPic.role !== "ADMIN" &&
        !canAccessCompany(existingPic, effectiveCompanyId)
      ) {
        return {
          success: false,
          error:
            "Perusahaan (PT) proyek tidak dapat diubah karena PIC proyek saat ini belum memiliki akses ke perusahaan tujuan. Alihkan PIC proyek atau tambahkan akses perusahaan terlebih dahulu.",
        };
      }
    }

    const result = await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM projects WHERE id = ${projectId} FOR UPDATE`;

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

      const locIds =
        parsed.locationIds !== undefined
          ? Array.from(new Set(parsed.locationIds.map((id) => id.trim()).filter(Boolean)))
          : undefined;
      const locNames = parsed.locationNames;
      const blkIds = parsed.blockIds;
      const blkCodes = parsed.blockCodes;

      const updated = await tx.project.update({
        where: { id: projectId },
        data: {
          projectCode: parsed.code,
          name: parsed.name,
          description: parsed.description,
          picId: nextPicId,
          status: parsed.status ? toProjectStatusEnum(parsed.status) : undefined,
          projectType: parsed.projectType,
          procurementType: parsed.procurementType,
          locationId: (parsed.locationId?.trim() || undefined) ?? locIds?.[0],
          locationName: parsed.locationName ?? locNames?.[0],
          locationIds: locIds !== undefined ? (locIds as never) : undefined,
          locationNames: locNames !== undefined ? (locNames as never) : undefined,
          regionId: parsed.regionId,
          regionName: parsed.regionName,
          companyId: parsed.companyId !== undefined ? effectiveCompanyId : undefined,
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
          weeklyOutlook:
            parsed.weeklyOutlook !== undefined
              ? parsed.weeklyOutlook || null
              : undefined,
          reportUom:
            parsed.reportUom !== undefined
              ? parsed.reportUom?.trim() || null
              : undefined,
          reportVolume:
            parsed.reportVolume !== undefined
              ? parsed.reportVolume
              : undefined,
          needsAttention:
            parsed.needsAttention !== undefined
              ? parsed.needsAttention
              : undefined,
          weeklyIssue:
            parsed.weeklyIssue !== undefined
              ? parsed.weeklyIssue?.trim() || null
              : undefined,
          correctiveAction:
            parsed.correctiveAction !== undefined
              ? parsed.correctiveAction?.trim() || null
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
        const currentWorkItems = updated.workItems;
        const existingWorkItemIds = currentWorkItems.map((ew) => ew.id);
        const boundWorkItemIds = await getBoundWorkItemIdsTx(tx, existingWorkItemIds);

        const candidateDeletions = currentWorkItems.filter((ew) => !incomingIds.has(ew.id));
        const blockedDeletionNames: string[] = [];
        const deletableWorkItemIds: string[] = [];

        if (candidateDeletions.length > 0) {
          const candidateDeleteIds = candidateDeletions.map((ew) => ew.id);
          const [prRows, poRows, uspkRows, spkRows, logRows] = await Promise.all([
            tx.purchaseRequisition.findMany({
              where: { workItemId: { in: candidateDeleteIds } },
              select: { workItemId: true },
              distinct: ["workItemId"],
            }),
            tx.purchaseOrder.findMany({
              where: { workItemId: { in: candidateDeleteIds } },
              select: { workItemId: true },
              distinct: ["workItemId"],
            }),
            tx.uspk.findMany({
              where: { workItemId: { in: candidateDeleteIds } },
              select: { workItemId: true },
              distinct: ["workItemId"],
            }),
            tx.spk.findMany({
              where: { workItemId: { in: candidateDeleteIds } },
              select: { workItemId: true },
              distinct: ["workItemId"],
            }),
            tx.progressLog.findMany({
              where: { workItemId: { in: candidateDeleteIds } },
              select: { workItemId: true },
              distinct: ["workItemId"],
            }),
          ]);

          const linkedWorkItemIds = new Set<string>();
          for (const row of [...prRows, ...poRows, ...uspkRows, ...spkRows, ...logRows]) {
            if (row.workItemId) linkedWorkItemIds.add(row.workItemId);
          }

          for (const ew of candidateDeletions) {
            if (linkedWorkItemIds.has(ew.id)) {
              blockedDeletionNames.push(ew.name);
            } else {
              deletableWorkItemIds.push(ew.id);
            }
          }
        }

        if (blockedDeletionNames.length > 0) {
          throw new UserFacingError(
            `Item pekerjaan (${blockedDeletionNames.join(", ")}) belum bisa dihapus karena masih terhubung ke transaksi PR, PO, USPK, SPK, atau log progres. Arsipkan transaksi terkait terlebih dahulu.`
          );
        }

        for (const wi of parsed.workItems) {
          if (wi.id && currentWorkItems.some((ew) => ew.id === wi.id)) {
            const isBound = boundWorkItemIds.has(wi.id);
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
                progress: !isBound && wi.progress !== undefined ? Number(wi.progress) : undefined,
                status: !isBound && wi.status ? toProjectStatusEnum(wi.status) : undefined,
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
                locationId:
                  wi.locationId !== undefined ? wi.locationId?.trim() || null : undefined,
                plannedVolume:
                  wi.plannedVolume !== undefined ? wi.plannedVolume : undefined,
                unit: wi.unit !== undefined ? wi.unit?.trim() || null : undefined,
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
                progress: 0,
                status: "PLANNED",
                phase: wi.phase || "Physical Execution",
                notes: wi.notes ?? undefined,
                unitCount: wi.unitCount ?? null,
                unitLabel: wi.unitLabel?.trim() || null,
                poDeadlineDate: toNullableDate(wi.poDeadlineDate),
                materialDeadlineDate: toNullableDate(wi.materialDeadlineDate),
                monthlyRiskStatus: wi.monthlyRiskStatus ?? null,
                reportNotes: wi.reportNotes?.trim() || null,
                locationId: wi.locationId?.trim() || null,
                plannedVolume: wi.plannedVolume ?? null,
                unit: wi.unit?.trim() || null,
              },
            });
          }
        }

        if (deletableWorkItemIds.length > 0) {
          await tx.workItem.deleteMany({
            where: { id: { in: deletableWorkItemIds } },
          });
        }
        await recalculateProjectProgressTx(tx, projectId);
      }

      if (parsed.surveyAndBoq && Array.isArray(parsed.surveyAndBoq)) {
        const incomingBoqIds = new Set(parsed.surveyAndBoq.map((b) => b.id).filter(Boolean));
        const currentBoqItems = updated.boqItems;
        const existingBoqById = new Map(currentBoqItems.map((eb) => [eb.id, eb]));

        for (const b of parsed.surveyAndBoq) {
          const existingBoq = b.id ? existingBoqById.get(b.id) : undefined;
          if (b.id && existingBoq) {
            const nextVolume =
              b.volume !== undefined ? Number(b.volume) : Number(existingBoq.volume);
            const nextUnitPrice =
              b.unitPrice !== undefined ? Number(b.unitPrice) : Number(existingBoq.unitPrice);
            await tx.boqItem.update({
              where: { id: b.id },
              data: {
                itemCode: b.itemCode || undefined,
                name: b.name || undefined,
                volume: b.volume !== undefined ? nextVolume : undefined,
                unit: b.unit || undefined,
                unitPrice: b.unitPrice !== undefined ? nextUnitPrice : undefined,
                totalPrice: roundCurrency(nextVolume * nextUnitPrice),
                weight: b.weight !== undefined ? Number(b.weight) : undefined,
                status: b.status || undefined,
              },
            });
          } else {
            const volume = Number(b.volume) || 0;
            const unitPrice = Number(b.unitPrice) || 0;
            await tx.boqItem.create({
              data: {
                id: b.id || undefined,
                projectId,
                itemCode: b.itemCode || "ITEM-001",
                name: b.name || "Item BOQ",
                volume,
                unit: b.unit || "Unit",
                unitPrice,
                totalPrice: roundCurrency(volume * unitPrice),
                weight: Number(b.weight) || 0,
                status: b.status || "Draft",
              },
            });
          }
        }

        const removableBoqIds = currentBoqItems
          .filter((eb) => !incomingBoqIds.has(eb.id))
          .map((eb) => eb.id);
        if (removableBoqIds.length > 0) {
          await tx.boqItem.deleteMany({ where: { id: { in: removableBoqIds } } });
        }
      }

      if (nextPicId && nextPicId !== existing.picId && nextPicId !== user.id) {
        await createTargetedNotificationsTx(tx, {
          userIds: [nextPicId],
          type: "NEW_TASK",
          title: `Penugasan PIC proyek ${updated.projectCode}`,
          message: `Anda ditugaskan sebagai PIC Proyek "${updated.name}" oleh ${user.name}.`,
          priority: "info",
          linkUrl: `/workspace/${updated.id}`,
          projectId: updated.id,
          projectCode: updated.projectCode,
          projectName: updated.name,
        });
      }

      const latestProject = await tx.project.findUnique({
        where: { id: projectId },
        include: {
          pic: { select: { id: true, name: true } },
          workItems: true,
          boqItems: true,
        },
      });

      return latestProject ?? updated;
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

    return { success: true, project: toPlainObject(result) };
  } catch (err: unknown) {
    console.error("Gagal memperbarui proyek:", err);
    return {
      success: false,
      error: formatActionError(err, "Gagal memperbarui data proyek. Periksa isian Anda lalu coba lagi."),
    };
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

    return { success: true };
  } catch (err: unknown) {
    console.error("Gagal menghapus proyek:", err);
    return {
      success: false,
      error: formatActionError(
        err,
        "Gagal memindahkan proyek ke Recycle Bin. Coba beberapa saat lagi."
      ),
    };
  }
}

export async function hardDeleteProjectAction(projectId: string) {
  try {
    const user = await requireRole(["ADMIN"]);
    const existing = await db.project.findUnique({ where: { id: projectId } });
    if (!existing) {
      return { success: false, error: "Proyek tidak ditemukan." };
    }

    const storageCleanup = await db.$transaction(async (tx) => {
      return cascadeDeleteSingleProject(tx, projectId);
    });

    await storageCleanup.deletePhysicalFiles();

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

    return { success: true };
  } catch (err: unknown) {
    console.error("Gagal menghapus proyek permanen:", err);
    return {
      success: false,
      error: formatActionError(err, "Gagal menghapus proyek permanen. Coba beberapa saat lagi."),
    };
  }
}

export async function emptyRecycleBinAction() {
  try {
    const user = await requireRole(["ADMIN"]);
    const txResult = await db.$transaction(async (tx) => {
      const deletedProjects = await tx.project.findMany({
        where: { deletedAt: { not: null } },
        select: { id: true, projectCode: true, name: true },
      });

      if (deletedProjects.length === 0) {
        return { deletedProjects, storageCleanup: null };
      }

      const storageCleanup = await cascadeDeleteProjectsTx(
        tx,
        deletedProjects.map((p) => p.id)
      );
      return { deletedProjects, storageCleanup };
    });

    if (txResult.deletedProjects.length === 0) {
      return { success: true, count: 0, message: "Recycle Bin sudah kosong." };
    }

    if (txResult.storageCleanup) {
      await txResult.storageCleanup.deletePhysicalFiles();
    }

    await recordServerAuditLog({
      action: "DELETE",
      entityType: "SYSTEM",
      entityId: "system-recycle-bin",
      entityTitle: "Pembersihan Arsip Proyek Terhapus",
      notes: `Admin ${user.name} mengosongkan arsip terhapus (${txResult.deletedProjects.length} proyek dihapus permanen: ${txResult.deletedProjects.map((p) => p.projectCode).join(", ")})`,
    });

    return { success: true, count: txResult.deletedProjects.length };
  } catch (err: unknown) {
    console.error("Gagal mengosongkan arsip proyek:", err);
    return {
      success: false,
      error: formatActionError(err, "Gagal mengosongkan Recycle Bin. Coba beberapa saat lagi."),
    };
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

    return { success: true };
  } catch (err: unknown) {
    console.error("Gagal memulihkan proyek:", err);
    return {
      success: false,
      error: formatActionError(
        err,
        "Gagal memulihkan proyek dari Recycle Bin. Coba beberapa saat lagi."
      ),
    };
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
      return {
        success: false,
        message: "Proyek tidak ditemukan. Muat ulang halaman lalu coba lagi.",
      };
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
        message: "Penyimpanan berkas cloud belum dikonfigurasi pada server. Hubungi Admin.",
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

    const { getOrCreateGoogleDriveFolder } = await import("@/server/google-drive");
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
      message: formatActionError(
        error,
        "Gagal mengakses folder penyimpanan cloud. Hubungi Admin."
      ),
    };
  }
}

export async function closeProjectAction(projectId: string, rawInput: unknown) {
  try {
    const user = await requireRole(["ADMIN", "PIC"]);
    const parsed = CloseProjectSchema.parse(rawInput);

    const projectAccess = await requireProjectManageAccess(user, projectId);
    if (!projectAccess) {
      return {
        success: false,
        error: "Proyek tidak ditemukan atau sudah diarsipkan. Muat ulang halaman lalu pilih proyek aktif.",
      };
    }

    const txResult = await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM projects WHERE id = ${projectId} FOR UPDATE`;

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
        return {
          error:
            "Proyek tidak ditemukan atau sudah diarsipkan. Muat ulang halaman lalu pilih proyek aktif.",
        } as const;
      }

      if (isProjectClosedOrCancelled(existing.status)) {
        return {
          error:
            existing.status === "COMPLETED"
              ? "Proyek ini sudah berstatus Selesai. Tidak perlu menutup proyek kembali."
              : "Proyek yang sudah dibatalkan tidak bisa ditutup sebagai Selesai. Ubah status proyek terlebih dahulu jika proyek akan dilanjutkan.",
        } as const;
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
          parts.push(`${openSpks.length} SPK belum berstatus Closed`);
        }
        return {
          error: `Penutupan proyek tertahan (${parts.join(", ")}). Lengkapi prasyarat atau isi catatan penutupan untuk menutup paksa.`,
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

      const resolvedCompanyId = projectAccess.resolvedCompanyId || existing.companyId || null;
      const candidateApprovers = await tx.user.findMany({
        where: {
          isActive: true,
          role: { in: ["ADMIN", "APPROVER"] },
        },
        select: {
          id: true,
          role: true,
          assignedCompanyIds: true,
        },
      });
      const recipientIds = Array.from(
        new Set(
          [
            existing.picId,
            ...candidateApprovers
              .filter((u) => canAccessCompany(u, resolvedCompanyId))
              .map((u) => u.id),
          ].filter((id): id is string => Boolean(id) && id !== user.id)
        )
      );

      if (recipientIds.length > 0) {
        await createTargetedNotificationsTx(tx, {
          userIds: recipientIds,
          type: "SYSTEM",
          title: `Proyek ditutup resmi: ${closed.projectCode}`,
          message: `Proyek "${closed.name}" telah ditutup resmi (Selesai 100%) oleh ${user.name}.${
            parsed.closingNotes?.trim() ? ` Catatan: ${parsed.closingNotes.trim()}` : ""
          }`,
          priority: "info",
          linkUrl: `/workspace/${closed.id}`,
          projectId: closed.id,
          projectCode: closed.projectCode,
          projectName: closed.name,
        });
      }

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

    return { success: true, project: toPlainObject(txResult.closed) };
  } catch (err: unknown) {
    console.error("Gagal menutup proyek:", err);
    return {
      success: false,
      error: formatActionError(err, "Gagal menutup proyek. Periksa isian Anda lalu coba lagi."),
    };
  }
}
