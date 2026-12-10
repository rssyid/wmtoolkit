"use server";

import { z } from "zod";
import { auth } from "@/auth";
import { formatActionError } from "@/server/errors";
import {
  exportAuditLogsFiltered,
  loadAuditLogsPage,
  loadFullBackupSnapshotForAdmin,
  loadMasterDataSlice,
  loadNotificationsSlice,
  loadProjectCollaborationSlice,
  loadProjectsAndWorkflowSlice,
} from "@/server/state/slices";

async function resolveSessionUserId(): Promise<string | null> {
  if (process.env.TEST_AUTH_USER_ID && process.env.NODE_ENV !== "production") {
    return process.env.TEST_AUTH_USER_ID;
  }
  const session = await auth();
  return session?.user?.id || null;
}

const NotificationsQuerySchema = z
  .object({
    limit: z.number().int().min(10).max(200).optional(),
    offset: z.number().int().min(0).optional(),
  })
  .optional();

const ProjectCollabSchema = z.string().min(1, "ID proyek wajib diisi.");

const AUDIT_ENTITY_TYPE_ENUM = z.enum([
  "PROJECT",
  "AFCE",
  "PR",
  "PO",
  "GR",
  "GOODS_HANDOVER",
  "VENDOR_EVALUATION",
  "USPK",
  "TECHNICAL_EVALUATION",
  "SPK",
  "SERVICE_HANDOVER",
  "PROGRESS_LOG",
  "SCHEDULE_REVISION",
  "WORK_ITEM",
  "BOQ_ITEM",
  "COMMENT",
  "ATTACHMENT",
  "USER",
  "MASTER_DATA",
  "SYSTEM",
]);

const AuditLogQuerySchema = z.object({
  projectId: z.string().min(1).optional(),
  category: z.enum(["ALL", "BARANG", "JASA", "AFCE", "PROJECT", "FISIK"]).optional(),
  entityType: z.union([z.literal("ALL"), AUDIT_ENTITY_TYPE_ENUM]).optional(),
  entityTypes: z.array(AUDIT_ENTITY_TYPE_ENUM).max(20).optional(),
  action: z
    .enum(["ALL", "CREATE", "UPDATE", "DELETE", "APPROVE", "REJECT", "RELEASE", "SUBMIT", "CLOSE"])
    .optional(),
  search: z.string().max(200).optional(),
  sortOrder: z.enum(["desc", "asc"]).optional(),
  page: z.number().int().min(1).optional(),
  pageSize: z.number().int().min(5).max(100).optional(),
  includeEntityIdsInProject: z.boolean().optional(),
});

export async function getProjectsSliceAction() {
  const userId = await resolveSessionUserId();
  if (!userId) {
    return {
      success: false as const,
      error: "UNAUTHORIZED: Sesi Anda sudah berakhir. Masuk kembali untuk melanjutkan.",
    };
  }
  return loadProjectsAndWorkflowSlice(userId);
}

export async function getMasterDataSliceAction() {
  const userId = await resolveSessionUserId();
  if (!userId) {
    return {
      success: false as const,
      error: "UNAUTHORIZED: Sesi Anda sudah berakhir. Masuk kembali untuk melanjutkan.",
    };
  }
  return loadMasterDataSlice(userId);
}

export async function getNotificationsSliceAction(rawInput?: unknown) {
  try {
    const userId = await resolveSessionUserId();
    if (!userId) {
      return {
        success: false as const,
        error: "UNAUTHORIZED: Sesi Anda sudah berakhir. Masuk kembali untuk melanjutkan.",
      };
    }
    const parsed = NotificationsQuerySchema.parse(rawInput);
    return loadNotificationsSlice(userId, parsed);
  } catch (error: unknown) {
    return {
      success: false as const,
      error: formatActionError(
        error,
        "Parameter notifikasi tidak valid. Muat ulang halaman lalu coba lagi."
      ),
    };
  }
}

export async function getProjectCollaborationAction(rawProjectId: unknown) {
  try {
    const userId = await resolveSessionUserId();
    if (!userId) {
      return {
        success: false as const,
        error: "UNAUTHORIZED: Sesi Anda sudah berakhir. Masuk kembali untuk melanjutkan.",
      };
    }
    const projectId = ProjectCollabSchema.parse(rawProjectId);
    return loadProjectCollaborationSlice(userId, projectId);
  } catch (error: unknown) {
    return {
      success: false as const,
      error: formatActionError(
        error,
        "Parameter ID proyek tidak valid. Pilih ulang proyek lalu coba lagi."
      ),
    };
  }
}

export async function getAuditLogsPageAction(rawInput?: unknown) {
  try {
    const parsed = AuditLogQuerySchema.parse(rawInput ?? {});
    return loadAuditLogsPage(parsed);
  } catch (error: unknown) {
    return {
      success: false as const,
      error: formatActionError(
        error,
        "Parameter filter audit log tidak valid. Periksa filter Anda lalu coba lagi."
      ),
    };
  }
}

export async function exportAuditLogsCsvDataAction(rawInput?: unknown) {
  try {
    const parsed = AuditLogQuerySchema.omit({ page: true, pageSize: true }).parse(rawInput ?? {});
    return exportAuditLogsFiltered(parsed);
  } catch (error: unknown) {
    return {
      success: false as const,
      error: formatActionError(
        error,
        "Parameter ekspor audit log tidak valid. Periksa filter Anda lalu coba lagi."
      ),
    };
  }
}

export async function exportFullBackupSnapshotAction() {
  return loadFullBackupSnapshotForAdmin();
}
