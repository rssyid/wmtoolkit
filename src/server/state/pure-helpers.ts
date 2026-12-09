import { canViewProject, isProjectOwner } from "@/lib/access-control";
import type { AuditEntityType } from "@/types";

export interface ProjectScopeRow {
  id: string;
  companyId: string | null;
  locationId: string | null;
  locationIds: unknown;
  picId: string | null;
  createdById: string | null;
  deletedAt: Date | string | null;
}

/**
 * Menyaring daftar kandidat baris proyek di memori untuk memastikan kesesuaian PT
 * dan aturan soft-delete PIC.
 */
export function filterAccessibleProjectIdsFromRows(
  rows: ProjectScopeRow[],
  scoping: {
    userId: string;
    role: string;
    isAdminUser: boolean;
    assignedCompanyIds: string[];
    locationCompanyById: Map<string, string>;
  }
): string[] {
  if (scoping.isAdminUser) {
    return rows.map((r) => r.id);
  }
  if (scoping.assignedCompanyIds.length === 0) {
    return [];
  }

  const userContext = {
    id: scoping.userId,
    role: scoping.role,
    assignedCompanyIds: scoping.assignedCompanyIds,
  };

  const visibleIds: string[] = [];
  for (const row of rows) {
    if (!canViewProject(userContext, row, scoping.locationCompanyById)) {
      continue;
    }
    if (row.deletedAt) {
      if (scoping.role !== "PIC" || !isProjectOwner(scoping.userId, row)) {
        continue;
      }
    }
    visibleIds.push(row.id);
  }
  return visibleIds;
}

export function toProjectCountsMap(
  rows: Array<{ projectId?: string | null; cnt?: number | null }>
): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const row of rows) {
    if (row.projectId) {
      counts[row.projectId] = Number(row.cnt || 0);
    }
  }
  return counts;
}

export function resolveAuditCategoryEntityTypes(
  category?: "ALL" | "BARANG" | "JASA" | "AFCE" | "PROJECT" | "FISIK"
): AuditEntityType[] | null {
  switch (category) {
    case "BARANG":
      return ["PR", "PO", "GR", "GOODS_HANDOVER", "VENDOR_EVALUATION"];
    case "JASA":
      return ["USPK", "TECHNICAL_EVALUATION", "SPK", "SERVICE_HANDOVER"];
    case "AFCE":
      return ["AFCE"];
    case "PROJECT":
      return ["PROJECT"];
    case "FISIK":
      return ["PROGRESS_LOG", "SCHEDULE_REVISION"];
    default:
      return null;
  }
}
